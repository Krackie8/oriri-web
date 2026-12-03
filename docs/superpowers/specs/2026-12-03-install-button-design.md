# Get Oriri on your phone: the install button (design)

Date: 2026-12-03. Approved by Khairul on 2026-12-03.

## Why

The 07:30 morning nudge (DEC-038) only reaches an iPhone when Oriri is on the Home Screen. Today an iPhone Member gets three lines of text, and that text no longer matches Safari: there is no Share button on the bar any more. Android Members and people inside Instagram or TikTok get nothing. Khairul's view is that Members won't follow written "tap this, tap that" steps. The aim is a button that does as much of the install as each phone allows.

## Goals

- One card, "Get Oriri on your phone", that does the right thing on each phone.
- Android Chrome (and other browsers that fire `beforeinstallprompt`): the button opens the browser's own install prompt, so it's one tap and then Install.
- iPhone Safari: the button opens a picture guide that matches the iOS flow recorded on 12-03. The steps are: the page menu next to the address bar, Share, View More, Add to Home Screen, then Add ("Open as Web App" is already on). The last line says to open Oriri from the Home Screen and sign in with the email code.
- In-app browsers (Instagram, Facebook, TikTok and similar): no install is possible there, so the card says to open Oriri in Safari or Chrome and offers a Copy link button.
- The card is hidden when Oriri is already opened from the Home Screen, and on computers.

## Non-goals

- Visitors (signed-out): the card is for Members only, since the nudge needs an account.
- The share-sheet shortcut (`navigator.share()`) is untested on iOS and is left out.
- No change to how the reminder turns on or to the server.

## Anti-goals

- No screenshots of a real phone. Khairul's recording shows his contacts. The pictures are drawn in Oriri's look.
- No nagging. On the Day screen the card stays inside the existing reminder ask, which already has "Not now" for 14 days.

## Approaches

1. **One card that picks its mode from the browser** (chosen). Android gets the real prompt, iPhone gets pictures, in-app browsers get "open in Safari or Chrome". This is the most each platform allows.
2. **The picture guide everywhere.** It's simpler, but Android users would follow taps they don't need when one tap would do.
3. **The share-sheet shortcut on iPhone.** It might skip a step, but it's unproven, so it's held until it has been tried on a phone.

## Decided

- **Where it shows:** Profile (in place of the iPhone text card the reminder switch shows today), and the Day screen's reminder ask (in place of its text guide).
- **Android needs a 192px icon** in `manifest.webmanifest` for Chrome's install prompt.
- **Where Chrome won't offer the prompt** (another browser, or already dismissed), the card shows a one-line fallback: ⋮ then "Add to Home screen".

## Left to the builder

- How the browser is detected (the `beforeinstallprompt` capture has to start at page load, because the event fires once and early).
- Which in-app browsers are recognised by their user agent.
- The picture drawings and the exact copy, within Guidelines.md (no italics, 14px minimum, the warm journal look).
