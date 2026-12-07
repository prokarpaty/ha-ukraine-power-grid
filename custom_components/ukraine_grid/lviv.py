import json, re, time, logging
_LOGGER = logging.getLogger(__name__)
from datetime import datetime, timezone, timedelta
from html.parser import HTMLParser
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from threading import Lock

SCHEDULE_URL = "https://api.loe.lviv.ua/api/menus?page=1&type=photo-grafic"
SCHEDULE_GROUPS = {f"{i}.{j}" for i in range(1,7) for j in (1,2)}
_schedule_cache = {"data": None, "attempt": -300, "failed": False}
_schedule_lock = Lock()

class ScheduleText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
    def handle_data(self, data):
        self.parts.append(data)
    def handle_starttag(self, tag, attrs):
        if tag in ("p", "br", "div"):
            self.parts.append("\n")

def parse_schedule(payload, today):
    if isinstance(payload, dict):
        payload = payload.get('hydra:member', payload.get('member'))
    if not isinstance(payload, list):
        raise ValueError('Invalid schedule collection')
    items = [item for menu in payload if menu.get("type") == "photo-grafic"
             for item in menu.get("menuItems", []) if item.get("name") == "Today"]
    if len(items) != 1:
        raise ValueError("Missing Today schedule")
    parser = ScheduleText()
    parser.feed(items[0].get("rawHtml") or items[0].get("rawMobileHtml") or "")
    content = "".join(parser.parts)
    date = re.search(r"Графік погодинних відключень на\s+(\d{2}\.\d{2}\.\d{4})", content)
    published = re.search(r"Інформація станом на\s+(\d{2}:\d{2})\s+(\d{2}\.\d{2}\.\d{4})", content)
    if not date or datetime.strptime(date[1], "%d.%m.%Y").date() != today:
        raise ValueError("Schedule date mismatch")
    groups = {}
    for match in re.finditer(r"Група\s+([1-6]\.[12])\.\s*([^\n]+)", content):
        group, line = match.groups()
        if group in groups:
            raise ValueError("Duplicate group")
        intervals = []
        for start, end in re.findall(r"(\d{2}:\d{2})\s*(?:до|[-–—])\s*(\d{2}:\d{2})", line):
            def minutes(value):
                h,m = map(int,value.split(":"))
                if m >= 60 or h > 24 or (h == 24 and m):
                    raise ValueError("Invalid time")
                return h*60+m
            a,b = minutes(start),minutes(end)
            if not 0 <= a < b <= 1440:
                raise ValueError("Invalid interval")
            intervals.append([a,b])
        if not intervals and not re.search(r"(?:відключень|вимкнень)\s+не\s+(?:буде|передбачено)|електроенергія\s+є",line,re.I):
            raise ValueError("Unrecognized schedule")
        groups[group] = sorted(intervals)
    if set(groups) != SCHEDULE_GROUPS:
        raise ValueError("Incomplete schedule")
    return {"date":today.isoformat(),"published": datetime.strptime(" ".join(published.groups()), "%H:%M %d.%m.%Y").replace(tzinfo=ZoneInfo("Europe/Kyiv")).isoformat() if published else None,"groups":groups}

def outage_schedule():
    today = datetime.now(ZoneInfo("Europe/Kyiv")).date()
    with _schedule_lock:
        now = time.monotonic()
        if now - _schedule_cache["attempt"] >= 300:
            _schedule_cache["attempt"] = now
            try:
                with urlopen(Request(SCHEDULE_URL, headers={"Accept":"application/json","User-Agent":"UkraineGridHA/0.2.0"}),timeout=8) as response:
                    raw = response.read(8_000_001)
                if len(raw)>8_000_000:
                    raise ValueError("Response too large")
                data = parse_schedule(json.loads(raw),today)
                data["fetched_at"] = datetime.now(timezone.utc).isoformat()
                _schedule_cache.update(data=data,failed=False)
            except Exception as exc:
                _LOGGER.warning('Official Lviv schedule unavailable: %s', exc)
                _schedule_cache["failed"] = True
        data = _schedule_cache["data"]
        if not data or data["date"] != today.isoformat():
            return {"date":today.isoformat(),"groups":{},"stale":True}
        return dict(data,stale=_schedule_cache["failed"])
