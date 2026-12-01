---
id: T-P0-51
title: "Implicit ToString of a non-primitive operand (template literal, string `+`) is extracted: the emitted Lean does not elaborate, and R-ThrowPath does not see the user `toString` it runs"
phase: P0
lane: front
status: in-progress
owner: wf17-impl-T-P0-51
claimed_at: 2026-12-01T02:35:26Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/fixtures/implicit-tostring/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-258
---

# T-P0-51 — Refuse implicit ToString of a non-primitive

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-P0-41 review (omp-reviewer, 2026-09-29)

## Goal

`strConcat` (a template literal `` `${r}` ``, `"x" + r`) is extracted whatever the operand type. For an object operand JavaScript runs ToString → ToPrimitive → the object's own `toString` / `valueOf` (ECMA-262 §7.1.17, §7.1.1), which is user code: the front-end admits a record whose `toString` field is a throwing function (`{ n: 1, toString: () => { throw "x" } }`). Today this is LOUD, not silent: the translator emits the operand itself as a string (`return r`, `JsString.append "x" r`, `JsString.append "x" xs` for a `number[]`), which does not elaborate (Lean type mismatch). But it is admitted by the front-end, and the throw-path rule (T-P0-41) does not count it as a throw site because it is not a call.

## Probes (reviewer, 2026-09-29, `extractProgram` + `translateProgram` + `lake env lean`)

```ts
type R = { n: number; toString: () => string }
export const tmpl1 = (r: R): string => `${r}`          // extracted; Lean: `return r` (type mismatch)
export const tmpl2 = (r: R): string => `a${r}b`       // extracted; Lean: JsString.append … r (type mismatch)
export const plus = (r: R): string => "x" + r         // extracted; same
export const plusArr = (xs: number[]): string => "x" + xs // extracted; JsString.append … xs (type mismatch)
```

## Deliverables

- refuse (a new lowering code in the E2xx block, registered in `008-tsl-diagnostics.md` with a CCR row) a `strConcat` operand whose type is not primitive (records, arrays, maps, sets, functions, options of them); a later task may model arrays of primitives through `join`;
- negative tests per operand kind, positive controls (numbers, strings, booleans, bigints, options of primitives if the translator models them);
- census: goldens byte-identical expected (no corpus function concatenates a non-primitive), verify.
