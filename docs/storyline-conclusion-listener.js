/* REPLACE the prior combined conclusion receiver on all slides using it.
   Keep the independent CRM launchSimulation listener and Devlin bridge unchanged.
   See navigation-reliability.md for enter()/arrive() slide triggers. */
(() => {
  if (window.RitmoConclusionHost?.version === 2 && window.RitmoConclusionHost.coachingReturn === true) { window.RitmoConclusionHost.refresh(); return; }
  if (window.ritmoConclusionListenerInstalled) {
    console.error('[Ritmo navigation] An older combined listener is installed. Republish with the replacement and reload the player.'); return;
  }
  window.ritmoConclusionListenerInstalled = true;
  const prototypeOrigin = 'https://jaze-mag.github.io';
  const connections = new WeakMap();
  let active = null, lastNavigation = null;
  // RitmoReturnToCustomers persists. Only a CRM visit may resume a handoff.
  let customersActive = false;
  const randomId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
  const getPlayer = () => typeof GetPlayer === 'function' ? GetPlayer() : null;
  const frameUrl = frame => { try { const u = new URL(frame.src,location.href); return u.origin === prototypeOrigin && u.pathname.startsWith('/ritmo-crm-prototype/') ? u : null; } catch { return null; } };
  const visible = frame => frame.isConnected && frame.getClientRects().length && getComputedStyle(frame).visibility === 'visible' && !document.hidden;
  function reply(source,message) { try { source.postMessage(message,prototypeOrigin); } catch (error) { console.info('[Ritmo navigation] Destination frame unavailable.',error); } }
  function ack(record,accepted,status,reason) {
    reply(record.source,{type:'ritmo:conclusionNavigationReceived',nonce:record.nonce,visitId:record.visitId,requestId:record.requestId,accepted,status,reason});
  }
  function request(frame) { if (frameUrl(frame)) reply(frame.contentWindow,{type:'ritmo:requestHandshake'}); }
  function refresh() { document.querySelectorAll('iframe').forEach(request); }
  function leave() {
    customersActive=false;
    if(active?.source) {
      const connection=connections.get(active.source);
      if(connection)reply(active.source,{type:'ritmo:conclusionLeave',nonce:connection.nonce,visitId:active.id});
    }
    active=null;
  }
  window.RitmoConclusionHost = Object.freeze({version:2,coaching:true,coachingReturn:true,refresh,
    enter(outcome) {
      if(!['positive','negative'].includes(outcome))throw new TypeError('Expected positive or negative.');
      leave(); lastNavigation=null;
      const p=getPlayer();
      const returning=p?.GetVar('RitmoReturningFromCoaching')===true && p.GetVar('CoachingReturnOutcome')===outcome;
      // Consume the one-shot flag on entry, not on each iframe handshake.
      if(p && typeof p.GetVar('RitmoReturningFromCoaching')==='boolean')p.SetVar('RitmoReturningFromCoaching',false);
      if(p && typeof p.GetVar('RitmoAudioActive')==='boolean')p.SetVar('RitmoAudioActive',!returning);
      active={id:randomId(),outcome,source:null,presentation:returning?'completed':'cinematic'}; refresh();
      console.info('[Ritmo navigation] Entered conclusion',outcome,active.id);
    },
    leave,
    arrive(action) {
      if(!['retry','customers','finish','coaching'].includes(action))throw new TypeError('Expected retry, customers, finish or coaching.');
      const p=getPlayer(), record=lastNavigation;
      if(record && record.action===action && p?.GetVar('RitmoNavigationRequest')===record.requestId && record.status!=='cancelled') {
        record.status='arrived'; ack(record,true,'arrived');
        console.info('[Ritmo navigation] Destination confirmed',action,record.requestId);
      } else console.info('[Ritmo navigation] Destination entered without a matching pending conclusion request.',action);
      if(p && typeof p.GetVar('RitmoAudioActive')==='boolean')p.SetVar('RitmoAudioActive',false);
      leave(); lastNavigation=null;
      customersActive=action==='customers';
      refresh();
    }
  });
  window.addEventListener('message', event => {
    if (event.origin !== prototypeOrigin) return;
    const frame = [...document.querySelectorAll('iframe')].find(f => f.contentWindow === event.source);
    if (!frame) return;
    const url = frameUrl(frame); if(!url) return;
    const data=event.data; if(!data || typeof data!=='object')return;
    const player=getPlayer();
    const crm = /^\/ritmo-crm-prototype\/(index\.html)?$/.test(url.pathname);
    if(data.type==='ritmo:connect' && typeof data.nonce==='string' && /^[a-f0-9]{32}$/.test(data.nonce)) {
      let connection=connections.get(event.source);
      if(!connection || connection.nonce!==data.nonce){connection={nonce:data.nonce,requests:new Map(),audioSeen:new Set()};connections.set(event.source,connection);}
      const route=url.pathname.match(/\/(positive|negative)-conclusion\/(index.html)?$/);
      const eligible=active && route?.[1]===active.outcome && visible(frame);
      const previousFrame=active?.source && [...document.querySelectorAll('iframe')].find(f=>f.contentWindow===active.source);
      if(eligible && (!active.source || !previousFrame || !visible(previousFrame)))active.source=event.source;
      const selected=eligible && active.source===event.source;
      const audioCues=!!player && player.GetVar('RitmoAudioActive')===true && ['Whoosh','Confirmation','Stage','Manager'].every(name=>typeof player.GetVar('RitmoAudio'+name)==='string');
      const navigationReady=!!selected && !!player && typeof player.GetVar('RitmoNavigationAction')==='string' && typeof player.GetVar('RitmoNavigationRequest')==='string';
      reply(event.source,{type:'ritmo:ready',nonce:data.nonce,audioCues,navigationVersion:2,presentation:selected?active.presentation:null,visitId:selected?active.id:null,navigationReady});
      if(customersActive && crm && player?.GetVar('RitmoReturnToCustomers')===true)reply(event.source,{type:'ritmo:resumeCustomers',nonce:data.nonce});
      return;
    }
    const connection=connections.get(event.source);
    if(crm && connection && data.type==='ritmo:launchSimulation' && data.transitionComplete===true &&
       ['maya','daniel','renee'].includes(data.customer)) {
      customersActive=false;
      return; // The independent launch listener still owns simulation routing.
    }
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
    if(!connection || data.nonce!==connection.nonce)return;
    if(data.type==='ritmo:cancelNavigation') {
      const record=connection.requests.get(data.requestId);
      if(record && record.visitId===data.visitId && record.status!=='arrived')record.status='cancelled';
      return;
    }
    if(data.type!=='ritmo:conclusionNavigation')return;
    const route=url.pathname.match(/\/(positive|negative)-conclusion\/(index.html)?$/);
    if(!route || data.outcome!==route[1] || !['retry','customers','finish','coaching'].includes(data.action) || data.customer!=='maya' ||
       typeof data.requestId!=='string' || !data.requestId.startsWith(data.nonce+':nav:') || !/^[1-9]\d*$/.test(data.requestId.slice(data.nonce.length+5)))return;
    const record={...data,source:event.source,status:'processing'};
    const reject=reason=>ack(record,false,'rejected',reason);
    if(!active || data.visitId!==active.id || active.source!==event.source || active.outcome!==data.outcome || !visible(frame)) { reject('This conclusion visit is no longer active.'); return; }
    if(!Number.isFinite(data.emittedAt) || data.emittedAt>Date.now()+1000 || data.expiresAt!==data.emittedAt+15000 || Date.now()>=data.expiresAt) { reject('This navigation request expired. Please try again.'); return; }
    const previous=connection.requests.get(data.requestId);
    if(previous) {
      if(previous.status==='processing')return;
      ack(previous,['dispatched','arrived'].includes(previous.status),previous.status,previous.reason);return;
    }
    if(!player || typeof player.GetVar('RitmoNavigationAction')!=='string' || typeof player.GetVar('RitmoNavigationRequest')!=='string') { reject('Define RitmoNavigationAction and RitmoNavigationRequest as Text variables.'); return; }
    if(data.action==='customers' && typeof player.GetVar('RitmoReturnToCustomers')!=='boolean') { reject('Define RitmoReturnToCustomers as a True/False variable.'); return; }
    if(data.action==='retry' && !(typeof player.GetVar('SelectedCustomer')==='string' && typeof player.GetVar('SelectedOutcome')==='string' && typeof player.GetVar('Sim_CharMood')==='string' && typeof player.GetVar('Sim_Score')==='number' && typeof player.GetVar('Sim_EvalComplete')==='boolean')) { reject('Check the five Maya simulation variables and their types.'); return; }
    if(data.action==='coaching' && typeof player.GetVar('CoachingReturnOutcome')!=='string') { reject('Define CoachingReturnOutcome as a Text variable.'); return; }
    connection.requests.set(data.requestId,record);
    // Bound per-document bookkeeping; old visit IDs and deadlines still reject stale requests.
    if(connection.requests.size>100)connection.requests.delete(connection.requests.keys().next().value);
    try {
      const set=(key,value)=>{player.SetVar(key,value);if(player.GetVar(key)!==value)throw new Error('Variable update failed: '+key);};
      if(data.action==='coaching')set('CoachingReturnOutcome',data.outcome);
      if(data.action==='customers')set('RitmoReturnToCustomers',true);
      if(data.action==='retry') {
        set('SelectedCustomer','maya');set('SelectedOutcome','');set('Sim_CharMood','neutral');set('Sim_Score',0);set('Sim_EvalComplete',false);
        // These are Storyline variable resets, NOT a Devlin session reset.
      }
      set('RitmoNavigationAction',data.action);
      if(typeof player.GetVar('RitmoAudioActive')==='boolean')set('RitmoAudioActive',false);
      lastNavigation=record;
      // The request variable, written LAST, is the new Storyline jump-trigger event.
      player.SetVar('RitmoNavigationRequest',data.requestId);
      if(record.status==='arrived')return; // Destination trigger can run synchronously.
      if(player.GetVar('RitmoNavigationRequest')!==data.requestId)throw new Error('Navigation request variable was not retained.');
      record.status='dispatched';ack(record,true,'dispatched');
    } catch(error) {
      record.status='rejected';record.reason='Storyline updates failed: '+error.message;
      if(lastNavigation===record)lastNavigation=null;
      ack(record,false,'rejected',record.reason);console.error('[Ritmo navigation]',error);
    }
  });
  document.addEventListener('load',event=>{if(event.target.tagName==='IFRAME')request(event.target);},true);
  refresh();
})();
