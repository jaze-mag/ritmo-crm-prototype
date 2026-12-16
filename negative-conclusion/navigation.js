(() => {
  'use strict';
  const embedded = window.parent !== window;
  const nonce = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8,'0')).join('');
  let origin = null, pending = null, attempts = 0, timer;
  let presentation = null;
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
  function flush() {
    if (!pending || !origin || !navigationReady) return;
    if (pending.visitId !== visitId || Date.now() >= pending.expiresAt || document.hidden) { cancelPending('Navigation expired. Please try again.'); return; }
    if (!dispatched) window.parent.postMessage(pending,origin);
  }
  function tick() {
    if (++attempts > 30) { clearInterval(timer); return; }
    if (!origin || !audioReady || !navigationReady) connect();
    flush(); flushAudio();
  }
  function start() { clearInterval(timer); attempts = 0; tick(); timer = setInterval(tick,1000); }
  window.addEventListener('message', event => {
    if (!embedded || event.source !== window.parent || !event.data || typeof event.data !== 'object') return;
    const data = event.data;
    if (data.type === 'ritmo:requestHandshake') { reconnect(); return; }
    if (data.nonce !== nonce || !/^https?:\/\//.test(event.origin) || (origin && event.origin !== origin)) return;
    if (data.type === 'ritmo:ready') {
      origin = event.origin;
      if (data.audioCues === true && !audioReady) { audioReady = true; console.info('[Ritmo audio] Storyline audio receiver ready.'); }
      if (data.navigationVersion === 2 && typeof data.visitId === 'string' && /^[a-f0-9]{32}$/.test(data.visitId)) {
        if (visitId !== data.visitId && ['cinematic','completed'].includes(data.presentation)) {
          cancelPending(); endAudioRun();
          visitId = data.visitId;
          presentation = data.presentation;
          window.RitmoConclusion?.enterVisit(presentation);
        }
        navigationReady = data.navigationReady === true;
      } else navigationReady = false;
      flushAudio(); flush();
      if (!pending && audioReady && navigationReady) clearInterval(timer);
    }
    if (data.type === 'ritmo:conclusionLeave' && data.visitId === visitId) {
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
    if (!['retry','customers','finish','coaching'].includes(action) || pending || curtain) return;
    if (action === 'customers' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      controls(true);
      const cover = curtain = document.createElement('div');
      cover.style.cssText = 'position:fixed;inset:0;background:#000;z-index:9999';
      document.body.append(cover);
      await cover.animate([{opacity:0},{opacity:1}], {duration:350,easing:'ease-in-out'}).finished;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (curtain !== cover) return; // Left the slide during the fade.
      if (embedded && origin && navigationReady && visitId) {
        // Paint hint only. Access still requires the verified resume message.
        try { sessionStorage.setItem('ritmo.customerFadeUntil', String(Date.now()+15000)); } catch {}
      }
    }
    if (!embedded) {
      if (action === 'customers') { location.assign(new URL('../index.html?ritmoReturn=customers&v=customer-fade-1',location.href)); return; }
      explain(action === 'coaching' ? 'Get Coaching from Alex opens Slide 1.8 — Alex Debrief in the published Storyline project.' : action === 'retry' ? 'Maya retry requires the published Storyline project. A fresh Devlin session reset has not yet been configured.' : 'Finish Experience requires Storyline to open the Ritmo Experience Complete slide.');
      return;
    }
    if (!navigationReady || !visitId || !origin) {
      cancelPending(); reconnect();
      explain('Storyline navigation is not ready. Check the updated receiver, slide-entry trigger and RitmoNavigationRequest variable, then try again.');
      return;
    }
    endAudioRun();
    const emittedAt = Date.now();
    pending = {type:'ritmo:conclusionNavigation',nonce,visitId,requestId:`${nonce}:nav:${++sequence}`,action,customer:'maya',outcome:document.body.dataset.outcome,emittedAt,expiresAt:emittedAt+15000};
    dispatched = false; controls(true);
    deadline = setTimeout(() => {
      const message = dispatched ? 'Storyline received the request, but the destination was not confirmed. Check the jump and arrival triggers.' : 'Storyline did not respond. Check the listener and try again.';
      cancelPending(message); clearInterval(timer); explain(message);
    },15000);
    status('Waiting for Storyline navigation…'); start();
  }});
  window.addEventListener('pagehide',()=>{cancelPending();navigationReady=false;clearInterval(timer);endAudioRun();});
  window.addEventListener('pageshow',event=>{if(event.persisted){cancelPending();reconnect();}});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelPending();navigationReady=false;queuedCues.clear();clearInterval(timer);}
    else if(embedded) reconnect();
  });
  if (embedded) start();
})();
