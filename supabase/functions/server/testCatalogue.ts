/**
 * A fixed Catalogue for tests that name the items they expect: the seed as it was before the free sixteen
 * (DEC-067). Growing the Catalogue then changes no rule test; variety over the full seed is in bestie.rest.test.ts.
 */
import { CATALOGUE_SEED, FIRST_BREATH_ITEM, FREE_SEED } from './catalogueSeed.ts'

export const smallCatalogue = () => [...CATALOGUE_SEED.filter((i) => !FREE_SEED.includes(i)), FIRST_BREATH_ITEM].map((i) => ({ ...i, id: `cat-${i.slug}` }))
