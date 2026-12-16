# Storyline-controlled cinematic audio

The Web Object emits cues from the existing animation callbacks, without a start prompt or timeline redesign. Embedded conclusions never call local Audio.play(); standalone links retain their original WAV playback subject to browser policy. No Devlin integration or CRM unlock logic changes.

## Exact payload and delivery

```js
{
  type: 'ritmo:audioCue',
  nonce: '32-character per-document handshake nonce',
  runId: '<nonce>:1',
  eventId: '<nonce>:1:whoosh',
  cue: 'whoosh', // confirmation | stage | manager
  outcome: 'positive', // negative on the other page
  emittedAt: 1790000000000 // actual Date.now() at the cue callback
}
```

A new animation run increments the run number. Each cue is emitted at most once per run. The secure immediate-parent handshake is unchanged except that the updated receiver advertises `audioCues: true` in `ritmo:ready` after the required Storyline variables are available and audio is active. An old navigation-only listener cannot accidentally consume the audio queue. Only customer-free `ritmo:connect` discovery uses '*'; audio/navigation targets the verified responding origin. The receiver validates origin, exact iframe source/path, outcome, nonce, IDs, timestamp and active/visible slide state, then deduplicates eventId.

Cues wait for audio-capable readiness. A cue delayed over **2 seconds** expires rather than playing out of context. A short startup delay can therefore make the first cue slightly late; if the listener is much later, that cue is intentionally dropped. Install the listener before the Web Object starts where possible. We do not pause or retime the approved animation. Navigation, pagehide, host skip and a new replay clear pending cues; hiding the document clears queued cues. Acknowledged navigation disables host audio. Existing navigation events/payloads remain unchanged.

## 1. Create course variables

Create these variables with these exact names:

| Variable | Type | Default |
|---|---|---|
| RitmoAudioActive | True/False | False |
| RitmoAudioWhoosh | Text | blank |
| RitmoAudioConfirmation | Text | blank |
| RitmoAudioStage | Text | blank |
| RitmoAudioManager | Text | blank |

Keep existing RitmoNavigationAction, add RitmoNavigationRequest per navigation-reliability.md, and keep RitmoReturnToCustomers, SelectedCustomer and simulation variables. Audio does not change simulation results. Each audio Text variable receives the unique eventId, so revisiting the conclusion triggers a change even for the same cue. Do not reset the four Text variables on slide entry: resetting them can itself fire variable-change triggers.

## 2. Install the exact receiver

Use the complete code in **[storyline-conclusion-listener.js](storyline-conclusion-listener.js)**. This is the updated combined conclusion navigation/audio receiver. **Replace the previously supplied conclusion-listener script**, rather than appending a second copy. Keep the separate existing CRM handshake/launchSimulation listener and Devlin bridge unchanged. Publish a fresh build so an older already-installed handler does not remain in the player window.

On BOTH positive and negative conclusion base slides, in this order:

1. Adjust `RitmoAudioActive` to True when the slide timeline starts.
2. Execute the full updated listener JavaScript when the timeline starts.
3. Execute `window.RitmoConclusionHost.enter('positive');` on the positive slide, or `window.RitmoConclusionHost.enter('negative');` on the negative slide, once per slide entry.
4. Keep the four variable-change audio layer triggers described below. Follow [navigation-reliability.md](navigation-reliability.md) for the separate navigation-request and destination-arrival triggers.

Continue installing this combined listener on the CRM slide as described in conclusion-navigation.md, with RitmoAudioActive False there. It must run in the **same immediate parent window** as the proven CRM message listener, where GetPlayer() is available. It is installed once per window and handles subsequent iframe loads. It sends handshake requests to frames that already loaded, allowing initial loading races to recover. No window.top broadcast is used.

In Review 360, confirm the child actually has that listener as its immediate parent. If the player inserts another wrapper, the existing verified relay placement must be retained; postMessage does not bubble between ancestors. This frame hierarchy cannot be verified from our environment.

## 3. Add four audio layers to EACH conclusion slide

Use these layer names on both slides:

| Layer | WAV on positive slide | WAV on negative slide | Text variable triggering it |
|---|---|---|---|
| SFX Whoosh | positive/whoosh.wav | negative/whoosh.wav | RitmoAudioWhoosh |
| SFX Confirmation | positive/confirmation.wav | negative/confirmation.wav | RitmoAudioConfirmation |
| SFX Stage | positive/stage.wav | negative/stage.wav | RitmoAudioStage |
| SFX Manager | positive/manager.wav | negative/manager.wav | RitmoAudioManager |

For each layer:

- Import its WAV at **0.00 seconds of the layer timeline**. Use a layer timeline long enough for the whole clip (one second suffices for these files).
- Set **When revisiting: Reset to initial state**.
- Turn OFF **Pause timeline of base layer**, **Hide objects on base layer**, and **Prevent the user from clicking on the base layer**.
- Keep the layer visually empty/transparent. Do not cover the Web Object with a shape.
- Turn OFF **Hide other slide layers** to avoid interrupting any other course layers.
- Add **Hide this layer when media completes**, selecting this layer's imported audio.
- Match the prior audio balance: whoosh approximately 45%, other clips approximately 90%; audition the mix in Storyline because volume controls may use a different scale.

On each conclusion BASE slide, add four supported Storyline triggers:

**Show layer [matching layer] → When variable [matching Text variable] changes**, with conditions **RitmoAudioActive equals True** AND **[matching Text variable] is not equal to blank**.

Example: Show layer SFX Stage when RitmoAudioStage changes, if RitmoAudioActive is True and RitmoAudioStage is not blank. Repeat for the other three. Each slide uses its own local layers and outcome-specific WAV files. Do not place these sounds on the base slide timeline as well, or they will double-play. There is no GetPlayer().playAudio() or other invented API: the receiver only calls supported GetVar/SetVar, and Storyline's normal Show Layer/media timeline actions play the WAVs.

## 4. Leaving and revisiting

The combined listener sets RitmoAudioActive False before processing any of the three conclusion navigation actions. For additional custom navigation buttons/player controls, disable audio before leaving where your triggers allow it. Also set RitmoAudioActive False on entry to the CRM, simulation and final-completion slides. Do not set it False merely when a short base timeline ends while the conclusion is still visible.

Make sure the conclusion remains active and its trigger logic available for at least the full 6.6-second sequence. A new/reloaded Web Object starts a new nonce and animation run automatically. If your existing host explicitly invokes RitmoConclusion.replay(), it starts a new run/IDs; reduced motion preserves the existing immediate completed view with **no cinematic audio cues**.

## Cue timing (relative to web animation start)

- whoosh: 0ms, intro begins.
- confirmation: 3600ms, status banner begins appearing; symbol follows at 3800ms.
- stage: 4900ms, stage pill outline pulse begins.
- manager: 6600ms, the full manager message slides in as navigation appears. The same callback sends the existing manager cue. No new trigger is needed. Completed coaching returns show the message immediately and silently. Verify audible alignment in Review 360 because the Web Object cannot observe native WAV playback.

These offsets are informational only. **Do not add Storyline slide-time triggers at these offsets.** Variable changes are driven by the Web Object callbacks. Actual playback latency includes postMessage delivery and Storyline layer/audio startup; sample-accurate audio/video synchronization is not guaranteed.

## Review 360 acceptance checklist — requires your published course

1. Publish with the updated combined listener, all five variables and eight audio-layer imports (four per outcome).
2. Enter each conclusion via the normal previous-slide button. Without another click, verify whoosh, banner, pill pulse and envelope ding line up with their visual events.
3. Verify the outcome-specific confirmation/stage sounds; shared whoosh/manager files are identical.
4. Confirm no Web Object local audio and no duplicated base-slide audio. The envelope must still open normally.
5. Return/revisit both slides: each cue plays once again. Check all three navigation buttons and preserved CRM return access.
6. Test a slow Web Object load: sounds should follow animation start, not slide entry. Test late listener setup: short delays queue; cues older than 2 seconds drop. Leaving before readiness must not play old cues on the next slide.
7. Test reduced motion: completed layout remains usable without the cinematic cues. Test sound in the actual browser/device, not only Storyline preview.

Browser verification uses a cross-origin host running the exact receiver with a mock GetPlayer. It verifies messages, variable writes, deduplication, navigation and zero local embedded play calls. **It cannot prove native Storyline layers play or validate Review 360's real frame hierarchy.**

## Modified files

- Both conclusion `animation.js` files: bridge cue calls, run lifecycle, embedded local-audio suppression.
- Both conclusion `navigation.js` files: same-origin-verified handshake extension, bounded cue queue and per-run IDs.
- Both conclusion `index.html` files: script cache versions only.
- `docs/storyline-conclusion-listener.js`: native layer-trigger variable delivery, validation and deduplication alongside existing navigation.
- `docs/storyline-audio-cues.md` and `docs/conclusion-navigation.md`: setup and limitations.
- `tests/storyline-audio-cues.cjs`: cross-origin mock-player regression coverage.

Artwork, WAV files, styles, CRM logic, Devlin reset behavior and animation offsets/easing were not changed.
