// HazardMesh server: serves the page and stores crowd reports. No dependencies. Run: node server.js
const http=require('http'),fs=require('fs'),path=require('path');
const PORT=process.env.PORT||3000,FILE=path.join(__dirname,'reports.json');
let reports=[];try{reports=JSON.parse(fs.readFileSync(FILE,'utf8'))}catch(e){}
const persist=()=>fs.writeFile(FILE,JSON.stringify(reports),()=>{});
const ok=e=>e&&typeof e.id==='string'&&e.id.length<80&&e.pos&&Math.abs(e.pos.lat)<=90&&Math.abs(e.pos.lon)<=180&&isFinite(e.sev)&&isFinite(e.spd)&&typeof e.rider==='string'&&typeof e.type==='string';
http.createServer((req,res)=>{
  const send=(c,t,b)=>{res.writeHead(c,{'content-type':t});res.end(b)};
  if(req.method==='GET'&&(req.url==='/'||req.url==='/index.html'))return send(200,'text/html; charset=utf-8',fs.readFileSync(path.join(__dirname,'index.html')));
  if(req.method==='GET'&&req.url==='/api/reports')return send(200,'application/json',JSON.stringify(reports));
  if(req.method==='POST'&&req.url==='/api/clear-sim'){reports=reports.filter(r=>!r.sim);persist();return send(200,'application/json','{}')}
  if(req.method==='POST'&&req.url==='/api/reports'){
    let b='';req.on('data',d=>{b+=d;if(b.length>5000)req.destroy()});
    req.on('end',()=>{try{const e=JSON.parse(b);if(!ok(e))return send(400,'text/plain','bad report');
      if(!reports.some(r=>r.id===e.id)){const {id,rider,ts,pos,sev,spd,type,mount,sim}=e;reports.push({id,rider,ts:Date.now(),pos:{lat:pos.lat,lon:pos.lon},sev,spd,type,mount,acc:isFinite(e.acc)?Math.min(Math.max(e.acc,1),100):15,sim:!!sim});if(reports.length>5000)reports.shift();persist()}
      send(200,'application/json','{}')}catch(x){send(400,'text/plain','bad json')}});return}
  send(404,'text/plain','not found');
}).listen(PORT,()=>console.log('HazardMesh running on http://localhost:'+PORT));
