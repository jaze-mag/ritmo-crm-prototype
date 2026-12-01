# Conclusion navigation and Storyline setup

Use **[navigation-reliability.md](navigation-reliability.md)** for the current v2 combined receiver, exact variable/trigger migration, slide-entry/arrival calls, protocol, timeout recovery and Review 360 checklist. Replace the old action-change jump triggers on BOTH conclusions with the new RitmoNavigationRequest-change triggers. The updated receiver must replace older combined copies in a fresh published player.

The original animation sequence, audio cues and manager-email interaction remain unchanged. Use **[storyline-audio-cues.md](storyline-audio-cues.md)** for the four existing native audio layers; keep their working triggers intact.

Both conclusion folders remain self-contained Web Objects: index.html, styles.css, animation.js, navigation.js and assets/. No CDN or Devlin API is used. Standalone Choose Another Customer returns to the CRM with all calls available and the manager prompt suppressed. Embedded navigation uses only the verified immediate parent origin. Retry/Finish standalone explain that Storyline is required.

RitmoReturnToCustomers is still required (True/False, default False). Keep it True on conclusion-to-CRM returns; reset only for an intentional new course attempt. Explicit return access does not fabricate scenario completion or brief-review records. First-time onboarding remains unchanged.

Try Maya Again prepares Storyline variable resets and direct routing to Slide 1.4. A genuinely fresh Devlin conversation is NOT implemented: obtain the actual embed/bridge configuration and the provider-supported restart method. Do not route retry through the already-completed CRM black transition or assume a slide reload creates a fresh Devlin session.
