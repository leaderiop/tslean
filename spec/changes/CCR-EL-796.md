---
date: 2026-12-31
task: T-P6-338
---

CCR-EL-796 — T-P6-338: a record whose tag is typed as several literals (`{ _tag: k }` with `k: "A" | "B"`) had no conversion into a tagged union. The value of its tag chooses the variant now.

## spec/components/008-tsl-diagnostics.md

CCR-EL-796 — T-P6-338: the conversion of such a record. A text that is no tag of the union is a model failure, so there is no conversion inside a list or a record for a text; a boolean tag has one everywhere. A variant that would gain a field stays refused.
