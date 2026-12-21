(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const intro = $('.intro'), conclusion = $('.conclusion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let assetsLoaded = false;
  let state = 'loading', generation = 0, animations = [], timers = [], sound = true, navigation = null;
  const audio = {whoosh: new Audio('assets/whoosh.wav'), confirmation: new Audio('assets/confirmation.wav'), stage: new Audio('assets/stage.wav'), manager: new Audio('assets/manager.wav')};
  audio.whoosh.volume = .45;
  audio.confirmation.volume = .9;
  audio.stage.volume = .9;
  audio.manager.volume = .9;
  const embedded = window.parent !== window;
  const video = $('.outcome-video');
  const stagePulseAt = 2100; // All outcome offsets start at the crossfade.
  let cancelClip;
  // Remove the retired prompt if an older HTML document is cached.
  $('#audio-start')?.remove();
  function prepareAudio(a) {
    a.preload = 'auto';
    return new Promise((resolve, reject) => {
      let timer;
      const cleanup = () => { clearTimeout(timer); a.removeEventListener('canplaythrough',ready); a.removeEventListener('error',failed); };
      const ready = () => { cleanup(); resolve(); };
      const failed = () => { cleanup(); reject(new Error('Sound asset could not load.')); };
      a.addEventListener('canplaythrough',ready); a.addEventListener('error',failed);
      timer = setTimeout(failed,15000); a.load();
      if (a.readyState === 4) ready();
    });
  }
  function stop(preserveWhoosh = false) {
    generation++;
    cancelClip?.();
    video.pause();
    video.hidden = true;
    animations.forEach(a => a.cancel()); animations = [];
    timers.forEach(clearTimeout); timers = [];
    Object.entries(audio).forEach(([name,a]) => { if (preserveWhoosh === true && name === 'whoosh') return; a.pause(); a.currentTime = 0; });
  }
  function cue(name) {
    if (embedded) { window.RitmoConclusionAudio.cue(name); return; }
    if (sound) audio[name].play().catch(() => { $('#status').textContent = 'Audio unavailable. The animation continues without sound.'; }); }
  function later(callback, delay) { const token = generation; timers.push(setTimeout(() => { if (token === generation) callback(); }, delay)); }
  function animate(element, frames, delay, duration) {
    const animation = element.animate(frames, {delay, duration, fill:'both', easing:'ease-in-out'});
    animations.push(animation);
    return animation;
  }
  function reveal(element, delay, duration = 500, from = {opacity:0}) {
    const animation = animate(element, [from,{opacity:1}], delay, duration);
    if (state === 'complete') animation.onfinish = () => {
      animation.cancel();
      animations = animations.filter(item => item !== animation);
    };
  }
  function complete({notify = false} = {}) {
    if (!notify) window.RitmoConclusionAudio.endRun();
    stop();
    state = 'complete';
    if (intro) intro.hidden = true;
    conclusion.style.opacity = 1;
    conclusion.inert = false;
    document.querySelectorAll('[data-reveal]').forEach(e => { e.style.opacity = 1; });
    $('#manager-message').hidden = false;
    if (notify) {
      // One notification moment for the visual and Storyline's existing audio cue.
      if (!reduced.matches) {
        reveal($('.manager'),0,350,{opacity:0,transform:'translateY(0.8cqw)'});
        reveal($('[data-reveal="navigation"]'),0,350);
      }
      cue('manager');
    }
    $('#status').textContent = 'Conclusion complete. A sales manager update and next-step actions are available.';
  }
  function play(whooshStarted = false) {
    if (state === 'playing' || state === 'loading') return false;
    stop(whooshStarted);
    window.RitmoConclusionAudio.beginRun();
    $('#manager-message').hidden = true;
    state = 'playing';
    $('dialog').close();
    if (intro) intro.hidden = false;
    conclusion.inert = true;
    conclusion.style.opacity = 0;
    document.querySelectorAll('[data-reveal]').forEach(e => { e.style.opacity = 0; });
    if (reduced.matches) { complete(); return true; }
    if (intro) {
      reveal(intro,0,450); reveal($('.intro h1'),250,500); reveal($('.intro i'),500,400); reveal($('.intro p'),650,500);
      if (!whooshStarted) cue('whoosh');
      later(playClip,2800);
    } else playClip();
    return true;
  }
  function playClip() {
    // Each visit owns its listeners, including any pending play() rejection.
    const events = new AbortController();
    const options = {signal:events.signal};
    let watchdog;
    cancelClip = () => {
      clearTimeout(watchdog);
      events.abort();
      cancelClip = null;
    };
    function finish() {
      if (events.signal.aborted) return;
      cancelClip();
      video.pause();
      revealOutcome();
    }
    // Only recover from missing playback progress. Duration never drives the cut.
    function watchProgress() {
      clearTimeout(watchdog);
      watchdog = setTimeout(finish, 6000);
    }
    video.addEventListener('ended', finish, options);
    video.addEventListener('error', finish, options);
    video.addEventListener('timeupdate', watchProgress, options);
    watchProgress();
    video.muted = true;
    if (video.error) video.load();
    video.currentTime = 0;
    video.hidden = false;
    if (intro) {
      video.style.opacity = 0;
      video.addEventListener('playing', () => {
        reveal(video,0,500);
        animate(intro,[{opacity:1},{opacity:0}],0,500);
      }, {once:true,signal:events.signal});
    } else {
      reveal(video,0,400,{opacity:0.35});
    }
    video.play().catch(finish);
  }
  function revealOutcome() {
    reveal(conclusion,0,500);
    ['header','banner','customer','opportunity'].forEach((key,i) => reveal($(`[data-reveal="${key}"]`),200+i*600));
    reveal($('.symbol'),1000,450);
    animate($('.symbol'),[{color:'#315c59'},{color:document.body.dataset.outcome==='positive'?'#fffdf6':'#b37b32'},{color:document.body.dataset.outcome==='positive'?'#153e3b':'#783727'}],1000,650);
    animate($('.pill'),[{boxShadow:'0 0 0 0 transparent'},{boxShadow:`0 0 0 3px ${document.body.dataset.outcome==='positive'?'#79aaa5':'#efae87'}`},{boxShadow:'0 0 0 0 transparent'}],stagePulseAt,650);
    later(() => cue('stage'),stagePulseAt);
    later(() => cue('confirmation'),800); later(() => complete({notify:true}),3800);
  }
  document.querySelectorAll('[data-action]').forEach(button => button.onclick = () => {
    if (state !== 'complete') return;
    const action = button.dataset.action, detail = {action, customerId:'maya-patel', outcome:document.body.dataset.outcome};
    const event = new CustomEvent('ritmo:conclusion-navigation',{detail,cancelable:true});
    if (!window.dispatchEvent(event)) return;
    if (navigation) { navigation(detail); return; }
    window.RitmoConclusionNavigation.send(action);
  });
  $('#dismiss').onclick = () => $('dialog').close();
  function enterVisit(mode) {
    if (!assetsLoaded) return;
    stop(); state='idle';
    if (mode === 'completed') complete();
    else if (mode === 'cinematic') play();
  }
  window.RitmoConclusion = Object.freeze({enterVisit,play,replay:play,skip:complete,getState:()=>state,setNavigation(handler){if(handler!==null && typeof handler!=='function')throw new TypeError('Expected a function or null');navigation=handler;}});
  reduced.addEventListener('change',() => {if(reduced.matches && state==='playing')complete();});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',event=>{if(event.persisted && !embedded){state='idle';play();}});
  const audioReady = embedded || !intro ? Promise.resolve(true) : Promise.all(Object.values(audio).map(prepareAudio)).then(()=>true,()=>false);
  const artwork = intro ? ['assets/conclusion.png','assets/later-that-week.png'] : [];
  Promise.all([intro && document.fonts.ready,...artwork.map(src=>{const img=new Image();img.src=src;return img.decode();}),audioReady]).then(results=>{
    if(state !== 'loading') return;
    assetsLoaded=true;
    state='idle';
    if (embedded) {
      // Wait for the verified host's visit mode before any visuals or audio begin.
      const mode=window.RitmoConclusionNavigation.getPresentation();
      if (mode) enterVisit(mode);
      return;
    }
    // Autoplay policy may silence audio, but never blocks the cinematic sequence.
    play();
  }).catch(()=>{complete();$('#status').textContent='Artwork could not load. Check the assets folder.';});
})();
