/*CORE*/
const RAD=Math.PI/180, EARTH=6371000;
const dist=(a,b)=>Math.hypot((b.lon-a.lon)*RAD*Math.cos((a.lat+b.lat)/2*RAD),(b.lat-a.lat)*RAD)*EARTH;
const bearing=(a,b)=>{const y=Math.sin((b.lon-a.lon)*RAD)*Math.cos(b.lat*RAD),x=Math.cos(a.lat*RAD)*Math.sin(b.lat*RAD)-Math.sin(a.lat*RAD)*Math.cos(b.lat*RAD)*Math.cos((b.lon-a.lon)*RAD);return(Math.atan2(y,x)/RAD+360)%360};
const angDiff=(a,b)=>Math.abs(((a-b+540)%360)-180);
const MOUNT_THR={handlebar:5,pocket:2.2,bag:2.4};
function classify(a,dur){
  dur=dur||0.7;const n=a.length,pk=Math.max(...a),w=a.filter(x=>x>0.4*pk).length/n*dur,idx=[];
  for(let i=1;i<n-1;i++)if(a[i]>0.5*pk&&a[i]>=a[i-1]&&a[i]>=a[i+1]&&(!idx.length||(i-idx[idx.length-1])/n*dur>0.05))idx.push(i);
  const gap=idx.length>1?(idx[1]-idx[0])/n*dur:0;
  const type=w>=0.45?'rough_patch':(w>=0.22&&idx.length<=2)?'speed_breaker':(idx.length>=2&&gap<0.4)?'pothole':'bump';
  return{type,width:+w.toFixed(2)};
}
// Handlebar detector. Type comes from the jolt's width plus the direction of its first big swing
// (dip first = pothole, rise first = speed breaker or bump), the same rule BodyDetector uses.
function LegacyDetector(mount,cb,k){
  const thr=(MOUNT_THR[mount]||5)*(k||1);let px=0,y=0,v=0.36,win=null,last=-9,ring=[];
  this.push=(t,mag,gyro,spd,pos)=>{
    y=0.9*(y+mag-px);px=mag;v=0.998*v+0.002*y*y;ring.push([t,y]);while(t-ring[0][0]>0.15)ring.shift();
    const s=Math.abs(y)/(Math.sqrt(v)+0.3);this.score=s;
    if(win){win.a.push(Math.abs(y));win.y.push(y);win.sev=Math.max(win.sev,s);
      if(t-win.t0>=0.7){const cl=classify(win.a),zm=Math.max(...win.y.map(Math.abs)),i0=win.y.findIndex(q=>Math.abs(q)>=0.3*zm),dir=i0<0?0:Math.sign(win.y[i0]);
        if(cl.type!=='rough_patch'&&dir)cl.type=dir<0?'pothole':(cl.width>=0.12?'speed_breaker':'bump');
        cb({...cl,dir,t:win.t0,pos:win.pos,spd:win.spd,mount,sev:+win.sev.toFixed(1)});win=null;last=t}return}
    if(s>thr&&spd>=10&&t-last>0.4&&!(mount==='pocket'&&gyro>3))win={t0:t,a:[Math.abs(y)],y:ring.map(r=>r[1]),pos,spd,sev:s};
  };
}

// Pocket / bag detector. The phone is on the rider's leg, so the signal is smaller and smoother than on the handlebar and sits on top of pedal / leg swing.
// 1) Two-stage high-pass (dt-aware, so it works at any sample rate) removes leg swing and gravity tilt.
// 2) The noise floor is a slow average of |signal| that ignores big spikes, so a hazard does not raise its own threshold.
// 3) Trigger = jolt is both several times the floor and above a minimum size in m/s2. No gyro veto for normal leg rotation (the old rule blocked most real hits).
const MOUNT_CFG={pocket:{hp:4,n:2,zf:4,zt:0.3,ew:0.04,thr:2.2,pk:3.2,abs:1.1,win:0.9,gyro:9},bag:{hp:4,n:2,zf:4,zt:0.3,ew:0.04,thr:2.4,pk:3.2,abs:1.2,win:0.9,gyro:9}};
function BodyDetector(mount,cb,k){
  const c=MOUNT_CFG[mount]||MOUNT_CFG.pocket,thr=c.thr*(k||1),absMin=c.abs*Math.max(0.8,k||1),tau=1/(2*Math.PI*c.hp);
  let pt=null,px=0,zy=0,zx=0,ring=[],hx=[0,0,0],hy=[0,0,0],floor=0.7,fp=0.5,en=0,warm=0,settle=1.5,win=null,last=-9;
  this.thr=thr;this.score=0;this.y=0;this.floor=floor;
  this.push=(t,mag,gyro,spd,pos)=>{
    if(pt===null){pt=t;px=mag;return}
    const dt=t-pt;if(!(dt>0))return;pt=t;
    if(dt>0.5){hx=[0,0,0];hy=[0,0,0];px=mag;win=null;settle=1.5;return}
    const al=tau/(tau+dt);
    const azc=Math.exp(-dt*2*Math.PI*c.zf),zo=azc*(zy+mag-zx);zx=mag;zy=zo;ring.push([t,zo]);this.z=zo;while(ring.length&&t-ring[0][0]>0.25)ring.shift();
    let v=mag;for(let i=0;i<c.n;i++){const o=al*(hy[i]+v-hx[i]);hx[i]=v;hy[i]=o;v=o}px=mag;
    const y=v,ay=Math.abs(y);this.y=y;
    warm+=dt;settle-=dt;const r=Math.min(1,dt/(warm<3?0.5:3));
    en+=Math.min(1,dt/c.ew)*(y*y-en);fp+=r*(Math.min(y*y,9*fp)-fp);fp=Math.max(fp,0.06);floor=Math.sqrt(fp);this.floor=floor;
    const s=Math.sqrt(en/fp);this.score=s;
    if(win){win.a.push(ay);win.y.push(zy);win.sev=Math.max(win.sev,s);win.pk=Math.max(win.pk,ay);
      if(t-win.t0>=c.win){const cl=classify(win.a,t-win.t0),zm=Math.max(...win.y.map(Math.abs)),i0=win.y.findIndex(v=>Math.abs(v)>=c.zt*zm),dir=i0<0?0:Math.sign(win.y[i0]);
        if(cl.type!=='rough_patch'&&dir)cl.type=dir<0?'pothole':(cl.width>=0.12?'speed_breaker':'bump');
        cb({...cl,dir,t:win.t0,pos:win.pos,spd:win.spd,mount,sev:+win.sev.toFixed(1),jolt:+win.pk.toFixed(1)});win=null;last=t}return}
    if(settle<=0&&s>thr&&ay>absMin&&ay>c.pk*floor&&spd>=10&&t-last>0.5&&gyro<=c.gyro)win={t0:t,a:[ay],y:ring.map(r=>r[1]),pos,spd,sev:s,pk:ay};
  };
}
function Detector(mount,cb,k){return mount==='handlebar'?new LegacyDetector(mount,cb,k):new BodyDetector(mount,cb,k)}
const gauss=()=>Math.sqrt(-2*Math.log(Math.random()+1e-12))*Math.cos(2*Math.PI*Math.random());
const SIM_ORIGIN={lat:12.8723,lon:80.2185};
const SIM_HAZ=[{d:200,k:'pothole'},{d:450,k:'speed_breaker'},{d:700,k:'pothole'},{d:950,k:'rough_patch'}];
function hazSignal(k,tau,A){
  if(k==='pothole')return -A*7*Math.exp(-Math.pow(tau/0.03,2))+A*10*Math.exp(-Math.pow((tau-0.11)/0.03,2));
  if(k==='speed_breaker')return tau>=0&&tau<0.25?A*12*Math.sin(Math.PI*tau/0.25):(tau>=0.25&&tau<0.5?-A*5*Math.sin(Math.PI*(tau-0.25)/0.25):0);
  if(k==='rough_patch')return tau>=0&&tau<1.2?A*9*Math.sin(2*Math.PI*14*tau):0;
  if(k==='manhole')return A*9*Math.exp(-Math.pow(tau/0.03,2));
  return 0;
}
function simulateRide(riderId,mount,onEvent,spdMs,extra){
  const det=new Detector(mount,onEvent),fs=50,len=1100,haz=SIM_HAZ.concat(extra||[]).map(h=>({...h,A:(0.75+Math.random()*0.5)*(mount==='pocket'?0.7:1),miss:Math.random()<0.1&&h.k!=='manhole'}));
  for(let i=0;i<len/spdMs*fs;i++){
    const t=i/fs,d=t*spdMs;let m=0.6*gauss();
    for(const h of haz)if(!h.miss)m+=hazSignal(h.k,t-h.d/spdMs,h.A);
    const pos={lat:SIM_ORIGIN.lat+(d+gauss()*3)/111320,lon:SIM_ORIGIN.lon+gauss()*3/108500,acc:6};
    det.push(t,m,0.3,spdMs*3.6,pos);
  }
}
function safeSpeed(type,sev,night){let v=({pothole:30,speed_breaker:20,rough_patch:30,bump:30})[type]||30;if(sev>=9)v-=10;if(night)v-=5;return Math.max(10,v)}
function cluster(events,minRiders,passes,night){
  passes=passes||[];const cs=[];
  for(const e of events.slice().sort((a,b)=>a.ts-b.ts)){
    const w=1/Math.pow(Math.max(e.acc||10,3),2),hr=new Date(e.ts).getHours();
    let c=cs.find(c=>dist({lat:c.slat/c.sw,lon:c.slon/c.sw},e.pos)<=15);
    if(!c){c={sw:0,slat:0,slon:0,n:0,nightN:0,riders:new Set(),sev:0,spd:0,types:{},first:e.ts,last:e.ts};cs.push(c)}
    c.sw+=w;c.slat+=w*e.pos.lat;c.slon+=w*e.pos.lon;if(hr>=19||hr<6)c.nightN++;
    c.sev+=e.sev;c.spd+=e.spd;c.n++;c.riders.add(e.rider);c.types[e.type]=(c.types[e.type]||0)+1;c.last=Math.max(c.last,e.ts);
  }
  return cs.map(c=>{
    const type=Object.entries(c.types).sort((a,b)=>b[1]-a[1])[0][0],sev=c.sev/c.n,spd=c.spd/c.n,conf=Math.min(1,c.riders.size/minRiders),lat=c.slat/c.sw,lon=c.slon/c.sw;
    const clean=new Set(passes.filter(p=>p.ts>c.last&&dist(p,{lat,lon})<=15).map(p=>p.rider)).size,confirmed=c.riders.size>=minRiders;
    return{lat,lon,err:Math.max(2,1/Math.sqrt(c.sw)),type,n:c.n,nightN:c.nightN,riders:c.riders.size,sev,spd,conf,confirmed,clean,fixed:confirmed&&clean>=2,safe:safeSpeed(type,sev,night),first:c.first,risk:sev*(1+spd/40)*(night?1.3:1)*conf};
  }).sort((a,b)=>b.risk-a.risk);
}
/*END*/
