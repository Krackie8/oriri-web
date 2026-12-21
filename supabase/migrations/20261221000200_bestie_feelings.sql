-- How a Suggestion felt to her (DEC-068): the heart and the three faces, which until now stayed on her phone.
-- Null until she says. Bestie learns from it only with her personalisation Consent (checked in the function).
-- Additive. Written by service_role only, like the rest of bestie.suggestions.

set local lock_timeout = '5s';

alter table bestie.suggestions
  add column feel text constraint suggestions_feel_known check (feel in ('loved', 'ok', 'skip')),
  add column felt_at timestamptz;
