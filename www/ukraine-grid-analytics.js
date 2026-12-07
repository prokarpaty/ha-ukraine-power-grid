(() => {
const valid=(s,actual)=>actual?['on','off'].includes(s):['scheduled_on','scheduled_off'].includes(s);
function intervals(rows,start,end,actual){
 const events=rows.map(r=>({t:Date.parse(r.last_changed||r.last_updated),s:r.state})).filter(r=>Number.isFinite(r.t)&&r.t<=end).sort((a,b)=>a.t-b.t);
 let cursor=start,state=null,out=[];
 for(const e of events){if(e.t<=start){state=e.s;continue;}if(e.t>cursor)out.push([cursor,e.t,valid(state,actual)?state:null]);cursor=e.t;state=e.s;}
 if(cursor<end)out.push([cursor,end,valid(state,actual)?state:null]);return out;
}
function summarize(a,b,start,end){
 let actual=0,scheduled=0,known=0,actualKnown=0,scheduledKnown=0,unexpected=0,early=0,count=0,prev=null;
 for(const [x,y,s] of a){if(s)actualKnown+=y-x;if(s==='off'){actual+=y-x;if(prev==='on')count++;}prev=s;}
 for(const [x,y,s] of b){if(s)scheduledKnown+=y-x;if(s==='scheduled_off')scheduled+=y-x;}
 let i=0,j=0;while(i<a.length&&j<b.length){const [x,y,s]=a[i],[u,v,q]=b[j],d=Math.max(0,Math.min(y,v)-Math.max(x,u));if(s&&q){known+=d;if(s==='off'&&q==='scheduled_on')unexpected+=d;if(s==='on'&&q==='scheduled_off')early+=d;}if(y<=v)i++;if(v<=y)j++;}
 return {actual,scheduled,known,actualKnown,scheduledKnown,unexpected,early,count,total:end-start};
}
class UkraineGridAnalytics extends HTMLElement{
 constructor(){super();this.days=7;this.lang='uk';}
 setConfig(c){if(!c.entity||!c.grid_entity)throw Error('entity and grid_entity required');this.config=c;this.lang=c.language||'uk';this.key=null;this.load();}
 set hass(h){this._hass=h;if(this.config&&!this.key)this.load();}
 getCardSize(){return 6;}
 connectedCallback(){this.load();}
 async load(){if(!this._hass||!this.config)return;const key=JSON.stringify([this.config,this.days]);this.key=key;const token=this.token=(this.token||0)+1;this.loading=true;this.error=false;this.render();
 const end=Date.now(),start=end-this.days*86400000;
 try{const ids=[this.config.grid_entity,this.config.entity];const data=await this._hass.callApi('GET','history/period/'+encodeURIComponent(new Date(start).toISOString())+'?filter_entity_id='+encodeURIComponent(ids.join(','))+'&end_time='+encodeURIComponent(new Date(end).toISOString())+'&no_attributes');
 if(token!==this.token)return;
 const rows=id=>data.find(r=>r[0]?.entity_id===id)||[];
 const a=intervals(rows(ids[0]),start,end,true),b=intervals(rows(ids[1]),start,end,false);
 this.stats=summarize(a,b,start,end);this.daily=[];for(let x=start;x<end;x+=86400000){const y=Math.min(end,x+86400000),clip=arr=>arr.filter(r=>r[1]>x&&r[0]<y).map(r=>[Math.max(x,r[0]),Math.min(y,r[1]),r[2]]);this.daily.push({date:new Date(x).toLocaleDateString(this.lang==='uk'?'uk-UA':'en-GB',{timeZone:'Europe/Kyiv'}),...summarize(clip(a),clip(b),x,y)});}
 }catch(e){if(token===this.token)this.error=true;}finally{if(token===this.token){this.loading=false;this.render();}}
 }
 render(){const uk=this.lang==='uk',t=(a,b)=>uk?a:b,root=this.shadowRoot||this.attachShadow({mode:'open'});root.replaceChildren();const el=(tag,txt,parent=root)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;parent.append(n);return n;};
 el('style','ha-card{padding:16px}header,.controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}header strong{flex:1;font-size:19px}button,select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:8px} .metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0}.metric{border:1px solid var(--divider-color);border-radius:10px;padding:10px}.metric strong{display:block;font-size:20px;margin-top:5px}.muted{color:var(--secondary-text-color);font-size:12px}.bar{height:9px;background:var(--divider-color);border-radius:4px;overflow:hidden;margin:4px 0}.bar span{display:block;height:100%}.day{margin:10px 0}');
 const card=el('ha-card'),head=el('header',null,card);el('strong',t('Статистика електропостачання','Grid analytics'),head);el('button',uk?'ENG':'УКР',head).onclick=()=>{this.lang=uk?'en':'uk';this.load();};
 const controls=el('div',null,card);controls.className='controls';const select=el('select',null,controls);for(const d of [1,7,30,365]){const o=el('option',d+' '+t('дн.','days'),select);o.value=d;o.selected=d===this.days;}select.onchange=()=>{this.days=Number(select.value);this.load();};el('button',t('Оновити','Refresh'),controls).onclick=()=>this.load();
 if(this.loading||this.error||!this.stats){el('p',this.error?t('Не вдалося завантажити історію','History request failed'):t('Завантаження…','Loading…'),card);return;}
 const s=this.stats,fmt=n=>{const m=Math.round(n/60000);return Math.floor(m/60)+t(' год ','h ')+m%60+t(' хв','m');},pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—',metrics=el('div',null,card);metrics.className='metrics';
 for(const [label,value] of [[t('Фактичні відключення','Actual outages'),s.actualKnown?fmt(s.actual):'—'],[t('За графіком','Scheduled outages'),s.scheduledKnown?fmt(s.scheduled):'—'],[t('Доступність за відомий час','Known-time availability'),pct(s.actualKnown-s.actual,s.actualKnown)],[t('Незаплановані відключення','Unexpected outages'),s.known?fmt(s.unexpected):'—'],[t('Світло під час планових відключень','Grid on during scheduled outages'),s.known?fmt(s.early):'—'],[t('Початки відключень','Observed outage starts'),s.actualKnown?String(s.count):'—']]){const m=el('div',null,metrics);m.className='metric';el('div',label,m).className='muted';el('strong',value,m);}
 el('p',t('Покриття історії: фактичне / графік / спільне','History coverage: actual / scheduled / overlap')+': '+[s.actualKnown,s.scheduledKnown,s.known].map(n=>pct(n,s.total)).join(' / '),card).className='muted';
 el('strong',t('Історія за 24-годинними інтервалами','History by 24-hour intervals'),card);
 for(const d of this.daily.slice(-30)){const row=el('div',null,card);row.className='day';el('div',d.date,row);for(const [label,n,k,color] of [[t('Фактично','Actual'),d.actual,d.actualKnown,'#d95353'],[t('За графіком','Scheduled'),d.scheduled,d.scheduledKnown,'#d99a36']]){el('div',label+': '+(k?fmt(n):'—'),row).className='muted';const bar=el('div',null,row);bar.className='bar';const fill=el('span',null,bar);fill.style.width=100*n/d.total+'%';fill.style.background=color;}}
 el('p',t('Невідомі стани не вважаються наявністю мережі. Дані залежать від Recorder.','Unknown states are not counted as grid availability. Data depends on Recorder.'),card).className='muted';
 }
}
if(!customElements.get('ukraine-grid-analytics'))customElements.define('ukraine-grid-analytics',UkraineGridAnalytics);
window.customCards=window.customCards||[];window.customCards.push({type:'ukraine-grid-analytics',name:'Ukraine Grid Analytics',description:'Historical scheduled and actual grid availability'});
})();