---
date: 2026-12-28
task: T-P6-468
---

CCR-EL-495 — T-P6-468 (TSL-C3, TSL-S2; EL-COMP-005 revision 1.53 §2.1): a store under a known name changes that member only, so a class that is not read under it keeps its members

## spec/components/005-tsir-v0.md

CCR-EL-495 — T-P6-468 (TSL-C3, TSL-S2; ADR-EL-005): in §2.1 a store under a known name changes that member of any object, so a class whose reads the model answers without that name keeps its members: `d[k]!.n = 0` refused the reads of `Money.zero`. A value read under an unknown name that goes through `??` into an operator is handed to nobody. No change of the format
