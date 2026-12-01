# Ambassador invite link (#99) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Member shares a personal invite link, and Oriri privately counts the women who finish Join through it.

**Architecture:**
- **Two new tables in `bestie`:**
  - `invite_codes`: one active, random code per Member, which she can reset.
  - `invites`: one row per invited woman.
- **The browser** keeps the first `ref` it sees for 30 days and sends it with Join.
- **The edge function** credits the invite inside `join()`, best-effort, so it never blocks joining.
- **Profile** shows her link and the count. The Status share carries the same code.

**Tech Stack:** React + Vite (site), Hono on Deno (edge function `make-server-a278ea32`), Postgres (`bestie` schema), and vitest. SQL is replayed on the local twin (`supabase/twin/run.sh`).

**Spec:** Vault `projects/oriri/decisions/DEC-032-ambassador-invite-link-v1.md`, and the rulings comment on GitHub #99.

## Global Constraints

- No rewards, points or badges for invites (DEC-032 §1).
- The code is random and never derived from the Member id. Format: 10 characters from `abcdefghjkmnpqrstuvwxyz23456789`.
- The invite link is exactly `https://www.oriri.me/join?ref=<code>`.
- The Status share link is `https://www.oriri.me/bestie?utm_source=status_share&utm_medium=share&utm_campaign=status&ref=<code>`.
- **An invite counts** only when the invited woman's Join succeeds for the first time (`outcome: 'joined'`).
- **First touch wins:** the browser keeps the first ref it sees. That ref is dropped 30 days after it was first seen. A credit never moves to another inviter.
- **A self-invite** never counts.
- **A reset code** credits no one new. The women already credited stay counted.
- **The record** holds only `inviter_id`, `invitee_id`, `code` and `joined_at`. Deleting either account removes the row (`on delete cascade`).
- **The inviter sees** a number only, never a name, email or date.
- **The Join line** is fixed copy, signed off by Ren: `You’re joining through a friend’s invite. She’ll see that one more woman joined, never who.`
- **Privacy notice:** no new consent box, and no vendor, region or infrastructure named (Khairul, 2026-12-01).
- **Crediting is best-effort:** any failure is logged and Join still returns `joined`.

## Review Focus

1. **A messy `ref`** (`?ref=ABC23DEFGH `, `?ref=<script>`, an empty `?ref=`): it is normalised (trim, lowercase). If it isn't 10 characters from the alphabet, it's ignored, and Join works with no credit. Tests are in Task 3 (server) and Task 5 (browser).
2. **A code reset** between her click and her Join: no credit, and Join succeeds. Tested in Task 3.
3. **Storage blocked** (private Safari, storage disabled): capture and read return nothing without throwing, and Join works. Tested in Task 5.
4. **Joining in two tabs at once:** exactly one `invites` row (primary key `invitee_id`). Tested in Task 1 (SQL) and Task 3 (`alreadyJoined` path).
5. **An inviter who deleted her account** before the invited woman joins: her code is gone, there's no credit, and Join succeeds. Tested in Task 1 (cascade) and Task 3 (unknown code).

---

### Task 1: Tables for codes and invites

**Files:**
- Create: `supabase/migrations/20261201000100_bestie_invites.sql`
- Create: `supabase/tests/invite_store.test.sql` (same style as `supabase/tests/join_store.test.sql`: `pg_temp.check`, run as `service_role`)

**Interfaces:**
- Produces:
  - `bestie.invite_codes(code text primary key, member_id uuid not null references bestie.members(id) on delete cascade, created_at timestamptz not null default now(), revoked_at timestamptz)`, with a unique partial index `invite_codes_one_active_idx on (member_id) where revoked_at is null`.
  - `bestie.invites(invitee_id uuid primary key references bestie.members(id) on delete cascade, inviter_id uuid not null references bestie.members(id) on delete cascade, code text not null references bestie.invite_codes(code) on delete cascade, joined_at timestamptz not null, check (inviter_id <> invitee_id))`, with an index on `(inviter_id)`.
  - RLS is enabled on both tables, with no policies. Only `service_role` reaches them, like the other `bestie` tables. Grant `select, insert, update` on both to `service_role`.

- [ ] **Step 1: Write the SQL test.** It runs the exact statements Task 4's store will run. Checks:
  - A second active code for the same Member fails on the unique index.
  - Revoking, then inserting a new code, succeeds.
  - `insert into bestie.invites … on conflict (invitee_id) do nothing` twice gives 1 row.
  - An invite with `inviter_id = invitee_id` fails the check.
  - Deleting the inviter's `auth.users` row removes her codes and her invites.
  - The `authenticated` role cannot select from either table.
- [ ] **Step 2: Run** `bash supabase/twin/run.sh`. Expected: FAIL, because the relation `bestie.invite_codes` does not exist.
- [ ] **Step 3: Write the migration** to the shape in Interfaces.
- [ ] **Step 4: Run** `bash supabase/twin/run.sh`. Expected: every `ok -` line for `invite_store`, and no `not ok`.
- [ ] **Step 5: Commit.** `feat(#99): invite codes and invites tables`

### Task 2: Codes, the invite view, and reset (server logic)

**Files:**
- Create: `supabase/functions/server/invites.ts`
- Test: `supabase/functions/server/invites.test.ts`

**Interfaces:**
- Produces:
  - `export const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'`
  - `export const CODE_PATTERN = /^[abcdefghjkmnpqrstuvwxyz23456789]{10}$/`
  - `export function newCode(random: (n: number) => Uint8Array = cryptoBytes): string`
  - `export function normaliseRef(raw: unknown): string | null`: trims and lowercases. Returns null unless the result matches `CODE_PATTERN`.
  - `export const inviteLink = (code: string) => \`https://www.oriri.me/join?ref=${code}\``
  - `export interface InviteView { code: string; link: string; joined: number }`
  - `export interface InviteStore { isMember(id: string): Promise<boolean>; activeCode(memberId: string): Promise<string | null>; addCode(memberId: string, code: string, at: string): Promise<boolean> /* false on unique clash */; revokeCodes(memberId: string, at: string): Promise<void>; countJoined(inviterId: string): Promise<number> }`
  - `export async function inviteOf(store: InviteStore, memberId: string, now: Date, make = newCode): Promise<InviteView | null>`: returns null if she isn't a Member. It creates her first code if she has none, and retries on a clash (at most 3 tries).
  - `export async function resetInvite(store: InviteStore, memberId: string, now: Date, make = newCode): Promise<InviteView | null>`: revokes her active code, then issues a new one.
  - `export function createMemoryInviteStore(): InviteStore & { codes: …; invites: … }`: shares its `invites` array with Task 3's memory join store (Task 3 passes it in).

- [ ] **Step 1: Write the failing tests:**
  - `newCode` returns 10 characters, all from `CODE_ALPHABET`.
  - `normaliseRef(' ABCDEFGH23 ')` returns `'abcdefgh23'`.
  - `normaliseRef` returns null for `''`, `'abc'`, `'<script>'`, `'abcdefgh1o'` (1 and o aren't in the alphabet), and `42`.
  - `inviteOf` for a non-Member returns `null`.
  - The first `inviteOf` makes a code, and a second call returns the same code with `joined: 0`.
  - `inviteOf.link === 'https://www.oriri.me/join?ref=' + code`.
  - `resetInvite` returns a different code, and the old code is no longer `activeCode`.
  - After 2 invites are credited under the old code, `resetInvite(...).joined === 2`.
  - When `make` clashes twice and then succeeds, `inviteOf` still returns a code.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/invites.test.ts`. Expected: FAIL, because the module isn't found.
- [ ] **Step 3: Implement** `invites.ts` to the Interfaces. `cryptoBytes` uses `crypto.getRandomValues`, and each byte maps to the alphabet by rejection sampling (bytes ≥ 248 are dropped), so there's no modulo bias. Write no Deno or network code here.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat(#99): invite codes, view and reset`

### Task 3: Join credits the invite

**Files:**
- Modify: `supabase/functions/server/join.ts`: extend `JoinStore`, `join()` and `createMemoryJoinStore`.
- Test: `supabase/functions/server/join.test.ts`

**Interfaces:**
- Consumes: `normaliseRef` from Task 2.
- Produces:
  - `JoinStore` gains `codeOwner(code: string): Promise<string | null>`, which returns the owner of an **active** code only, and `addInvite(row: { invitee_id: string; inviter_id: string; code: string; joined_at: string }): Promise<void>`, which does nothing on a conflict.
  - `join()` reads `body.ref`.
  - `createMemoryJoinStore` accepts `{ codes?: { code: string; member_id: string; revoked?: boolean }[]; failInvite?: boolean }` and exposes `invites`.

- [ ] **Step 1: Write the failing tests** in `join.test.ts`. All of them use a valid Join body plus `ref`:
  - A valid active code owned by another Member: one invite row with the inviter, the invited woman, the code and `joined_at === now`.
  - A code in messy case and spacing (`' ABCDEFGH23 '`) is credited to `'abcdefgh23'`'s owner.
  - Her own code: no row, `outcome: 'joined'`.
  - A revoked code: no row, `'joined'`.
  - An unknown code: no row, `'joined'`.
  - `ref: '<script>'`: no row, `'joined'`.
  - An already-joined Member with a ref: `'alreadyJoined'`, no row.
  - `failInvite: true`: still `'joined'`, and the Member was created.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/server/join.test.ts`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** After `createMember` succeeds, before the Free day lead mark, credit the invite inside its own try/catch:
  - Look up the owner with `codeOwner(normaliseRef(body.ref))`.
  - Skip it when there is no ref, no owner, or the owner is the woman herself.
  - Otherwise call `addInvite`.
  - Log failures as `join: could not credit invite for member <id>: <e>`.
- [ ] **Step 4: Run the tests.** Expected: PASS, including every existing join test.
- [ ] **Step 5: Commit.** `feat(#99): Join credits the invite she arrived through`

### Task 4: Postgres stores and the invite routes

**Files:**
- Modify: `supabase/functions/server/index.tsx`:
  - extend `postgresJoinStore` (near line 7963);
  - add `postgresInviteStore`;
  - add the routes next to `/bestie/consents`.
- Modify: `supabase/tests/invite_store.test.sql`: add the exact statements of both stores.

**Interfaces:**
- Consumes: `InviteStore`, `inviteOf` and `resetInvite` (Task 2), and the extended `JoinStore` (Task 3).
- Produces:
  - `GET /make-server-a278ea32/bestie/invite` → `{ success: true, invite: InviteView }`. It returns 401 signed out and 404 `{ error: 'Join Oriri first.' }` when she isn't a Member.
  - `POST /make-server-a278ea32/bestie/invite/reset` returns the same shape and status codes.

- [ ] **Step 1: Add the store statements to the SQL test:**
  - `codeOwner`: `select member_id from bestie.invite_codes where code = $1 and revoked_at is null`.
  - `addInvite`: `insert … on conflict (invitee_id) do nothing`.
  - `activeCode`, `addCode` (`on conflict do nothing returning code`), `revokeCodes` (`update … set revoked_at = $2 where member_id = $1 and revoked_at is null`) and `countJoined` (`select count(*) from bestie.invites where inviter_id = $1`).
  - Assert each result.
- [ ] **Step 2: Run** `bash supabase/twin/run.sh`. Expected: PASS once the statements match the Task 1 tables.
- [ ] **Step 3: Implement** both stores in `index.tsx`. Every statement runs in `bestieDb().begin` with `set local role service_role`, as `postgresJoinStore` does. Add the two routes in the same shape as `/bestie/consents`, using `socialUser(c)` and a 500 with a plain message on error.
- [ ] **Step 4: Run** `npx vitest run supabase/functions/server` and `bash supabase/twin/run.sh`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(#99): invite routes and Postgres stores`

### Task 5: The browser remembers the first invite and sends it with Join

**Files:**
- Create: `src/app/wellness/join/inviteRef.ts`
- Test: `src/app/wellness/join/inviteRef.test.ts`
- Modify: `src/app/wellness/WellnessSite.tsx:65` (call `captureInviteRef()` beside `captureAttribution()`)
- Modify: `src/app/wellness/functionClient/member.ts` (`JoinInput` gains `ref?: string`, plus `invite()` and `resetInvite()`), with tests in `member.test.ts`
- Modify: `src/app/wellness/join/JoinScreen.tsx` (send the ref, show the Join line)

**Interfaces:**
- Produces:
  - `export const INVITE_REF_KEY = 'wb_invite_ref'`
  - `export const INVITE_REF_TTL_MS = 30 * 24 * 60 * 60 * 1000`
  - `export function captureInviteRef(search?: string, now?: number, storage?: Storage | null): void`: stores `{ code, at }` only when there is no unexpired ref already stored.
  - `export function readInviteRef(now?: number, storage?: Storage | null): string | null`
  - `export function clearInviteRef(storage?: Storage | null): void`
  - The client gains `member.invite(): Promise<Result<InviteView>>` and `member.resetInvite(): Promise<Result<InviteView>>`, with `InviteView = { code: string; link: string; joined: number }`.
  - `export const JOIN_INVITE_LINE = 'You’re joining through a friend’s invite. She’ll see that one more woman joined, never who.'` (in `inviteRef.ts`).

- [ ] **Step 1: Write the failing tests:**
  - `?ref=ABCDEFGH23` is stored as `'abcdefgh23'`.
  - A second capture with a different valid ref keeps the first.
  - The first ref, read 30 days + 1 ms later, gives `null`, and a new capture then replaces it.
  - `?ref=<script>` and `?ref=` store nothing.
  - A storage that throws on every call: capture doesn't throw, and read returns `null`.
  - `clearInviteRef` empties it.
  - The function client: `invite()` sends GET `/bestie/invite`, `resetInvite()` sends POST `/bestie/invite/reset`, and `join({…, ref})` sends `ref` in the body.
- [ ] **Step 2: Run** `npx vitest run src/app/wellness/join/inviteRef.test.ts src/app/wellness/functionClient/member.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - Validate in the browser with a pattern equal to `CODE_PATTERN`, and keep a test that the two match, in the same way `HOME_AREAS` is kept equal.
  - In `JoinScreen`, when `readInviteRef()` returns a code, show `JOIN_INVITE_LINE` above the Join form, in the same text style as the form's helper copy.
  - Pass `ref` in the `join()` call.
  - Call `clearInviteRef()` after `joined` or `alreadyJoined`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Check in the preview:**
  - Open `/bestie?ref=abcdefgh23`, then `/join`. While signed in and not yet a Member, the line shows.
  - Without a ref, it doesn't show.
- [ ] **Step 6: Commit.** `feat(#99): remember the invite and tell her at Join`

### Task 6: Her link and count on Profile; the Status share carries her code

**Files:**
- Create: `src/app/wellness/profile/Invite.tsx`
- Create: `src/app/wellness/profile/inviteView.ts` and `inviteView.test.ts`
- Modify: `src/app/wellness/profile/progressView.ts` (`SHARE_LINK` becomes `shareLink(code?: string)`, and `shareText(name, code?)`), with tests in `progressView.test.ts`
- Modify: `src/app/wellness/profile/ShareStatus.tsx` (takes `code?: string`)
- Modify: `src/app/wellness/profile/MemberProfilePage.tsx` (loads `member.invite()` once, renders `<Invite>` after the Status share, and passes `code` to `ShareStatus`)

**Interfaces:**
- Consumes: `member.invite()` and `member.resetInvite()` (Task 5).
- Produces:
  - `export function joinedLine(n: number): string`:
    - 0 → `No one has joined through your link yet.`
    - 1 → `1 woman joined through your link.`
    - n → `${n} women joined through your link.`
  - `export const RESET_WARNING = 'Your old link will stop working. Women who already joined stay counted.'`
  - `shareLink(code)`:
    - with a code: `https://www.oriri.me/bestie?utm_source=status_share&utm_medium=share&utm_campaign=status&ref=${code}`;
    - without one: the same link without `&ref=…`.

- [ ] **Step 1: Write the failing tests:**
  - `joinedLine(0)`, `joinedLine(1)` and `joinedLine(3)` give the exact strings.
  - `shareLink('abcdefgh23')` and `shareLink()` give the exact URLs.
  - `shareText('Mover', 'abcdefgh23')` ends with the ref link.
- [ ] **Step 2: Run** `npx vitest run src/app/wellness/profile`. Expected: FAIL.
- [ ] **Step 3: Implement `<Invite>`.** It contains:
  - a heading, `Invite a friend`;
  - her link as text;
  - a "Copy link" `PillButton`, which uses `navigator.share` when present, otherwise the clipboard, with the same fallbacks as `ShareStatus`;
  - `joinedLine(joined)`;
  - a quiet "Reset link" text button that shows `RESET_WARNING` with Confirm and Cancel before it calls `resetInvite()`.

  If the invite fails to load, show nothing; Profile still renders. Use only the existing `kit` components and `wb-*` tokens, at text sizes 13 px or larger.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Check in the preview** as a signed-in Member:
  - The card shows a link of the form `/join?ref=` plus 10 characters, and the count line.
  - Reset shows the warning, and Confirm changes the code.
  - "Share or save" text ends with `&ref=<same code>`.
- [ ] **Step 6: Commit.** `feat(#99): invite link and count on Profile; Status share carries it`

### Task 7: One sentence in the privacy notice

**Files:**
- Modify: `src/app/wellness/pages/PrivacyPage.tsx` (the "What we collect" section, after the "Oriri news by email" paragraph)

- [ ] **Step 1: Add the paragraph.** This draft is for Khairul to approve in the PR:
  - **`If you join through a friend’s invite link`**, we record that she invited you, so she can see how many women joined through her link.
  - She sees a number, never your name.
  - If either of you deletes her account, the record goes too.
- [ ] **Step 2: Run** `npx vitest run` and `npm run build`. Expected: all pass, and the build succeeds.
- [ ] **Step 3: Commit.** `feat(#99): privacy notice covers invites`

---

## Release (Khairul's yes at each step)

1. **Apply migration** `20261201000100_bestie_invites.sql` to live. Nothing reads it yet, so it's safe first.
2. **Deploy `make-server`** from the branch. First compare it with the live commit `7a9047f`, following the gotcha *a-deploy-from-a-branch-ships-every-undeployed-change-since-the-last*.
3. **Merge the PR.** The site ships, with Profile and the Join line.

The server must go before the site. An old server ignores `ref` safely, but the Profile card would get 404 from `/bestie/invite` and stay hidden.
