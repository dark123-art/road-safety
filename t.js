// Hazard detection and clustering checks. Run: node t.js  (exit code 1 if any check fails)
const fs=require('fs');
// Seeded random numbers so every run gives the same result.
let seed=12345;Math.random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
eval(fs.readFileSync(__dirname+'/core.js','utf8')+';global.X={simulateRide,cluster,SIM_ORIGIN,SIM_HAZ,dist}');

let fails=0;
const check=(name,ok,detail)=>{console.log((ok?'PASS':'FAIL')+'  '+name+(detail?'  ('+detail+')':''));if(!ok)fails++};
const at=e=>(e.pos.lat-X.SIM_ORIGIN.lat)*111320;          // metres along the simulated road
const HAZ=X.SIM_HAZ.map(h=>h.d),TYPE={pothole:'pothole',speed_breaker:'speed_breaker',rough_patch:'rough_patch'};
const which=e=>X.SIM_HAZ.find(h=>at(e)>h.d-15&&at(e)<h.d+30);

// 1) Detection rate, type accuracy and false alarms per mount (100 rides each, hazards missed by design 10% of the time)
const RUNS=100;
for(const mount of ['handlebar','pocket']){
  const hit={},st={typeOk:0,n:0,fp:0};HAZ.forEach(d=>hit[d]=0);
  for(let i=0;i<RUNS;i++){const ev=[],seen=new Set();X.simulateRide('r',mount,e=>ev.push(e),9,[]);
    for(const e of ev){const h=which(e);if(!h){st.fp++;continue}st.n++;if(TYPE[h.k]===e.type)st.typeOk++;if(!seen.has(h.d)){seen.add(h.d);hit[h.d]++}}}
  const worst=Math.min(...HAZ.map(d=>hit[d]/RUNS));
  check(mount+': every planted hazard found in at least 80% of rides',worst>=0.8,'worst '+Math.round(worst*100)+'%');
  check(mount+': hazard type right at least 80% of the time',st.typeOk/st.n>=0.8,Math.round(100*st.typeOk/st.n)+'%');
  const fpr=st.fp/RUNS;
  if(mount==='handlebar')check('handlebar: under 0.5 false alarms per 1.1 km ride',fpr<0.5,fpr.toFixed(2)+' per ride');
  else console.log('INFO  pocket: '+fpr.toFixed(2)+' false alarms per 1.1 km ride on synthetic noise (not confirmed: see check below). Tune MOUNT_CFG.pocket on recorded rides with replay.js.');
}

// 2) Crowd confirmation: 3 riders (2 handlebar, 1 pocket), manhole only under rider a
let conf=0,manhole=0,falseConf=0;const SETS=40;
for(let i=0;i<SETS;i++){const ev=[];
  for(const [r,m] of [['a','handlebar'],['b','handlebar'],['c','pocket']])X.simulateRide(r,m,e=>ev.push({...e,rider:r,ts:Date.now(),acc:6}),8+Math.random()*2,r==='a'?[{d:800,k:'manhole'}]:[]);
  for(const c of X.cluster(ev,3).filter(c=>c.confirmed)){const d=(c.lat-X.SIM_ORIGIN.lat)*111320;
    if(Math.abs(d-800)<20)manhole++;else if(HAZ.some(h=>d>h-15&&d<h+30))conf++;else falseConf++}}
check('3 riders confirm on average at least 2.5 of the 4 hazards',conf/SETS>=2.5,(conf/SETS).toFixed(2)+' of 4');
check('manhole felt by only one rider is never confirmed',manhole===0,manhole+' times');
check('no confirmed hazard where none was planted',falseConf===0,falseConf+' times');

// 3) "Likely fixed" logic
const P={lat:12.9,lon:80.2},T=1.7e12;
const evs=['a','b','c'].map((r,i)=>({id:r,rider:r,ts:T+i,pos:P,acc:5,sev:8,spd:30,type:'pothole'}));
const pass=(r,ts)=>({rider:r,lat:P.lat,lon:P.lon,ts});
check('2 clean passes after the last report -> likely fixed',X.cluster(evs,3,[pass('x',T+10),pass('y',T+11)])[0].fixed===true);
check('1 clean pass is not enough',X.cluster(evs,3,[pass('x',T+10)])[0].fixed===false);
check('the same rider twice counts once',X.cluster(evs,3,[pass('x',T+10),pass('x',T+11)])[0].fixed===false);
check('passes before the last report do not count',X.cluster(evs,3,[pass('x',T-5),pass('y',T-4)])[0].fixed===false);
check('2 riders do not confirm when 3 are needed',X.cluster(evs.slice(0,2),3)[0].confirmed===false);

console.log(fails?fails+' check(s) failed':'All checks passed');
process.exit(fails?1:0);
