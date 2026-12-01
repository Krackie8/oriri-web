/**
 * Member (GLOSSARY.md): Join and "who am I". Joining writes bestie.members and
 * bestie.consents only in the edge function; the browser just sends her answers.
 */
import type { Core } from './core'
import type { Result } from './types'

export type ConsentPurpose = 'terms' | 'location' | 'wellness_signals' | 'personalisation' | 'push' | 'marketing'

export interface JoinInput {
  adult: boolean
  homeArea: string
  /** Optional, shown as "self-added". */
  instagram?: string
  /** The two Join boxes (DEC-029): `bestie` is "Make Bestie mine". Marketing is asked later. */
  consents: { terms: boolean; bestie: boolean }
  /** The invite code she arrived through, if any. */
  ref?: string
}

/** Her own invite (DEC-032): the code, the link to share, and how many women joined through it. */
export interface InviteView {
  code: string
  link: string
  joined: number
}

/** Her choices after Join. Null: no answer yet (for marketing, "not asked yet"). */
export interface ConsentChoices {
  bestie: boolean | null
  marketing: boolean | null
}
export type ConsentChoice = keyof ConsentChoices
export type ChoicesOutcome = { outcome: 'choices'; choices: ConsentChoices } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

export interface Member {
  city: string
  homeArea: string
  instagram: string | null
}

export type JoinOutcome =
  | { outcome: 'joined'; member: Member }
  | { outcome: 'alreadyJoined'; member: Member }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'signedOut' }

export type MeOutcome = { outcome: 'member'; member: Member } | { outcome: 'notJoined' } | { outcome: 'signedOut' }

export function createMember(core: Core) {
  return {
    async join(input: JoinInput): Promise<Result<JoinOutcome>> {
      const r = await core.request<{ outcome: 'joined' | 'alreadyJoined'; member: Member }>('POST', '/bestie/join', { body: input })
      if (r.ok) return { ok: true, data: { outcome: r.data.outcome, member: r.data.member } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 400) return { ok: true, data: { outcome: 'invalid', message: r.error.message } }
      return r
    },

    async choices(): Promise<Result<ChoicesOutcome>> {
      const r = await core.request<{ choices: ConsentChoices | null }>('GET', '/bestie/consents')
      if (r.ok) return { ok: true, data: r.data.choices ? { outcome: 'choices', choices: r.data.choices } : { outcome: 'notJoined' } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      return r
    },

    async setChoice(choice: ConsentChoice, granted: boolean): Promise<Result<ChoicesOutcome>> {
      const r = await core.request<{ choices: ConsentChoices }>('POST', '/bestie/consents', { body: { choice, granted } })
      if (r.ok) return { ok: true, data: { outcome: 'choices', choices: r.data.choices } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      if (r.error.status === 404) return { ok: true, data: { outcome: 'notJoined' } }
      return r
    },

    async me(): Promise<Result<MeOutcome>> {
      const r = await core.request<{ member: Member | null }>('GET', '/bestie/member')
      if (r.ok) return { ok: true, data: r.data.member ? { outcome: 'member', member: r.data.member } : { outcome: 'notJoined' } }
      if (r.error.status === 401) return { ok: true, data: { outcome: 'signedOut' } }
      return r
    },

    async invite(): Promise<Result<InviteView>> {
      const r = await core.request<{ invite: InviteView }>('GET', '/bestie/invite')
      return r.ok ? { ok: true, data: r.data.invite } : r
    },

    async resetInvite(): Promise<Result<InviteView>> {
      const r = await core.request<{ invite: InviteView }>('POST', '/bestie/invite/reset')
      return r.ok ? { ok: true, data: r.data.invite } : r
    },
  }
}
