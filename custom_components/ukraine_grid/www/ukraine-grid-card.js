class UkraineGridCard extends HTMLElement {
  setConfig(config) { this.config=config; this.key='ukraine-grid:'+ (config.card_id||config.entity||'default'); this.lang=localStorage.getItem(this.key+':language')||'uk'; this.selected=config.entity; this.render(); }
  set hass(hass) { this._hass=hass; if(!this.started){this.started=true;this.initialize();} this.render(); }
  connectedCallback(){this.timer=setInterval(()=>this.render(),1000);this.poll=setInterval(()=>{if(this.choice?.group)this.loadSchedule();},300000);}
  disconnectedCallback(){clearInterval(this.timer);clearInterval(this.poll);}
  async query(action, args={}){return this._hass.callWS({type:'ukraine_grid/query',action,...args});}
  async initialize(){
    try{
      const r=await this.query('regions');this.regions=r.regions;
      const a=this._hass.states[this.config.entity]?.attributes||{};
      let saved={};try{saved=JSON.parse(localStorage.getItem(this.key+':selection')||'{}');}catch{}
      const region=this.regions.some(x=>x.id===saved.region)?saved.region:(this.config.region||a.region||'UA-46');
      await this.loadRegion(region,saved.operator||this.config.operator||a.operator,saved.group||this.config.group||a.group);
    }catch(e){this.error=true;this.render();}
  }
  async loadRegion(region,operator,group){
    const token=this.requestId=(this.requestId||0)+1;
    this.choice={region};this.ops=[];this.data=null;this.error=false;this.render();
    try{const r=await this.query('operators',{region});if(token!==this.requestId)return;this.ops=r.operators||[];const op=this.ops.find(x=>x.id===operator)||this.ops[0];if(op)await this.loadOperator(op.id,group);else this.render();}catch(e){if(token===this.requestId){this.error=true;this.render();}}
  }
  async loadOperator(operator,group){
    this.requestId=(this.requestId||0)+1;this.choice={region:this.choice.region,operator};this.data=null;const op=this.ops.find(x=>x.id===operator);const groups=op?.queues||[];this.choice.group=groups.includes(group)?group:groups[0];this.render();if(this.choice.group)await this.loadSchedule();
  }
  async loadSchedule(){
    const choice={...this.choice};if(!choice.group)return;
    const token=this.requestId=(this.requestId||0)+1;this.error=false;
    localStorage.setItem(this.key+':selection',JSON.stringify(choice));
    try{const d=await this.query('schedule',choice);if(token!==this.requestId)return;this.data=d;this.render();}catch(e){if(token===this.requestId){this.data=null;this.error=true;this.render();}}
  }
  static getConfigElement(){return document.createElement('ukraine-grid-card-editor');}
  static getStubConfig(){return {type:'custom:ukraine-grid-card',layout:'expanded'};}
  getCardSize(){return this.config?.layout==='compact'?3:5;}
  render(){
    if(!this.config||!this._hass)return;
    const h=this._hass, uk=this.lang==='uk', t=(a,b)=>uk?a:b;
    const entities=Object.keys(h.states).filter(x=>x.startsWith('sensor.ukraine_grid_'));
    const id=this.selected||entities[0], s=this.choice?{state:this.data?.status||'unknown',attributes:this.data||{}}:h.states[id], a=s?.attributes||{};
    const el=(tag,txt,parent)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(parent)parent.append(e);return e;};
    if(!this.shadowRoot)this.attachShadow({mode:'open'});
    // Keep controls stable during countdown updates.
    const nowParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Kyiv',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).split(':').map(Number); const minute=nowParts[0]*60+nowParts[1]; const signature=JSON.stringify([this.config,minute,...Object.values(this.config.measurements||{}).map(e=>h.states[e]?.state),this.lang,id,s?.state,a,entities,this.regions,this.ops,this.choice,this.error,this.config.grid_entity?h.states[this.config.grid_entity]?.state:null]);
    const countdown=()=>{const d=Date.parse(a.next_at)-Date.now();return !a.stale&&Number.isFinite(d)&&d>=0? [Math.floor(d/3600000),Math.floor(d/60000)%60,Math.floor(d/1000)%60].map(x=>String(x).padStart(2,'0')).join(':'):'—';};
    if(signature===this.signature){const c=this.shadowRoot.querySelector('.countdown');if(c)c.textContent=countdown();return;}
    this.signature=signature;this.shadowRoot.replaceChildren();
    const style=el('style',`ha-card.compact{padding:10px}ha-card.compact .panel{padding:8px;margin:6px 0}ha-card.compact .day{margin:8px 0}ha-card.compact .countdown{font-size:22px}ha-card.compact .track{height:16px}ha-card{padding:20px;color:var(--primary-text-color);font-family:inherit}header,.row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}h2{font-size:20px;margin:0}button,select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:8px;max-width:100%}select{width:100%;margin:4px 0 9px}.measurements{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px}.marker{position:absolute;top:0;bottom:0;width:3px;background:white;box-shadow:0 0 2px black;z-index:2}.panel{border:1px solid var(--divider-color);border-radius:12px;padding:14px;margin:12px 0}.muted{color:var(--secondary-text-color);font-size:12px}.countdown{font-size:28px;font-weight:600;font-variant-numeric:tabular-nums}.track{position:relative;height:24px;border-radius:5px;overflow:hidden;background:#9299a3}.segment{position:absolute;height:100%;background:#d95353}.ticks{display:flex;justify-content:space-between;font-size:11px;margin-top:4px}.day{margin:16px 0}.legend{font-size:12px;margin:10px 0}a{color:var(--primary-color)}`,this.shadowRoot);
    const card=el('ha-card',null,this.shadowRoot);if(this.config.layout==='compact')card.classList.add('compact');const head=el('header',null,card);el('h2',t('⚡ Електропостачання','⚡ Ukraine Power Grid'),head);
    const lang=el('button',uk?'ENG':'УКР',head);lang.onclick=()=>{this.lang=uk?'en':'uk';localStorage.setItem(this.key+':language',this.lang);this.render();};
    const selector=(label,items,value,change)=>{el('div',label,card).className='muted';const select=el('select',null,card);select.setAttribute('aria-label',label);if(!items.length){el('option',t('Немає даних','No data'),select);select.disabled=true;}for(const item of items){const o=el('option',item.label,select);o.value=item.id;o.selected=item.id===value;}select.onchange=()=>change(select.value);};
    selector(t('Область','Region'),(this.regions||[]).map(r=>({id:r.id,label:uk?r.uk:r.en})),this.choice?.region,v=>this.loadRegion(v));
    selector(t('Оператор','Provider'),(this.ops||[]).map(o=>({id:o.id,label:uk?o.name_uk||o.name:o.name_en||o.name})),this.choice?.operator,v=>this.loadOperator(v));
    selector(t('Черга','Group'),(this.ops?.find(o=>o.id===this.choice?.operator)?.queues||[]).map(g=>({id:g,label:g})),this.choice?.group,v=>{this.choice.group=v;this.data=null;this.render();this.loadSchedule();});
    if(this.error)el('div',t('Помилка завантаження','Unable to load schedule'),card);
    const panel=el('div',null,card);panel.className='panel';
    const valid=s&&!a.stale&&a.date===new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const slotsNow=a.groups?.[a.group]; const state=valid&&Array.isArray(slotsNow)?(slotsNow.some(([start,end])=>start<=minute&&minute<end)?'scheduled_off':'scheduled_on'):'unknown';
    const status=el('h2',state==='scheduled_on'?t('Світло є за графіком','Power scheduled ON'):state==='scheduled_off'?t('Відключення за графіком','Scheduled outage'):t('Немає актуальних даних','No current schedule'),panel);
    status.style.color=state==='scheduled_on'?'#27965b':state==='scheduled_off'?'#d95353':'var(--secondary-text-color)';
    el('div',t('Наступна зміна','Next transition')+': '+(a.next_at&&!a.stale?new Date(a.next_at).toLocaleString(uk?'uk-UA':'en-GB',{timeZone:'Europe/Kyiv'}):'—'),panel);
    const c=el('div',countdown(),panel);c.className='countdown';
    if(this.config.grid_entity&&(!this.choice||['region','operator','group'].every(k=>this.choice[k]===h.states[this.config.entity]?.attributes[k]))){const g=h.states[this.config.grid_entity]?.state;const measured=el('div',null,card);measured.className='panel';el('strong',t('Фактична мережа (локальна)','Measured grid (local)')+': '+(g==='on'?t('Є','ON'):g==='off'?t('Немає','OFF'):t('Невідомо','Unknown')),measured);const readings=el('div',null,measured);readings.className='measurements';for(const [label,eid] of Object.entries(this.config.measurements||{})){const x=h.states[eid];el('div',({Power:t('Потужність','Power'),Hz:t('Частота','Frequency')}[label]||label)+': '+(x&&!['unknown','unavailable'].includes(x.state)?x.state+' '+(x.attributes.unit_of_measurement||''):'—'),readings);}}
    const fmtDate=v=>v?new Date(v+'T12:00:00Z').toLocaleDateString(uk?'uk-UA':'en-GB',{timeZone:'Europe/Kyiv'}):''; const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); const day=(label,slots,date,isTomorrow=false)=>{const wrap=el('div',null,card);wrap.className='day';el('strong',label+(date?' · '+fmtDate(date):''),wrap);const track=el('div',null,wrap);track.className='track';if(valid&&Array.isArray(slots)&&(!isTomorrow||slots.length>0||a.tomorrow?.confirmed===true)){track.style.background='#27965b';const sorted=slots.filter(p=>Array.isArray(p)&&p.length===2&&p[0]>=0&&p[1]<=1440&&p[1]>p[0]).sort((a,b)=>a[0]-b[0]);let total=0,end=0;for(const [start,stop] of sorted){const seg=el('div',null,track);seg.className='segment';seg.style.left=start/14.4+'%';seg.style.width=(stop-start)/14.4+'%';total+=Math.max(0,stop-Math.max(start,end));end=Math.max(end,stop);}el('div',t('Відключення: ','Outages: ')+Math.floor(total/60)+t(' год ','h ')+total%60+t(' хв','m'),wrap);if(sorted.length)el('div',sorted.map(([x,y])=>clock(x)+'–'+clock(y)).join(' · '),wrap).className='muted';if(!isTomorrow){const marker=el('div',null,track);marker.className='marker';marker.style.left=minute/14.4+'%';}}else el('div',isTomorrow?t('Графік не підтверджено','Schedule not confirmed'):t('Немає даних','No data'),wrap);const ticks=el('div',null,wrap);ticks.className='ticks';for(const x of ['00:00','06:00','12:00','18:00','24:00'])el('span',x,ticks);};
    day(t('Сьогодні','Today'),a.groups?.[a.group],a.date);day(t('Завтра','Tomorrow'),a.tomorrow?.groups?.[a.group],a.tomorrow?.date,true);
    const legend=el('div',t('🟢 За графіком є  🔴 Відключення  ⚪ Немає даних','🟢 Scheduled on  🔴 Outage  ⚪ Unknown'),card);legend.className='legend';
    const foot=el('div',null,card);foot.className='row';el('span',t('Оновлено: ','Updated: ')+(a.published&&Number.isFinite(Date.parse(a.published))?new Date(a.published).toLocaleString(uk?'uk-UA':'en-GB',{timeZone:'Europe/Kyiv'}):'—'),foot).className='muted';const refresh=el('button',t('Оновити','Refresh'),foot);refresh.disabled=false;refresh.onclick=async()=>{refresh.disabled=true;try{if(this.choice?.group)await this.loadSchedule();else await this.initialize();}catch(e){refresh.textContent=t('Помилка','Error');}finally{refresh.disabled=false;}};
    const official=a.unofficial===false;const source=el('a',(official?'Львівобленерго':'SvitloPulse')+' · Europe/Kyiv',card);source.href=official?'https://poweron.loe.lviv.ua/':'https://svitlopulse.andrewboyko.name/en/map';if(official&&a.tomorrow)el('div',t('Завтра: SvitloPulse','Tomorrow: SvitloPulse'),card).className='muted';source.target='_blank';source.rel='noopener noreferrer';
  }
}
customElements.define('ukraine-grid-card',UkraineGridCard);
window.customCards=window.customCards||[];
window.customCards.push({type:'ukraine-grid-card',name:'Ukraine Power Grid',description:'Ukrainian outage schedules'});

class UkraineGridCardEditor extends HTMLElement {
  setConfig(config){this.config={...config};this.render();}
  set hass(hass){this._hass=hass;this.render();}
  async load(){
    const region=this.config.region||'UA-46', token=this.token=(this.token||0)+1;
    this.loading=true;
    try {
      const r=await this._hass.callWS({type:'ukraine_grid/query',action:'regions'});
      const o=await this._hass.callWS({type:'ukraine_grid/query',action:'operators',region});
      if(token!==this.token)return;
      this.regions=r.regions||[];this.ops=o.operators||[];this.loadedRegion=region;
    } catch(e){if(token===this.token)this.failed=true;}
    finally{if(token===this.token){this.loading=false;this.render();}}
  }
  render(){
    if(!this.config||!this._hass)return;
    const uk=(this._hass.language||'uk').startsWith('uk'), t=(a,b)=>uk?a:b;
    const region=this.config.region||'UA-46';
    if(!this.loading&&!this.failed&&this.loadedRegion!==region)this.load();
    if(!this.form){
      this.form=document.createElement('ha-form');this.append(this.form);
      this.form.addEventListener('value-changed',e=>{
        const v=e.detail.value,next={...this.config,...v}, measurements={};
        if(next.region!==this.config.region){delete next.operator;delete next.group;this.failed=false;}
        else if(next.operator!==this.config.operator)delete next.group;
        for(const k of ['L1','L2','L3','Hz','Power']){if(v[k])measurements[k]=v[k];delete next[k];}
        for(const k of ['entity','grid_entity'])if(!v[k])delete next[k];
        next.measurements=measurements;this.config=next;
        this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:next},bubbles:true,composed:true}));this.render();
      });
    }
    const options=(items,value)=>({select:{mode:'dropdown',options:items.length?items:value?[{value,label:value}]:[]}});
    const ops=this.loadedRegion===region?this.ops||[]:[];
    const groups=ops.find(o=>o.id===this.config.operator)?.queues||[];
    const schema=[
      {name:'card_id',selector:{text:{}}},{name:'entity',selector:{entity:{domain:'sensor'}}},
      {name:'layout',selector:options([{value:'expanded',label:t('Розгорнутий','Expanded')},{value:'compact',label:t('Компактний','Compact')}])},
      {name:'region',selector:options((this.regions||[]).map(r=>({value:r.id,label:uk?r.uk:r.en})),region)},
      {name:'operator',selector:options(ops.map(o=>({value:o.id,label:uk?o.name_uk||o.name:o.name_en||o.name})),this.config.operator)},
      {name:'group',selector:options(groups.map(g=>({value:g,label:g})),this.config.group)},
      {name:'grid_entity',selector:{entity:{domain:'binary_sensor'}}},
      ...['L1','L2','L3','Hz','Power'].map(name=>({name,selector:{entity:{domain:'sensor'}}}))
    ];
    this.form.computeLabel=s=>({card_id:t('Ідентифікатор картки','Unique card ID'),entity:t('Датчик графіка','Local outage sensor'),layout:t('Вигляд','Layout'),region:t('Область','Region'),operator:t('Оператор','Provider'),group:t('Черга','Group'),grid_entity:t('Датчик мережі','Physical grid sensor'),Hz:t('Частота','Frequency'),Power:t('Потужність','Grid power')}[s.name]||s.name);
    this.form.hass=this._hass;
    const signature=JSON.stringify([schema,this.config,uk]);if(signature===this.signature)return;this.signature=signature;
    this.form.schema=schema;this.form.data={layout:'expanded',region,...this.config,...this.config.measurements};
  }
}
if(!customElements.get('ukraine-grid-card-editor'))customElements.define('ukraine-grid-card-editor',UkraineGridCardEditor);
