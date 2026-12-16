const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.RITMO_TEST_BASE||'http://127.0.0.1:8035/';
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for(const width of [1280,640]){
      const page=await browser.newPage({viewport:{width,height:width*9/16},reducedMotion:width===640?'reduce':'no-preference'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base);
      await page.waitForSelector('.customer');
      assert.equal(await page.locator('.customer:disabled').count(),3);
      assert.equal(await page.locator('.customer-lock:visible').count(),3);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#overview-title');
      assert.deepEqual(await page.locator('.capability h4').allTextContents(),['Benefit 1: See everything in one place','Benefit 2: Keep projects moving','Benefit 3: Spend less time chasing updates']);
      await page.evaluate(()=>document.fonts.ready);
      assert(await page.locator('.overview-panel').evaluate(e=>e.scrollHeight<=e.clientHeight));
      await page.waitForTimeout(300);
      await page.screenshot({path:'/tmp/role-'+width+'.png'});
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#notification');
      await page.screenshot({path:'/tmp/dashboard-'+width+'.png'});
      for(const url of [null,base,base+'?ritmoReturn=customers']){
        if(url)await page.goto(url);
        await page.waitForSelector('.customer:enabled');
        assert.equal(await page.locator('.customer:enabled').count(),3);
        assert.equal(await page.locator('.customer-lock:visible').count(),0);
        for(const id of ['daniel-brooks','renee-alvarez','maya-patel']){
          await page.click('[data-customer="'+id+'"]');
          await page.waitForSelector('#call-prospect');
          assert.equal(await page.locator('#call-prospect').isEnabled(),true);
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('PASS overview, Maya access, all briefs and returns',width);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
