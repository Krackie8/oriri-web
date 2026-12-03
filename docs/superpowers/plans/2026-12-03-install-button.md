# Get Oriri on your phone: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build one "Get Oriri on your phone" card for Members. On Android it opens the browser's own install prompt. On iPhone Safari it shows a drawn 5-step picture guide. In in-app browsers it says to open Oriri in Safari or Chrome. It is hidden once Oriri is installed and on computers.

**Architecture:** A pure `installView.ts` decides the card's mode from the browser's facts and holds every word, and vitest covers it. `installPrompt.ts` catches Chrome's `beforeinstallprompt` from page load and exposes a hook. `InstallCard.tsx` renders the mode. It replaces the old `InstallSteps` text in `Reminders.tsx` and sits on Profile.

**Tech Stack:** React 18, TypeScript, Tailwind (wb-* tokens), vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-install-button-design.md`

## Global Constraints

- Members only. The card renders only where the Member Profile and the Member branch of the Day screen render it.
- No italics. The minimum text size is 14px. Brown `wb-plum` is the primary button and the focus ring. Cards use `Card` from `../bestie/kit`. There are no shadows or gradients (Guidelines.md).
- No real-phone screenshots. The guide's pictures are inline SVG drawn in Oriri's colours.
- The iOS steps, in order: the page menu next to the address bar, Share, View More, Add to Home Screen, then Add. The last line says to open Oriri from the Home Screen and sign in with the code from the email.
- No `navigator.share()` shortcut.
- Words are sentence case. "Home Screen" is capitalised.

## Review Focus

- **iPadOS Safari reports itself as a Mac.** It must get the iOS guide, not be hidden as a computer. `isIos` already handles this, and Task 1 tests a touch-Mac user agent.
- **Chrome fires `beforeinstallprompt` before React mounts.** Catching it inside a component would miss it, so Task 2 catches it in `main.tsx` before render.
- **A `prompt()` call can only be used once.** After it, the card must not offer the button again until a new event arrives. Task 2 tests that `canPrompt` goes false after use.
- **Instagram or Facebook on iPhone** look like iOS and not standalone, which today would show the Safari guide. They must get the in-app mode. Task 1 tests the Instagram and Facebook iOS user agents.
- **Already installed.** In standalone, the card must be hidden in every mode. Task 1 tests standalone together with an Android browser that can prompt.

---

### Task 1: The card's mode and words (pure)

**Files:**
- Create: `src/app/wellness/reminders/installView.ts`
- Create: `src/app/wellness/reminders/installView.test.ts`
- Modify: `src/app/wellness/reminders/reminderView.ts`: remove `INSTALL_GUIDE`, and in `reminderView.test.ts` drop it from the copy test (line 51).

**Interfaces:**
- Consumes: `isIos(userAgent, maxTouchPoints)` from `./reminderView`.
- Produces:
  - `type InstallMode = 'hidden' | 'prompt' | 'android-manual' | 'ios-guide' | 'in-app'`
  - `interface InstallEnv { userAgent: string; maxTouchPoints: number; standalone: boolean; canPrompt: boolean }`
  - `installMode(e: InstallEnv): InstallMode`
  - `inAppBrowser(userAgent: string): boolean`
  - `INSTALL_CARD` and `IOS_STEPS` (copy, below)

Rules for `installMode`, in this order: standalone → `hidden`. In-app → `in-app`. `canPrompt` → `prompt`. iOS → `ios-guide`. Android (`/Android/`) → `android-manual`. Anything else → `hidden`.

`inAppBrowser` matches `Instagram`, `FBAN`, `FBAV`, `FB_IAB`, `musical_ly`, `BytedanceWebview`, `TikTok`, `Snapchat` and `LinkedInApp`.

Copy (exact):

```ts
export const INSTALL_CARD = {
  title: 'Get Oriri on your phone',
  line: 'Your 7:30 am nudge from Ren comes to Oriri on your Home Screen.',
  button: 'Add to Home Screen',
  showMe: 'Show me how',
  androidManual: 'In your browser menu ⋮, tap Add to Home screen.',
  inAppTitle: 'Open Oriri in Safari or Chrome',
  inAppLine: 'This app’s browser can’t add Oriri to your Home Screen. Open this page in Safari or Chrome, then tap Add to Home Screen.',
  copy: 'Copy link',
  copied: 'Link copied. Paste it into Safari or Chrome.',
  after: 'Then open Oriri from your Home Screen and sign in with the code from your email.',
} as const

export const IOS_STEPS = [
  'Tap the menu button next to the address bar.',
  'Tap Share.',
  'Tap View More.',
  'Tap Add to Home Screen.',
  'Tap Add.',
] as const
```

- [ ] **Step 1: Write the failing tests** in `installView.test.ts`. The user agents are:
  - `IPHONE_SAFARI`: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1`
  - `IPHONE_INSTAGRAM`: the same with ` Instagram 350.0.0.0`
  - `IPHONE_FACEBOOK`: the same with ` [FBAN/FBIOS;FBAV/450.0]`
  - `ANDROID_CHROME`: `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36`
  - `IPAD_AS_MAC`: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15`
  - `MAC_CHROME`: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36`

  The assertions (base env `{ maxTouchPoints: 0, standalone: false, canPrompt: false }` unless given):
  - iPhone Safari → `'ios-guide'`
  - iPad as a Mac with `maxTouchPoints: 5` → `'ios-guide'`
  - iPhone Instagram → `'in-app'`, and iPhone Facebook → `'in-app'`
  - Android Chrome with `canPrompt: true` → `'prompt'`, and with `canPrompt: false` → `'android-manual'`
  - Android Chrome with `standalone: true, canPrompt: true` → `'hidden'`, and iPhone Safari with `standalone: true` → `'hidden'`
  - Mac Chrome → `'hidden'`
  - `inAppBrowser(ANDROID_CHROME) === false`
  - No string in `INSTALL_CARD` or `IOS_STEPS` contains `<i>`, `<em>` or `*`. `IOS_STEPS[2]` contains `'View More'`. `IOS_STEPS.length === 5`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx vitest run src/app/wellness/reminders/installView.test.ts`. Expected: FAIL (the module is not found).

- [ ] **Step 3: Implement `installView.ts`** as in the Interfaces block. Remove `INSTALL_GUIDE` from `reminderView.ts` and from its test.

- [ ] **Step 4: Run `npx vitest run src/app/wellness/reminders`.** Expected: PASS. (`Reminders.tsx` won't compile until Task 3. vitest only fails on files it imports, so the reminders tests must stay green. If `Reminders.tsx` is imported by a test, keep `INSTALL_GUIDE` until Task 3 instead.)

- [ ] **Step 5: Commit** with the message `Install card: the mode and words`.

### Task 2: Catch Chrome's install prompt, and the 192px icon

**Files:**
- Create: `src/app/wellness/reminders/installPrompt.ts`
- Create: `src/app/wellness/reminders/installPrompt.test.ts`
- Modify: `src/main.tsx` (call `catchInstallPrompt()` before `ReactDOM.createRoot`)
- Create: `public/icon-192.png` (`ffmpeg -i public/icon-512.png -vf scale=192:192 public/icon-192.png`)
- Modify: `public/manifest.webmanifest`: add `{ "src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" }` before the 512 entry.

**Interfaces:**
- Produces:
  - `catchInstallPrompt(target?: Window): void` listens for `beforeinstallprompt`, calls `preventDefault()`, keeps the event and notifies subscribers. It listens for `appinstalled` and clears the kept event. If `'BeforeInstallPromptEvent' in target` (Chromium), it also registers `/sw.js` with scope `/` and swallows errors, so older Chrome sees a service worker. `sw.js` has no fetch handler and caches nothing.
  - `canPromptNow(): boolean`
  - `promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'>` calls `prompt()` on the kept event, awaits `userChoice`, then clears the event either way.
  - `useInstallPrompt(): { canPrompt: boolean; promptInstall: typeof promptInstall }`, a React hook that re-renders when the event arrives or clears.

- [ ] **Step 1: Write the failing tests** in `installPrompt.test.ts`, using a fake `EventTarget` as the window and a fake event `{ preventDefault: vi.fn(), prompt: vi.fn(), userChoice: Promise.resolve({ outcome: 'accepted' }) }`:
  - Before any event, `canPromptNow()` is false and `promptInstall()` resolves `'unavailable'`.
  - After `beforeinstallprompt` is dispatched, `preventDefault` was called and `canPromptNow()` is true.
  - `promptInstall()` resolves `'accepted'`, `prompt` was called once, and `canPromptNow()` is now false.
  - After `appinstalled`, `canPromptNow()` is false.

  The module keeps its state at module level, so export a `resetForTest()`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx vitest run src/app/wellness/reminders/installPrompt.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `installPrompt.ts`**, and the `main.tsx` call, the icon and the manifest entry.

- [ ] **Step 4: Run `npx vitest run src/app/wellness/reminders`.** Expected: PASS. Then run `node -e "JSON.parse(require('fs').readFileSync('public/manifest.webmanifest','utf8'))"`, which should exit 0.

- [ ] **Step 5: Commit** with the message `Install card: catch Chrome's install prompt, add the 192px icon`.

### Task 3: The card, its picture guide, and where it shows

**Files:**
- Create: `src/app/wellness/reminders/InstallCard.tsx`
- Modify: `src/app/wellness/reminders/Reminders.tsx`: delete `InstallSteps`. In `ReminderAsk`'s `sup === 'install'` branch, render `<InstallCard bare onLater={later} />` (keeping "Not now"). `ReminderSwitch` returns `null` when `sup === 'install'` (Profile shows the card instead).
- Modify: `src/app/wellness/profile/MemberProfilePage.tsx`: render `<InstallCard className="mt-2" />` just before `<ReminderSwitch className="mt-2" />`.

**Interfaces:**
- Consumes: `installMode`, `INSTALL_CARD`, `IOS_STEPS` (Task 1). `useInstallPrompt` (Task 2). `Card`, `PillButton` from `../bestie/kit`.
- Produces: `InstallCard(props: { className?: string; bare?: boolean; onLater?: () => void }): JSX.Element | null`. `bare` renders without its own `Card`, for use inside `ReminderAsk`'s card. `onLater`, when given, adds the "Not now" outline button.

Behaviour by mode:
- `hidden`: render `null`.
- `prompt`: title, line, a plum `PillButton` with `INSTALL_CARD.button` that calls `promptInstall()`. If the result is `'accepted'`, show `INSTALL_CARD.after` in a `role="status"` line.
- `android-manual`: title, line, then `androidManual` and `after`.
- `ios-guide`: title, line, a plum button `INSTALL_CARD.showMe` that opens the guide in place (`aria-expanded`). The guide is an `<ol>` of the five `IOS_STEPS`. Each step has a small drawn picture, an inline SVG about 220×120 with `aria-hidden`, drawn with `#FFFDF9` card fill, `#E7DDCF` lines and `#6B3F26` for the thing to tap:
  1. Safari's bottom bar with the address pill and the menu button circled.
  2. A menu list with "Share" highlighted.
  3. The share sheet's icon row with "View More" highlighted.
  4. A list row "Add to Home Screen" highlighted.
  5. The sheet header with the "Add" button highlighted and the "Open as Web App" switch on (sage `#8B9C7A`).

  `after` closes the guide.
- `in-app`: `inAppTitle`, `inAppLine`, and an outline button `copy` that writes `location.href` to `navigator.clipboard` and shows `copied` in a `role="status"` line. If the clipboard throws, show the URL as selectable text instead.

The environment comes from `navigator.userAgent`, `navigator.maxTouchPoints`, the standalone check used in `pushBrowser.support()` (lift it into an exported `isStandalone()` in `pushBrowser.ts` and use it in both places), and `canPrompt` from the hook.

- [ ] **Step 1: Build the card**, and update `Reminders.tsx` and `MemberProfilePage.tsx` as listed.

- [ ] **Step 2: Check types in the touched files.** Run `npx tsc --noEmit -p . 2>&1 | grep -E "reminders/|MemberProfilePage|main.tsx"`. Expected: no output. (The project has 135 older errors elsewhere.)

- [ ] **Step 3: Run the full suite and the build.** Run `npx vitest run`, which should report all passing. Run `npx vite build --config vite.figma.config.ts && node scripts/seo-pages.mjs`, which should print `✓ built` and `SEO: wrote`.

- [ ] **Step 4: Look at it.** Start the dev server. At 375px, with the user agent overridden to the iPhone Safari, Android Chrome and iPhone Instagram strings in turn, render the card. If Profile needs sign-in, use a temporary route or a test harness page that is not committed. Check that each mode shows the right words, that the guide opens and closes, and that there are no console errors.

- [ ] **Step 5: Commit** with the message `Install card: Get Oriri on your phone, on Profile and the Day screen`.
