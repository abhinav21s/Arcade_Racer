import {contracts,Mission} from './contracts';
let mission:Mission;
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import './neon.css';
import {begin,silence,effects} from './soundscape';
import {Weather} from './weather';
import {Streets,wallet,prices,reputation,kits} from './streets';
import * as T from 'three';
import {renderer, showroom, v} from './world';
import {softShadow,vehicle,cars,paints,Vehicle} from './motor';
import {tracks,Circuit} from './circuit';
import {Driver,contact,Commands} from './driving';

const ui=document.querySelector<HTMLElement>('#ui')!;
const canvas=renderer.domElement;
const camera=new T.PerspectiveCamera(41,1,.08,1400);
const garage=showroom();
const saveKey='neon-motorsport-v1';
const defaults={briefed:false,contract:0,ambience:true,bag:wallet(),car:0,track:0,colors:cars.map(c=>c.paint),won:false,menu:0,race:1,volume:.42,
  motor:true,assist:true,quality:1,expert:false,view:0,best:{} as Record<string,number>};
function getProfile():typeof defaults {
  try {return {...defaults,...JSON.parse(localStorage.getItem(saveKey) || '{}')};}
  catch {return defaults;}
}
const profile=getProfile();
const bank=profile.bag;
profile.colors=cars.map((car,i)=>profile.colors[i]??car.paint);
bank.damage=cars.map((_,i)=>bank.damage[i]??0);
const neonPaint=['#00e9ff','#ff4218','#ef1263','#884dff','#abff45','#fffdf1'];
if(!bank.owned.includes(profile.car)) bank.owned.push(profile.car);
if(profile.won&&!bank.owned.includes(2))bank.owned.push(2);
if(bank.rep<reputation[profile.track])profile.track=0;
const money=(n:number)=>'$'+Math.round(n).toLocaleString('en-US');
let weather:Weather;
let streets:Streets;
const cost=()=>Math.ceil(bank.damage[selection]*9);
function repairButton(){
  return bank.damage[selection]?button('repair','Repair '+Math.ceil(bank.damage[selection])+'% damage · '+money(cost()),'credits'):'';
}
const save=()=>{try{ localStorage.setItem(saveKey,JSON.stringify(profile)); }catch{}};
const music=new Audio();
music.loop=true;
music.volume=profile.volume;
const engine=new Audio('./engine.wav');
engine.loop=true;
engine.preservesPitch=false;
const songs=['After Hours','Night Drive','Off'];
const musicFiles=['./lounge.mp3','./night.mp3'];
let playing=-1;
function soundtrack(song:number) {
  if(playing!==song) {
    music.pause();
    if(song!==2) music.src=musicFiles[song];
    playing=song;
  }
  if(song!==2) music.play().catch(()=>{});
}
const fmt=(s:number)=>Math.floor(s/60)+':'+(s%60).toFixed(2).padStart(5,'0');
const mix=T.MathUtils.damp;
let mode='intro',tab='Hideout',elapsed=0,clock=0,selection=profile.car;
let hero:Vehicle,reflection:T.Group,road:Circuit;
let field:Driver[]=[];
let driver:Driver;
let angle=-2.28,elevation=.19,distance=6.95;
let boom=0;
let inputStart=0,initialCamera=true;
let loadToken=0;
const held=new Set<string>();
const up=v(0,1,0);
const logo='<div class="logo"><i class="mark"></i><strong>NEON <span>ARCADE RACER</span></strong></div>';
const tabs=['Hideout','Mods','Routes','Music','Controls','Settings'];
const locked=()=>!bank.owned.includes(selection);
const record=()=>[profile.track,profile.car,profile.expert].join('-');
function resize(){
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,[.8,1.35,2][profile.quality]));
  renderer.setSize(innerWidth,innerHeight,false);
}
window.addEventListener('resize',resize);
resize();

async function inspectCar() {
  const current=++loadToken;
  const next=await vehicle(selection,profile.colors[selection],bank);
  if(current!==loadToken){ next.dispose(); return; }
  if(hero) {
    garage.remove(hero.root,reflection);
    hero.dispose();
  }
  hero=next;
  hero.paint.color.set(profile.colors[selection]);
  reflection=hero.body.clone();
  reflection.scale.y=-1;
  garage.add(hero.root,reflection);
}

function button(action:string,label:string,cls='') {
  return '<button data-action="'+action+'" class="'+cls+'">'+label+'</button>';
}
function choices(group:string,labels:string[],value:number){
  return '<div class="choices">'+labels.map((label,i)=>button(group+':'+i,label,i===value?'chosen':'')).join('')+'</div>';
}
const toggle=(group:string,name:string,value:boolean)=>'<label>'+name+button(group,value?'On':'Off','switch '+(value?'on':''))+'</label>';
function content() {
  const car=cars[selection];
  if(tab==='Hideout') return `
    <section class="spec">
      <div class="eyebrow"><b>0${selection+1}</b> / ${String(cars.length).padStart(2,'0')}　 ·　 ${car.make}</div>
      <h1>${car.name}</h1>
      <div class="stats">${[['TOP SPEED',car.speed+' km/h'],['0–100 KM/H',(28.4/car.accel).toFixed(1)+' s'],['GRIP',(car.grip/9.81).toFixed(2)+' g']].map(([key,val])=>'<span>'+key+'<strong>'+val+'</strong></span>').join('')}</div>
      <div class="swatches">${paints.map((c,i)=>button('paint:'+i,'<i style="background:'+c+'"></i><span class="sr">Paint '+(i+1)+'</span>',c===profile.colors[selection]?'active':'' )).join('')}</div>
    </section>
    <aside class="wallet"><span><small>Cash</small><b>${money(bank.cash)}</b></span><span><small>Reputation</small><b>${bank.rep}</b></span>${repairButton()}</aside>
    <div class="orbit">${button('prev','‹')}<span>DRAG TO ROTATE　 /　 SCROLL TO ZOOM</span>${button('next','›')}</div>`;
  if(tab==='Mods'){
    const colors=neonPaint;
    const tint=(key:'glow'|'trail')=>'<div class="swatches">'+colors.map((color,i)=>button(key+':'+i,'<i style="background:'+color+'"></i><span class="sr">'+key+' '+(i+1)+'</span>',bank[key]===color?'active':'')).join('')+'</div>';
    return `<section class="drawer shop"><small>${money(bank.cash)} · ${bank.rep} REP　 /　 CREW UPGRADES</small><h2>Workshop</h2>
      ${repairButton()}
      <label>Underglow ${tint('glow')}</label><label>Drift trails ${tint('trail')}</label>
      ${cars[selection].wing?'<label>Carbon wing <b>Factory fitted</b></label>':toggle('wing','Carbon wing',bank.wing)}
      ${kits.map((kit,i)=>`<label><span>${kit.name}<small>${kit.tip}</small></span>${bank.mods.includes(i)?'<b>Installed</b>':kit.rep>bank.rep?'<b>Locked · '+kit.rep+' REP</b>':button('kit:'+i,money(kit.price),'switch')}</label>`).join('')}
      <p>Mods apply across your fleet. Use Q and R in a pursuit. Higher tiers and Expert races pay more.</p></section>`;
  }
  if(tab==='Routes') return `<section class="drawer board"><small>RACE SETUP</small><h2>Routes</h2>
    ${tracks.map((track,i)=>button('track:'+i,`<svg viewBox="-20 -20 140 104"><path d="${outline(i)}"/></svg><span>${track.name}<small>${track.location}　 ·　 ${bank.rep<reputation[i]?'LOCKED · '+reputation[i]+' REP':'TIER '+(i+1)}</small></span>`,i===profile.track?'route chosen':'route')).join('')}
    <h2>Contracts</h2>
    ${contracts.map((job,i)=>button('job:'+i,`<b>${job.name}</b><em>${job.risk} risk</em><span>${job.goal}</span><small>${bank.rep<job.unlock?'Locked · '+job.unlock+' REP':'+'+money(job.cash)+' / +'+job.rep+' REP'}</small>`,i===profile.contract?'job chosen':'job')).join('')}
    <p>Finish or escape to collect a completed contract. Escape pays 82% of the race pot. Capture and crashes forfeit the bonus.</p>
    </section>`;
  if(tab==='Music') return `<section class="drawer"><small>SOUNDTRACK</small><h2>Music</h2>
    <label>Hideout</label>${choices('menu',songs,profile.menu)}
    <label>Race</label>${choices('race',songs,profile.race)}
    <label>Volume<input aria-label="Music volume" type="range" min="0" max="100" value="${profile.volume*100}"></label>
    ${toggle('motor','Engine sound',profile.motor)}${toggle('ambience','Street sounds & radio',profile.ambience)}</section>`;
  if(tab==='Controls') return `<section class="drawer"><small>DRIVER GUIDE</small><h2>Controls</h2><p>Hold Space and steer above 40 km/h to drift. Release and counter-steer to recover. Hit Vega from behind with a closing speed above 32 km/h. Slide under red and blue gates for Sideways.</p>
    ${[['Steer','A D　/　← →'],['Throttle','W　/　↑'],['Brake','S　/　↓'],['Handbrake drift','SPACE'],['Nitro','E'],['Escape / keep racing','X'],['Oil / EMP','Q / R'],['Camera','C'],['Pause','ESC']].map(([k,b])=>'<label>'+k+'<kbd>'+b+'</kbd></label>').join('')}
    <p>Heat 40 brings patrols. At 70, press X to escape or keep racing. At 90, watch for roadblocks. Stay out of sight for four seconds in a tunnel or the marked right lane. Drive clean on the right to cool down.</p>
    ${toggle('assist','Auto throttle',profile.assist)}<p>Gamepad　 ·　 Left stick to steer, RT to accelerate, LT to brake, B to drift, A for nitro.</p></section>`;
  return `<section class="drawer"><small>PREFERENCES</small><h2>Settings</h2>
    <label>Graphics</label>${choices('quality',['Eco','High','Ultra'],profile.quality)}
    <label>Camera</label>${choices('view',['Chase','Wide','Hood'],profile.view)}
    ${toggle('expert','Expert opponents',profile.expert)}
    ${toggle('assist','Auto throttle',profile.assist)}
    ${button('credits','Model credits ↗','credits')}</section>`;
}
function outline(i:number) {
  const pts=tracks[i].path;
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[2]);
  const x=Math.min(...xs),z=Math.min(...zs);
  const scale=Math.min(100/(Math.max(...xs)-x),64/(Math.max(...zs)-z));
  const curve=new T.CatmullRomCurve3(pts.map(([a,,b])=>v((a-x)*scale,0,(b-z)*scale)),true);
  return curve.getPoints(100).map((p,n)=>(n?'L':'M')+p.x.toFixed(1)+' '+p.z.toFixed(1)).join('')+'Z';
}
function menu(name='Hideout') {
  tab=name;
  mode='menu';
  held.clear();
  engine.pause();
  const track=tracks[profile.track];
  ui.innerHTML=`<header>${logo}<nav>${tabs.map(t=>button('tab:'+t,t,t===name?'selected':'')).join('')}</nav>
    ${button('sound',profile.menu===2?'◼ MUTED':'♫　'+songs[profile.menu],'sound')}</header>
    ${content()}
    <footer>
    <div class="switchcar">${button('prev','‹')} <span>${cars[selection].make}　 /　 ${cars[selection].name}</span> ${button('next','›')}</div>
    ${button('tab:Routes','<svg viewBox="-20 -20 140 104"><path d="'+outline(profile.track)+'"/></svg><span><small>'+contracts[profile.contract].name+'　 /　 '+track.location+'</small>'+track.name+'</span>','route')}
    ${button(locked()?'locked':'start',locked()?'Buy · '+money(prices[selection]):tab==='Routes'?'Accept contract　 ❯':'Choose contract　 ❯','cta')}
    </footer>`;
  ui.querySelector('input')?.addEventListener('input',e=>{
    profile.volume=Number((e.target as HTMLInputElement).value)/100;
    music.volume=profile.volume;
    save();
  });
}

const projectedPlane=new T.PlaneGeometry(2.65,5.4);
const shadowSurface=new T.MeshBasicMaterial({map:softShadow(),transparent:true,opacity:.46,depthWrite:false});
async function start() {
  if(locked() || mode==='loading') return;
  mode='loading';
  engine.currentTime=0;
  dragging=false;
  camera.clearViewOffset();
  profile.car=selection;
  carry=0;frameAverage=1/60;
  save();
  soundtrack(profile.race);
  engine.volume=0;
  if(profile.motor) engine.play().catch(()=>{});
  ui.innerHTML='<div class="splash">ASSEMBLING CREW<span>'+tracks[profile.track].name+'</span></div>';
  await new Promise(resolve=>setTimeout(resolve,40));
  renderer.shadowMap.enabled=profile.quality>0;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  if(road?.id!==profile.track) {
    if(road)road.disposed=true;
    road?.keyLight.shadow.dispose();
    if(road?.world.environment instanceof T.Texture && road.world.environment!==garage.environment) road.world.environment.dispose();
    road?.world.traverse(o=>{
      if(o instanceof T.InstancedMesh) o.dispose();
      if(o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    if(road?.world.background instanceof T.Texture) road.world.background.dispose();
    road=new Circuit(profile.track);
  }
  const ids=[selection,1,profile.track===0?0:4,profile.track===2?5:3];
  const colors=[profile.colors[selection],'#00d7be','#dadde0','#eb329f'];
  field=await Promise.all(ids.map(async(id,i)=>{
    const car=await vehicle(id,colors[i],i===0?bank:{wing:i===1,glow:colors[i]});
    if(i===1&&profile.contract===3){
      const tag=document.createElement('canvas');
      tag.width=256;tag.height=64;
      const ctx=tag.getContext('2d')!;
      ctx.fillStyle='#ff2055';ctx.fillRect(0,0,256,64);
      ctx.fillStyle='white';ctx.font='bold 40px Arial';ctx.textAlign='center';
      ctx.fillText('VEGA',128,47);
      const badge=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(tag)}));
      badge.position.y=2;badge.scale.set(2,.5,1);car.root.add(badge);
    }
    const shadow=new T.Mesh(projectedPlane,shadowSurface);
    shadow.rotation.x=-Math.PI/2;
    shadow.position.set(0,.018,.05);
    car.root.add(shadow);
    car.model.traverse(obj=>{
      if(obj instanceof T.Mesh && !obj.material.transparent) obj.castShadow=true;
    });
    road.world.add(car.root);
    if(i===0){
      const headlights=new T.SpotLight(0xd2eaff,108,42,.49,.6,1.32);
      headlights.position.set(0,.68,-2.3);
      headlights.target.position.set(0,0,-14);
      car.root.add(headlights,headlights.target);
    }
    const racer=new Driver(car,id,-21+Math.floor(i/2)*8+i%2*2,i%2?2.1:-2.1,i);
    racer.place(road);
    return racer;
  }));
  driver=field[0];
  driver.tuning=bank.mods;
  driver.damage=bank.damage[selection];
  streets=new Streets(road,bank,profile.track,profile.expert);
  streets.damage=driver.damage;
  mission=new Mission(profile.contract);
  if(mission.id===4)road.gates(true);
  if(mission.id===5)streets.heat=72;
  await streets.populate();
  begin(streets);
  weather=new Weather(road,bank.trail);
  initialCamera=true;
  held.clear();
  elapsed=-3;
  mode='race';
  raceUI();
}
function leave() {
  silence();weather?.dispose();
  road?.gates(false);
  streets?.dispose();
  for(const racer of field) {
    const car=racer.vehicle;
    for(const child of car.root.children){
      if(child instanceof T.Sprite){child.material.map?.dispose();child.material.dispose();}
    }
    road.world.remove(car.root);
    car.dispose();
  }
  field=[];
  renderer.shadowMap.enabled=false;
  engine.pause();
  held.clear();
}
let dots:NodeListOf<SVGCircleElement>;
let mapOriginX=0,mapOriginZ=0,mapScale=1;
let frameAverage=1/60;
function raceUI() {
  ui.innerHTML=`<div class="telemetry"><strong id="rank"></strong><b id="lap"></b><span id="timer"></span></div>
    <div class="heat"><strong id="alert"></strong><div id="bar"></div><span id="pot"></span>
<div id="chase"></div>${button('escape','X · Escape','escape')}</div>
    <div id="mission"></div><div id="event"></div>
    <svg class="map" viewBox="-20 -20 140 104"><path d="${outline(profile.track)}"/>${field.map(()=>'<circle r="2.6"/>').join('')}${streets.police.map(()=>'<circle class="cop" r="2"/>').join('')}</svg>
    <div class="prompt"></div><div id="advice"></div><div class="meter"><small id="gear"></small><div class="velocity"><strong id="speed"></strong><abbr>km/h</abbr></div><div class="boostGauge"><span>Nitro</span><div id="nitro"></div></div></div>
    <div class="raceActions">${button('camera','CAM　C')}${button('pause','Ⅱ')}</div>
    <div class="gadgets">${bank.mods.includes(4)?'<button data-pedal="KeyQ" id="oil">Q · Oil</button>':''}${bank.mods.includes(5)?'<button data-pedal="KeyR" id="emp">R · EMP</button>':''}</div>
    <div class="touch">${['◀','▶','Drift','Nitro','Brake','Gas'].map((n,i)=>'<button data-pedal="'+['ArrowLeft','ArrowRight','Space','KeyE','ArrowDown','ArrowUp'][i]+'">'+n+'</button>').join('')}</div>`;
  const pts=tracks[profile.track].path;
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[2]);
  mapOriginX=Math.min(...xs);
  mapOriginZ=Math.min(...zs);
  mapScale=Math.min(100/(Math.max(...xs)-mapOriginX),64/(Math.max(...zs)-mapOriginZ));
  dots=ui.querySelectorAll<SVGCircleElement>('.map circle');
  for(const btn of ui.querySelectorAll<HTMLButtonElement>('[data-pedal]')) {
    btn.onpointerdown=e=>{
      btn.setPointerCapture(e.pointerId);
      held.add(btn.dataset.pedal!);
    };
    btn.onlostpointercapture=()=>held.delete(btn.dataset.pedal!);
  }
}
function pause() {
  if(mode!=='race')return;
  mode='pause';silence();
  bank.damage[selection]=Math.min(95,streets.damage);save();
  held.clear();
  music.pause();engine.pause();
  ui.innerHTML=`<section class="modal"><small>${tracks[profile.track].name}</small><h2>Paused</h2>
  ${button('resume','Resume','cta')}${button('restart','Restart')}${button('garage','Hideout')}
  ${toggle('assist','Auto throttle',profile.assist)}${toggle('motor','Engine sound',profile.motor)}${toggle('ambience','Street sounds & radio',profile.ambience)}
  <label>Race music</label>${choices('race',songs,profile.race)}</section>`;
}

function finish() {
  mode='results';silence();
  engine.pause();
  soundtrack(profile.menu);
  const place=position();
  const result=streets.outcome??='Finished';
  const best=profile.best[record()]??Infinity;
  if(result==='Finished')profile.best[record()]=Math.min(driver.finish,best);
  const prize=streets.awards(place);
  const paid=mission.reward(streets,prize.cash);
  const gross=Math.floor((1150+streets.style)*streets.multiplier);
  const lost=Math.max(0,gross-prize.cash);
  const previousDamage=bank.damage[selection];
  if(paid){
    prize.cash+=mission.job.cash;
    prize.rep+=mission.job.rep;
  }
  bank.cash+=prize.cash;
  bank.rep+=prize.rep;
  bank.damage[selection]=Math.min(95,streets.damage+(result==='Caught'?40:0));
  save();
  ui.innerHTML=`<section class="modal settlement"><small>${tracks[profile.track].name}　 /　 P${place} OF 4</small>
  <h2>${result}</h2>
  <p>${fmt(elapsed)} · ${driver.finish?(driver.finish<best?'Personal best':'Best '+fmt(best)):result==='Escaped'?'82% retained':result==='Caught'?'84% seized':'72% lost'}</p>
  <label>${mission.job.name}<b>${paid?'Paid · +'+money(mission.job.cash)+' / +'+mission.job.rep+' REP':'Contract failed'}</b></label>
  <label>Street pot · ×${streets.multiplier.toFixed(2)}<b>${money(gross)}</b></label>
  <label>${lost?'Forfeited':'Placement bonus'}<b>${lost?'−'+money(lost):'+'+money(prize.cash-gross-(paid?mission.job.cash:0))}</b></label>
  <label>Damage · +${Math.ceil(Math.max(0,bank.damage[selection]-previousDamage))}% <b>${Math.ceil(bank.damage[selection])}%</b></label>
  <label>Peak heat <b>${Math.floor(streets.peak)} / 100</b></label>
  <label>${streets.drift.toFixed(1)} s drift · ${streets.passes} near misses<b>${Math.floor(streets.style)} STYLE</b></label>
  <label class="payout">Take home <b>+${money(prize.cash)}　 +${prize.rep} REP</b></label>
  ${tracks.map((t,i)=>bank.rep-prize.rep<reputation[i]&&bank.rep>=reputation[i]?'<p>Route unlocked · '+t.name+'</p>':'').join('')}
  ${contracts.map(c=>bank.rep-prize.rep<c.unlock&&bank.rep>=c.unlock?'<p>Contract unlocked · '+c.name+'</p>':'').join('')}
  ${repairButton()}
  ${button('restart','Race again','cta')}${button('garage','Hideout')}${button('circuits','Routes')}</section>`;
}


function position(){
  return 1+field.filter(r=>r!==driver && (driver.finish?r.finish>0&&r.finish<driver.finish:r.finish>0||r.z>driver.z)).length;
}
function controls():Commands {
  const down=(a:string,b:string)=>held.has(a)||held.has(b);
  const pad=navigator.getGamepads?.()[0];
  const axis=pad?.axes[0]??0;
  const pressed=(n:number)=>(pad?.buttons[n]?.value??0)>.2;
  const brake=down('ArrowDown','KeyS')||pressed(6);
  return {gas:profile.assist||down('ArrowUp','KeyW')||pressed(7),brake,
    steer:Math.abs(axis)>.12?axis:Number(down('ArrowRight','KeyD'))-Number(down('ArrowLeft','KeyA')),
    drift:held.has('Space')||pressed(1),boost:held.has('KeyE')||pressed(0)};
}
const physicsStep = 1/120;
function advance(dt:number) {
  // Capture everyone before any movement or contact corrections.
  for (const racer of field) racer.rememberPose();
  elapsed+=dt;
  if(elapsed<=0) {
    road.lamps.forEach((light,i)=>light.color.set(elapsed>=i-3?0xff2610:0x331515));
    return;
  }
  const commands=controls();
  for (const r of field){
    if(r.finish)continue;
    r.drive(dt,road,r===driver?commands:r.ai(road,field,profile.expert,streets.avoidance(r)));
    if(r.z>=road.length*2) r.finish=elapsed;
  }
  if(!driver.finish)streets.update(dt,driver,field,held.has('KeyQ'),held.has('KeyR'));
  mission.update(dt,streets,driver);
  for (let i=0;i<field.length;i++){
    for(let j=i+1;j<field.length;j++){
      if (!field[i].finish && !field[j].finish) {
        const a=field[i],b=field[j];
        const impact=Math.hypot(a.speed-b.speed,a.sideSpeed-b.sideSpeed);
        const fresh=!a.contact&&!b.contact;
        contact(a,b);
        if(i===0&&fresh&&a.contact&&impact>3){
          streets.hit(Math.min(22,impact*.42));
          if(j===1&&mission.id===3&&!mission.missed&&!mission.down&&impact>9&&a.speed>b.speed){
            b.spinTime=1;b.sideSpeed=b.x>0?12:-12;
            mission.down=true;streets.message('VEGA DISABLED');
          }
        }
      }
    }
  }
}

function follow(dt:number, pose:ReturnType<Driver['place']>){
  const {z,x,forward}=pose;
  const speed=driver.speed;
  const cameraMode=profile.view;
  const hood=cameraMode===2;
  const wide=cameraMode===1;
  driver.vehicle.body.visible=!hood;
  const pos=driver.vehicle.root.position;
  const suspension=driver.vehicle.body.rotation;
  const back=(hood?-.96:wide?8.8:6.28)+(hood?0:suspension.x*4);
  const lift=hood?1.21:wide?3.7:2.07;
  // Dampen the camera boom in car space so rapid steering does not shake the horizon.
  boom=initialCamera?0:mix(boom,T.MathUtils.clamp(driver.sideSpeed*.075,-.64,.64),5,dt);
  const desired=pos.clone().addScaledVector(forward,-back);
  if(!hood)desired.addScaledVector(v(-forward.z,0,forward.x),-boom);
  desired.y+=lift+suspension.x*(hood?.6:.9);
  const target=road.point(z+(hood?18:12)+Math.min(6,speed*.07),x*.9+driver.steering*(hood?.8:.45));
  target.y+=hood?1.05:.48;
  // Move with the chassis. Damping the absolute world position makes the
  // chase distance fluctuate whenever consecutive render frames differ.
  camera.position.copy(desired);
  camera.position.y=Math.max(camera.position.y,road.point(z-back).y+.79);
  camera.up.copy(up);
  camera.lookAt(target);
  const desiredFov=(wide?64:57)+speed*.082+(driver.boosting?8:0);
  camera.fov=initialCamera?desiredFov:mix(camera.fov,desiredFov,6,dt);
  initialCamera=false;
  camera.updateProjectionMatrix();
}
function hud(){
  const km=Math.round(driver.speed*3.6);
  const lap=driver.z>=road.length?2:1;
  const set=(id:string,value:string)=>{
    const el=document.getElementById(id)!;
    if(el.textContent!==value)el.textContent=value;
  };
  const s=streets;
  if(bank.mods.includes(4))set('oil','Q · Oil '+(s.oil?Math.ceil(s.oil):''));
  if(bank.mods.includes(5))set('emp','R · EMP '+(s.emp?Math.ceil(s.emp):''));
  const heat=document.querySelector<HTMLElement>('.heat')!;
  heat.style.setProperty('--level',Math.round(s.heat)+'%');
  heat.dataset.stage=String(s.stage);
  heat.style.setProperty('--tint',['#5df7ff','#ffae35','#ff5024','#ff234a'][s.stage]);
  set('alert','HEAT  '+Math.floor(s.heat)+'   /   '+s.status);
  const gap=mission.next-driver.z;
  const hint=mission.id===4&&mission.gates<3&&gap>0&&gap<160?' · '+Math.ceil(gap)+' m':'';
  set('mission',mission.job.goal+' '+(mission.id===1?' · '+money(s.escapeCash):mission.progress)+hint);
  set('pot',money((1150+s.style)*s.multiplier)+'  ×'+s.multiplier.toFixed(2)+'   ·   DMG '+Math.floor(s.damage)+'%');
  set('event',s.ttl>0?s.notice:s.streak?(driver.control>.6?'BALANCED DRIFT ':'SLIDE ' )+Math.round(driver.slip*57.3)+'°  +'+Math.floor(s.style):s.pursuit&&s.outOfSight===0?'POLICE VISUAL':'');
  const escape=heat.querySelector<HTMLButtonElement>('button')!;
  escape.hidden=!s.pursuit;
  const choice=s.escape?'X · Resume race':'X · Escape';
  if(escape.textContent!==choice)escape.textContent=choice;
  set('chase',!s.pursuit?'':s.arrest>.1?'BUST IN '+(3-s.arrest).toFixed(1)+' s':s.outOfSight>.05?'LOSING COPS '+(4-s.outOfSight).toFixed(1)+' s':s.escape?'BREAK SIGHT FOR 4 s':'STAY ABOVE 58 KM/H');
  set('rank','P'+position()+' / 4');
  set('lap','LAP　'+lap+' / 2');
  set('timer',fmt(Math.max(0,elapsed)));
  set('speed',km.toString());
  set('gear','GEAR '+Math.min(7,Math.floor(km/47)+1)+'　 /　 '+(driver.slide?'DRIFT':driver.boosting?'NITRO':'N₂O'));
  document.querySelector<HTMLElement>('#nitro')!.style.setProperty('--fill',driver.charge*100+'%');
  document.querySelector('.prompt')!.textContent=elapsed<0?String(Math.ceil(-elapsed)):elapsed<1?'GO!':'';
  const advice=document.getElementById('advice')!;
  const next=road.turn(driver.z+Math.max(14,driver.speed*.96));
  const warn=Math.abs(next)*driver.speed**2>cars[selection].grip*1.92;
  const block=s.lastBlock-driver.z;
  const cue=s.arrest>.4?'MOVE  /  ARREST RISK':s.stage===3&&block>0&&block<120?'BLOCK · '+Math.ceil(block)+' M':Math.abs(driver.x)>6.94?'OFF TRACK':warn?(next>0?'BRAKE　 ↱':'↰　 BRAKE'):'';
  if(advice.textContent!==cue)advice.textContent=cue;
  dots.forEach((dot,i)=>{
    const u=streets.police[i-field.length];
    if(i>=field.length)dot.style.display=u.active?'':'none';
    if(i>=field.length&&!u.active)return;
    const p=road.point(i<field.length?field[i].z:u.car.z);
    dot.setAttribute('cx',String((p.x-mapOriginX)*mapScale));
    dot.setAttribute('cy',String((p.z-mapOriginZ)*mapScale));
  });
  if(profile.motor) {
    const rev=km%47/47;
    engine.playbackRate=.58+.008*Math.min(60,km)+.67*rev;
    engine.volume=elapsed<0?.13:.18+Math.min(.35,driver.speed/175);
  }
}

function switchCar(step:number) {
  angle=-2.28; inputStart=clock;
  selection=T.MathUtils.euclideanModulo(selection+step,cars.length);
  inspectCar().catch(failure);
  menu();
}
function action(code:string){
  const [key,value]=code.split(':');
  const i=Number(value);
  if(mode==='intro') {
    if(hero) {menu();soundtrack(profile.menu);}
    return;
  }
  if(key==='escape' && mode==='race' && streets.pursuit){
    streets.escape=!streets.escape;
    streets.message(streets.escape?'ESCAPE  /  '+money(streets.escapeCash)+' AT STAKE':'FINISH  /  FULL POT',1.2);
    return;
  }
  if(key==='repair'&&bank.cash<cost()){ui.querySelector('[data-action=repair]')!.textContent='Need '+money(cost()-bank.cash)+' more';return;}
  if(key==='repair'){
    bank.cash-=cost();bank.damage[selection]=0;save();
    if(mode==='results')leave();
    menu();return;
  }
  if(key==='pause'){pause();return;}
  if(key==='resume'&&mode==='pause'){
    mode='race';
    raceUI();
    soundtrack(profile.race);
    if(profile.motor)engine.play().catch(()=>{});
    return;
  }
  if(key==='garage'||key==='circuits'){
    leave();menu(key==='garage'?'Hideout':'Routes');
    soundtrack(profile.menu);return;
  }
  if(key==='restart'){leave();start().catch(failure);return;}
  if(key==='locked'){
    if(bank.cash<prices[selection]) {
      ui.querySelector('.cta')!.textContent=money(prices[selection]-bank.cash)+' short';
    }else{
      bank.cash-=prices[selection];bank.owned.push(selection);save();menu();
    }
    return;
  }
  if(key==='camera'){
    profile.view=(profile.view+1)%3;
    initialCamera=true;save();return;
  }
  if(key==='menu'||key==='race'){
    profile[key]=i;
    if(mode==='pause'){pauseSettings();return;}
    soundtrack(i);
  }
  if(key==='assist'||key==='expert'||key==='motor'||key==='ambience'){
    profile[key]=!profile[key];save();
    if(mode==='pause'){pauseSettings();return;}
  }
  if(mode!=='menu')return;
  if(key==='next'||key==='prev'){switchCar(key==='next'?1:-1);return;}
  if(key==='tab'){soundtrack(profile.menu);menu(value);return;}
  if(key==='start'&&tab!=='Routes'){
    menu('Routes');
    const current=ui.querySelector<HTMLElement>('.job.chosen');
    current?.scrollIntoView({block:'nearest'});
    return;
  }
  if(key==='start'&&!profile.briefed){
    ui.innerHTML=`<section class="modal briefing"><small>${tracks[profile.track].name}  /  ${contracts[profile.contract].risk} risk</small>
    <h2>${contracts[profile.contract].name}</h2>
    <p>${contracts[profile.contract].goal}</p>
    <label>Contract bonus<b>${money(contracts[profile.contract].cash)} · ${contracts[profile.contract].rep} REP</b></label>
    <label>40 Heat<b>Patrols arrive</b></label><label>70 Heat<b>Chase begins</b></label><label>90 Heat<b>Roadblocks</b></label>
    <p>Finish for full pay. Press X during a chase and stay out of sight for four seconds to escape with 82%. Keep moving through the tunnel or right alley.</p>
    <p>Auto throttle is ${profile.assist?'on':'off'}. Steer with A / D, brake with S. Hold Space while turning to slide, then counter-steer.</p>
    ${button('accept','Accept job','cta')}${button('tab:Routes','Change job')}${button('tab:Controls','Controls')}</section>`;
    return;
  }
  if(key==='accept'){profile.briefed=true;save();start().catch(failure);return;}
  if(key==='start'){start().catch(failure);return;}
  if(key==='credits'){
    const dialog=document.createElement('dialog');
    dialog.className='modal';
    dialog.innerHTML=`<h2>Credits</h2>
    <p>Concept 004 · Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH. <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noopener">Car Concept source and credits</a>. Original design by Unity Fan. Paint, lighting and wheel setup adapted. Khronos logos are trademarks of Khronos Group.</p>
    <p>Ferrari 458 Italia · <a target="_blank" rel="noopener" href="https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6">vicent091036</a> via Three.js</p>
    <p>BMW M4 · <a href="./BMW.md" target="_blank" rel="noopener">SRT Performance · Credits</a></p>
    <p><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · Modified paint, materials and lighting</p>`;
    ui.append(dialog);
    dialog.oncancel=()=>dialog.remove();
    const close=document.createElement('button');
    close.textContent='Close';close.onclick=()=>dialog.remove();
    dialog.append(close);dialog.showModal();return;
  }
  if(key==='job'||key==='track'){
    const scroll=ui.querySelector('.drawer')?.scrollTop??0;
    if(key==='job'&&bank.rep>=contracts[i].unlock)profile.contract=i;
    if(key==='track'&&bank.rep>=reputation[i])profile.track=i;
    save();menu('Routes');ui.querySelector('.drawer')?.scrollTo(0,scroll);return;
  }

  if(key==='view')profile.view=i;
  if(key==='quality'){profile.quality=i;resize();}
  if(key==='sound'){
    profile.menu=(profile.menu+1)%3;
    soundtrack(profile.menu);
  }
  if(key==='kit'){
    const kit=kits[i];
    if(bank.mods.includes(i)||bank.rep<kit.rep)return;
    if(bank.cash<kit.price){
      ui.querySelector('[data-action="kit:'+i+'"]')!.textContent='Need '+money(kit.price-bank.cash);
      return;
    }
    bank.cash-=kit.price;bank.mods.push(i);
  }
  if(key==='wing'||key==='glow'||key==='trail'){
    if(key==='wing')bank.wing=!bank.wing;
    else bank[key]=neonPaint[i];
    inspectCar().catch(failure);
  }
  if(key==='paint'){
    profile.colors[selection]=paints[i];
    if(hero)hero.paint.color.set(paints[i]);
  }
  const scroll=ui.querySelector(".drawer")?.scrollTop||0;
  save();
  menu(tab);
  ui.querySelector(".drawer")?.scrollTo(0,scroll);
}
function pauseSettings() {
  save();
  mode='race';
  pause();
}

ui.onclick=e=>{
  const btn=(e.target as Element).closest('button');
  if(mode==='menu' && playing<0 && btn && btn.dataset.action!=='sound') soundtrack(profile.menu);
  if(btn?.dataset.action)action(btn.dataset.action);
};
window.onkeydown=e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.target instanceof HTMLInputElement) return;
  if(mode==='race' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  held.add(e.code);
  if(e.repeat)return;
  if(mode==='intro'){e.preventDefault();action('skip');}
  else if(e.code==='Escape') {
    if(mode==='race')pause();
    else if(mode==='pause')action('resume');
    else if(mode==='menu')menu();
  } else if(mode==='menu'){
    if(e.code==='ArrowRight')switchCar(1);
    if(e.code==='ArrowLeft')switchCar(-1);
    if(e.code==='Enter' && !(e.target instanceof HTMLButtonElement))action('start');
  } else if(mode==='race'&&e.code==='KeyX')action('escape');
  else if(mode==='race'&&e.code==='KeyC')action('camera');
};
window.onkeyup=e=>held.delete(e.code);
window.onblur=()=>{held.clear();pause();};
let dragging=false;
canvas.onpointerdown=e=>{
  if(mode==='intro'){action('skip');return;}
  if(mode!=='menu')return;
  canvas.setPointerCapture(e.pointerId);
  dragging=true;
  inputStart=clock;
  if(playing<0) soundtrack(profile.menu);
};
canvas.onpointermove=e=>{
  if(!dragging)return;
  angle-=e.movementX*.009;
  elevation=T.MathUtils.clamp(elevation+e.movementY*.006,.064,1.1);
};
canvas.onlostpointercapture=()=>{dragging=false;inputStart=clock;};
canvas.onwheel=e=>{
  if(mode==='menu'){distance=T.MathUtils.clamp(distance+e.deltaY*.004,3.1,10);inputStart=clock;}
};
function drawGarage(dt:number) {
  if(!hero)return;
  const intro=mode==='intro';
  const t=Math.min(clock/4.2,1);
  const smooth=t*t*(3-2*t);
  const az=intro?-.61-1.67*smooth:angle;
  const el=intro?.092+.098*smooth:elevation;
  const focus=tab==='Hideout'?distance:Math.max(distance,7.6);
  const radius=(intro?3.1+3.85*smooth:focus)*Math.max(1,1.53/camera.aspect);
  if(!intro&&!dragging&&clock-inputStart>7) angle+=dt*.033;
  camera.fov=39;
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(az)*radius*Math.cos(el),.59+Math.sin(el)*radius,Math.cos(az)*radius*Math.cos(el));
  camera.lookAt(0,.58,0);
  camera.setViewOffset(innerWidth,innerHeight,
    mode==='menu' && tab!=='Hideout' && innerWidth>innerHeight ? -innerWidth*.19 : 0,
    0,innerWidth,innerHeight);
  renderer.render(garage,camera);
  if(intro && t===1)menu();
}
let previous=performance.now(),carry=0;
function loop(now:number){
  const dt=Math.min(.1,(now-previous)/1000);
  previous=now;
  clock+=dt;
  if(mode==='intro'||mode==='menu')drawGarage(dt);
  if(mode==='race'){
    carry+=dt;
    while(carry>=physicsStep) {
      advance(physicsStep);
      carry-=physicsStep;
      if(driver.finish||streets.outcome)break;
    }
    road.lamps.forEach(l=>{if(elapsed>=0)l.color.set(elapsed<1?0x31ff94:0x252529);});
    const alpha=driver.finish||streets.outcome ? 1 : carry/physicsStep;
    const pose=driver.place(road,alpha);
    for (const rival of field) {
      if(rival===driver)continue;
      const gap=T.MathUtils.euclideanModulo(rival.z-driver.z,road.length);
      rival.vehicle.root.visible=gap<385 || gap>road.length-15;
      if(rival.vehicle.root.visible)rival.place(road,alpha);
    }
    road.lightAt(driver.vehicle.root.position,profile.quality,pose.z);
    streets.render(driver,alpha);
    road.animateCity(clock,pose.z);
    frameAverage=mix(frameAverage,dt,2,dt);
    const budget=frameAverage>.034?0:frameAverage>.021?1:2;
    weather.update(dt,driver,pose,clock,Math.min(profile.quality,budget));
    if(profile.ambience)effects(streets,driver);
    follow(dt,pose);
    renderer.render(road.world,camera);
    hud();
    if(driver.finish||streets.outcome)finish();
  }
  requestAnimationFrame(loop);
}
function failure(e:unknown) {
  console.error(e);
  ui.innerHTML='<div class="modal">Could not load the 3D scene.'+button('reload','Reload')+'</div>';
  ui.querySelector('button')!.onclick=()=>location.reload();
}
inspectCar().then(()=>{
  clock=0;
  ui.innerHTML='<div class="intro">'+logo+button('skip','SKIP INTRO　 ›')+'</div>';
  requestAnimationFrame(loop);
}).catch(failure);
