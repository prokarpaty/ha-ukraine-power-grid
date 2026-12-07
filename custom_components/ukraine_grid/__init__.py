from datetime import timedelta
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator
from . import provider
import logging

async def async_setup_entry(hass, entry):
    async def update():
        return await hass.async_add_executor_job(provider.schedule, entry.data["region"], entry.data["operator"], entry.data["group"])
    coordinator = DataUpdateCoordinator(hass, logging.getLogger(__name__), name="Ukraine grid", update_method=update, update_interval=timedelta(minutes=5))
    await coordinator.async_config_entry_first_refresh()
    hass.data.setdefault("ukraine_grid", {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, ["sensor"])
    return True

async def async_unload_entry(hass, entry):
    if await hass.config_entries.async_unload_platforms(entry, ["sensor"]):
        hass.data["ukraine_grid"].pop(entry.entry_id)
        return True
    return False

from homeassistant.components import websocket_api
import voluptuous as vol

async def async_setup(hass, config):
    from pathlib import Path
    from homeassistant.components.http import StaticPathConfig
    await hass.http.async_register_static_paths([StaticPathConfig('/ukraine_grid/card.js', str(Path(__file__).parent / 'www' / 'ukraine-grid-card.js'), False)])
    websocket_api.async_register_command(hass, grid_query)
    return True

@websocket_api.websocket_command({
    vol.Required("type"): "ukraine_grid/query",
    vol.Required("action"): vol.In(["regions", "operators", "schedule"]),
    vol.Optional("region"): str,
    vol.Optional("operator"): str,
    vol.Optional("group"): str,
})
@websocket_api.async_response
async def grid_query(hass, connection, msg):
    try:
        action = msg["action"]
        if action == "regions":
            result = {"regions": [{"id": r[0], "en": r[1], "uk": r[2]} for r in provider.REGIONS]}
        elif action == "operators":
            result = await hass.async_add_executor_job(provider.operators, msg["region"])
        else:
            result = await hass.async_add_executor_job(provider.schedule, msg["region"], msg["operator"], msg["group"])
            result["status"] = provider.status(result)
        connection.send_result(msg["id"], result)
    except Exception:
        connection.send_error(msg["id"], "grid_error", "Schedule request failed")
