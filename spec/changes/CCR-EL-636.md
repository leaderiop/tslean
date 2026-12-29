---
date: 2026-12-29
task: T-P6-632
---

CCR-EL-636 — T-P6-632 (TSL-S3, TSL-C3; EL-COMP-009 §1, §7.3, §8.7, §8.8, EL-COMP-008): `tsl-value/0` has a form for a `Date` (its time value, the invalid one too) and `null` has one wherever a type names it, so a declaration that takes or gives either runs in Node and in Lean on the same inputs. A comparison of a foreign project also takes the calls that the project's own tests make. A function counts as compared from 30 equal values on, in each zone that was run; below that, or when they all gave one answer, it is `weak` (`tsl-census-generality/5`). A library that reads local time is run in UTC, `Europe/Paris` and `Asia/Kolkata`. No encoding that existed changes. Compared with Node: std-semver 9 to 8 functions (`isWildcard` gave one answer only), tempo 3 to 48, zod 3 to 4, and three weakly; no value differs. Tests: `packages/cli/test/dates-against-node.test.ts`, `packages/cli/test/zones-against-node.test.ts`, `packages/cli/test/libraries-against-node.test.ts`, `tests/census-against-node.test.ts`, `packages/drt/test/dates-and-null.test.ts`, `packages/tsir/test/value.codec.test.ts`, `lean/TsLean/Tests/Oracle.lean`

## spec/components/007-ownership-tier1.md

CCR-EL-636 — T-P6-632: realm.7: the reason why the DRT cannot falsify it.

## spec/components/008-tsl-diagnostics.md

CCR-EL-636 — T-P6-632: `TSL-E509`: a thrown `null` or `Date` is refused as one that no type names; both have a form elsewhere.

## spec/components/009-drt-encoding.md

CCR-EL-636 — T-P6-632: §1 the form `{date}` and where `{null}` inhabits; §7.3 what has no form and what cannot be thrown; §8.7 how dates and `null` are drawn; §8.8 the zones, the line of 30 values, the library's own calls, and the members of a class.
