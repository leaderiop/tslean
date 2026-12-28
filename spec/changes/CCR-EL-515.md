---
date: 2026-12-28
task: T-P6-504
---

CCR-EL-515 — T-P6-504 (TSL-C3; EL-COMP-018): the order of the fields of a record and of the variants of a union is as the source writes it, and by name where it writes none. It was the TypeScript checker's, which changes with its version, with the order of the imports and with the names of the files. Test: `packages/front/test/type-order.test.ts`

The generated name of a union that nobody declares changes once where its variants were not in the order of their names. To find the new name, put the names of the variants in alphabetical order: `UnionStoredCharged-26d7909d9f6f` is `UnionChargedStored-c3947ec4757a`. The digest changes with it. A proof that names such a union has to be changed; a union that an alias declares keeps its name.

## spec/components/009-discriminated-unions.md

CCR-EL-515 — T-P6-504: revision 1.21, the section on the order of fields and variants.

## spec/components/015-jscollections-semantics.md

CCR-EL-515 — T-P6-504: "declaration order" refers to that section.
