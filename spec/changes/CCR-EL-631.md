---
date: 2026-12-29
task: T-P6-283
---

CCR-EL-631 — T-P6-283 (TSL-C3; EL-COMP-005 §6): a field that nested object literals give twice (`{ ...{ ...o, b: x }, b: !x }`) has its last value. It was given twice in one structure update, which Lean rejects with the whole module. The value replaced is dropped when nobody can tell that it was evaluated, whatever its type, and is evaluated before the last one otherwise. The properties of spread literals that follow each other are one list of fields, so `{ ...{ a: 1 }, b: 2 }` is the literal `{ a: 1, b: 2 }`. The decoders of TSIR refuse a list of fields that gives a name twice. Tests: `packages/front/test/field-given-twice.test.ts`, `packages/translate/test/field-given-twice.test.ts`, `packages/tsir/test/field-given-twice.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-631 — T-P6-283: §6: a list of fields gives a name once, in every version, and its order is that of the evaluation and of the keys; every decoder refuses a document that breaks it. No change of the format.
