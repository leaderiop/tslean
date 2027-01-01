---
date: 2027-01-01
task: T-P6-339
---

CCR-EL-807 — T-P6-339: `JSON.stringify` of a union of values that `typeof` tells apart is modelled. A union of texts or of scalars is exact: it was refused `TSL-E305` as a parameter, a field or an element.

## spec/components/007-ownership-tier1.md

CCR-EL-807 — T-P6-339: a value of a union of texts or of scalars has no key that its type does not show.

## spec/components/011-effect-adapter.md

CCR-EL-807 — T-P6-339: such a union is in the modelled form of `JSON.stringify`.
