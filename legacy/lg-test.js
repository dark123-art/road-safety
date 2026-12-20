const fs=require('fs');let fails=0;const _log=console.log;console.log=(...a)=>{if(a.some(x=>typeof x==='string'&&/FAIL/.test(x)))fails++;_log(...a)};
eval(fs.readFileSync(__dirname+'/lg-engine.js','utf8')+';global.E={model,needs,pSq,analyse,sampleRoad,parseTrace,sight,radius}');
const m=E.model({vo:90,vl:50,vc:80,S:300,gb:20,ga:15,Ll:4.5,Lo:4.5});
console.log('worked example (90 vs 50 km/h, oncoming 80, 20+15 m gaps): t=%s s, need=%s m, margin at S=300: %s m',m.t.toFixed(2),m.need.toFixed(1),(300-m.need).toFixed(1));
console.log('truck ahead needs more:',E.model({vo:90,vl:50,vc:80,S:300,gb:20,ga:15,Ll:12,Lo:4.5}).need.toFixed(0),'m');
console.log('slower than lead -> impossible:',E.model({vo:50,vl:50,vc:80,S:300,gb:20,ga:15,Ll:4.5,Lo:4.5}).impossible);
const cfg={al:45,ac:65,am:4,as:400},ns=E.needs(cfg);
console.log('squeeze chance at S=150/300/500/700:',[150,300,500,700].map(S=>(E.pSq(ns,S)*100).toFixed(0)+'%').join(' '));
console.log('sight on R=80 m, 4 m clear:',E.sight(80,4,400).toFixed(0),'m; on R=200:',E.sight(200,4,400).toFixed(0),'m; straight:',E.sight(Infinity,4,400));
// radius regression: three points on a 100 m radius circle must give R=100 whatever the direction of travel (was wrong for N-S roads)
let bad=0;for(const ang of [0,0.5,1.57,2.5,3.14,4.7]){const P=t=>({x:100*Math.cos(ang+t),y:100*Math.sin(ang+t)});const R=E.radius(P(-0.3),P(0),P(0.3));if(Math.abs(R-100)>0.01)bad++}
console.log('radius() exact on circles, all directions:',bad===0?'PASS':'FAIL ('+bad+' wrong)');
const a=E.analyse(E.sampleRoad(),cfg);
console.log('sample road',Math.round(a.total),'m; stretches:',a.stretches.map(t=>t.len+'m mean '+(t.mean*100).toFixed(0)+'% minS '+Math.round(t.minS)).join(' | '));
// noise test: same road with random GPS error of 0-3 m (independent per point, harsher than real GPS); true road has 3 stretches
const nz=sd=>{let st=99,out=[];const r=()=>{st=(st*1664525+1013904223)>>>0;return st/4294967296},g=()=>Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(6.2832*r());
 const noisy=E.sampleRoad().map(p=>({lat:p.lat+g()*sd/111320,lon:p.lon+g()*sd/108500}));return[E.analyse(noisy,{...cfg,chord:3,rcap:1e9,smooth:0,minlen:0}).stretches.length,E.analyse(noisy,cfg).stretches.length]};
console.log('GPS noise 0/1/2/3 m -> stretches [old method, current method]:',[0,1,2,3].map(sd=>sd+'m:'+JSON.stringify(nz(sd))).join('  '),'(true road: 3)');
console.log('csv parse:',E.parseTrace('12.1,80.1\n12.2 80.2').length,'gpx parse:',E.parseTrace('<trkpt lon="80.5" lat="12.5"></trkpt>')[0].lat);
// --- two-wheeler model and trace parser checks ---
const car=E.model({vo:90,vl:50,vc:80,S:300,gb:20,ga:15,Ll:4.5,Lo:4.5}),bike=E.model({vo:90,vl:50,vc:80,S:300,gb:20,ga:15,Ll:4.5});
console.log('two-wheeler default (2.2 m) needs less road than a 4.5 m car:',bike.need<car.need?'PASS':'FAIL',bike.need.toFixed(1)+' vs '+car.need.toFixed(1)+' m');
console.log('Lo is used by the model:',E.model({vo:90,vl:50,vc:80,S:300,gb:20,ga:15,Ll:4.5,Lo:10}).need>car.need?'PASS':'FAIL');
const rows=n=>Array.from({length:n},(_,i)=>[12.87+i*1e-4,80.2185+i*1e-4]);
const P=E.parseTrace;let r=P('lat,lon\n'+rows(3).map(x=>x.join(',')).join('\n'));console.log('csv lat,lon:',r.length===3&&Math.abs(r[0].lat-12.87)<1e-9&&!r.note?'PASS':'FAIL');
r=P('lon,lat\n'+rows(3).map(x=>x[1]+','+x[0]).join('\n'));console.log('csv with lon,lat header swapped:',Math.abs(r[0].lat-12.87)<1e-9&&r.note?'PASS':'FAIL');
r=P(['95.1,26.2','94.9,26.3','89.5,26.4'].join('\n'));console.log('no header, first value over 90 -> lon,lat for the whole file:',r.length===3&&Math.abs(r[2].lat-26.4)<1e-9?'PASS':'FAIL');
r=P('<gpx><rte><rtept lat="12.5" lon="80.5"></rtept><rtept lon="80.6" lat="12.6"></rtept></rte></gpx>');console.log('gpx route points:',r.length===2&&r[1].lat===12.6?'PASS':'FAIL');
r=P('<kml><coordinates>80.1,12.1,0 80.2,12.2,0</coordinates></kml>');console.log('kml:',r.length===2&&r[0].lat===12.1&&r[0].lon===80.1?'PASS':'FAIL');
r=P(JSON.stringify({type:'Feature',geometry:{type:'LineString',coordinates:[[80.1,12.1],[80.2,12.2]]}}));console.log('geojson line (lon,lat order):',r.length===2&&r[0].lat===12.1?'PASS':'FAIL');
const a2=E.analyse(E.sampleRoad(),cfg);console.log('audit still finds the 3 stretches with the new rider model:',a2.stretches.length===3?'PASS':'FAIL ('+a2.stretches.length+')');
// GPS noise robustness: 20 noisy copies of the sample road at 2 m and 3 m (true road: 3 stretches)
const noisyRoad=(sd,seed)=>{let st=seed;const r=()=>{st=(st*1664525+1013904223)>>>0;return st/4294967296},g=()=>Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(6.2832*r());return E.sampleRoad().map(p=>({lat:p.lat+g()*sd/111320,lon:p.lon+g()*sd/108500}))};
for(const [sd,need] of [[2,20],[3,16]]){let ok=0;for(let s=1;s<=20;s++)if(E.analyse(noisyRoad(sd,s*97),cfg).stretches.length===3)ok++;console.log('GPS noise '+sd+' m: exactly 3 stretches in '+ok+'/20 traces (need '+need+'):',ok>=need?'PASS':'FAIL')}
// CSV with extra columns: header names the lat and lon columns
r=P('time,lat,lon,ele\n'+rows(3).map((x,i)=>[1700000000+i,x[0],x[1],12].join(',')).join('\n'));console.log('csv time,lat,lon,ele uses the named columns:',r.length===3&&Math.abs(r[0].lat-12.87)<1e-9&&Math.abs(r[0].lon-80.2185)<1e-9?'PASS':'FAIL');
r=P('id;longitude;latitude\n'+rows(3).map((x,i)=>[i,x[1],x[0]].join(';')).join('\n'));console.log('csv id;longitude;latitude:',r.length===3&&Math.abs(r[2].lat-12.8702)<1e-9&&r.note?'PASS':'FAIL');
console.log(fails?fails+' check(s) failed':'All checks passed');process.exit(fails?1:0);
