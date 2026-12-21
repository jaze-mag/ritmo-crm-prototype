// Run with node tests/navigation-readiness.cjs. No published player is required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const basic = read('docs/storyline-parent-handshake.js');
const combined = read('docs/storyline-conclusion-listener.js');
const app = 'https://jaze-mag.github.io/ritmo-crm-prototype/';
const host = 'https://player.invalid/';

async function exercise(browser, kind, basicLast) {
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const scripts = basicLast ? [combined,basic] : [basic,combined];
  await page.addInitScript(() => {
    window.responses = [];
    addEventListener('message', e => responses.push(e.data));
  });
  // Fulfill both origins locally. Hold discovery replies without delaying clicks.
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url === host) return route.fulfill({contentType:'text/html',body:`<script>
      const values = {RitmoAudioActive:false, RitmoAudioWhoosh:'', RitmoAudioManager:'',
        RitmoAudioStage:'', RitmoAudioConfirmation:'', RitmoNavigationAction:'',
        RitmoNavigationRequest:'', RitmoReturnToCustomers:false, CoachingReturnOutcome:'',
        SelectedCustomer:'', SelectedOutcome:'', Sim_CharMood:'neutral', Sim_Score:0, Sim_EvalComplete:false};
      window.values = values;
      window.requests = [];
      window.writes = [];
      function GetPlayer() {return {GetVar:k=>values[k],SetVar:(k,v)=>{
        values[k]=v; if(k==='RitmoNavigationRequest')writes.push(v);
      }}}
      addEventListener('message', e=>{
        if(e.data.type==='test:refresh')RitmoConclusionHost.refresh();
        if(e.data.type==='ritmo:connect' && window.hold)e.stopImmediatePropagation();
        if(e.data.type==='ritmo:conclusionNavigation')requests.push(e.data);
      });
      ${scripts.join(';')}
      RitmoConclusionHost.enter('${kind}');
    </script><iframe width="1280" height="720" src="${app}${kind}-conclusion/"></iframe>`});
    if (!url.startsWith(app)) return route.abort();
    const file = new URL(url).pathname.slice('/ritmo-crm-prototype/'.length);
    return route.fulfill({path:path.join(root,file.endsWith('/') ? file+'index.html' : file)});
  });
  await page.goto(host);
  const child = page.frames().find(f=>f.url().startsWith(app));
  const ready = () => child.waitForFunction(()=>responses.some(m=>m.navigationReady) && RitmoConclusion.getState()==='complete');
  const post = data => page.evaluate(({data,origin})=>document.querySelector('iframe').contentWindow.postMessage(data,origin),
    {data,origin:new URL(app).origin});
  const count = () => page.evaluate(()=>requests.length);
  const click = action => child.locator('[data-action='+action+']').click();
  const busy = () => child.waitForFunction(()=>document.querySelectorAll('nav button:disabled').length===4);
  const release = () => page.evaluate(()=>{window.hold=false;RitmoConclusionHost.refresh()});
  async function refreshClick(action) {
    await page.evaluate(()=>{window.hold=true;RitmoConclusionHost.refresh()});
    await child.waitForFunction(()=>responses.at(-1)?.type==='ritmo:requestHandshake');
    await click(action);
    await busy();
    assert.equal(await child.locator('dialog').isVisible(),false);
  }
  async function enter() {
    await child.evaluate(()=>responses=[]);
    await page.evaluate(kind=>{window.hold=false;RitmoConclusionHost.enter(kind)},kind);
    await ready();
  }
  await ready();
  const first = await child.evaluate(()=>responses.find(m=>m.navigationReady));
  await click('finish');
  await page.waitForFunction(()=>writes.length===1);
  await page.evaluate(()=>RitmoConclusionHost.arrive('finish'));
  await child.waitForFunction(()=>responses.some(m=>m.status==='arrived'));
  for (const action of ['retry','customers','coaching','finish']) {
    await enter();
    const before = await count();
    const valid = await child.evaluate(()=>responses.find(m=>m.navigationReady));
    await refreshClick(action);
    await child.evaluate(valid=>{
      for (let i=0;i<5;i++) RitmoConclusionNavigation.send('finish');
      dispatchEvent(new MessageEvent('message',{source:parent,origin:'https://wrong.invalid',data:valid}));
      postMessage(valid,location.origin); // Wrong source.
    },valid);
    await post({...valid,nonce:'wrong'});
    await post(first); // Retired visit.
    await post({...valid,navigationReady:false});
    await post({type:'ritmo:ready',nonce:valid.nonce});
    await page.waitForTimeout(300);
    assert.equal(await count(),before);
    await release();
    await page.waitForFunction(n=>writes.length===n,before+1);
    await post(valid);
    await post(valid);
    const sent = await page.evaluate(()=>requests.at(-1));
    assert.equal(sent.action,action);
    assert.equal(sent.visitId,valid.visitId);
    await child.waitForFunction(()=>responses.some(m=>m.status==='dispatched'));
    await page.evaluate(action=>RitmoConclusionHost.arrive(action),action);
    await child.waitForFunction(()=>responses.some(m=>m.status==='arrived'));
    assert.equal(await count(),before+1);
  }
  // Request a refresh after the customer curtain has started but before it finishes.
  await enter();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>window.hold=true);
  const prior = await count();
  await child.evaluate(()=>{
    document.querySelector('[data-action=customers]').click();
    parent.postMessage({type:'test:refresh'},'https://player.invalid');
  });
  await child.waitForFunction(()=>document.querySelector('#status').textContent.includes('Reconnecting'));
  assert.equal(await count(),prior);
  await release();
  await child.waitForFunction(()=>responses.some(m=>m.status==='dispatched'));
  assert.equal(await count(),prior+1);
  await page.evaluate(()=>RitmoConclusionHost.arrive('customers'));
  await child.waitForFunction(()=>responses.some(m=>m.status==='arrived'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await enter();
  const before = await count();
  await refreshClick('retry');
  await page.evaluate(()=>RitmoConclusionHost.leave());
  await child.waitForFunction(()=>responses.some(m=>m.type==='ritmo:conclusionLeave'));
  await enter();
  await refreshClick('coaching');
  const old = await child.evaluate(()=>responses.find(m=>m.navigationReady));
  await post({...old,visitId:'f'.repeat(32)});
  await post(old);
  await child.waitForFunction(()=>document.querySelector('nav button:enabled'));
  assert.equal(await count(),before);
  await enter();
  await page.evaluate(()=>{delete values.RitmoNavigationRequest; RitmoConclusionHost.refresh()});
  await child.waitForFunction(()=>responses.some(m=>m.navigationReady===false && m.visitId));
  await click('finish');
  await busy();
  await child.locator('dialog[open]').waitFor({timeout:8000});
  assert.match(await child.locator('#destination').innerText(),/Could not reconnect/);
  await child.click('#dismiss');
  await child.evaluate(()=>responses=[]);
  await page.evaluate(()=>{values.RitmoNavigationRequest='';RitmoConclusionHost.refresh()});
  await child.waitForFunction(()=>responses.filter(m=>m.navigationReady).length>0);
  await page.waitForTimeout(200);
  assert.equal(await count(),before);
  await click('finish');
  await page.waitForFunction(n=>writes.length===n,before+1);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',kind,basicLast?'basic last':'basic first','refresh, invalid replies, all actions, cancellation, timeout and retry');
}
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for(const kind of ['positive','negative'])for(const basicLast of [true,false])await exercise(browser,kind,basicLast);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
