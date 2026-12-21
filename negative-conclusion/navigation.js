(() => {
  'use strict';
  const embedded = window.parent !== window;
  const nonce = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8,'0')).join('');
  let origin = null, pending = null, attempts = 0, timer;
  let presentation = null;
  const retiredVisits = new Set();
  const recoveryMs = 4000;
  let waiting = null;
  let visitId = null, sequence = 0, navigationReady = false, deadline, dispatched = false;
  let audioReady = false, run = 0, activeRun = null;
  const queuedCues = new Map(), emittedCues = new Set();
  const cueNames = ['whoosh','confirmation','stage','manager'];
  const cueMaxAge = 2000;
  function endAudioRun() { activeRun = null; queuedCues.clear(); emittedCues.clear(); }
  function flushAudio() {
    for (const [id,message] of queuedCues) {
      if (message.runId !== activeRun || pending || document.hidden || Date.now() - message.emittedAt > cueMaxAge) {
        queuedCues.delete(id); continue;
      }
      if (origin && audioReady) {
        window.parent.postMessage(message,origin);
        queuedCues.delete(id);
      }
    }
  }
  window.RitmoConclusionAudio = Object.freeze({
    beginRun() { endAudioRun(); activeRun = `${nonce}:${++run}`; },
    endRun: endAudioRun,
    cue(cue) {
      if (!embedded || !activeRun || pending || document.hidden || !cueNames.includes(cue) || emittedCues.has(cue)) return;
      emittedCues.add(cue);
      const eventId = `${activeRun}:${cue}`;
      queuedCues.set(eventId,{type:'ritmo:audioCue',nonce,runId:activeRun,eventId,cue,outcome:document.body.dataset.outcome,emittedAt:Date.now()});
      flushAudio();
    }
  });
  const status = text => { document.querySelector('#status').textContent = text; console.info('[Ritmo conclusion]',text); };
  function explain(text) { document.querySelector('#destination').textContent = text; document.querySelector('dialog').showModal(); }
  function controls(disabled) { document.querySelectorAll('[data-action]').forEach(b => b.disabled = disabled); }
  let curtain;
  function clearCurtain() {
    curtain?.remove();
    curtain = null;
  }
  function cancelPending(reason) {
    waiting = null;
    clearCurtain();
    if (pending && origin) window.parent.postMessage({type:'ritmo:cancelNavigation',nonce,visitId:pending.visitId,requestId:pending.requestId},origin);
    pending = null; dispatched = false; clearTimeout(deadline); controls(false);
    if (reason) {
      try { sessionStorage.removeItem('ritmo.customerFadeUntil'); } catch {}
      status(reason);
    }
  }
  function reconnect() { navigationReady = false; start(); }
  function connect() { if (embedded) window.parent.postMessage({type:'ritmo:connect',nonce},'*'); }
  function recoveryExpired() {
    if (!waiting) return;
    const message = 'Could not reconnect to Storyline. Please try again. If this continues, check the slide entry and navigation variables.';
    cancelPending(message);
    clearInterval(timer);
    explain(message);
  }
  function resumeNavigation() {
    if (!waiting || !navigationReady || !origin || !visitId) return;
    if (waiting.visitId !== visitId || document.hidden) { cancelPending(); return; }
    if (Date.now() >= waiting.expiresAt) { recoveryExpired(); return; }
    const {action} = waiting;
    waiting = null;
    clearTimeout(deadline);
    if (curtain) dispatch(action);
    else window.RitmoConclusionNavigation.send(action);
  }
  function waitForReadiness(action) {
    // Hold only the action. Allocate a request ID after this visit is verified.
    controls(true);
    waiting = {action, visitId, expiresAt:Date.now()+recoveryMs};
    deadline = setTimeout(recoveryExpired,recoveryMs);
    status('Reconnecting to Storyline…');
    reconnect();
  }
  function tick() {
    if (++attempts > 30) { clearInterval(timer); return; }
    if (!origin || !audioReady || !navigationReady) connect();
    flushAudio();
  }
  function start() { clearInterval(timer); attempts = 0; tick(); timer = setInterval(tick,1000); }
  window.addEventListener('message', event => {
    if (!embedded || event.source !== window.parent || !event.data || typeof event.data !== 'object') return;
    const data = event.data;
    if (origin && event.origin !== origin) return;
    if (data.type === 'ritmo:requestHandshake') { reconnect(); return; }
    if (data.nonce !== nonce || !/^https?:\/\//.test(event.origin)) return;
    if (data.type === 'ritmo:ready') {
      origin = event.origin;
      if (data.audioCues === true && !audioReady) { audioReady = true; console.info('[Ritmo audio] Storyline audio receiver ready.'); }
      // A nonce-only ready from the CRM adapter has no navigation authority.
      if (data.navigationVersion !== undefined) {
        if (retiredVisits.has(data.visitId)) return;
        const valid = data.navigationVersion === 2 && typeof data.visitId === 'string' &&
          /^[a-f0-9]{32}$/.test(data.visitId) && ['cinematic','completed'].includes(data.presentation);
        if (valid && visitId !== data.visitId) {
          if (visitId) retiredVisits.add(visitId);
          cancelPending(); endAudioRun();
          visitId = data.visitId;
          presentation = data.presentation;
          window.RitmoConclusion?.enterVisit(presentation);
        }
        navigationReady = valid && data.navigationReady === true;
        if (navigationReady) resumeNavigation();
      }
      flushAudio();
      if (!pending && audioReady && navigationReady) clearInterval(timer);
    }
    if (data.type === 'ritmo:conclusionLeave' && visitId && data.visitId === visitId) {
      retiredVisits.add(visitId);
      visitId = presentation = null;
      cancelPending(); navigationReady = false; clearInterval(timer); endAudioRun();
    }
    if (data.type === 'ritmo:conclusionNavigationReceived' && pending && data.requestId === pending.requestId && data.visitId === pending.visitId) {
      if (data.accepted === true && data.status === 'arrived') {
        pending = null; dispatched = false; clearTimeout(deadline); clearInterval(timer); controls(false);
        clearCurtain();
        status('Destination slide confirmed.');
      } else if (data.accepted === true && data.status === 'dispatched') {
        dispatched = true; clearInterval(timer);
        status('Storyline updates applied; waiting for destination slide.');
      } else if (data.accepted === false) {
        cancelPending('Navigation rejected. You can try again.'); clearInterval(timer);
        explain(data.reason || 'Check the Storyline navigation variables and triggers, then try again.');
      }
    }
  });
  window.RitmoConclusionNavigation = Object.freeze({getPresentation:()=>presentation,async send(action) {
    if (!['retry','customers','finish','coaching'].includes(action) || pending || waiting || curtain || document.hidden) return;
    if (embedded && (!navigationReady || !visitId || !origin)) return waitForReadiness(action);
    if (action === 'customers' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      controls(true);
      const cover = curtain = document.createElement('div');
      cover.style.cssText = 'position:fixed;inset:0;background:#000;z-index:9999';
      document.body.append(cover);
      await cover.animate([{opacity:0},{opacity:1}], {duration:350,easing:'ease-in-out'}).finished;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (curtain !== cover) return; // Left the slide during the fade.
    }
    if (!embedded) {
      if (action === 'customers') { location.assign(new URL('../index.html?ritmoReturn=customers&v=customer-fade-1',location.href)); return; }
      explain(action === 'coaching' ? 'Get Coaching from Alex opens Slide 1.8 — Alex Debrief in the published Storyline project.' : action === 'retry' ? 'Maya retry requires the published Storyline project. A fresh Devlin session reset has not yet been configured.' : 'Finish Experience requires Storyline to open the Ritmo Experience Complete slide.');
      return;
    }
    // A refresh may also start during the customer fade.
    if (!navigationReady) return waitForReadiness(action);
    dispatch(action);
  }});
  function dispatch(action) {
    clearInterval(timer);
    if (action === 'customers' && curtain) {
      // Paint hint only. Access still requires the verified resume message.
      try { sessionStorage.setItem('ritmo.customerFadeUntil', String(Date.now()+15000)); } catch {}
    }
    endAudioRun();
    const emittedAt = Date.now();
    pending = {type:'ritmo:conclusionNavigation',nonce,visitId,requestId:`${nonce}:nav:${++sequence}`,action,customer:'maya',outcome:document.body.dataset.outcome,emittedAt,expiresAt:emittedAt+15000};
    dispatched = false; controls(true);
    deadline = setTimeout(() => {
      const message = dispatched ? 'Storyline received the request, but the destination was not confirmed. Check the jump and arrival triggers.' : 'Storyline did not respond. Check the listener and try again.';
      cancelPending(message); clearInterval(timer); explain(message);
    },15000);
    status('Waiting for Storyline navigation…');
    window.parent.postMessage(pending,origin);
  }
  window.addEventListener('pagehide',()=>{cancelPending();navigationReady=false;clearInterval(timer);endAudioRun();});
  window.addEventListener('pageshow',event=>{if(event.persisted){cancelPending();reconnect();}});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelPending();navigationReady=false;queuedCues.clear();clearInterval(timer);}
    else if(embedded) reconnect();
  });
  if (embedded) start();
})();
