import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

// Iterators and generators (`*Iterator`, `*Generator`, `*IteratorObject`,
// §27.1/§27.5): `ref.ts` recognises the whole family by its owner spelling
// (`family: "Iterator"`), not by an enumerated owner list, because the lib
// declares one such interface per container (`ArrayIterator`, `MapIterator`,
// `SetIterator`, `StringIterator`, `RegExpStringIterator`, the generator
// interfaces, …). Every member of every one of them advances or closes the
// receiver (`mutating-members.ts`'s `ITERATOR_OWNER` rule): `conservativeFacts`
// applies that rule directly from `ref.family`, so no per-owner row is needed
// here.
registerArea([] satisfies readonly RowSeed[])
