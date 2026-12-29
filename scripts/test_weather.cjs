const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),weather=path.join(root,'weather');
class Node{
  constructor(){this.children=[];this.attrs={};this.hidden=false;this.textContent='';}
  append(...x){this.children.push(...x)}
  replaceChildren(...x){this.children=x}
  setAttribute(k,v){this.attrs[k]=v}
  hasAttribute(k){return k in this.attrs}
  removeAttribute(k){delete this.attrs[k]}
}
const ids={}; for(const m of fs.readFileSync(path.join(weather,'index.html'),'utf8').matchAll(/id="([^"]+)"/g))ids[m[1]]=new Node();
const stamp=(mins=0)=>new Date(Date.now()-mins*60000).toISOString();
const f=(data,mins=0)=>({data,ok_at:stamp(mins),error:null});
let snapshot={feeds:{},serverTime:null};
const context={document:{getElementById:id=>ids[id],createElement:()=>new Node(),createElementNS:()=>new Node()},fetch:async url=>({ok:true,json:async()=>url.endsWith('state.json')?snapshot:JSON.parse(fs.readFileSync(path.join(weather,url)))}),console,Date,Intl,Math,Number,JSON,Set,AbortSignal,setInterval(){},addEventListener(){}};
const txt=n=>[n.textContent,...n.children.map(txt)].join(' ');
(async()=>{
vm.runInNewContext(fs.readFileSync(path.join(weather,'app.js'),'utf8').replace(/start\(\);\s*$/,'globalThis.ready=start();'),context);
await context.ready;
assert.match(ids['snapshot-status'].textContent,/Awaiting/);
assert.match(ids['road-status'].textContent,/unavailable/);
snapshot={serverTime:stamp(),feeds:{
weather:f({stations:{ISWC1:{temperature:{value:65,time:stamp(45),source:'fixture'}}},failed:['CMP03']}),
forecast:f({issued:stamp(),periods:[{name:'Tonight',temperature:55,endTime:stamp(-240),detailedForecast:'Fixture forecast'}]}),
area:f({issued:stamp(),periods:[{name:'Tonight',detailedForecast:'Fixture area'}]}),
roads:f({segments:[{kind:'closed',name:'Fixture road',geometry:{type:'LineString',coordinates:[[-117.1,36.6],[-117.2,36.7]]}}]}),
alerts:f({items:[],failed:1,checked:14}),
radar:f({modified:stamp(),revision:'fixture'}),satellite:f({modified:stamp(),revision:'fixture'})
}};
await ids.refresh.onclick();
assert.equal(ids['road-layer'].children.length,1);
assert.match(txt(ids.local),/stale/);
ids['stations-tab'].onclick();assert.equal(ids['station-table'].children[0].children.length,14);
ids['warnings-tab'].onclick();assert.match(txt(ids.warnings),/incomplete/);
ids['satellite-tab'].onclick();assert.match(ids['radar-image'].src,/satellite\.gif/);
snapshot.feeds.roads.ok_at=stamp(31);await ids.refresh.onclick();assert.equal(ids['road-layer'].children.length,0);
ids.rotate.onclick();assert.equal(ids.rotate.attrs['aria-pressed'],'true');
console.log('PASS weather UI: empty, stale, station roster, degraded alerts, roads, satellite, rotation');
})().catch(e=>{console.error(e);process.exitCode=1});
