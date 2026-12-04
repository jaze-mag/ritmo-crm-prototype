# Navigation reliability — required Storyline migration

**Latest staged return behavior:** follow [coaching-return-setup.md](coaching-return-setup.md) for the one-shot return flag and replacement receiver. Embedded conclusions now require its explicit visit mode before starting.

For the optional fourth **Get Coaching from Alex** action and Slide 1.8 migration, follow [alex-coaching-setup.md](alex-coaching-setup.md). The receiver in this repository includes that staged extension; the original three-action migration below remains applicable.

The web code is updated, but the host must migrate to the **v2 combined receiver and request-based triggers together**. New navigation deliberately requires v2 readiness. An old receiver continues to support existing audio but cannot route the new request IDs reliably. Do not interpret a successful browser mock-player test as Review 360 verification.

## Findings and scope

Positive and negative navigation scripts are identical, and both action bindings use the same shared implementation. No negative-only mapping or path exclusion was found. The verified defects were retained pending/disabled state in reused Web Objects, a constant request ID, acknowledgements before the navigation variable write, permanently rejected IDs, no recoverable timeout, and requests surviving the old visit. These are fixed for both outcomes. A missing or incorrectly scoped negative-slide jump trigger remains a host-side possibility; we cannot inspect your .story trigger configuration remotely.

Audio cue payloads, timing, receiver validation/deduplication and the four audio-layer triggers are unchanged. Existing animation functions and assets are unchanged. Re-entering a reused conclusion invokes the existing replay API once for the new visit, with new audio run IDs. A handshake refresh within the SAME visit does not replay the animation.

## Rollout order

This change is staged on `prototype/ritmo-crm-v2`. The live Pages branch is intentionally not switched as part of this commit: the currently working host uses the old navigation protocol. Prepare the receiver and trigger migration in the editable Storyline project first. Publish the matching V2 web runtime and revised Storyline course together, then test a fresh Review tab. Do not evaluate navigation with a mixture of old receiver/new web code or new receiver/old web code. Existing audio payloads remain compatible, but navigation must migrate as a pair.

## 1. Variables

| Variable | Type | Default / rule |
|---|---|---|
| RitmoNavigationAction | Text | blank; keep existing |
| RitmoNavigationRequest | Text | blank; **NEW** |
| RitmoReturnToCustomers | True/False | False; keep existing; do not clear when returning to CRM |

Keep the five audio variables and existing SelectedCustomer, SelectedOutcome, Sim_CharMood, Sim_Score and Sim_EvalComplete variables/types. No audio-variable resets or audio-trigger changes are required. Do not clear RitmoNavigationRequest on the destination: arrival confirmation uses it. Each action writes a new ID so repeating the same action still triggers navigation.

## 2. Replace the combined receiver

Replace every prior copy of the combined conclusion listener with the full **[storyline-conclusion-listener.js](storyline-conclusion-listener.js)**. Install it on Slide 1.3, both conclusion slides, and before the arrival calls on Slides 1.4 and 1.7. It must run in the same immediate parent window/context as the working bridge, with GetPlayer available.

Keep the separate CRM launchSimulation/handshake adapter and Devlin bridge unchanged. Do not add a second combined receiver beside an old anonymous listener. Republish and reload the Review player in a fresh tab: the new code explicitly refuses to coexist with an already-installed old combined receiver. Rerunning the v2 receiver is safe and refreshes existing iframe handshakes; it does not accumulate listeners or capture a stale GetPlayer instance.

## 3. Conclusion slide-entry triggers (BOTH slides)

On the **positive conclusion**, in this order when the base-slide timeline starts:

1. Keep your existing `RitmoAudioActive = True` trigger.
2. Execute the full updated combined receiver script.
3. Execute:

```js
window.RitmoConclusionHost.enter('positive');
```

On the **negative conclusion**, use the identical steps but:

```js
window.RitmoConclusionHost.enter('negative');
```

Run enter once per actual slide entry, including revisits. Do not call it for layer changes, every handshake, or a repeating timeline event. Configure/test revisits so these entry triggers run again (use **Reset to initial state** for the conclusion slide if necessary). A new entry creates a random visit token, clears old pending UI state, and replays a retained conclusion using its existing animation. The Web Object may be new or reused; both are supported. Pagehide/visibility transitions also cancel pending requests, but those browser events alone do NOT reliably identify Storyline slide changes. The enter/arrival triggers are required.

## 4. Replace the THREE jump triggers on BOTH conclusion base slides

Disable/delete ONLY the old conclusion navigation jump triggers driven by **RitmoNavigationAction changing**. Do not leave both old and new triggers enabled. Do not change simulation evaluation/outcome branching or the four audio triggers.

Create these triggers, all using **When variable RitmoNavigationRequest changes**:

| Action | Destination | Conditions (AND) |
|---|---|---|
| Jump to slide | **1.7 — Ritmo Experience Complete** | RitmoNavigationRequest is not blank; RitmoNavigationAction equals `finish` |
| Jump to slide | **1.3 — UI w/ 3 Customers** | RitmoNavigationRequest is not blank; RitmoNavigationAction equals `customers` |
| Jump to slide | **1.4 — Maya – AI Convo** | RitmoNavigationRequest is not blank; RitmoNavigationAction equals `retry` |

The retry row tests navigation ONLY; it is not a fresh Devlin attempt yet. Do not route retry through Slide 1.3, a black transition layer, or a CRM launchSimulation variable trigger. If using the direct retry jump for review, explicitly treat it as routing-only until Devlin reset is implemented.

Audit both conclusion slides for additional old/unconditional jumps responding to SelectedCustomer, SelectedOutcome, a blank navigation action, or timeline start. Do not remove the working CRM's own customer-launch triggers or the simulation's positive/negative outcome branching. The new receiver sets all prerequisite state, then RitmoNavigationAction, and writes RitmoNavigationRequest LAST. It reads the required variable values back before acknowledging dispatch.

## 5. Destination arrival triggers

On each destination slide, when its base timeline starts, execute the updated receiver first (safe if already installed), then the corresponding call:

**Slide 1.3 — customer selection:**
```js
window.RitmoConclusionHost.arrive('customers');
```

**Slide 1.4 — Maya:**
```js
window.RitmoConclusionHost.arrive('retry');
```

**Slide 1.7 — completion:**
```js
window.RitmoConclusionHost.arrive('finish');
```

A first course entry or CRM-origin launch without a conclusion request simply logs that there is no matching request; it does not reset simulation state. Arrival preserves RitmoReturnToCustomers and restores the existing host-to-CRM unlock signal. It disables conclusion audio and invalidates the old conclusion visit.

For any additional custom exits from a conclusion, call `window.RitmoConclusionHost.leave()` immediately before that jump. This cancels the old client request and invalidates its visit. Do NOT call leave before the three new request-based jumps: their destination arrive calls handle invalidation and confirmation. Browser visibility checks are supplementary, not a substitute for these course triggers.

## 6. Message protocol and recovery

The existing connect/ready nonce handshake and actual parent-origin validation are retained. The updated ready response adds `navigationVersion: 2`, `visitId` and `navigationReady`. Navigation is ready only for the active, visible matching outcome iframe with the required Text variables defined. Audio readiness is independent.

```js
{
  type: 'ritmo:conclusionNavigation',
  nonce: '<document nonce>',
  visitId: '<host-generated visit token>',
  requestId: '<nonce>:nav:1', // increments for every NEW action
  action: 'finish', // customers | retry
  customer: 'maya',
  outcome: 'positive', // negative
  emittedAt: 1790000000000,
  expiresAt: 1790000015000 // emittedAt + 15000 ms
}
```

Retransmissions retain their ID and deadline. A new click after rejection/timeout gets a new ID. The receiver validates origin, exact frame source/path, active visit, outcome, deadline and variable types. Duplicate IDs cannot fire another jump. Requests from a previous visit, hidden frame, expired deadline or a cancelled request cannot execute a fresh navigation.

`ritmo:conclusionNavigationReceived` includes nonce, visitId, requestId and:
- `accepted: true, status: 'dispatched'`: required Storyline writes succeeded; **not proof of slide arrival**.
- `accepted: true, status: 'arrived'`: matching destination timeline called arrive.
- `accepted: false`: rejected/cancelled/failed; buttons re-enable with an explanatory dialog.

If arrival is not confirmed within 15 seconds, the child cancels the request and re-enables buttons. No permanent lock or refresh is required. If the listener/entry variables are not ready when clicked, the child reconnects and shows a recoverable setup message. It never broadcasts navigation data to '*'.

The 15-second deadline is for normal slide navigation. A future asynchronous Devlin reset taking longer needs its own supported lifecycle/timeout design, including confirming the request is still current before jumping; do not just let a stale reset callback navigate later.

## Retry / the black screen investigation

The conclusion's retry payload requests `retry`, with customer `maya`. It does not request CRM. Reaching Slide 1.3 is therefore not the intended route. The CRM source intentionally leaves its full-screen black overlay, joining state and completionSent flag set after a completed handoff; a reused CRM document can remain black. This is a confirmed source-code behavior, but we cannot prove the actual Review iframe is reused or which existing trigger sent retry to that slide.

The smallest routing correction is the direct retry request trigger to **1.4**, with destination confirmation there. Do not mask this by changing the CRM cinematic timing or inventing another transition. If Choose Another Customer ever returns to a black CRM, check whether that CRM Web Object was recreated: its existing resumeCustomers unlock signal does not reset a completed cinematic overlay. That is a separate retained-CRM lifecycle case; CRM code was intentionally not modified in this patch because the confirmed positive return flow works and the current reported failure is retry routing through the wrong slide.

A genuine new Devlin attempt remains unresolved. We need the actual Maya embed/bridge.js configuration and a provider-supported restart/new-session method. Resetting SelectedCustomer, SelectedOutcome, Sim_CharMood, Sim_Score and Sim_EvalComplete is NOT a Devlin reset. Do not claim success merely because 1.4 appears; confirm a fresh session/transcript and no delayed old evaluation events. No Devlin method is invented or invoked here.

## Review 360 regression (actual course test still required)

1. Publish with the replacement receiver, new Text variable, both entry calls, six migrated jump triggers, and the three arrival calls. Reload Review in a fresh tab.
2. Positive: Finish → 1.7 → revisit positive → Finish again, three times without refreshing. Repeat negative identically.
3. On both conclusions: Choose Another Customer → 1.3, three times. All customers immediately callable, manager prompt absent, normal first-time onboarding unchanged in a separate fresh attempt.
4. On both: retry routing-only → verify **1.4**, never 1.3. Verify variable resets but mark Devlin freshness unresolved until provider integration is complete.
5. Double-click a button; expect one request ID/one destination. Revisit the same retained iframe; expect a new visit token and new request ID with usable buttons.
6. Temporarily disable a destination jump trigger: dispatch should be logged, then buttons recover after 15 seconds. Restore the trigger and retry without refresh. Temporarily omit the new request variable: readiness should fail safely, not silently lock the UI.
7. Leave through another course navigation control while a request is pending; verify no delayed jump from the previous visit. Test slow frame loads and both outcomes after repeated alternation.
8. Verify all four synchronized sounds once per animation run, unchanged timings, envelope pulse/reveal and unchanged positive/negative branching. Browser/mock-player tests cannot verify these native Storyline actions.

Useful console messages identify entry visit tokens, dispatch/arrival, variable failures and expired navigation. If retry still ends on 1.3, capture the actual slide ID, both navigation variables, request ID, iframe src and console logs—then inspect the executed jump trigger rather than assuming Devlin caused the black screen.

## Files

Changed both conclusion navigation.js files and their index.html cache references; replaced docs/storyline-conclusion-listener.js; updated navigation/audio setup documentation and regression tests. CRM source, conclusion animation.js, CSS, artwork and WAV files are unchanged.
