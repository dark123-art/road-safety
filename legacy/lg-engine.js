/*ENGINE*/
const _LG_RAD=Math.PI/180;
function model(p){const vo=p.vo/3.6,vl=p.vl/3.6,vc=p.vc/3.6;if(vo<=vl+0.5)return{impossible:true};
 const Lo=p.Lo===undefined?2.2:p.Lo,rel=p.gb+p.Ll+p.ga+Lo,t=1+rel/(vo-vl),dO=vo*t,dC=vc*t,need=dO+dC+30;return{impossible:false,t,dO,dC,need,margin:p.S-need,rel}}
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function needs(cfg,N=800){const r=rng(7),g=()=>Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(6.2832*r()),out=[];
 for(let i=0;i<N;i++){const vl=Math.min(85,Math.max(25,cfg.al+8*g())),vo=Math.min(100,vl+15+20*r()),vc=Math.min(100,Math.max(20,cfg.ac+12*g()));
  const m=model({vo,vl,vc,S:0,gb:10+20*r(),ga:10+15*r(),Ll:r()<0.3?12:4.5,Lo:cfg.Lo});out.push(m.need)}return out.sort((a,b)=>a-b)}
function pSq(ns,S){let lo=0,hi=ns.length;while(lo<hi){const m=(lo+hi)>>1;if(ns[m]>S)hi=m;else lo=m+1}return(ns.length-lo)/ns.length}
function resample(pts){const k=Math.cos(pts[0].lat*_LG_RAD)*111320,kl=111320,xy=pts.map(p=>({x:(p.lon-pts[0].lon)*k,y:(p.lat-pts[0].lat)*kl}));
 const out=[xy[0]];let need=10,cur=xy[0];
 for(let i=1;i<xy.length;i++){let a=cur,b=xy[i],d=Math.hypot(b.x-a.x,b.y-a.y);
  while(d>=need){const f=need/d;a={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};out.push(a);d=Math.hypot(b.x-a.x,b.y-a.y);need=10}
  need-=d;cur=b}
 return{xy:out,toLL:q=>({lat:pts[0].lat+q.y/kl,lon:pts[0].lon+q.x/k})}}
// Moving average over +/-w points of the 10 m resampled trace. Takes the edge off GPS jitter, which otherwise reads as fake sharp curves.
// Default w=3 (about 70 m). Tested on the sample road with 0-3 m independent GPS noise per point (lg-test.js).
function smooth(xy,w){if(!w||xy.length<2*w+1)return xy;return xy.map((p,i)=>{const a=Math.max(0,i-w),b=Math.min(xy.length-1,i+w);let sx=0,sy=0;for(let j=a;j<=b;j++){sx+=xy[j].x;sy+=xy[j].y}const n=b-a+1;return{x:sx/n,y:sy/n}})}
function radius(a,b,c){const A=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/2,x=Math.hypot(b.x-c.x,b.y-c.y),y=Math.hypot(a.x-c.x,a.y-c.y),z=Math.hypot(a.x-b.x,a.y-b.y);return A<1e-6?Infinity:x*y*z/(4*A)}
function sight(R,m,smax){return Math.min(smax,R<=m/2?10:2*Math.sqrt(2*R*m-m*m))}
function fixFor(minS,p){return minS<120?'Continuous no-overtaking line, signs and reflective studs':p>=0.6?'No-overtaking line plus speed advisory; consider a short passing lane':'Advisory sign and edge reflectors; review overtaking markings'}
// chord = points each side used for the radius (7 = 140 m window); minlen = stretches shorter than this (m) are dropped as GPS noise; rcap = curves gentler than this (m) are treated as straight, because GPS cannot measure them.
function analyse(pts,cfg){const rs=resample(pts),xy=smooth(rs.xy,cfg.smooth===undefined?3:cfg.smooth),ns=needs(cfg),segs=[];
 const ch=cfg.chord||7,rcap=cfg.rcap===undefined?400:cfg.rcap;
 for(let i=0;i<xy.length;i++){const a=xy[Math.max(0,i-ch)],c=xy[Math.min(xy.length-1,i+ch)];let R=(i<ch||i>xy.length-ch-1)?Infinity:radius(a,xy[i],c);if(R>rcap)R=Infinity;const S=sight(R,cfg.am,cfg.as);segs.push({q:xy[i],ll:rs.toLL(xy[i]),R,S,p:pSq(ns,S)})}
 const st=[];let cur=null;
 segs.forEach((s,i)=>{if(s.p>=0.25){if(!cur){cur={a:i,b:i,ps:[],minS:1e9}}cur.b=i;cur.ps.push(s.p);cur.minS=Math.min(cur.minS,s.S)}else if(cur){st.push(cur);cur=null}});
 if(cur)st.push(cur);
 const stretches=st.map(c=>{const mean=c.ps.reduce((x,y)=>x+y,0)/c.ps.length,mid=segs[(c.a+c.b)>>1].q,len=(c.b-c.a+1)*10;return{len,mean,max:Math.max(...c.ps),minS:c.minS,loc:rs.toLL(mid),fix:fixFor(c.minS,mean),score:mean*len,a:c.a,b:c.b}}).filter(t=>t.len>=(cfg.minlen===undefined?60:cfg.minlen)).sort((x,y)=>y.score-x.score);
 return{segs,stretches,total:xy.length*10}}
function sampleRoad(){const prof=[[600,0],[200,150],[500,0],[150,-80],[400,0],[250,200],[300,0]];let x=0,y=0,h=0.3;const pts=[];
 for(const[L,R]of prof)for(let s=0;s<L;s+=5){pts.push({lat:12.8723+y/111320,lon:80.2185+x/(111320*Math.cos(12.8723*_LG_RAD))});h+=R?5/R:0;x+=5*Math.cos(h);y+=5*Math.sin(h)}return pts}
function parseTrace(t){
 // Reads GPX (track and route points), KML, GeoJSON lines, and text with one point per line. If a header names lat and lon columns
 // (e.g. time,lat,lon), those columns are used. Otherwise the first two numbers are lat,lon unless a header names lon first or any first value is beyond 90 (then lon,lat).
 t=String(t||'');let pts=[],note='';const tr=t.trim();
 if(/^[\[{]/.test(tr)){
  try{const add=c=>{if(Array.isArray(c)&&typeof c[0]==='number'&&typeof c[1]==='number')pts.push({lat:c[1],lon:c[0]});else if(Array.isArray(c))c.forEach(add)};
   const walk=g=>{if(!g)return;if(g.type==='FeatureCollection')(g.features||[]).forEach(walk);else if(g.type==='Feature')walk(g.geometry);else if(g.type==='GeometryCollection')(g.geometries||[]).forEach(walk);else if(/LineString/.test(g.type||''))add(g.coordinates)};
   walk(JSON.parse(tr))}catch(e){}
 }else if(/<trkpt|<rtept/i.test(t)){
  (t.match(/<(?:trkpt|rtept)\b[^>]*>/gi)||[]).forEach(m=>{const a=/lat="([^"]+)"/i.exec(m),o=/lon="([^"]+)"/i.exec(m);if(a&&o)pts.push({lat:+a[1],lon:+o[1]})});
 }else if(/<coordinates/i.test(t)){
  (t.match(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/gi)||[]).forEach(b=>b.replace(/<[^>]+>/g,' ').trim().split(/\s+/).forEach(q=>{const c=q.split(',');if(c.length>=2&&isFinite(c[0])&&isFinite(c[1]))pts.push({lat:+c[1],lon:+c[0]})}));
 }else{
  const lines=t.split(/\r?\n/),pairs=[],SEP=/\s*[,;\t]\s*|\s+/;let headSwap=false,cols=null;
  lines.forEach((l,i)=>{
   if(!cols&&i<3&&/[a-z]/i.test(l)&&!/^\s*-?\d/.test(l)){const h=l.trim().split(SEP).map(x=>x.replace(/["']/g,'').toLowerCase());
    const la=h.findIndex(x=>/^lat(itude)?$/.test(x)),lo=h.findIndex(x=>/^(lon|lng|long|longitude)$/.test(x));
    if(la>=0&&lo>=0){cols=[la,lo];return}
    const lo2=l.search(/lon|lng/i),la2=l.search(/lat/i);if(lo2>=0&&la2>=0&&lo2<la2)headSwap=true;return}
   if(cols){const f=l.trim().split(SEP);if(f.length>Math.max(...cols)&&f[cols[0]]!==''&&f[cols[1]]!==''&&isFinite(f[cols[0]])&&isFinite(f[cols[1]]))pts.push({lat:+f[cols[0]],lon:+f[cols[1]]});return}
   const m=l.match(/(-?\d+\.?\d*)[,\s;]+(-?\d+\.?\d*)/);if(!m)return;
   pairs.push([+m[1],+m[2]])});
  if(cols&&cols[1]<cols[0]&&pts.length)note='Columns were read as lon,lat.';
  const swap=headSwap||pairs.some(p=>Math.abs(p[0])>90);
  if(swap&&pairs.length)note='Columns were read as lon,lat.';
  pairs.forEach(p=>pts.push(swap?{lat:p[1],lon:p[0]}:{lat:p[0],lon:p[1]}));
 }
 pts=pts.filter(p=>isFinite(p.lat)&&isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180);
 pts.note=note;return pts}
