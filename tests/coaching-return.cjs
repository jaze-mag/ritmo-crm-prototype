const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path'),http=require('node:http');const root=path.resolve(__dirname,'..'),listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',r));
(async()=>{
const child=http.createServer((req,res)=>{let file=path.join(root,new URL(req.url,'http://test').pathname.replace(/^\/ritmo-crm-prototype\//,'/'));if(file.endsWith('/'))file+='index.html';try{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404);res.end();}});await listen(child);const origin='http://127.0.0.1:'+child.address().port;
const adapter=fs.readFileSync(path.join(root,'docs/storyline-conclusion-listener.js'),'utf8').replace('https://jaze-mag.github.io',origin);
const host=http.createServer((req,res)=>{const kind=req.url.includes('negative')?'negative':'positive';res.setHeader('Content-Type','text/html');res.end(`<script>window.values={RitmoReturningFromCoaching:false,CoachingReturnOutcome:'',RitmoNavigationAction:'',RitmoNavigationRequest:'',RitmoReturnToCustomers:false,RitmoAudioActive:true,RitmoAudioWhoosh:'',RitmoAudioConfirmation:'',RitmoAudioStage:'',RitmoAudioManager:'',SelectedCustomer:'',SelectedOutcome:'positive',Sim_CharMood:'neutral',Sim_Score:99,Sim_EvalComplete:true};window.writes=[];window.messages=[];function GetPlayer(){return {GetVar:k=>values[k],SetVar:(k,v)=>{if(window.fail===k)throw new Error('Simulated failure');values[k]=v;writes.push({k,v});}}}addEventListener('message',e=>messages.push(e.data));${adapter};RitmoConclusionHost.enter('${kind}');</script><iframe width="1280" height="720" src="${origin}/ritmo-crm-prototype/${kind}-conclusion/"></iframe>`);});await listen(host);const base='http://127.0.0.1:'+host.address().port;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const kind of ['positive','negative']){
 const p=await browser.newPage({viewport:{width:1280,height:720}});await p.addInitScript(()=>{window.ready=null;window.localPlays=0;HTMLMediaElement.prototype.play=function(){localPlays++;return Promise.resolve()};addEventListener('message',e=>{if(e.data?.type==='ritmo:ready')ready=e.data;});});
 await p.goto(base+'/'+kind);let c=p.frames().find(f=>f.url().startsWith(origin));
 const cueCount=()=>p.evaluate(()=>messages.filter(m=>m.type==='ritmo:audioCue').length);
 await c.waitForFunction(()=>RitmoConclusion?.getState()==='complete');assert.equal(await cueCount(),4);
 await c.click('[data-action=coaching]');await p.waitForFunction(()=>values.RitmoNavigationAction==='coaching');await p.evaluate(()=>RitmoConclusionHost.arrive('coaching'));
 await p.evaluate(kind=>{values.RitmoReturningFromCoaching=true;RitmoConclusionHost.enter(kind)},kind);
 await c.waitForFunction(()=>ready?.presentation==='completed'&&RitmoConclusion.getState()==='complete');assert.equal(await p.evaluate(()=>values.RitmoReturningFromCoaching),false);assert.equal(await p.evaluate(()=>values.RitmoAudioActive),false);
 await p.waitForTimeout(800);assert.equal(await cueCount(),4);assert.equal(await c.locator('.intro').isVisible(),false);
 const layout=await c.evaluate(()=>({order:[...document.querySelectorAll('nav button')].map(e=>e.dataset.action),fits:[...document.querySelectorAll('nav button')].every(e=>getComputedStyle(e).whiteSpace==='nowrap'&&e.scrollWidth<=e.clientWidth),gap:document.querySelector('nav').getBoundingClientRect().left-document.querySelector('footer>span').getBoundingClientRect().right}));assert.deepEqual(layout.order,['retry','coaching','customers','finish']);assert(layout.fits&&layout.gap>0);
 await c.locator('.scene').screenshot({path:'/tmp/'+kind+'-coaching-return.png'});
 assert.equal(await c.locator('.manager').evaluate(e=>e.getAnimations().length),0);assert(await c.locator('#manager-message').isVisible());
 // All actions work after a coaching return, with a fresh visit/request each time.
 for(const action of ['retry','coaching','customers','finish']){
  const old=await c.evaluate(()=>ready.visitId);await p.evaluate(kind=>{values.CoachingReturnOutcome=kind;values.RitmoReturningFromCoaching=true;RitmoConclusionHost.enter(kind)},kind);await c.waitForFunction(old=>ready.visitId!==old&&RitmoConclusion.getState()==='complete',old);
  await c.click('[data-action='+action+']');await p.waitForFunction(action=>values.RitmoNavigationAction===action,action);await p.evaluate(action=>RitmoConclusionHost.arrive(action),action);
 }
 assert.equal(await cueCount(),4);
 // A new iframe must not start while the host entry is delayed.
 await p.evaluate(()=>{const f=document.querySelector('iframe');f.src=f.src+'?fresh=1';});await p.waitForTimeout(700);c=p.frames().find(f=>f.url().startsWith(origin));await c.waitForFunction(()=>RitmoConclusion?.getState()==='idle');assert.equal(await cueCount(),4);
 await p.evaluate(kind=>{values.CoachingReturnOutcome=kind;values.RitmoReturningFromCoaching=true;RitmoConclusionHost.enter(kind)},kind);await c.waitForFunction(()=>RitmoConclusion.getState()==='complete');await p.waitForTimeout(700);assert.equal(await cueCount(),4);assert.equal(await c.evaluate(()=>localPlays),0);
 // Consumed return flag: a subsequent genuine simulation conclusion plays normally.
 await p.evaluate(kind=>RitmoConclusionHost.enter(kind),kind);await c.waitForFunction(()=>RitmoConclusion.getState()==='playing');await c.waitForFunction(()=>RitmoConclusion.getState()==='complete');assert.equal(await cueCount(),8);
 await p.close();console.log('PASS',kind,'first visit 4 cues, reused/fresh silent coaching returns, delayed entry, all actions, one-line layout, next genuine outcome 4 cues');
}}finally{await browser.close();await new Promise(r=>host.close(r));await new Promise(r=>child.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
