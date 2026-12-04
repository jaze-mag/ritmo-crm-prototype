# Return from Alex without replay — staged migration

Do not deploy the staged web code until these Storyline edits are complete. The Web Object now waits for an explicit visit mode from the updated receiver when embedded. An old receiver cannot supply that mode. Standalone previews still autoplay normally.

## Storyline variable

Create **RitmoReturningFromCoaching**, type **True/False**, default **False**.
Keep CoachingReturnOutcome (Text), both navigation variables, and all existing audio variables.

## Replace the receiver

Replace every installed copy of the combined receiver with the **complete** [storyline-conclusion-listener.js](storyline-conclusion-listener.js). Include Slides 1.3, 1.5, 1.6, 1.8 and any existing copies on destination slides/shared triggers. Do not stack it beside the older receiver. Publish and open a fresh Review tab. This revision exposes `coachingReturn: true`; it refuses to reuse an older installed receiver.

Do not change the independent CRM listener, Devlin bridge or Alex embed.

## Slide 1.8 — Back to Outcome button

In this exact trigger order:

1. Adjust **RitmoReturningFromCoaching = True** when the learner clicks Back to Outcome.
2. Keep the existing conditional jump to **1.5** when CoachingReturnOutcome equals `positive`.
3. Keep the existing conditional jump to **1.6** when CoachingReturnOutcome equals `negative`.

Set the flag only for this return, not when entering Alex or clicking Get Coaching from Alex. Any other control that deliberately returns from Alex to the outcome must also set it before jumping. Keep `arrive('coaching')` on Slide 1.8 entry unchanged.

## Slides 1.5 and 1.6 — conclusion entry

Keep the existing CoachingReturnOutcome assignment and audio enable trigger before the receiver/enter calls. Run the replacement receiver, then the existing call on base timeline start:

```js
window.RitmoConclusionHost.enter('positive'); // Slide 1.5
```

```js
window.RitmoConclusionHost.enter('negative'); // Slide 1.6
```

Do not clear RitmoReturningFromCoaching in a trigger before enter: the receiver must consume it. Do not enable RitmoAudioActive after enter: enter sets it False for coaching returns and True for normal visits. Keep all four native audio cue/layer triggers unchanged.

The entry calls must run once on each real visit, including revisits, using the already-working revisit configuration (Reset to initial state if needed). They must not run when audio layers change. Keep all four navigation-request jump triggers and destination arrival calls unchanged.

## Genuine new Maya outcomes

On **Slide 1.4's normal positive/negative outcome-routing triggers**, add **RitmoReturningFromCoaching = False** immediately before either jump to 1.5 or 1.6. Preserve all existing outcome conditions and branching. This defensive reset makes a newly completed simulation cinematic even if the learner previously abandoned another return path. Do not reset the flag on conclusion entry or on the Back to Outcome jump.

## What the web code does

`enter()` checks the one-shot flag and matching CoachingReturnOutcome, consumes the flag immediately, and stores the mode on the new visit token. A matching coaching return gets `presentation: 'completed'`; other visits get `'cinematic'`. Repeated handshakes for the same visit keep the mode even after the flag has been consumed.

The existing verified ready message now carries `presentation`. After artwork readiness, the embedded Web Object waits for a valid host visit before starting anything. A new or reused document receiving completed mode cancels timers/animations and queued audio, resets the manager prompt, and calls the existing completed-screen function without notification sound. The full conclusion and pulsing, clickable manager envelope are visible; navigation remains enabled. The envelope's message is revealed on click. No four cinematic cues are emitted on this return.

A later normal visit gets a new token and cinematic mode, replaying the original sequence and cue timing. No persistent URL, localStorage, or last-navigation-action inference is used. A reused Web Object does not restart merely because its page is restored from browser cache; the host's new entry token controls embedded presentation. Standalone behavior is retained.

## Review 360 regression still required

For each outcome:

1. Complete Maya normally → conclusion: full Later that week sequence, all four sounds once, manager envelope.
2. Coaching → 1.8 → Back to Outcome: immediate completed conclusion, correct outcome, no intro and no cinematic sounds; flag is False and RitmoAudioActive is False after entry.
3. Open the manager email; exercise all four navigation actions on repeated returns. Confirm destination acknowledgments and no stale requests.
4. Repeat coaching/back twice without refreshing, including slow Web Object loading and the course's actual reused/recreated iframe behavior.
5. Complete another Maya simulation: confirm full cinematic and four sounds again. Devlin fresh-session reset is outside this change.
6. Check 1280 × 720: Try Maya Again, Get Coaching from Alex, Choose Another Customer, Finish Experience, all one line; footer and manager area unobstructed.

Browser/mock-player checks cannot verify native Storyline slide triggers, Review frame lifecycle, native audio layers, or the actual AI embeds. After migration confirmation and coordinated web deployment, publish and test in a fresh Review tab. Web Object URLs do not change.
