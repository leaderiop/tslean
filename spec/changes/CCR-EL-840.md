---
date: 2027-01-01
task: T-P6-827
---

CCR-EL-840 — T-P6-827: a constant that holds a `Brand.nominal<T>()` of effect was refused, though the function only gives its argument back. It is read as that function now, without new Lean. In qadi's core this lets 15 more declarations through, 147 of 995 after 132. What tests the value (`.is`, `.option`, `.result`, `Brand.make`, `Brand.check`, `Brand.all`) stays refused, and so does a brand on anything but a text.

## spec/components/011-effect-adapter.md

§4.2, new: where a `Brand.nominal` is read, what it does, what is refused.

## spec/behaviors/007-p5-library-adapters.md

BEH-EL-025: the module `effect-brand.ts` of the adapter, and what `module.ts` and `module-init.ts` ask of it.

## spec/invariants.md

INV-EL-021: the same module in the closed list.
