# Alex coaching — staged Storyline update (not deployed to Pages)

**Latest staged return behavior:** follow [coaching-return-setup.md](coaching-return-setup.md) for the one-shot return flag and replacement receiver. Embedded conclusions now require its explicit visit mode before starting.

The complete replacement receiver is [storyline-conclusion-listener.js](storyline-conclusion-listener.js). Copy the **entire file**, not an additional message handler. This retains navigation protocol version 2 and adds the `coaching` action. The host exposes `coaching: true` to distinguish this revision from the previous V2 receiver. Replace all installed copies, publish, and open a fresh Review tab; an already-running older receiver is intentionally not hot-swapped.

## Migration from the working V2 course

1. Keep these existing variables: `RitmoNavigationAction` (Text), `RitmoNavigationRequest` (Text), and `CoachingReturnOutcome` (Text). No new variable is needed. Keep all audio variables, simulation variables, and `RitmoReturnToCustomers` unchanged.
2. Replace the full combined receiver in every existing installation: Slide 1.3, Slide 1.4, both conclusion slides, and Slide 1.7 (or their existing shared installation). Add the same full receiver on **Slide 1.8 — Alex Debrief**, before its arrival call. Use the same window context as the working bridge. Do not add a second listener beside the old one. Leave the separate CRM listener and Devlin bridge untouched.
3. Keep each conclusion's timeline-start triggers, in this order: its existing `CoachingReturnOutcome = positive` or `negative` assignment; `RitmoAudioActive = True`; full receiver; `window.RitmoConclusionHost.enter('positive');` or `enter('negative');`. These must run on every actual revisit, including Back to Outcome from Alex. Keep the existing working revisit configuration; use Reset to initial state if those entry triggers otherwise do not rerun. Do not run enter on audio-layer changes.
4. Keep the three working request-based jump triggers on **each** conclusion. Add this fourth trigger to **both conclusion base slides**:

   - **Action:** Jump to slide
   - **Slide:** 1.8 — Alex Debrief
   - **When:** Variable changes
   - **Variable:** RitmoNavigationRequest
   - **Conditions (AND):** RitmoNavigationRequest is not equal to blank; RitmoNavigationAction is equal to `coaching`.

   Do not trigger the jump from RitmoNavigationAction changing, and do not add an unconditional jump. The receiver writes the outcome and action first, then writes the unique request ID last.
5. On Slide 1.8, when its **base timeline starts**, execute the full receiver first, then execute:

   ```js
   window.RitmoConclusionHost.arrive('coaching');
   ```

   Do not clear RitmoNavigationRequest before this call. Do not call `leave()` before the request-based jump: arrival confirms the request and invalidates the previous conclusion visit. Arrival also turns off conclusion audio eligibility, as on the other destinations.
6. Keep Slide 1.8's existing Back to Outcome conditional navigation using CoachingReturnOutcome. Do not change the Alex/Devlin embed. The receiver verifies that CoachingReturnOutcome is Text and writes the validated originating outcome before routing, preserving the conclusion's assignment. It does not reset simulation variables for coaching.
7. Keep the existing customers/retry/finish arrival calls on Slides 1.3/1.4/1.7, all four native audio layer triggers, and outcome branching unchanged.

## Deployment order

The new web files are staged on the V2 source branch only. GitHub Pages remains on the prior release. Finish the Storyline edits above, then confirm readiness so the matching web files can be deployed. Until then the live pages intentionally have only three buttons. An old receiver does not support coaching. Test the new web code and updated course together after deployment, in a fresh Review tab.

## Exact request shape

```js
{
  type: 'ritmo:conclusionNavigation',
  nonce: '<existing document nonce>',
  visitId: '<current host visit token>',
  requestId: '<nonce>:nav:<incrementing sequence>',
  action: 'coaching',
  customer: 'maya',
  outcome: 'positive', // 'negative' on the negative conclusion
  emittedAt: 1790000000000,
  expiresAt: 1790000015000 // emittedAt + 15000 ms
}
```

Sent only to the established parent origin. Existing frame/origin/nonce/outcome validation, request deduplication, expiry, recovery and arrival acknowledgments remain in force. A retransmission retains its ID; a new action gets a new ID. The receiver sets CoachingReturnOutcome, RitmoNavigationAction, then RitmoNavigationRequest (with existing audio deactivation before the last write). A dispatched acknowledgment is not proof of actual slide arrival.

Standalone GitHub Pages previews show an explanatory dialog for coaching; there is no independent Alex URL or fabricated Devlin API.

## Review 360 verification still required

For **each outcome**, without refreshing:

1. Let the sequence complete. Confirm all four audio cues and the manager envelope still work.
2. Select Get Coaching from Alex: verify Slide 1.8, correct CoachingReturnOutcome, action `coaching`, a new request ID and destination-confirmed console message.
3. Use Back to Outcome: verify the correct conclusion, a new visit token and usable buttons. Repeat coaching twice. Confirm no stale navigation fires on the coaching slide.
4. Return again and separately exercise customers → 1.3 (all customers unlocked), finish → 1.7, and retry → 1.4. Repeat on both outcomes. Retry remains navigation only; a fresh Devlin session is still not implemented by this bridge.
5. Double-click coaching; expect one destination jump. In a test copy, disable the coaching jump trigger: buttons should recover after 15 seconds. Restore it and retry without refreshing.
6. Check keyboard activation and the footer at the intended 1280 × 720 Web Object size.

Browser/mock-player tests validate the web messages and receiver variable writes, not Storyline's actual slide triggers, frame lifecycle, native WAV playback, Alex conversation, or Review 360 behavior. Those require the published course test above.
