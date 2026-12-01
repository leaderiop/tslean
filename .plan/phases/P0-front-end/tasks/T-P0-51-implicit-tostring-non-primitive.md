---
id: T-P0-51
title: "Implicit ToString of a non-primitive operand (template literal, string `+`) is extracted: the emitted Lean does not elaborate, and R-ThrowPath does not see the user `toString` it runs"
phase: P0
lane: front
status: done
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
  - "packages/translate/test/tuples.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-258
---

# T-P0-51 — Refuse implicit ToString of a non-primitive

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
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

### 2026-12-01T03:16Z · wf17-rev-T-P0-51 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P0-51-implicit-tostring` at 2e4cfc68 (base 7e727997), worktree `../tsl-T-P0-51`, every command re-run by the reviewer.
- §9.1: diff read against Deliverables / Pitfalls; tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; 9 files, all inside the amended touches. Deviation 1 (touches) accepted: `stmt.ts` lowers string `+=` to `strConcat` (line 436), `refuseExpr` needs the `CODES` row, the fixture dir is new. Deviation 2 verified: `packages/translate/src/expr.ts#stringPart` returns `undefined` for every non-primitive and the caller refuses `TSL-E500` (line 360); a record declaring `toString` is refused `TSL-E310` first (probe `withToString` → `refused TSL-E310` only). Deviation 3 accepted (no recent `packages/front/test/fixtures/*` dir has a row). But see finding 1: deviation 2 changes an existing translator-level expectation that no test update follows.
- §9.2/§9.4 re-run: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (562 valid, stale-tracker warning); `check-registries && check-links && check-ccr` → 0 (254/254); `npx vitest run packages/front` → 0, 96 files, 7154 passed; check-steps one at a time: 71-census-freshness 0 (47/986), 71-tsir-determinism 0, 72-tsir-goldens 0 (51 byte-identical), 73-assumptions 0, 74-corpus-lean 0 (138 byte-identical), 75-lake-corpus 0. Extra (packages that read front outcomes): `npx vitest run packages/smt packages/drt packages/tsir` → 0 (54 files, 2468); `npx vitest run packages/cli` → 0 (26 files, 836); `npx vitest run packages/translate` → **1 failure** (finding 1).
- §9.3 interface probes (throwaway fixture under `.tmp/`, `extractProgram`): `` `${`${p}`}` `` → E219 at `p`; `h.s += p` (field target) → E219 at `p`; `` `${mk()}` `` (call returning a record) → E219 at `mk()`; `"a" + 1 + p` → E219 at `p`; `xs.length + "" + xs` (array of records) → E219 at `xs`; `` `${k}` `` with `k: "a" | "b"` → extracted; `b: true` → extracted; `number | string` → E103, `number | undefined | null` → E123, `<A>(x: A)` → E122, `Date` → E230 (older causes kept).
- §9.3 reviewer mutations (`npx vitest run packages/front/test/lower-expr.test.ts` unless noted; each reverted):
  - R1 tuple admitted → killed (tmplTuple); R2 Map admitted → killed (tmplMap); R3 Set admitted → killed (tmplSet); R4 fn admitted → killed (tmplFn); R5 enum described as a union → killed (tmplEnum); R7 `+=` refusal located at the assignment → killed (plusAssignRecord location); R8b bigint refused → killed (tmplBig); R10 right `+` operand located at `left` → killed (plusRecord location); R11b option of a `ref` not peeled → killed (tmplOptionRecord).
  - R9b **survivor**: `undef` / `null` / `void` moved to a refusing case → lower-expr 77/77 pass, and `packages/front` + `packages/translate` pass apart from the unrelated finding-1 test. Reachable: on the branch `"x" + null`, `` `${undefined}` ``, `(u: undefined) => `a${u}`` are extracted; under R9b all three are refused E219 (finding 2).
  - R6 survivor: the deferred-type guard inverted (`if ("code" in type) return "…"`) → 77/77 pass; on probes the declaration's own code is unchanged (E103, E123, E230), so it is equivalent on the inputs reached. No action required.
- Baseline-only: n/a (no full run: changes requested before §9 step 5).
- Findings (checklist):
  - [ ] **F1 (blocking, regression).** `npx vitest run packages/translate/test/tuples.test.ts -t "each refused position"` fails on 2e4cfc68 (and alone, unmutated; load 9–13): `concatStr (a tuple in a string concatenation): expected undefined to be 'refused'` at `packages/translate/test/tuples.test.ts:407`. Cause: `concatStr` (`packages/translate/test/fixtures/tuples/refused.ts:84`, `"x" + p` with `p: readonly [number, string]`) is now refused at the front `TSL-E219`, so it never reaches the translator, while the `REFUSALS` row at `tuples.test.ts:359` still says `where: "translator", code: "TSL-E500"`. The full `pnpm check` would fail. Fix: amend touches under §6.3 with `packages/translate/test/tuples.test.ts` (no active task touches it; T-CHK-EXIT is done), change that row to `where: "front", code: "TSL-E219", message: "a tuple"`, and run the whole `npx vitest run packages/translate` suite (now a touched package) in the pre-review gate. Search the other packages' tests for every assertion on the translator's `TSL-E500` "value in a string concatenation" refusal of a front-extracted declaration (the reviewer found only this one; `tuples.test.ts:521` builds TSIR directly and stays valid).
  - [ ] **F2 (test gap).** Add positive controls for the bare `undefined` / `null` operands the spec row says are kept (e.g. `export const plusNull = (): string => "x" + null`, `` export const tmplUndef = (): string => `${undefined}` ``, and a `u: undefined` parameter) to `packages/front/test/fixtures/implicit-tostring/input.ts` and to the positive `it.each` list, so that reviewer mutation R9b is killed. Record the killing test in the next handoff.

### 2026-12-01T04:25Z · wf17-impl-T-P0-51 · in-progress → review
- Did (review findings of 2026-12-01T03:16Z):
  - [x] **F1.** Touches amended (§6.3) with `packages/translate/test/tuples.test.ts`: the `concatStr` fixture (`"x" + p`, `p: readonly [number, string]`) is now refused at the front, so its `REFUSALS` row reads `where: "front", code: "TSL-E219", message: "a tuple"` (row label notes T-P0-51). Overlap check at amendment time: the active tasks on main (T-P2-60: `packages/translate/test/index-semantics.test.ts`, `fixtures/index-semantics/**`; T-FLOW-34: `packages/front/src/lower/call-flows.ts`, its test and fixtures) do not touch it. `tuples.test.ts:521` builds TSIR directly and is unchanged. Search for other assertions on the translator's string-concatenation `TSL-E500` of a front-extracted declaration (`grep -rn "E500\|string concatenation" packages/*/test`): none other (the `scale-bound` "string concatenation" row concatenates strings).
  - [x] **F2.** Positive controls `plusNull` (`"x" + null`), `tmplUndef` (`` `${undefined}` ``) and `tmplUndefParam` (`u: undefined`, `` `a${u}` ``) added to `packages/front/test/fixtures/implicit-tostring/input.ts` and to the positive `it.each` list.
- Commands:
  - `npx vitest run packages/front/test/lower-expr.test.ts packages/translate/test/tuples.test.ts` → exit 0, 2 files, 96 passed
  - pre-review gate, whole touched packages: `npx vitest run packages/translate` → exit 0, 96 files, 1155 passed; `npx vitest run packages/front` → exit 0, 96 files, 7157 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (562 tasks valid; stale-tracker warning expected on a branch)
  - check-steps: not re-run; this round changes only test files and a test fixture (no source, refusal code, TSIR, translator or Lean input; `grep` finds no check-step reading `implicit-tostring` or the translate tests). The previous round's 71-census-freshness / 71-tsir-determinism / 72 / 73 / 74 / 75 results (exit 0) stand.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Mutations:
  - R9b (`undef` / `null` / `void` moved to a refusing case of `structuralToStringKind`) → killed by `lower-expr.test.ts` "plusNull (a primitive operand) is extracted", "tmplUndef …", "tmplUndefParam …" and "every refused declaration is absent … no TSL-E219 lands outside them" (4 failed / 76 passed); reverted.
  - F1 adds no guard or branch, so no mutation applies: the changed row is itself the regression assertion (the old `where: "translator"` row fails on this branch, as the reviewer showed).
- Baseline-only: n/a (no full run by the implementer, §7 as amended 2026-12-01).
- Flakes: none (load 7.3 to 8.6).
- Next: reviewer re-runs F1/F2 tests and mutations, then the §9 step 5 full `pnpm check`.

### 2026-12-01T05:05Z · wf17-rev-T-P0-51 · review → done (approved)
- Reviewed: branch `tsl/T-P0-51-implicit-tostring` at 7acad926 (round 2, after the changes requested at 2026-12-01T03:16Z), worktree `../tsl-T-P0-51`; every command re-run by the reviewer.
- §9.1: round-2 diff (`git diff 2e4cfc68..7acad926 -- packages`) is the `concatStr` row of `packages/translate/test/tuples.test.ts` (now `where: "front", code: "TSL-E219", message: "a tuple"`) and three positive controls (`plusNull`, `tmplUndef`, `tmplUndefParam`) in the fixture and the positive `it.each`. Tracker diff empty; 10 files, all inside the amended touches. Deviation 1 (touches amended with `tuples.test.ts`) accepted: it is the fix F1 asked for. Deviation 2 (no check-step re-run this round) accepted: the round changes only test files and a test fixture under `packages/*/test`, which no check-step 71–75 reads; the full gate below re-ran them all on the rebased tree anyway. Reviewer search `grep -rn "E500\|string concatenation" packages/*/test` finds no other translator-level assertion on a front-extracted string concatenation of a non-primitive (`tuples.test.ts:521` builds TSIR directly).
- Findings of 2026-12-01T03:16Z: F1 fixed (verified), F2 fixed (verified).
- §9.2 re-run: `npx vitest run packages/front/test/lower-expr.test.ts packages/translate/test/tuples.test.ts` → exit 0, 2 files, 96 passed.
- §9.3 reviewer mutations (each reverted, tree clean after):
  - R9b-null (`null` alone moved to a refusing case) → killed: "plusNull (a primitive operand) is extracted" + the program-level "no TSL-E219 lands outside them" (2 failed).
  - R9b-undef (`undef` alone moved to a refusing case) → killed: "tmplUndef …", "tmplUndefParam …" + the program-level test (3 failed).
  - R13 tuple admitted (`case "tuple": return undefined`) → killed in the other package: `packages/translate/test/tuples.test.ts` "each refused position has its code and message" (1 failed).
  - Survivors: none new (R6 from round 1 stays equivalent on reachable inputs, as recorded then).
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (562 valid, stale-tracker warning expected on a branch); `check-registries && check-links && check-ccr` → 0.
- §9.5: rebased onto main 978f8fb4. One conflict, in the append-only `spec/README.md` Change History cell (main's T-CHK-EXIT took revision 1.258 for CCR-EL-256). Resolved per §8: both entries kept, T-P0-51's entry renumbered 1.259 and placed first, Revision bumped to 1.259. EL-COMP-008 rebased cleanly (still 1.52 → 1.53). After the rebase: `check-registries && check-links && check-ccr` → 0 (255 registered, 255 cited). R4: the task lists no regenerated artifact; the full gate's 72/74 confirm goldens and Lean corpus byte-identical.
- Full gate: `pnpm check` on the rebased tree 44e0986c (detached, log `.tmp/full-check.log`) → exit 0, "run-check: all steps passed"; vitest 339 files, 12355 passed, 3 failed = the 3 known `evaluate-decision.differential` KNOWN-FAILURE tests only. No re-runs needed. Load 6.3 at start, 6.8 at end.
- [x] `pnpm check` exits 0 (reviewer, §9 step 5).
- Baseline-only: yes.
