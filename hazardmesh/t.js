const fs=require('fs');eval(fs.readFileSync('core.js','utf8')+';global.X={simulateRide,cluster,SIM_ORIGIN}');
const ev=[];
for(const [r,m] of [['a','handlebar'],['b','handlebar'],['c','pocket']]){
  X.simulateRide(r,m,e=>ev.push({...e,rider:r,ts:Date.now()}),8+Math.random()*2,r==='a'?[{d:800,k:'manhole'}]:[]);
}
console.log(ev.map(e=>[e.rider,Math.round((e.pos.lat-12.8723)*111320),e.type,e.sev].join(' ')).join('\n'));
console.log(X.cluster(ev,3).map(c=>[Math.round((c.lat-12.8723)*111320),c.type,c.riders,c.confirmed].join(' ')));
