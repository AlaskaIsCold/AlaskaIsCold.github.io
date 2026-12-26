const assert=require('node:assert/strict');
const m=require('./orbit.js');
const norm=(v)=>Math.hypot(...v);
assert.equal(m.planets.length,7);
for (let i=0;i<m.planets.length;i++){
  const p=m.planets[i];
  assert(p.e<.02&&p.e>=0);
  if(i)assert(p.a>m.planets[i-1].a&&p.period>m.planets[i-1].period);
  const peri=m.point(p,0),apo=m.point(p,Math.PI);
  assert(Math.abs(norm(peri)-p.a*(1-p.e))<1e-12);
  assert(Math.abs(norm(apo)-p.a*(1+p.e))<1e-12);
  const pos1=m.position(p,p.t0),pos2=m.position(p,p.t0+p.period);
  assert(norm(pos1.map((x,j)=>x-pos2[j]))<1e-9);
  assert(Math.abs(pos1[0])<1e-10&&pos1[1]>0);
  for(let j=0;j<100;j++){
    const M=j*m.TAU/100,E=m.eccentricAnomaly(M,p.e);
    assert(Math.abs(E-p.e*Math.sin(E)-M)<1e-10);
  }
  console.log('PASS TRAPPIST-1 '+p.id);
}
assert.equal(m.julianDate(0),2440587.5);
console.log('PASS Julian date convention');
