---
date: 2027-01-01
task: T-P6-805
---

CCR-EL-815 — T-P6-805: effect 4.1.2 was compared with 4.0.0-rc.117 where a row or a listed function depends on it, and the spec says what was compared, where the two differ and what no row reaches. A copy of 4.1.2 with the files of the published package is no longer "not a copy that we compared": the report says that it was compared with the rows on 2027-01-01. A constant that holds `S.Record(S.Literals([1, "1"]), X)` is now refused TSL-E401: two literals of the key name one property, and effect 4.2.3 throws for that while the module loads. So is a key that holds such literals, or one literal twice, beside a template or `S.String`: 4.0.0-rc.117 throws for the second.

## spec/components/011-effect-adapter.md

CCR-EL-815 — T-P6-805: §1, what was compared with effect 4.1.2, and what the report says of a copy of it.

## spec/components/001-effect-adapter-matrix.md

CCR-EL-815 — T-P6-805: the pin policy, the releases whose files are known.
