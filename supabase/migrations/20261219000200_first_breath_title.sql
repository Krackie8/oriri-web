-- The first-breath slice has one name for everyone (12-19): Members saw the Catalogue title "One minute to breathe",
-- visitors "One minute with Bestie". The seed (catalogueSeed.ts FIRST_BREATH_ITEM) now says the same; a test checks it.

set local lock_timeout = '5s';

update bestie.catalogue_items set title = 'One minute with Bestie' where slug = 'firstbreath';
