# Morning push nudge (DEC-038)

Goal: Members check in daily. At 07:30 Dubai, a Member who said yes to "Remind me each morning?" and hasn't checked in today gets a push carrying the day's general Ren line. After 7 days without a Check-in she gets one "Ren misses you", then nothing until she checks in again.

## Pieces

1. **Database** (`supabase/migrations/20261203000100_bestie_push.sql`)
   - `bestie.push_subscriptions`: one row per browser (`endpoint` unique), with the Member, the keys, and `failures`/`last_ok_at`.
   - `bestie.push_sends`: one row per Member per Dubai day (primary key), with `kind` (`daily` | `miss_you`). This stops a second run sending twice.
   - RLS on, no policies, revoked from `anon` and `authenticated`: only `service_role` reads or writes.
2. **Member function** (`make-server`)
   - `POST /bestie/reminders` `{ subscription }`: saves this browser's subscription and records `push = true`. `DELETE /bestie/reminders` `{ endpoint }`: removes it and records `push = false`. Pure logic in `server/reminders.ts`.
   - `choicesFrom`: "Make Bestie mine" is now read from `location`, `wellness_signals` and `personalisation`. Switching it in Profile writes those three, so the reminder (`push`) moves on its own. Join's box 2 still writes all four (DEC-029, DEC-038).
3. **Sender** (a new function `nudge`, so the send path never touches the Member function)
   - Pure logic in `nudge/nudge.ts`: `dueKind(lastCheckInDay, today)` gives 1–6 days → `daily`, 7 → `miss_you`, 0 or >7 → nothing. Also the message for each kind, and the run itself (one send per subscription, record the send, delete a subscription the push service says is gone (404/410)).
   - `nudge/index.tsx`: `POST /nudge/run` with `x-nudge-token` = the Vault secret `nudge_token`, deployed with `--no-verify-jwt`. It uses `npm:web-push` with the `VAPID_*` secrets.
   - Schedule (release step): `cron.schedule('bestie-morning-nudge', '30 3 * * *', …net.http_post…)`, with the token read from Vault. 03:30 UTC is 07:30 Dubai.
4. **Site**
   - `public/sw.js`: a push worker. `push` shows the notification, and `notificationclick` opens `/plan/day`. No fetch handler and no cache. On activate it still clears old caches, and reloads tabs only if it found any.
   - `public/manifest.webmanifest` (`display: standalone`), linked from `index.html`.
   - `ReminderAsk` on the Day screen after her first Check-in. It shows when this browser can take push (or, on iPhone, the home-screen guide), it isn't on yet, and she hasn't said "Not now" on this device (localStorage).
   - Profile: a "Morning reminder" switch for this device.
   - Join: "Or type the 6-digit code" (`verifyOtp`, type `email`).

## Release steps (each needs Khairul's word)

1. Apply the migration on live.
2. Keys: run "Deploy edge function" with `push-keys`. It creates `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` inside the runner, once (secrets are project-wide, so `make-server` and `nudge` both see them). The sender token is the Vault secret `nudge_token`, made inside the database. The cron job and `nudge` both read it there, so no one ever copies it.
3. Supabase sign-in email template: add `{{ .Token }}`.
4. Deploy `make-server`, then `nudge`, then the site.
5. Turn the schedule on.
6. Privacy notice: check that it covers reminders sent through the browser's push service.

## Tests

- vitest: `dueKind`, messages, the send run (sent, already sent, gone subscription, failure), the reminders logic, `choicesFrom`, the ask's show rules, and the sw.js message shape.
- Twin: the migration applies, and the tables are closed to `anon` and `authenticated`.
