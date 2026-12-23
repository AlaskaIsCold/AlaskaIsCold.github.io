'use strict';
(function(){
  const model=window.ApsidalOrbit;
  if(!model) return;
  const $=id=>document.getElementById(id);
  const copy={
    en:{tagline:'Exploration · Observation · Discovery',back:'Return to the system',placeholder:'This section is in development.',science:'About the orbital model',scienceText:'The orbits use the Agol et al. (2021) TRAPPIST-1 solution, with published semimajor axes, periods, eccentricity components, reference transit times, inclinations and radii. The display uses independent Keplerian ellipses with assumed common ascending nodes. Initial phases are approximate estimates for the current date; mutual gravitational perturbations, light-time and exact BJDₜᴅʙ corrections are not included. The star and planets are enlarged for visibility. The model is not intended as a precision ephemeris.',play:'Play',pause:'Pause',slower:'Slow down',faster:'Speed up',paused:'Paused',sections:[
      ['About','Background, education, interests and goals.'],
      ['Astronomy','Observational astronomy, spectroscopy and astrophotography.'],
      ['Mission Design','Spacecraft concepts, trajectories and propulsion.'],
      ['Radio & Electronics','Amateur radio, electronics and communications.'],
      ['Atmospheric Exploration','Weather monitoring, high-altitude balloons, aerial imaging and instruments.'],
      ['Photography','Photographic work and exploration.'],
      ['Project Archive','Software, experiments and project documentation.']]},
    de:{tagline:'Erkundung · Beobachtung · Entdeckung',back:'Zurück zum Planetensystem',placeholder:'Dieser Bereich befindet sich im Aufbau.',science:'Über das Bahnmodell',scienceText:'Die Bahnen basieren auf der TRAPPIST-1-Lösung von Agol et al. (2021) mit veröffentlichten großen Halbachsen, Umlaufzeiten, Exzentrizitätskomponenten, Referenztransitzeiten, Bahnneigungen und Radien. Dargestellt werden unabhängige Keplerellipsen mit einem angenommenen gemeinsamen aufsteigenden Knoten. Die Anfangspositionen sind Näherungen für das aktuelle Datum; gegenseitige Gravitationsstörungen, Lichtlaufzeit und exakte BJDₜᴅʙ-Korrekturen fehlen. Stern und Planeten sind zur besseren Sichtbarkeit vergrößert. Das Modell ist keine Präzisionsephemeride.',play:'Abspielen',pause:'Pause',slower:'Langsamer',faster:'Schneller',paused:'Pausiert',sections:[
      ['Über mich','Hintergrund, Ausbildung, Interessen und Ziele.'],
      ['Astronomie','Beobachtende Astronomie, Spektroskopie und Astrofotografie.'],
      ['Missionsentwurf','Raumfahrzeugkonzepte, Flugbahnen und Antriebe.'],
      ['Funk & Elektronik','Amateurfunk, Elektronik und Kommunikation.'],
      ['Atmosphärenforschung','Wetterbeobachtung, Höhenballons, Luftaufnahmen und Instrumente.'],
      ['Fotografie','Fotografische Arbeiten und Erkundungen.'],
      ['Projektarchiv','Software, Experimente und Projektdokumentation.']]},
    ja:{tagline:'探究 · 観測 · 発見',back:'惑星系に戻る',placeholder:'このセクションは準備中です。',science:'軌道モデルについて',scienceText:'軌道には Agol ほか（2021）の TRAPPIST-1 の解析結果を用い、公開された軌道長半径、公転周期、離心率成分、基準トランジット時刻、軌道傾斜角、半径を採用しています。各惑星を独立したケプラー楕円軌道として扱い、昇交点は共通と仮定しています。初期位置は現在の日付に対する近似値で、惑星間の重力摂動、光の伝播時間、および厳密な BJDₜᴅʙ 補正は考慮していません。恒星と惑星は視認性のため拡大しています。精密な天体暦ではありません。',play:'再生',pause:'一時停止',slower:'減速',faster:'加速',paused:'停止中',sections:[
      ['自己紹介','経歴、学習、関心分野と目標。'],
      ['天文学','観測天文学、分光学、天体写真。'],
      ['ミッション設計','宇宙機の構想、軌道、推進方式。'],
      ['無線・電子工作','アマチュア無線、電子工作、通信。'],
      ['大気探査','気象観測、高高度気球、空撮、観測機器。'],
      ['写真','写真作品と探究の記録。'],
      ['プロジェクトアーカイブ','ソフトウェア、実験、プロジェクト資料。']]}
  };
  const slugs=['about','astronomy','mission-design','radio-electronics','atmospheric-exploration','photography','archive'];
  let lang='en';
  try { const stored=localStorage.getItem('apsidal-language'); if(copy[stored])lang=stored; }catch(_){}
  const system=$('system'), canvas=$('orbit-canvas'), ctx=canvas.getContext('2d'), nav=$('planets');
  const paths=model.planets.map(p=>model.path(p));
  const links=model.planets.map((p,i)=>{
    const a=document.createElement('a');a.className='planet';a.href='#'+slugs[i];a.dataset.index=i;
    const label=document.createElement('span');label.className='planet-label';a.append(label);nav.append(a);
    return a;
  });
  let yaw=-0.2, tilt=.55, zoom=1, speedLevel=0;
  let paused=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let simJD=model.julianDate(), last=performance.now(), hovered=-1, focused=-1, route=-1;
  let points=[], frameID=0, noticeTimer, width=0,height=0, dpr=1, dirty=true, lastFocus=-1;
  let pointers=new Map(), gesture=false, startPoint=null, priorPinch=0, previousMid=null;
  const setDirty=()=>{dirty=true;};
  function updateLanguage(){
    document.documentElement.lang=lang;
    const t=copy[lang];
    $('tagline').textContent=t.tagline;
    links.forEach((a,i)=>{a.querySelector('.planet-label').textContent=t.sections[i][0];a.setAttribute('aria-label','TRAPPIST-1 '+model.planets[i].id+' — '+t.sections[i][0]);});
    document.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
    $('slower').setAttribute('aria-label',t.slower);$('slower').title=t.slower;
    $('faster').setAttribute('aria-label',t.faster);$('faster').title=t.faster;
    updatePlayback();
    if(route>=0) updateSection(route);
    setDirty();
  }
  function updatePlayback(){
    const t=copy[lang], b=$('pause');
    b.querySelector('span').textContent=paused?'▷':'Ⅱ';b.title=paused?t.play:t.pause;b.setAttribute('aria-label',b.title);
    $('slower').disabled=speedLevel<=-4;$('faster').disabled=speedLevel>=6;
  }
  function notice(){
    clearTimeout(noticeTimer);const n=$('speed-notice');
    n.textContent=paused?copy[lang].paused:(2**speedLevel)+'×';n.classList.add('show');
    noticeTimer=setTimeout(()=>n.classList.remove('show'),1300);
  }
  $('slower').addEventListener('click',()=>{speedLevel=Math.max(-4,speedLevel-1);updatePlayback();notice();});
  $('faster').addEventListener('click',()=>{speedLevel=Math.min(6,speedLevel+1);updatePlayback();notice();});
  $('pause').addEventListener('click',()=>{paused=!paused;updatePlayback();notice();setDirty();});
  function updateSection(i){
    const t=copy[lang];
    $('planet-id').textContent='TRAPPIST-1 '+model.planets[i].id;
    $('section-title').textContent=t.sections[i][0];
    $('section-summary').textContent=t.sections[i][1];
    $('section-placeholder').textContent=t.placeholder;
    if(window.renderApsidalGallery){$('placeholder-box').hidden=[0,1,4,5].includes(i);window.renderApsidalGallery(i,lang);}
    $('return-link').textContent='← '+t.back;
    $('science').hidden=i!==1;
    $('science-heading').textContent=t.science;$('science-description').textContent=t.scienceText;
    const sectionNav=$('section-nav');sectionNav.replaceChildren();
    t.sections.forEach(([title],j)=>{
      const a=document.createElement('a');a.href='#'+slugs[j];a.textContent=title;
      if(j===i)a.setAttribute('aria-current','page');sectionNav.append(a);
    });
    document.title=t.sections[i][0]+' | Apsidal';
  }
  document.querySelectorAll('[data-lang]').forEach(b=>b.addEventListener('click',()=>{
    lang=b.dataset.lang;try{localStorage.setItem('apsidal-language',lang);}catch(_){}
    updateLanguage();
  }));
  function navigate(){
    const previous=route;
    route=slugs.indexOf(location.hash.slice(1));
    $('home').hidden=route>=0;$('section').hidden=route<0;
    hovered=-1;focused=-1;
    if(route>=0){
      lastFocus=route;updateSection(route);window.scrollTo(0,0);
      $('section-title').focus({preventScroll:true});
    }else{
      document.title='Apsidal';setDirty();last=performance.now();window.scrollTo(0,0);
      if(previous>=0&&lastFocus>=0) {
        requestAnimationFrame(()=>{ if(route<0){ links[lastFocus].focus({preventScroll:true}); if(!links[lastFocus].matches(':focus-visible')) links[lastFocus].blur(); }});
      }
    }
  }
  window.addEventListener('hashchange',navigate);
  function project(v,scale){
    const c=Math.cos(yaw),s=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
    const x=v[0]*c-v[1]*s, y=v[0]*s+v[1]*c;
    return {x:width/2+x*scale,y:height/2+(y*ct-v[2]*st)*scale,z:y*st+v[2]*ct};
  }
  function resize(){
    const r=canvas.getBoundingClientRect();
    const nextDpr=Math.min(2,window.devicePixelRatio||1);
    if(r.width!==width||r.height!==height||nextDpr!==dpr){
      width=r.width;height=r.height;dpr=nextDpr;
      canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));setDirty();
    }
  }
  function setActive(i){if(hovered!==i){hovered=i;setDirty();}}
  function draw(){
    if(!ctx||!width||!height)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const scale=Math.min(width,height)*.455*zoom/.06189;
    // Thin copper paths, no labels/starfield. Orthographic camera projects the 3D points.
    ctx.lineWidth=.75;ctx.strokeStyle='#795237';
    paths.forEach(path=>{ctx.beginPath();path.forEach((v,i)=>{const p=project(v,scale);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});ctx.closePath();ctx.stroke();});
    const active=focused>=0?focused:hovered;
    points=model.planets.map(p=>project(model.position(p,simJD),scale));
    const w=width/2,h=height/2,starR=4.8,glow=25;
    const g=ctx.createRadialGradient(w,h,0,w,h,glow);
    g.addColorStop(0,'#efbb90');g.addColorStop(.21,'#bf7947');g.addColorStop(1,'rgba(8,8,8,0)');
    ctx.fillStyle=g;ctx.fillRect(w-glow,h-glow,glow*2,glow*2);
    ctx.fillStyle='#edbd94';ctx.beginPath();ctx.arc(w,h,starR,0,model.TAU);ctx.fill();
    // Relative planet radii preserved, magnified to be discoverable and clickable.
    points.map((p,i)=>({p,i})).sort((a,b)=>a.p.z-b.p.z).forEach(({p,i})=>{
      const r=3.1*model.planets[i].radius;
      ctx.fillStyle=active===i?'#f1c6a3':'#c48e64';
      if(active===i){ctx.strokeStyle='#c48e6477';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(p.x,p.y,r+4,0,model.TAU);ctx.stroke();}
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,model.TAU);ctx.fill();
    });
    links.forEach((a,i)=>{
      const p=points[i],label=a.firstElementChild;
      a.style.left=p.x+'px';a.style.top=p.y+'px';
      a.classList.toggle('active',i===active);
      a.classList.toggle('label-left',p.x>width*.57);
      a.style.zIndex=i===active?'20':String(i+1);
      // Hide offscreen hit targets when zoomed in.
      a.style.visibility=p.x<0||p.x>width||p.y<0||p.y>height?'hidden':'visible';
    });
    dirty=false;
  }
  function hit(clientX,clientY){
    const r=system.getBoundingClientRect();let best=-1,dist=16;
    points.forEach((p,i)=>{const d=Math.hypot(clientX-r.left-p.x,clientY-r.top-p.y);if(d<dist){dist=d;best=i;}});
    return best;
  }
  function moveCamera(dx,dy){
    yaw+=dx*.008;tilt=Math.max(-1.53,Math.min(1.53,tilt+dy*.008));setDirty();
  }
  function pinchValue(){const [a,b]=[...pointers.values()];return {distance:Math.hypot(a.x-b.x,a.y-b.y),mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};}
  function clampZoom(z){zoom=Math.max(.65,Math.min(2.5,z));setDirty();}
  system.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    // Keep mouse focus from the moving link out of the animation; keyboard remains enabled.
    e.preventDefault();
    if(document.activeElement?.classList.contains('planet'))document.activeElement.blur();
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    system.setPointerCapture(e.pointerId);
    if(pointers.size===1){startPoint={x:e.clientX,y:e.clientY,hit:hit(e.clientX,e.clientY)};gesture=false;}
    if(pointers.size>=2){gesture=true;setActive(-1);const p=pinchValue();priorPinch=p.distance;previousMid=p.mid;}
  });
  system.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId)){
      if(e.pointerType==='mouse'&&pointers.size===0){setActive(hit(e.clientX,e.clientY));starLabel(e);}
      return;
    }
    const old=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>=2){
      const p=pinchValue();
      if(priorPinch>0)clampZoom(zoom*p.distance/priorPinch);
      if(previousMid)moveCamera(p.mid.x-previousMid.x,p.mid.y-previousMid.y);
      priorPinch=p.distance;previousMid=p.mid;gesture=true;
    }else{
      if(startPoint&&Math.hypot(e.clientX-startPoint.x,e.clientY-startPoint.y)>5)gesture=true;
      if(gesture)moveCamera(e.clientX-old.x,e.clientY-old.y);
    }
    if(gesture){setActive(-1);system.classList.add('dragging');}
  });
  function starLabel(e){const r=system.getBoundingClientRect();const label=document.getElementById("star-label");if(label)label.hidden=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)>14;}
  function release(e){
    if(!pointers.has(e.pointerId))return;
    const valid=e.type==='pointerup'&&!gesture&&pointers.size===1&&startPoint&&startPoint.hit>=0&&Math.hypot(e.clientX-startPoint.x,e.clientY-startPoint.y)<7;
    if(valid)location.hash=slugs[startPoint.hit];
    else if(e.type==='pointerup'&&!gesture&&e.pointerType!=='mouse')starLabel(e);
    pointers.delete(e.pointerId);
    if(pointers.size===0){system.classList.remove('dragging');gesture=false;startPoint=null;priorPinch=0;previousMid=null;setActive(-1);}
    else if(pointers.size>=2){const p=pinchValue();priorPinch=p.distance;previousMid=p.mid;}
  }
  system.addEventListener('pointerup',release);system.addEventListener('pointercancel',release);system.addEventListener('lostpointercapture',release);
  system.addEventListener('pointerleave',()=>{if(!pointers.size){setActive(-1);const s=document.getElementById('star-label');if(s)s.hidden=true;}});
  system.addEventListener('wheel',e=>{e.preventDefault();clampZoom(zoom*Math.exp(-e.deltaY*.001));setActive(-1);},{passive:false});
  // Mouse/touch handled by nearest-point hit testing; keyboard activation uses the native link.
  links.forEach((a,i)=>{
    a.addEventListener('click',e=>{if(e.detail!==0)e.preventDefault();});
    a.addEventListener('focus',()=>{focused=i;setDirty();});
    a.addEventListener('blur',()=>{if(focused===i)focused=-1;setDirty();});
  });
  // Home-only keyboard camera controls; not visible or required for pointer users.
  document.addEventListener('keydown',e=>{
    if(route>=0||e.altKey||e.ctrlKey||e.metaKey)return;
    const action={ArrowLeft:()=>moveCamera(-20,0),ArrowRight:()=>moveCamera(20,0),ArrowUp:()=>moveCamera(0,-20),ArrowDown:()=>moveCamera(0,20),'+':()=>clampZoom(zoom*1.1),'-':()=>clampZoom(zoom/1.1),'0':()=>{yaw=-.2;tilt=.55;zoom=1;setDirty();}}[e.key];
    if(action){e.preventDefault();action();}
  });
  function frame(now){
    const dt=Math.max(0,Math.min(.075,(now-last)/1000));last=now;
    if(route<0){
      resize();
      if(!paused&&hovered<0&&focused<0&&pointers.size===0){simJD+=dt*.35*2**speedLevel;dirty=true;}
      if(dirty)draw();
    }
    frameID=requestAnimationFrame(frame);
  }
  updateLanguage();navigate();frameID=requestAnimationFrame(frame);
})();
