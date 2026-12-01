---
id: T-P0-51
title: "Implicit ToString of a non-primitive operand (template literal, string `+`) is extracted: the emitted Lean does not elaborate, and R-ThrowPath does not see the user `toString` it runs"
phase: P0
lane: front
status: review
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

## Handoff log

### 2026-12-01T03:40Z · wf17-impl-T-P0-51 · in-progress → review
- Did: new code `TSL-E219` (expr block, "Implicit ToString of a non-primitive operand"). `packages/front/src/lower/expr.ts#refuseImplicitToString` (with `implicitToStringKind` / `structuralToStringKind`) refuses, located at the operand, a template-literal part and a string `+` operand (either side) whose TSIR type is not primitive after peeling options and resolving declarations: a record, a union, an array, a tuple, a `Map`, a `Set`, a function, a `lib`/`opaque` object, or an option of one. `packages/front/src/lower/stmt.ts` applies it to the string `+=` desugar too. Primitives (`num`, `bigint`, `str`, `bool`, `undef`, `null`, `void`, literals), options of them and string enums are kept. Code registered in `packages/front/src/diagnostics.ts` and in EL-COMP-008 rev 1.53 (row, block heading `TSL-E200`–`TSL-E219`, registered-by note, Change History) and `spec/README.md` rev 1.258, CCR-EL-258 (reserved in the claim commit 7e727997).
- Tests: `packages/front/test/lower-expr.test.ts` block "implicit ToString of a non-primitive operand is refused (TSL-E219, T-P0-51)" over the new fixture `packages/front/test/fixtures/implicit-tostring/` at `extractProgram`: 15 negatives (one per operand kind, both `+` sides, infix template, option of record/array, `+=`, Effect `Option` as a `lib` type), each `refused` with exactly `["TSL-E219"]`, one diagnostic located exactly on the operand text, message names the kind; 14 positive controls extracted (number, string, boolean, bigint, number literal, string+string, `number | undefined`, `string | null`, alias, optional alias, string enum, field read `p.n`, numeric `+=`); one program-level test (refused names absent, 15 E219 in all). Red first: at ad200551 (tests only) the block failed 15/15.
- Deliverables: (1) refusal + registration + CCR: done. (2) negative per kind + positive controls: done (options of primitives are modelled by the translator's `stringPart`, so they are positive controls). (3) census/goldens byte-identical: 72-tsir-goldens "51 goldens byte-identical", 74-corpus-lean "138 corpus files byte-identical", 71-census-freshness "qadi.json is fresh (47/986)".
- Acceptance (the task has no checkbox list; its Deliverables are checked above):
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok")
  - `node scripts/check-plan.mjs` → exit 0 (562 tasks valid; stale-tracker warning expected on a branch)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 192 links OK; 254 registered, 254 cited)
  - `npx vitest run packages/front/test/lower-expr.test.ts` → exit 0, 77 passed
  - pre-review gate, whole touched package: `npx vitest run packages/front` → exit 0, 96 files, 7153 passed (run before the `tmplLib` case was added in 61f799ea, a test+fixture-only commit; lower-expr re-run after it: 77 passed)
  - check-steps, one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness exit 0 (104 s); 71-tsir-determinism exit 0; 72-tsir-goldens exit 0; 73-assumptions exit 0 (50 modules, 346 assumptions, 0 undeclared); 74-corpus-lean exit 0; 75-lake-corpus exit 0 (build ok, axioms clean)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, `schema.ts` or `vitest.config.*`)
  - `git diff --stat main...HEAD` → 9 files, all inside the (amended) touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty
- Tree: a85eeb1b (before this handoff commit); base 7e727997
- Baseline-only: n/a (no full run by the implementer, §7 as amended 2026-12-01)
- Probes (implementer mutations, each reverted; `npx vitest run packages/front/test/lower-expr.test.ts`):
  - M1 binary `+` refusal removed → killed (5 failures, e.g. "plusArray is refused …")
  - M2 right `+` operand unchecked → killed (4, e.g. "plusArray is refused …")
  - M3 left `+` operand unchecked → killed (2, "plusRecordLeft is refused …")
  - M4 template refusal removed → killed (11, e.g. "tmplMap is refused …")
  - M5 `+=` refusal removed → killed (2, "plusAssignRecord is refused …")
  - M6 option not peeled → killed (3, "tmplOptionRecord is refused …", "plusOptionArray …")
  - M7 enum refused → killed (2, "tmplEnum (a primitive operand) is extracted")
  - M8 union described as record → killed (1, "tmplUnion is refused … (a union)")
  - M9 primitives refused → killed (19)
  - M11 `lib`/`opaque` admitted → killed (2, "tmplLib is refused …")
  - M12 template refusal located at the whole template → killed (10, location assertions)
  - Survivors, equivalent on every reachable input: M10 (alias target not followed), M14 (ring guard removed), M15 (unresolved id admitted): the front-end never emits an `alias` declaration (`grep -rn 'k: "alias"' packages/front/src` finds only a reader) and every `ref` it emits names a collected record/union/enum, so `resolve` only ever returns `decl` here; the branches keep the helper total over the TSIR decoder's inputs (a ring would otherwise loop forever). M13 (deferred-refusal guard removed): a deferred refusal is a `Diagnostic` with no `k`, which falls to `structuralToStringKind`'s end and returns `undefined` exactly as the guard does; the guard states the intent.
- Regenerated artifacts: unchanged (goldens, Lean corpus byte-identical; digest not touched).
- Flakes: none (load average 8 to 20 during the runs).
- Evidence: commits 2b7048fd (touches), ad200551 (red tests), dadc51a6 (impl), 82704d34 (spec), 61f799ea (lib case), c0f9a162 (handoff).
- Deviations:
  1. Touches amended (§6.3, committed 2b7048fd): `packages/front/src/lower/stmt.ts` (string `s += v` is the same implicit ToString and lowers to `strConcat` there; leaving it would keep the gap), `packages/front/src/diagnostics.ts` (`refuseExpr` takes a code of the `CODES` table, so a new code must be registered there), `packages/front/test/fixtures/implicit-tostring/**` (tests at `extractProgram` need their own project; the shared `fixtures/expr/input.ts` is outside touches). No active task touched these paths at claim time.
  2. The Goal's premise is partly outdated on current main: a record type that declares its own `toString` / `valueOf` is already refused `TSL-E310` (T-BUG-05/T-P3-12), checked first and kept; and the translator now refuses a non-primitive `strConcat` part `TSL-E500` (`translate/src/expr.ts#stringPart`) instead of emitting Lean that does not elaborate. The front refusal is still added as specified, so the declaration is refused at the front with a located code instead of passing to the translator.
  3. No `fixtures/README.md` provenance row: recent `packages/front/test/fixtures/*` directories (await-using-refusal, numeric-literal-range) have none; `fixtures/README.md` is outside touches.
- Open: none filed. A later task may model arrays of primitives through `join` (as the Deliverables say).
- Next: reviewer runs the §9 step 5 full `pnpm check` and ticks "pnpm check exits 0".
