// Run with node tests/crm-restoration.cjs. Both origins are fulfilled locally.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const site = 'https://jaze-mag.github.io/ritmo-crm-prototype/';
const player = 'https://player.invalid/';
const read = name => fs.readFileSync(path.join(root, 'docs', name), 'utf8');

async function exercise(browser, outcome) {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    // Simulate a retained Web Object whose window resize event was missed.
    addEventListener('resize', e => e.stopImmediatePropagation(), true);
    window.messages = [];
    addEventListener('message', e => messages.push(e.data));
  });
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url === player) return route.fulfill({contentType:'text/html', body:`
      <style>body{margin:0} iframe{width:1280px;height:720px;border:none}</style>
      <script>
        const values = {RitmoReturnToCustomers:true, RitmoNavigationAction:'',
          RitmoNavigationRequest:'', RitmoAudioActive:false};
        function GetPlayer(){return {GetVar:k=>values[k],SetVar:(k,v)=>values[k]=v}}
        ${read('storyline-parent-handshake.js')}
        ${read('storyline-conclusion-listener.js')}
      </script><iframe id="crm" style="width:0;height:0" src="${site}"></iframe>`});
    if (!url.startsWith(site)) return route.abort();
    const file = url.slice(site.length).split('?')[0].replace(/(^|\/)$/, '$1index.html');
    if (file === 'src/main.js') await new Promise(resolve => setTimeout(resolve, 350));
    return route.fulfill({path:path.join(root, file)});
  });
  await page.goto(player);
  const crm = page.frame({url:site});
  const size = css => page.evaluate(css => document.querySelector('#crm').style.cssText = css, css);
  const stageWidth = width => crm.waitForFunction(w => document.querySelector('#stage').getBoundingClientRect().width === w, width);
  const nonce = () => page.evaluate(() => messages.filter(m => m.type === 'ritmo:connect').at(-1).nonce);
  await crm.waitForFunction(() => messages.some(m => m.type === 'ritmo:ready'));
  assert.equal(await crm.locator('.customer:disabled').count(), 3);
  assert.equal(await crm.evaluate(() => messages.some(m => m.type === 'ritmo:resumeCustomers')), false);
  await page.evaluate(() => RitmoConclusionHost.arrive('customers'));
  await crm.waitForFunction(() => document.querySelectorAll('.customer:enabled').length === 3);
  await size('width:640px;height:360px');
  await stageWidth(640);
  for (const css of ['width:0;height:0','display:none','visibility:hidden;height:0']) {
    await size(css);
    await page.waitForTimeout(100);
    assert.equal(await crm.evaluate(() => document.querySelector('#stage').style.getPropertyValue('--scale')), '0.5');
    await size('');
    await stageWidth(1280);
    await size('width:640px;height:360px');
    await stageWidth(640);
  }
  await size('');
  await stageWidth(1280);
  const original = await nonce();
  await crm.click('[data-customer="maya-patel"]');
  await crm.click('#call-prospect');
  await page.evaluate(() => RitmoConclusionHost.refresh());
  await crm.waitForFunction(() => messages.some(m => m.type === 'ritmo:simulationReceived'));
  await size('display:none');
  await page.evaluate(({site,outcome}) => {
    RitmoConclusionHost.arrive('retry');
    const frame = document.createElement('iframe');
    frame.id = 'outcome';
    frame.src = site + outcome + '-conclusion/';
    document.body.appendChild(frame);
    RitmoConclusionHost.enter(outcome);
  }, {site,outcome});
  await page.frameLocator('#outcome').locator('[data-action=customers]').click();
  await page.waitForFunction(() => values.RitmoNavigationAction === 'customers');
  await crm.waitForFunction(old => messages.some(m => m.type==='ritmo:ready' && m.nonce!==old), original);
  await page.evaluate(({site,original}) => {
    document.querySelector('#crm').contentWindow.postMessage({type:'ritmo:resumeCustomers',nonce:original},new URL(site).origin);
    RitmoConclusionHost.refresh();
  }, {site,original});
  await page.waitForTimeout(250);
  assert.equal(await crm.evaluate(() => document.querySelector('#simulation-exit').hidden), false);
  assert.equal(await crm.evaluate(() => document.querySelector('.viewport').inert), true);
  await page.evaluate(() => { document.querySelector('#outcome').remove(); RitmoConclusionHost.arrive('customers'); });
  await size('width:960px;height:540px');
  await stageWidth(960);
  await crm.locator('#simulation-exit').waitFor({state:'hidden'});
  assert.notEqual(await nonce(), original);
  assert.equal(await crm.locator('.customer:enabled').count(), 3);
  assert.equal(await crm.evaluate(() => document.querySelector('.viewport').inert), false);
  assert.equal(await crm.locator('#notification').isVisible(), false);
  await crm.click('[data-customer="renee-alvarez"]');
  await crm.locator('#call-prospect').waitFor();
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS', outcome, 'delayed zero-size startup, missed resize, hidden reuse, nonce rotation, stale return rejection, active cards');
}

(async () => {
  const browser = await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try { for (const outcome of ['positive','negative']) await exercise(browser, outcome); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
