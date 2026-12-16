const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.RITMO_TEST_BASE || 'http://127.0.0.1:8042/';
const messages={
  positive:'“Nice work. You uncovered the customer’s needs, responded to the concern, and secured a clear next step. I’m highlighting this call as a strong example for the team.”',
  negative:'“Maya hasn’t committed to a next step. Let’s review what concerns were left unresolved and plan a stronger follow-up.”'
};
(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for(const [kind,copy] of Object.entries(messages)){
      const p=await browser.newPage({viewport:{width:1280,height:720}});
      await p.addInitScript(()=>{
        window.entrances=[];
        const animate=Element.prototype.animate;
        Element.prototype.animate=function(...args){
          if(this.matches('.manager')) entrances.push(performance.now());
          return animate.apply(this,args);
        };
        // Reject playback to exercise the visual fallback without a working sound.
        HTMLMediaElement.prototype.play=function(){
          if(this.src.endsWith('/manager.wav'))window.ding=performance.now();
          return Promise.reject(new Error('Muted test'));
        };
      });
      await p.goto(base+kind+'-conclusion/');
      const message=p.locator('#manager-message');
      assert.equal(await p.locator('#open-manager,.manager-prompt').count(),0);
      await p.waitForFunction(()=>RitmoConclusion.getState()==='playing');
      await p.waitForTimeout(5100);
      assert(await message.isHidden());
      await p.waitForFunction(()=>RitmoConclusion.getState()==='complete');
      await p.waitForTimeout(600);
      assert(await message.isVisible());
      assert.equal(await message.locator('p').textContent(),copy);
      assert(await p.evaluate(()=>entrances.length===1 && Math.abs(ding-entrances[0])<50));
      assert(await message.evaluate(e=>e.getBoundingClientRect().bottom<document.querySelector('footer').getBoundingClientRect().top));
      assert.equal(await p.locator('nav button:enabled').count(),4);
      await p.waitForTimeout(800);
      assert(await message.isVisible());
      await p.emulateMedia({reducedMotion:'reduce'});
      await p.evaluate(()=>RitmoConclusion.replay());
      assert(await message.isVisible());
      assert.equal(await p.evaluate(()=>entrances.length),1);
      await p.close();
      console.log('PASS',kind,'automatic reveal, original copy, one entrance with cue, blocked audio, persistence, reduced motion');
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
