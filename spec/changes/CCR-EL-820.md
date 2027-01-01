---
date: 2027-01-01
task: T-P6-807
---

CCR-EL-820 — T-P6-807: a brand of Effect was recognised by a file path, outside the adapter. So a folder of another name was not seen, a release out of range was taken, and the members of a copy's `Brand` were not asked.

## spec/components/011-effect-adapter.md

CCR-EL-820 — T-P6-807: §6 says which member of an intersection marks a brand of Effect, and that an intersection with a type of a release out of range is refused TSL-E408.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-820 — T-P6-807: `packages/front/src/types/brand.ts` asks the adapter, so no core seam recognises Effect by a source name, a path or the name of the package. BEH-EL-025 says that its list is complete, and the key `~effect/…` counts as a spelling of the name.

## spec/invariants.md

CCR-EL-820 — T-P6-807: INV-EL-021 says the same.
