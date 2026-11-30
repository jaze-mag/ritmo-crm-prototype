/* Add alongside the existing CRM listener/handshake in the SAME immediate parent.
   Run on the CRM and BOTH conclusion Web Object slides. Does not replace bridge.js.
   GetPlayer must be available here. See conclusion-navigation.md for triggers. */
(() => {
  if (window.ritmoConclusionListenerInstalled) return;
  window.ritmoConclusionListenerInstalled = true;
  const prototypeOrigin = 'https://jaze-mag.github.io';
  const connections = new WeakMap();
  window.addEventListener('message', event => {
    if (event.origin !== prototypeOrigin) return;
    const frame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === event.source);
    if (!frame) return;
    let url;
    try { url = new URL(frame.src,location.href); } catch { return; }
    if (url.origin !== prototypeOrigin || !url.pathname.startsWith('/ritmo-crm-prototype/')) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    const reply = message => event.source.postMessage(message,event.origin);
    const player = typeof GetPlayer === 'function' ? GetPlayer() : null;
    if (data.type === 'ritmo:connect' && /^[a-f0-9]{32}$/.test(data.nonce)) {
      let connection = connections.get(event.source);
      if (!connection || connection.nonce !== data.nonce) {
        connection = {nonce:data.nonce,requests:new Map(),audioSeen:new Set()}; connections.set(event.source,connection);
      }
      const audioCues = !!player && player.GetVar('RitmoAudioActive') === true &&
        ['Whoosh','Confirmation','Stage','Manager'].every(name => typeof player.GetVar('RitmoAudio'+name) === 'string');
      reply({type:'ritmo:ready',nonce:data.nonce,audioCues});
      if (player?.GetVar('RitmoReturnToCustomers') === true) reply({type:'ritmo:resumeCustomers',nonce:data.nonce});
      return;
    }
    const connection = connections.get(event.source);
    if (data.type === 'ritmo:audioCue') {
     const route = url.pathname.match(/\/(positive|negative)-conclusion\/(index.html)?$/);
     const variables = {whoosh:'RitmoAudioWhoosh',confirmation:'RitmoAudioConfirmation',stage:'RitmoAudioStage',manager:'RitmoAudioManager'};
     const variable = Object.prototype.hasOwnProperty.call(variables,data.cue) ? variables[data.cue] : null;
     if (!connection || data.nonce !== connection.nonce || !route || data.outcome !== route[1] || !variable ||
         !player || player.GetVar('RitmoAudioActive') !== true || !frame.getClientRects().length ||
         getComputedStyle(frame).visibility !== 'visible' || document.hidden ||
         typeof data.runId !== 'string' || !data.runId.startsWith(data.nonce+':') ||
         !/^[1-9]\d*$/.test(data.runId.slice(data.nonce.length+1)) ||
         data.eventId !== `${data.runId}:${data.cue}` || !Number.isFinite(data.emittedAt) ||
         Date.now()-data.emittedAt > 2000 || data.emittedAt-Date.now() > 1000 ||
         connection.audioSeen.has(data.eventId) || typeof player.GetVar(variable) !== 'string') return;
     connection.audioSeen.add(data.eventId);
     try { player.SetVar(variable,data.eventId); }
     catch (error) { console.error('[Ritmo audio] Storyline variable trigger failed.',error); }
     return;
   }
    if (!connection || data.nonce !== connection.nonce || data.type !== 'ritmo:conclusionNavigation' ||
        !/\/(positive|negative)-conclusion\/(index.html)?$/.test(url.pathname) ||
        !['retry','customers','finish'].includes(data.action) || data.customer !== 'maya' ||
        !['positive','negative'].includes(data.outcome) || data.requestId !== data.nonce+':1') return;
    const ack = accepted => reply({type:'ritmo:conclusionNavigationReceived',nonce:data.nonce,requestId:data.requestId,accepted});
    if (connection.requests.has(data.requestId)) { ack(connection.requests.get(data.requestId)); return; }
    if (!player) { ack(false); return; }
    // Set the routing variable LAST; Storyline variable-change triggers own navigation.
    try {
      if (typeof player.GetVar('RitmoAudioActive') === 'boolean') player.SetVar('RitmoAudioActive',false);
      player.SetVar('RitmoNavigationAction','');
      if (data.action === 'customers') player.SetVar('RitmoReturnToCustomers',true);
      if (data.action === 'retry') {
        player.SetVar('SelectedCustomer','maya');
        player.SetVar('SelectedOutcome','');
        player.SetVar('Sim_CharMood','neutral');
        player.SetVar('Sim_Score',0);
        player.SetVar('Sim_EvalComplete',false);
        // These resets do NOT reset a Devlin session. Host reset integration is still required.
      }
      connection.requests.set(data.requestId,true);
      ack(true);
      player.SetVar('RitmoNavigationAction',data.action);
    } catch (error) {
      connection.requests.set(data.requestId,false); ack(false);
      console.error('[Ritmo conclusion] Host navigation setup failed.',error);
    }
  });
  const request = frame => {
    try { const url = new URL(frame.src,location.href);
      if (url.origin === prototypeOrigin && url.pathname.startsWith('/ritmo-crm-prototype/')) frame.contentWindow.postMessage({type:'ritmo:requestHandshake'},prototypeOrigin);
    } catch {}
  };
  document.querySelectorAll('iframe').forEach(request);
  document.addEventListener('load',event=>{if(event.target.tagName==='IFRAME')request(event.target);},true);
})();
