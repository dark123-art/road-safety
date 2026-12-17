const fs=require('fs');eval(fs.readFileSync('lg-engine.js','utf8')+';global.E={model,needs,pSq,analyse,sampleRoad,parseTrace,sight,radius}');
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
