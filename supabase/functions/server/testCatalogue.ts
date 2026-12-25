/**
 * A fixed Catalogue for tests that name the items they expect: the bestie-10 seed as it was before the free
 * sixteen (DEC-067). Growing the Catalogue then changes no rule test; variety over the full seed is in bestie.rest.test.ts.
 */
import { CATALOGUE_SEED_10, FIRST_BREATH_ITEM, FREE_SEED } from './catalogueSeed.ts'

const withIds = (seed: typeof CATALOGUE_SEED_10) => [...seed, FIRST_BREATH_ITEM].map((i) => ({ ...i, id: `cat-${i.slug}` }))

/** The whole bestie-10 seed, for tests whose expectation is about what that Catalogue gives. */
export const seed10Catalogue = () => withIds(CATALOGUE_SEED_10)

const free = new Set(FREE_SEED.map((i) => i.slug))
export const smallCatalogue = () => withIds(CATALOGUE_SEED_10.filter((i) => !free.has(i.slug)))
