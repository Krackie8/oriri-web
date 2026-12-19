-- Her first name on the Profile card (12-19): optional, what Bestie calls her. Nothing else that names her is
-- stored. The check mirrors cleanFirstName's length and trim (the shape of the letters is checked in the function).
-- Additive. bestie.members is reached by service_role only, like before.

set local lock_timeout = '5s';

alter table bestie.members add column first_name text
  constraint members_first_name_shape check (
    first_name is null or (char_length(first_name) between 1 and 30 and first_name = btrim(first_name))
  );
