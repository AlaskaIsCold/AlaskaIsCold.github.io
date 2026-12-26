// Isolated application-logic test using a mocked DOM/canvas (not a rendered browser test).
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const model=require('./orbit.js');
class El {
  constructor(){
    this.children=[];this.listeners={};this.attrs={};this.dataset={};this.style={};this.hidden=false;this.disabled=false;this.textContent='';this.classes=new Set();
    this.classList={toggle:(k,v)=>v?this.classes.add(k):this.classes.delete(k),add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),contains:k=>this.classes.has(k)};
  }
  get firstElementChild(){return this.children[0];}
  set className(str){this.classes=new Set(str.split(/\s+/));}
  append(a){this.children.push(a);}
  replaceChildren(){this.children=[];}
  querySelector(){return this.children[0];}
  addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
  emit(name,e={}){for(const cb of this.listeners[name]||[])cb({type:name,preventDefault(){},...e});}
  setAttribute(name,value){this.attrs[name]=value;}
  getBoundingClientRect(){return {left:0,top:0,width:600,height:500};}
  setPointerCapture(){}
  focus(){this.emit('focus');}
  blur(){this.emit('blur');}
  matches(){return false;}
}
const ids=['home','section','system','orbit-canvas','planets','tagline','slower','faster','pause','speed-notice','planet-id','section-title','section-summary','section-placeholder','return-link','science','science-heading','science-description','section-nav'];
const els=Object.fromEntries(ids.map(id=>[id,new El()]));
els.pause.append(new El());
const ctx=new Proxy({createRadialGradient(){return {addColorStop(){}}}},{get(o,k){return o[k]??(()=>{})}});
els['orbit-canvas'].getContext=()=>ctx;
const langs=['en','de','ja'].map(lang=>{const b=new El();b.dataset.lang=lang;return b;});
const doc=new El();doc.getElementById=id=>els[id];doc.createElement=()=>new El();doc.querySelectorAll=()=>langs;doc.documentElement={};doc.activeElement=null;
const win=new El();win.ApsidalOrbit=model;win.matchMedia=()=>({matches:false});win.scrollTo=()=>{};win.devicePixelRatio=1;
let hash='';const location={get hash(){return hash},set hash(x){hash=x.startsWith('#')?x:'#'+x;win.emit('hashchange');}};
let frames=[], now=0;
const sandbox={window:win,document:doc,location,performance:{now:()=>now},requestAnimationFrame(cb){frames.push(cb);return frames.length;},localStorage:{getItem:()=>null,setItem(){}},setTimeout:()=>1,clearTimeout(){},console};
vm.runInNewContext(fs.readFileSync(__dirname+'/app.js','utf8'),sandbox);
function tick(ms){now+=ms;const pending=frames;frames=[];for(const f of pending)f(now);}
function xy(i){const a=els.planets.children[i];return [parseFloat(a.style.left),parseFloat(a.style.top)];}
tick(100);
assert.equal(els.planets.children.length,7);
assert.equal(els.home.hidden,false);assert.equal(els.section.hidden,true);
const a=xy(6);tick(50);assert.notDeepEqual(a,xy(6));
els.pause.emit('click');assert.equal(els.pause.attrs['aria-label'],'Play');const b=xy(6);tick(100);assert.deepEqual(b,xy(6));
els.faster.emit('click');els.pause.emit('click');assert.equal(els['speed-notice'].textContent,'2×');tick(100);assert.notDeepEqual(b,xy(6));
els.pause.emit('click');tick(100);
const sys=els.system;
const pt=xy(6);
sys.emit('pointermove',{clientX:pt[0],clientY:pt[1],pointerId:1,pointerType:'mouse'});tick(10);assert(els.planets.children[6].classes.has('active'));
sys.emit('pointerdown',{clientX:pt[0],clientY:pt[1],pointerType:'mouse',button:0,pointerId:1});
sys.emit('pointerup',{clientX:pt[0],clientY:pt[1],pointerType:'mouse',button:0,pointerId:1});
assert.equal(location.hash,'#archive');assert.equal(els['section-title'].textContent,'Project Archive');assert.equal(els.home.hidden,true);
langs[1].emit('click');assert.equal(els['section-title'].textContent,'Projektarchiv');
langs[2].emit('click');assert.equal(els['section-title'].textContent,'プロジェクトアーカイブ');
langs[0].emit('click');location.hash='#astronomy';assert.equal(els.science.hidden,false);
location.hash='#';tick(10);tick(10);
assert.equal(els.home.hidden,false);
let p=xy(6);
sys.emit('pointerdown',{clientX:300,clientY:250,pointerType:'mouse',button:0,pointerId:1});
sys.emit('pointermove',{clientX:370,clientY:290,pointerType:'mouse',button:0,pointerId:1});
sys.emit('pointerup',{clientX:370,clientY:290,pointerType:'mouse',button:0,pointerId:1});tick(10);
assert.notDeepEqual(p,xy(6));assert.equal(location.hash,'#');
p=xy(6);sys.emit('wheel',{deltaY:-150});tick(10);assert.notDeepEqual(p,xy(6));
p=xy(6);
sys.emit('pointerdown',{clientX:270,clientY:250,pointerType:'touch',pointerId:10});
sys.emit('pointerdown',{clientX:330,clientY:250,pointerType:'touch',pointerId:11});
sys.emit('pointermove',{clientX:350,clientY:250,pointerType:'touch',pointerId:11});
sys.emit('pointerup',{clientX:350,clientY:250,pointerType:'touch',pointerId:11});
sys.emit('pointerup',{clientX:270,clientY:250,pointerType:'touch',pointerId:10});tick(10);
assert.notDeepEqual(p,xy(6));assert.equal(location.hash,'#');
console.log('PASS Mocked app logic: initialize, motion, playback, hover, selection, sections, languages, return, drag, zoom, pinch');
