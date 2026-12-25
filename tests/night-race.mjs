import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';

const compiled=buildSync({entryPoints:['src/contracts.ts'],write:false,format:'esm'});
const {Mission}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
const race={outcome:'Finished',damage:15,heat:90,course:{length:1000},message(){}};
assert.ok(new Mission(0).reward(race,0));
assert.ok(new Mission(2).reward(race,0));
assert.ok(!new Mission(2).reward({...race,damage:16},0));
const courier=new Mission(1);
const escape={...race,outcome:'Escaped'};
assert.ok(!courier.reward(escape,1999));
assert.ok(courier.reward(escape,2000));
const pursuit=new Mission(5);
const car={z:0,slide:true};
pursuit.update(19,race,car);
pursuit.update(1,{...race,heat:89},car);
assert.equal(pursuit.seconds,0);
pursuit.update(20,race,car);
assert.ok(pursuit.reward(race,0));
const drift=new Mission(4);
for(const z of [200,400,600])drift.update(.01,race,{z,slide:z!==400});
assert.equal(drift.gates,2);
drift.update(.01,race,{z:800,slide:true});
assert.ok(drift.reward(race,0));
assert.ok(!drift.reward({...race,outcome:'Caught'},9999));
const rival=new Mission(3);
rival.update(.01,race,{z:1000,slide:false});
assert.ok(rival.missed);
import {createServer} from 'vite';
import {chromium} from 'playwright-core';
// Only this local test server exposes game state and allows the AI to drive the player.
const server=await createServer({server:{open:false,host:'127.0.0.1',port:5268},plugins:[{name:'qa',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/main.ts'))return code.replace('const commands=controls();','const commands=window.auto?driver.ai(road,field,false,streets.avoidance(driver)):controls();')+'\nObject.assign(window,{qa:{action,advance,start,profile,bank,loop,held,get mode(){return mode},get player(){return driver},get road(){return road},get streets(){return streets},get field(){return field},get time(){return elapsed}}});';
}}]});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:540}});
 page.setDefaultTimeout(120000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,280))});
 await page.goto(server.resolvedUrls.local[0]);
 await page.waitForSelector('.intro,header');
 await page.evaluate(()=>{if(qa.mode==='intro')qa.action('skip');window.requestAnimationFrame=()=>0});
 const photo=name=>process.env.SHOTS && page.screenshot({path:process.env.SHOTS+'/'+name+'.jpg'});
 await photo('showroom');
 await page.evaluate(async()=>{qa.action('start');
   if(!document.querySelector('[data-action="job:0"]'))throw Error('Missing job board');
   qa.action('start');
   if(!document.querySelector('[data-action="accept"]'))throw Error('Missing briefing');
   qa.action('accept');
   while(qa.mode==='loading')await new Promise(resolve=>setTimeout(resolve,30));
   if(qa.mode!=='race')throw Error('Job failed to start');qa.loop(performance.now())});
 await photo('grid');
 console.log(await page.evaluate(()=>{
   const q=qa,p=q.player,s=q.streets;
   q.action('pause');q.action('resume');
   for(let i=0;i<1350;i++)q.advance(1/120);
   const info=[q.mode,q.time,p.speed,p.z,p.x,s.damage,s.heat,s.outcome,q.road.length];
   s.heat=94;q.advance(1/120);q.action('escape');q.loop(performance.now());
   return info;
 }));
 await photo('night');
 const rows=await page.evaluate(async()=>{
   const q=qa;
   const results=[];
   for(const kind of ['Escaped','Caught','Crashed','Finished']){
    const p=q.player,s=q.streets,r=q.road;
    if(kind==='Escaped'){
      p.z=r.length*.31+8;p.x=1;p.speed=38;s.arrest=0;s.heat=94;
      for(let i=0;i<520&&!s.outcome;i++){p.speed=38;p.x=1;p.sideSpeed=0;q.advance(1/120)}
    }
    if(kind==='Caught'){
      q.profile.assist=false;s.heat=85;p.z=100;p.speed=0;p.x=0;
      for(let i=0;i<1500&&!s.outcome;i++)q.advance(1/120);
      q.profile.assist=true;
    }
    if(kind==='Crashed')s.hit(101);
    if(kind==='Finished'){p.z=r.length*2-.001;p.speed=50;q.advance(1/120)}
    q.loop(performance.now());
    results.push([kind,q.mode,s.outcome,s.arrest,s.outOfSight,q.bank.cash,q.bank.rep,q.bank.damage[0]]);
    if(q.mode!=='results')throw Error('No result for '+kind);
    if(q.bank.damage[0])q.action('repair');else q.action('garage');
    if(q.bank.damage[0]!==0)throw Error('Repair failed');
    q.action('track:'+Math.min(2,results.length));
    await q.start();
    for(let i=0;i<370;i++)q.advance(1/120);
   }
   q.bank.rep=500;
   q.action('garage');
   q.action('tab:Routes');
   for(let i=0;i<6;i++){
     document.querySelector('[data-action="job:'+i+'"]').click();
     if(q.profile.contract!==i)throw Error('Contract selection failed');
   }
   q.action('job:0');
   await q.start();
   for(let i=0;i<3;i++){
     if(q.bank.damage[0])q.action('repair');else q.action('garage');q.action('track:'+i);await q.start();
     const p=q.player,s=q.streets,r=q.road;
     window.auto=true;
     for(let j=0;j<24000&&!s.outcome&&!p.finish;j++)q.advance(1/120);
     q.loop(performance.now());
     results.push([i,s.outcome||'finish',p.finish,p.z/(r.length*2),s.peak,s.damage]);
   }
   q.action('garage');
   q.bank.cash=50000;q.bank.rep=500;
   for(let i=0;i<6;i++)q.action('kit:'+i);
   q.action('next');q.action('locked');q.action('wing');q.action('glow:3');q.action('trail:4');
   q.action('tab:Mods');
   results.push([q.bank.cash,q.bank.owned,q.bank.mods,q.bank.wing,q.bank.glow,q.bank.trail]);
   return results;
 });
 console.table(rows);
 assert.deepEqual(rows.slice(0,4).map(r=>r[2]),['Escaped','Caught','Crashed','Finished']);
 for(const row of rows.slice(4,7)){
   assert.equal(row[1],'Finished');
   assert.ok(row[3]>=1);
 }
 assert.deepEqual(rows[7],[24400,[0,1],[0,1,2,3,4,5],true,'#884dff','#abff45']);
 await page.evaluate(()=>qa.loop(performance.now()));
 await photo('workshop');
 await page.reload();
 await page.waitForSelector('.intro,header');
 assert.equal(await page.evaluate(()=>qa.bank.mods.length),6);
 const fleet=await page.evaluate(async()=>{
   const q=qa;
   if(q.mode==='intro')q.action('skip');
   q.bank.cash=100000;
   const roster=[];
   for(let id=2;id<q.profile.colors.length;id++){
     // Reload restores the last raced car, which was the starter.
     if(id===2)q.action('next');
     q.action('next');
     q.action('locked');
     await q.start();
     for(let i=0;i<610;i++)q.advance(1/120);
     roster.push([q.player.spec,q.player.speed,q.player.vehicle.wheels.length,q.player.damage]);
     q.action('garage');
   }
   return roster;
 });
 assert.deepEqual(fleet.map(row=>row[0]),[2,3,4,5,6,7]);
 assert.ok(fleet.every(([,speed,wheels,damage])=>speed>0&&wheels===4&&Number.isFinite(damage)));
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close()}
