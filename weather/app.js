'use strict';
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const modes=[['temperature','Temperature','°F'],['humidity','Humidity','%'],['wind','Wind',' mph'],['gust','Gust',' mph']];
const pages=['forecast','area','warnings','stations'];
const townIDs=new Set(['ISWC1','DEVC1','BWBC1','PDVC1','CMP03','DVJC1','ABHC1','CQ245','SHHC1','SJTNV','CQ130','E8927']);
let pageIndex=0, alertSlide=0, forecastSlide=0, areaSlide=0, paused=true, state={}, stations=[], project=[], disconnected=false;
let imagery='radar', nextPage=0;
let lastRoad='', radarRevision='', severeKey='', priorityUntil=0;
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text != null) n.textContent=text;
  if(cls) n.className=cls;
  return n;
}
function svg(tag,attrs,text){
  const n=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
  if(text!=null) n.textContent=text;
  return n;
}
function clock(t){
  return new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(t));
}
function dateline(t){
  return new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',
    hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(t));
}
function fresh(t,limit=30){
  const age=Date.now()-Date.parse(t);
  return Number.isFinite(age)&&age>=-300000&&age<=limit*60000;
}
function feed(name){return state.feeds?.[name]||{};}
function current(row){return row && (state.demo || fresh(row.time));}
function reading(row,unit){
  return row&&Number.isFinite(row.value)?Math.round(row.value)+unit:'—';
}
function feedStatus(f,label,max){
  if(!f.ok_at)return f.error?label+' unavailable':'Awaiting '+label;
  if(disconnected||f.error||!fresh(f.ok_at,max))return label+' delayed · last '+dateline(f.ok_at);
  return label+' checked '+dateline(f.ok_at);
}
function xy([lon,lat]){
  return [0,1].map(i=>(project[0][i]+(lon+117)*project[1][i]+((Math.asinh(Math.tan(lat*Math.PI/180))-Math.asinh(Math.tan(36*Math.PI/180)))*180/Math.PI)*project[2][i]).toFixed(1));
}
function renderTowns(){
  const towns=[];
  for(const s of stations.filter(s=>townIDs.has(s.id))){
    const lodge=s.id==='ISWC1', left=['CQ245','PDVC1','DVJC1','SHHC1'].includes(s.id);
    const mark=svg('circle',{cx:s.x,cy:s.y,r:lodge?5:3.2,fill:'#172f32',stroke:'#fff1cc','stroke-width':1.1});
    const dx=left?-7:7;
    const label=svg('text',{x:s.x+dx,y:s.y+(s.id==='DEVC1'?-10:-7),'text-anchor':left?'end':'start',
                           class:'map-town'+(lodge?' lodge':'')},s.name);
    towns.push(mark,label);
  }
  $('town-layer').replaceChildren(...towns);
}
function renderRoads(){
  const road=feed('roads');
  const visible=!!road.data && !road.error && !disconnected && (state.demo||fresh(road.ok_at,30));
  const sig=String(visible)+'/'+road.ok_at;
  if(lastRoad!==sig){
    lastRoad=sig;
    const nodes=[];
    if(visible&&project.length){
      const segments=[...road.data.segments].sort((a,b)=>Number(a.kind==='closed')-Number(b.kind==='closed'));
      for(const seg of segments){
        const g=seg.geometry, lines=g.type==='LineString'?[g.coordinates]:g.coordinates;
        const d=lines.filter(l=>l.length>1).map(l=>l.map((p,i)=>(i?'L':'M')+xy(p).join(',')).join(' ')).join(' ');
        if(!d)continue;
        const path=svg('path',{d,fill:'none',stroke:seg.kind==='closed'?'#a50021':seg.kind==='open'?'#17652e':'#975100',
          'stroke-width':seg.kind==='closed'?6.5:5.2,'stroke-linecap':'round','stroke-linejoin':'round'});
        if(seg.kind==='restricted')path.setAttribute('stroke-dasharray','6 4');
        path.append(svg('title',{},(seg.name||'Unnamed road')+' · '+seg.kind));
        nodes.push(path);
      }
    }
    $('road-layer').replaceChildren(...nodes);
  }
  $('road-status').textContent=visible?feedStatus(road,'NPS layer',30)
    +(road.data.edited?' · edited '+dateline(road.data.edited):'')
    :road.ok_at?'Road status not current. Closure lines hidden.':'Road status unavailable until first check.';
  if(visible){
    const closed=road.data.segments.filter(s=>s.kind==='closed');
    const names=[...new Set(closed.map(s=>s.name).filter(Boolean))].sort();
    $('road-list').textContent=closed.length?(closed.length+(closed.length===1?' closed segment: ':' closed segments, including ')+
      (names.slice(0,3).join(', ')||'unnamed roads')+'.'):'No closures in this layer. Check other road agencies.';
  }else $('road-list').textContent='Check official road conditions before travel.';
}
function resetRadar(msg){
  const img=$('radar-image');
  radarRevision='';img.hidden=true;
  if(img.hasAttribute('src'))img.removeAttribute('src');
  $('radar-empty').hidden=false;
  $('radar-empty').textContent=msg;
}
function renderRadar(){
  const radar=feed(imagery), d=radar.data, img=$('radar-image'), empty=$('radar-empty');
  $('imagery-link').href=imagery==='radar'?'https://radar.weather.gov/ridge/standard/PACSOUTHWEST_loop.gif':'https://www.star.nesdis.noaa.gov/GOES/sector.php?sat=G18&sector=psw';
  $('imagery-link').textContent=imagery==='radar'?'Official NWS radar ↗':'Official NOAA satellite ↗';
  $('imagery-title').textContent=imagery==='radar'?'Pacific Southwest radar':'GOES-West GeoColor';
  const valid=d;
  for(const mode of ['radar','satellite']) $(mode+'-tab').setAttribute('aria-pressed',String(mode===imagery));
  img.alt=imagery==='radar'?'NOAA Pacific Southwest animated radar mosaic':'NOAA GOES-West Pacific Southwest GeoColor satellite animation';
  if(!valid){
    resetRadar(radar.ok_at?'Imagery delayed or unavailable.':'Waiting for the NOAA '+imagery+' loop…');
    $('radar-status').textContent=d?.modified?'Last image published '+dateline(d.modified):feedStatus(radar,'NOAA '+imagery,30);
    return;
  }
  $('radar-status').textContent=(state.demo?'Archived demo · ':radar.error||disconnected||!fresh(d.modified,30)||!fresh(radar.ok_at,30)?'STALE · ':'')+'Image published '+dateline(d.modified);
  if(radarRevision===imagery+d.revision)return;
  radarRevision=imagery+d.revision;img.hidden=true;empty.hidden=false;empty.textContent='Loading NOAA imagery…';
  img.onload=()=>{img.hidden=false;empty.hidden=true;};
  img.onerror=()=>{
    resetRadar('NOAA image could not load. Retrying on the next refresh.');
  };
  img.src='data/'+imagery+'.gif?v='+encodeURIComponent(d.revision);
}
function renderLocal(){
  const wx=feed('weather'), data=wx.data?.stations||{};
  $('local').replaceChildren(...modes.map(([k,label,unit])=>{
    const n=el('div',null,'reading'), row=data.ISWC1?.[k];
    n.append(el('span',label),el('strong',reading(row,unit)),
      el('small',row?(current(row)?clock(row.time)+' · '+row.source:'Last '+dateline(row.time)+' · stale'):'No usable report'));
    return n;
  }));
  $('wx-status').textContent=feedStatus(wx,'Observations',30)+(wx.data?.failed?.length?' · '+wx.data.failed.length+' source queries failed':'')+' · last valid readings retained';
}
function renderStations(){
 const wx=feed('weather'), data=wx.data?.stations||{};
 const table=el('table',null,'station-table'), head=el('tr');
 for(const h of ['Station','°F','RH','Wind','Gust'])head.append(el('th',h));table.append(head);
 for(const station of stations){
   const tr=el('tr');tr.append(el('th',station.name));
   for(const [k,label,unit] of modes){
     const row=data[station.id]?.[k], td=el('td');td.append(el('strong',reading(row,'')));
     if(row){const age=(Date.now()-Date.parse(row.time))/60000; const t=el('small',(age>=1440?new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(row.time)):clock(row.time)),age>120?'old':age>=30?'aging':'recent');t.title=dateline(row.time)+' · '+row.source;td.append(t);}
     tr.append(td);
   }table.append(tr);
 }
 $('station-table').replaceChildren(table);
 $('station-status').textContent=feedStatus(wx,'Feed',30)+(wx.ok_at?' · last refresh '+dateline(wx.ok_at):'')+(wx.data?.failed?.length?' · '+wx.data.failed.length+' source queries failed':'')+' · times are observation times; amber ≥30 min, red >120 min. — unavailable.';
}
function renderForecast(){
  const nwf=feed('forecast');
  $('fc-status').textContent=feedStatus(nwf,'NWS local forecast',90)+(nwf.data?.issued?' · issued '+dateline(nwf.data.issued):'');
  const cards=(nwf.data?.periods||[]).filter(c=>!c.endTime||Date.parse(c.endTime)>Date.now());
  const fc=[];
  for(let i=0;i<(paused?cards.length:Math.min(2,cards.length));i++){
    const c=cards[paused?i:(forecastSlide+i)%cards.length], card=el('article',null,'card'), line=el('div',null,'card-line');
    line.append(el('h3',c.name),el('strong',c.temperature==null?'—':c.temperature+'°'+(c.temperatureUnit||'F')));
    card.append(line,el('small',[c.shortForecast,c.windSpeed].filter(Boolean).join(' · ')),el('p',c.detailedForecast));
    fc.push(card);
  }
  $('forecast').replaceChildren(...(fc.length?fc:[el('p','Forecast unavailable.', 'muted')]));
}
function renderArea(){
  const zone=feed('area'), d=zone.data, issued=d?.issued;
  const recent=state.demo||fresh(issued,24*60);
  const periods=recent?d?.periods||[]:[];
  const card=el('article',null,'card area-card');
  if(periods.length){
    const selected=paused?periods:[periods[areaSlide%periods.length]];
    for(const c of selected)card.append(el('h3',c.name),el('p',c.detailedForecast));
  }else{
    card.append(el('p',d&&!recent?'Park-wide forecast has expired. Check NWS for the latest.':'Park-wide forecast unavailable.'));
  }
  $('area-forecast').replaceChildren(card);
  $('area-status').textContent=feedStatus(zone,'NWS area forecast',90)+(issued?' · issued '+dateline(issued):'');
}
function renderWarnings(){
  const warning=feed('alerts'), park=feed('park'), a=warning.data;
  const warningOK=a&&!warning.error&&!disconnected&&!a.failed&&(state.demo||fresh(warning.ok_at,30));
  $('alert-status').textContent=warningOK?feedStatus(warning,'NWS alerts',30):
    (a?.failed?a.failed+'/'+a.checked+' locations unavailable':feedStatus(warning,'NWS alerts',30));
  const found=(a?.items||[]).filter(x=>!x.expires||Date.parse(x.expires)>Date.now());
  $('warnings-tab').textContent='Warnings'+(found.length?' ('+found.length+')':warningOK?'':' · ?');
  const severe=found.find(x=>x.severity==='Severe'||x.severity==='Extreme');
  const key=severe?JSON.stringify([severe.event,severe.expires,severe.areaDesc]):'';
  if(key&&key!==severeKey&&!warning.error&&!disconnected&&fresh(warning.ok_at,30)){
    if(!paused)pageIndex=2;alertSlide=found.indexOf(severe);priorityUntil=Date.now()+14000;
  }
  if(!key||!warning.error&&!disconnected&&fresh(warning.ok_at,30))severeKey=key;
  const notices=park.error||disconnected||!fresh(park.ok_at,45)?[]:park.data?.items||[];
  const combined=[...found,...notices.map(p=>({event:p.title,areaDesc:'NPS · '+(p.category||'Park notice'),instruction:p.description,park:true}))];
  const items=[];
  if(combined.length){
    for(const x of (paused?combined:[combined[alertSlide%combined.length]])){const high=['Severe','Extreme'].includes(x.severity);
    const card=el('article',null,'alert '+(high?'severe':''));
    const until=x.ends||x.expires;
    card.append(el('h3',x.event||x.headline||'Weather alert'),
      el('small',[!x.park&&!warningOK?'Incomplete or cached NWS coverage':'',x.areaDesc,until?'Until '+dateline(until):'',
        !paused&&combined.length>1?((alertSlide%combined.length)+1)+'/'+combined.length:''].filter(Boolean).join(' · '),'area'),
      el('p',x.instruction||x.headline||'See the issuing agency for details.'));
    items.push(card);
    }
  }else{
    items.push(el('p',warningOK?'No active NWS alerts at checked locations.':'NWS alert coverage incomplete or unavailable.'));
  }
  if(!warningOK&&combined.length&&!found.length)items.push(el('p','NWS alert coverage incomplete or unavailable.','muted'));
  if(!park.data?.configured)items.push(el('p','NPS park alert API not configured; consult the official park conditions page.','muted'));
  $('warnings').replaceChildren(...items);
}
function render(){
  $('demo').hidden=true;
  $('snapshot-status').textContent=state.serverTime?'Snapshot generated '+dateline(state.serverTime)+(fresh(state.serverTime,30)?'':' · STALE SNAPSHOT'):'Awaiting first scheduled update.';
  $('rotate').textContent='Auto-rotate: '+(paused?'off':'on');$('rotate').setAttribute('aria-pressed',String(!paused));
  $('connection').hidden=!disconnected;
  $('clock').textContent=clock(Date.now());
  renderRoads();renderRadar();renderLocal();renderStations();
  $('local-panel').hidden=pages[pageIndex]==='stations';renderForecast();renderArea();renderWarnings();
  for(const page of pages){
    const isActive=pages[pageIndex]===page;
    $(page+'-view').hidden=!isActive;
    $(page+'-tab').setAttribute('aria-pressed',String(isActive));
  }
}
async function update(){
  try{
    const res=await fetch('data/state.json',{cache:'no-store',...(typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(5000)}:{})});
    if(!res.ok)throw Error(res.status);
    state=await res.json();disconnected=false;
  }catch{disconnected=true;}
  render();
}
async function start(){
  try{
    [stations,project]=await Promise.all(['assets/stations.json','assets/projection.json'].map(u=>fetch(u).then(res=>res.json())));
    // Official map already includes place labels.
  }catch{
    $('connection').hidden=false;$('connection').textContent='Map assets unavailable. Reload the page.';
    return;
  }
  $('forecast-tab').onclick=()=>{pageIndex=0;paused=true;render();};
  $('area-tab').onclick=()=>{pageIndex=1;paused=true;render();};
  $('warnings-tab').onclick=()=>{pageIndex=2;paused=true;render();};
  $('stations-tab').onclick=()=>{pageIndex=3;paused=true;render();};
  $('rotate').onclick=()=>{paused=!paused;nextPage=Date.now()+14000;render();};
  $('refresh').onclick=update;
  for(const mode of ['radar','satellite']) $(mode+'-tab').onclick=()=>{paused=true;imagery=mode;render();};
  $('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});};
  addEventListener('keydown',e=>{
    if(e.key.toLowerCase()==='f')$('full').click();
    if(e.code==='Space'&&!e.target.matches('button,a')){e.preventDefault();$('rotate').click();}
  });
  await update();
  setInterval(()=>{if(paused)return; const severe=(feed('alerts').data?.items||[]).some(x=>/flash flood warning|severe thunderstorm warning/i.test(x.event||'')&&Date.parse(x.expires)>Date.now()); imagery=severe?'radar':imagery==='radar'&&feed('satellite').data?'satellite':'radar';renderRadar();},45000);
  nextPage=Date.now()+14000;
  setInterval(update,60000);
  setInterval(()=>{$('clock').textContent=clock(Date.now());},1000);
  setInterval(()=>{
    if(paused||Date.now()<priorityUntil||Date.now()<nextPage)return;
    if(pages[pageIndex]==='warnings')alertSlide++;
    if(pages[pageIndex]==='forecast')forecastSlide+=2;
    if(pages[pageIndex]==='area')areaSlide++;
    pageIndex=(pageIndex+1)%pages.length;
    nextPage=Date.now()+(pageIndex===3?45000:14000);
    render();
  },1000);
}
start();
