---
date: 2026-12-30
task: T-P6-696
---

CCR-EL-694 — T-P6-696 (EL-COMP-009 §8.7, ADR-EL-014, TSL-S3): the DRT draws values that are related to each other and to what the source asks. 15 of the 717 mistakes of `.reports/tsl/drt/mutation.json` were found by the nightly profile alone, most of them because two inputs have to fit each other, which independent draws do in one case of some hundred. A key of an object becomes a literal that the module compares with, and a string of the case asks for it; the literals that one branch asks of several fields are written into one record; one number is not finite beside others that are; a string that the source gives to `JSON.parse` is often JSON of the type that the result is taken for. No profile has more cases, and every value that was drawn can still be drawn. Tests: `packages/drt/test/related-values.test.ts`.

## spec/components/009-drt-encoding.md

CCR-EL-694 — T-P6-696: §8.7: a key that is a literal of the module, literals asked together, one number that is not finite, texts that are JSON.
