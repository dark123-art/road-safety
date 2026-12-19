// Replay a ride recorded by the app ("Download ride data (CSV)") through the hazard detector, offline.
// Use it to tune MOUNT_THR / MOUNT_CFG in core.js on real roads, then re-run to compare.
//
//   node replay.js roadsense_pocket_2026-12-19-08-30.csv
//   node replay.js ride.csv --mount handlebar --sens 1.4
//   node replay.js ride.csv --out found.csv          (also write the detections as CSV)
//
// The mount is read from the file name (roadsense_<mount>_...) unless --mount is given.
// Live detections stored in the file (E rows) are listed next to the replay so you can see what changed.
const fs=require('fs'),path=require('path');
eval(fs.readFileSync(path.join(__dirname,'core.js'),'utf8')+';global.C={Detector,MOUNT_THR,MOUNT_CFG}');

const args=process.argv.slice(2),opt=k=>{const i=args.indexOf('--'+k);return i>=0?args[i+1]:undefined};
const file=args.find((a,i)=>!a.startsWith('--')&&!(i>0&&args[i-1].startsWith('--')));
if(!file){console.log('Usage: node replay.js <ride.csv> [--mount handlebar|pocket|bag] [--sens 0.7|1|1.4] [--out found.csv]');process.exit(1)}
const mount=opt('mount')||(/roadsense_(handlebar|pocket|bag)_/.exec(path.basename(file))||[])[1]||'handlebar';
const sens=+(opt('sens')||1);
if(!['handlebar','pocket','bag'].includes(mount)){console.error('Unknown mount: '+mount);process.exit(1)}

if(!fs.existsSync(file)){console.error('File not found: '+file);process.exit(1)}
const lines=fs.readFileSync(file,'utf8').split(/\r?\n/);
const head=lines[0].split(','),col=n=>head.indexOf(n);
const need=['kind','t','ax','ay','az','incl_gravity','gyro','kmh','lat','lon'];
const missing=need.filter(n=>col(n)<0);
if(missing.length){console.error('This does not look like a RoadSense ride file (missing columns: '+missing.join(', ')+').');process.exit(1)}
const I=Object.fromEntries(need.concat(['score','note']).map(n=>[n,col(n)]));

const found=[],live=[];let samples=0,t0=null,tEnd=0,gpsOk=0;
const det=C.Detector(mount,e=>found.push(e),sens);
for(let n=1;n<lines.length;n++){
  const f=lines[n].split(',');if(f.length<head.length-1)continue;
  if(f[I.kind]==='E'){live.push({t:+f[I.t],sev:+f[I.score],kmh:+f[I.kmh],lat:+f[I.lat],lon:+f[I.lon],note:f[I.note]||''});continue}
  if(f[I.kind]!=='S')continue;
  const t=+f[I.t],ax=+f[I.ax],ay=+f[I.ay],az=+f[I.az];if(![t,ax,ay,az].every(Number.isFinite))continue;
  if(t0===null)t0=t;tEnd=t;samples++;
  const mag=Math.hypot(ax,ay,az)-(f[I.incl_gravity]==='1'?9.81:0),gyro=+f[I.gyro]||0,kmh=+f[I.kmh]||0;
  const lat=f[I.lat]===''?NaN:+f[I.lat],lon=f[I.lon]===''?NaN:+f[I.lon],has=Number.isFinite(lat)&&Number.isFinite(lon);
  if(has)gpsOk++;
  // The app only passes a real speed when GPS was usable, so the replay sees the same pauses as the live ride.
  det.push(t,mag,gyro,has?kmh:0,has?{lat,lon}:{lat:0,lon:0});
}
if(!samples){console.error('No sensor rows (S) in the file. Was the ride recorded in Test mode or with recording off?');process.exit(1)}

const dur=tEnd-t0,hz=samples/Math.max(dur,1e-9);
const fmt=x=>x.toFixed(1).padStart(7);
console.log('File:    '+path.basename(file));
console.log('Mount:   '+mount+', sensitivity '+sens+' (threshold '+(mount==='handlebar'?C.MOUNT_THR[mount]:C.MOUNT_CFG[mount].thr)*sens+')');
console.log('Length:  '+Math.round(dur)+' s, '+samples+' samples ('+hz.toFixed(0)+' per second), GPS usable for '+Math.round(100*gpsOk/samples)+'% of samples');
console.log('');
console.log('Replay found '+found.length+' hazard'+(found.length===1?'':'s')+'; the live ride stored '+live.length+'.');
if(found.length){
  console.log('\n   time s   type            jolt   km/h   lat, lon               live ride');
  for(const e of found){
    const m=live.find(l=>Math.abs(l.t-e.t)<2.5);
    console.log(fmt(e.t-t0)+'   '+e.type.padEnd(14)+fmt(e.sev)+fmt(e.spd)+'   '+(e.pos.lat?e.pos.lat.toFixed(6)+', '+e.pos.lon.toFixed(6):'(no GPS)'.padEnd(22))+'   '+(m?'also found':'NEW'));
  }
}
const lost=live.filter(l=>!found.some(e=>Math.abs(l.t-e.t)<2.5));
if(lost.length){console.log('\nFound on the live ride but not in this replay ('+lost.length+'):');for(const l of lost)console.log(fmt(l.t-t0)+'   '+l.note)}
console.log('\nTip: ride the same road with known hazards, note where they are, and compare. Adjust MOUNT_THR (handlebar) or MOUNT_CFG (pocket, bag) in core.js and run this again.');

const out=opt('out');
if(out){fs.writeFileSync(out,'time_s,type,jolt,kmh,lat,lon,in_live_ride\n'+found.map(e=>[(e.t-t0).toFixed(2),e.type,e.sev,Math.round(e.spd),e.pos.lat||'',e.pos.lon||'',live.some(l=>Math.abs(l.t-e.t)<2.5)?'yes':'no'].join(',')).join('\n')+'\n');console.log('Wrote '+out)}
