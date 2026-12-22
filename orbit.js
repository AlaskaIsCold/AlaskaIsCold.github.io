'use strict';
// Agol et al. (2021), PSJ 2:1, Table 2 for P, t0, e cos omega, e sin omega.
// NASA Exoplanet Archive, Agol et al. (2021) column for a, i, R, M.
// t0: BJD_TDB - 2450000. a: AU. P: days. i: degrees. R/M: Earth units.
// One common ascending node is assumed. This is a two-body visualization, not an N-body ephemeris.
(function (root) {
  const TAU = Math.PI * 2, DEG = Math.PI/180;
  const DATA = [
    ['b', 0.01154, 1.510826, 7257.55044, -0.00215,  0.00217, 89.728, 1.116, 1.374],
    ['c', 0.01580, 2.421937, 7258.58728,  0.00055,  0.00001, 89.778, 1.097, 1.308],
    ['d', 0.02227, 4.049219, 7257.06768, -0.00496,  0.00267, 89.896, 0.788, 0.388],
    ['e', 0.02925, 6.101013, 7257.82771,  0.00433, -0.00461, 89.793, 0.920, 0.692],
    ['f', 0.03849, 9.207540, 7257.07426, -0.00840, -0.00051, 89.740, 1.045, 1.039],
    ['g', 0.04683,12.352446, 7257.71462,  0.00380,  0.00128, 89.742, 1.129, 1.321],
    ['h', 0.06189,18.772866, 7249.60676, -0.00365, -0.00002, 89.805, 0.755, 0.326],
  ];
  const mod = (v,m) => ((v%m)+m)%m;
  function trueToMean(f,e) {
    const E=2*Math.atan2(Math.sqrt(1-e)*Math.sin(f/2),Math.sqrt(1+e)*Math.cos(f/2));
    return mod(E-e*Math.sin(E), TAU);
  }
  const planets = DATA.map(([id,a,period,t0,ec,es,inclination,radius,mass])=>{
    const e=Math.hypot(ec,es), omega=Math.atan2(es,ec);
    // Near edge-on inferior conjunction is at true longitude pi/2.
    const meanAtTransit=trueToMean(Math.PI/2-omega,e);
    return Object.freeze({id,a,period,t0:t0+2450000,ec,es,e,omega,inclination,radius,mass,meanAtTransit});
  });
  function eccentricAnomaly(M,e){
    M=mod(M,TAU); let E=M;
    for(let j=0;j<8;j++){const step=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));E-=step;if(Math.abs(step)<1e-13)break;}
    return E;
  }
  function point(p,E){
    const x=p.a*(Math.cos(E)-p.e), y=p.a*Math.sqrt(1-p.e*p.e)*Math.sin(E);
    const c=Math.cos(p.omega),s=Math.sin(p.omega);
    const x1=x*c-y*s,y1=x*s+y*c;
    // Rotate by observed inclination relative to a common reference plane (90 deg).
    const i=(p.inclination-90)*DEG;
    return [x1,y1*Math.cos(i),y1*Math.sin(i)];
  }
  function position(p,jd){
    const M=p.meanAtTransit+TAU*mod((jd-p.t0)/p.period,1);
    return point(p,eccentricAnomaly(M,p.e));
  }
  function path(p,resolution=240){
    return Array.from({length:resolution+1},(_,k)=>point(p,TAU*k/resolution));
  }
  function julianDate(ms=Date.now()){return ms/86400000+2440587.5;}
  const model={planets,position,path,julianDate,eccentricAnomaly,point,trueToMean,TAU};
  if(typeof module!=='undefined'&&module.exports) module.exports=model;
  else root.ApsidalOrbit=model;
})(typeof window!=='undefined'?window:globalThis);
