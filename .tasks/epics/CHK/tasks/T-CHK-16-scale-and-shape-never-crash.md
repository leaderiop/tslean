---
id: T-CHK-16
title: "The front and the flow walk never crash on a large or deeply shaped module: a size and shape sweep must give a result or a located refusal, never a stack overflow or an internal error"
phase: CHK
lane: front
status: review
owner: impl-chk16
claimed_at: 2026-10-10T20:21Z
size: M
priority: critical-path
depends_on: [T-FLOW-05, T-FLOW-17, T-FLOW-18, T-PIPE-04]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/nesting.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/src/bulk.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/walk.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/convert.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/cli/test/scale-bound.test.ts"
  - "packages/front/test/fixtures/scale-sweep/**"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-231
decision: [D-09]
findings: [C09.22, C09.14, C09.47]
fulfils: []
relates: [T-FLOW-15, T-OUT-08, T-CHK-13]
---

# T-CHK-16 — The front never crashes on a large or deeply shaped module

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report, item (4) (`[claude-filer19]`). Both defects are pre-existing on `main`. Priority `critical-path`: a crash is not a refusal, so the user gets no located diagnostic and the whole `extractProgram` call is lost (the T-FLOW-15 rule: "the front refuses or lowers, never throws on type-valid TypeScript").
>
> **Checked first, per §6.5:** T-FLOW-15 (done) fixed one internal-error shape in `flows.ts` (narrowed optional callee) and T-FLOW-17/18 fix two more; T-OUT-08 covers emission throws in the translator; T-CHK-13 hardens the panic sweep's evidence. None sweeps SIZE or SHAPE (large modules, big literals, deep nesting, long spreads). Extending T-FLOW-15 is impossible (`done`). This task depends on T-FLOW-05, T-FLOW-17 and T-FLOW-18 (V8: `packages/tsir/src/flows.ts`) and reads T-PIPE-04 (verify pipeline) for the ill-typed question below. T-BLT-05/08/09, T-CHK-13/15 and T-TRK-* touch none of this task's files.

## Goal
`extractProgram` (and the flow walk under it) returns a result or a located `TSL-E` refusal on every input in the sweep below; no `RangeError: Maximum call stack size exceeded`, no `ts-lean internal error`. The ill-typed `Number.parseFloat([["a", 1]])` is refused by the type-valid pipeline before the flow walk, or, if it can still reach `flows.ts`, the walk refuses it instead of throwing.

## Why
- `packages/front/src/lower/extract.ts:219` does `push(...trust)`: spreading a large array into a call argument list overflows the stack on a module of about 1,000+ functions (reproduced by the T-BLT-03 reviewer; the qadi core has 152 declarations, so the census never saw it). The same hazard exists wherever `push(...x)`, `Math.max(...x)`, `String.fromCharCode(...x)` or `concat.apply` receive an unbounded array: `rg -n "\.push\(\.\.\." packages/*/src`.
- `packages/tsir/src/flows.ts:347` throws `ts-lean internal error: array literal of non-array type` for `Number.parseFloat([["a", 1]])` (an ill-typed argument). The type-valid pipeline (T-PIPE-04) is meant to refuse ill-typed input before the flow walk; this task decides whether any path still reaches the walk (the `extract` command and `analyze` on a project that has type errors are the candidates) and, if yes, treats it as the T-FLOW-15 crash class.

## Findings addressed
- C09.14: both defects, plus the sweep that finds the next one.

## Decision
- D-09: the front is the checker adapter; a refusal is a located diagnostic. No new decision.

## Read first
- `packages/front/src/lower/extract.ts` (around :219), `packages/tsir/src/flows.ts` (:347 and every `internal(...)`), `packages/front/test/internal-error-sweep.test.ts` (T-FLOW-15's sweep, the pattern to extend), `.tasks/epics/FLOW/tasks/T-FLOW-15-flow-walk-never-throws.md`, `.tasks/epics/PIPE/tasks/T-PIPE-04-verify-pipeline.md`.

## Deliverables
- `packages/front/test/scale-sweep.test.ts` with generated fixtures (generated in the test, not committed in bulk; small seeds under `fixtures/scale-sweep/**`): modules of 1k, 5k and 20k functions (each calling the previous, so the call graph is also deep); a literal array/object of 50k elements; a union of 5k members; nesting depth 2k (parentheses, nested arrays, nested conditionals, chained calls); a call with 50k spread arguments; a string of 1 MB. Each asserts a result or a located refusal within a time budget, and never a throw.
- Fix `extract.ts:219` and every other unbounded spread found by the `rg` above (loop or `for..of` push, or chunked).
- Deep nesting: recursion in the walkers either has a depth guard that refuses with a located code (a new `TSL-E` code is a CCR; prefer the existing "too complex" family if one exists, else reserve one in the claim commit) or is made iterative.
- `flows.ts:347`: bisect whether `Number.parseFloat([["a", 1]])` reaches the walk after T-PIPE-04 (run `ts-lean extract` and the pipeline on a project holding it). If it does, the walk refuses it with a located code and `internal-error-sweep.test.ts` pins the class (ill-typed library arguments); if it cannot, record the proof (the refusing step and a test that fails if that step is removed) in the handoff.
- Mutation proof for each fix: restore the spread (`push(...trust)`), remove the depth guard, restore the throw; the sweep fails each time.

## Interface
No interface change. Behaviour: crash becomes result or located refusal.

## Instructions
1. Reproduce each case on `main` and record the failing size thresholds. 2. Fix the spread sites. 3. Add the depth guard or iteration. 4. Resolve `flows.ts:347`. 5. Land the sweep with the mutation proof. Keep the sweep under 60 s (sizes are fixed, generation is linear).

## Tests replaced (deleted / moved)
- **New at the interface:** as in Deliverables.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing test of the touched files passes untouched.

## Acceptance criteria
- [x] `pnpm vitest run packages/front/test/scale-sweep.test.ts` passes; each of the mutations above makes it fail — recorded in the handoff
- [x] `rg -n "\.push\(\.\.\." packages/*/src` → no unbounded spread remains (each survivor is justified as bounded) — the nine `lower/module.ts` sites are the exception, held by T-CHK-14 (PROTOCOL §3.4) and filed as T-CHK-44 with a pending entry in the guard; see the handoff
- [x] `Number.parseFloat([["a", 1]])` yields a located refusal or is refused earlier, with a test
- [x] `pnpm check` exits 0 (3 KNOWN-FAILURE evaluate-decision lines, as on `main`)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- New library forms or widening acceptance (BLT). Emission throws in the translator (T-OUT-08). Evidence hardening of the panic sweep (T-CHK-13).

## Amendment (2026-10-05, `[claude-filer21]`): tuple index place with a non-literal index (C09.22)
- `packages/tsir/src/flows.ts#placeType` (about :678-685): an index place into a heterogeneous tuple with a non-literal index returns `internal(...)`. It is unreachable from source after T-CHK-06 (the lowering refuses a non-literal tuple index) but reachable from hand-built or synthetic TSIR, so a TSIR consumer can throw `ts-lean internal error`. Make it a structured refusal (the flow walk reports a located flow refusal like its other unmodelled places, or the union of the element types if the spec 005 §6.1 table says so) OR prove it unreachable with a guard test that builds the synthetic TSIR and asserts the walk does not throw. Decide per the §6.1 table and record which in the handoff. Test: synthetic TSIR with a tuple-typed local and an `index` place whose index is a non-literal expression, and one past the end; `programFlows` returns and never throws. Mutation: restore the `internal()` call and the test fails by name. Add the shape to this task's scale-and-shape sweep.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T00:20Z · impl-chk16 · in-progress → review
- **Branch** `tsl/T-CHK-16-scale-and-shape`, rebased onto `main` at `29d3d9ea` (after T-OUT-18 merged); worktree `../tsl-T-CHK-16`. CCR-EL-231 (reserved by a plan commit on `main`, `4be36bf3`).
- **Baseline on `main` (failing thresholds, node default stack, loaded machine):** `// @ts-ignore` x 130,000 in one module: `RangeError` from `extract.ts` `push(...trust)` (the filed "about 1,000+ functions" does not reproduce: 20,000 functions extract; the spread overflows at about 125,000 elements, in vitest's worker between 200k and 500k). Nesting: a call chain `.valueOf()` x 1,500 -> `RangeError` in the trust scan and then `Expected fixed 3-element array (0x93), received: 0xc4` from the native channel (the stack overflow left the request half read); nested lambdas x 1,000, nested objects x 2,000, parentheses x 20,000, a sum of 1,000 terms: `RangeError` out of `extractProgram`; an `else if` ladder x 2,000: `Invalid string length` after 13 s; a nested array literal x 400: more than 60 s (cubic in the native checker: 100 -> 0.5 s, 200 -> 6 s); 400 nested conditionals 15.5 s; 2,000: more than 60 s. `Number.parseFloat([["a", 1]])`: `ts-lean internal error: array literal of non-array type {"k":"str"}` from `extractProgram` (the CLI never reaches it: `extractTypeValid` refuses TSL-E001 first, T-PIPE-04; `extractProgram` is a public entry too). Quadratic scans seen on the way: the record-slot lookup of the flow walk (a 50,000-field object literal 27-32 s), the `let` environment copy of the scope check (10,000 locals), `containFailure`'s whole-mapper checkpoint (20,000 interfaces about 50 s; NOT fixed here, T-CHK-45).
- **Did:**
  1. `@ts-lean/tsir` `bulk.ts`: `pushAll`, `maxOf`, `minOf`, `fromCharCodes`; every `x.push(...list)`, `Math.max/min(...list)`, `String.fromCharCode(...list)` and variadic `or/and/union(...list)` over an input-sized list in `packages/*/src` converted (extract, specs, stmt, expr, value-sources, registry, effects, params, translate, smt, drt, cli). `packages/cli/src/lean/` keeps plain loops (the seam gate L2: that module imports `node:` built-ins only).
  2. New loader refusal `TSL-E006` (`packages/front/src/nesting.ts`, `project.ts`): `withProject` measures the syntactic depth of every project source (iterative walk, no recursion) BEFORE the checker or any pass and throws `ProjectRefusal` past 256 levels, located at the first node past the bound; `extractProgram` returns it as a program with no modules (like TSL-E005); the CLI exits 2. The bound is 256, not the first-drafted 128: the T-CHK-34 fixture (40 nested `switch`es) is 130 deep and was refused at 128. Measured depth of real code: the qadi core's deepest file 44, this repository's packages 36. At the bound everything still goes through: parentheses 251, a sum 252, a concatenation 252, an `else if` ladder 248, a call chain 125 calls, 250 conditionals extract AND translate (`cli/test/scale-bound.test.ts`); the worst native cost at the bound is a nested array literal (252 deep: 23 s, refused TSL-E116 anyway).
  3. `flows.ts`: `elementAt`/`arrayTarget` return `undefined` for a literal whose type is no array or an item past a tuple type (no element site, no throw); the heterogeneous-tuple index place with no in-range literal lands at the opaque type (C09.22: decided by the §6.1 `place` row "any other ... has the opaque type", spec 005 rev 1.19); the slot lookup is indexed per record (`fieldsNamed`). `tsir-scope.ts` copies the environment once per statement list, not once per `let`.
  4. Decision for C09.14's second defect: it CAN still reach the walk through `extractProgram` (a library caller of an ill-typed project; `onLoaded` is optional). The walk now returns; the program is ill-typed and the loader reports `TSL-E001` (the test asserts both); the CLI refuses before any pass (`scale-bound.test.ts` fails if `extractTypeValid`'s `project.errors` check is removed: mutation M16).
  5. Spec: EL-COMP-008 rev 1.43 (TSL-E006 row + paragraph), EL-COMP-005 rev 1.19 (§6.1 rows), README 1.231, CCR-EL-231. `check-registries`, `check-links`, `check-ccr` exit 0.
- **Tests (new):** `packages/front/test/scale-sweep.test.ts` (28: 1k/5k/20k functions, 50k array, 50k object, 5k union, 50k-argument call, 1 MB string, 600,000 `@ts-ignore`, 11 shapes at depth 2,000, the bound and its off-by-one, 3-file count, 5 ill-typed array-literal cases; about 55 s on a loaded machine); `packages/cli/test/scale-bound.test.ts` (10); `packages/tsir/test/spread-calls.test.ts` (8, a repo-level scan of every call spread in `packages/*/src` with a `BOUNDED` list: a stale or missing entry fails); additions to `flows-call-sites.test.ts` (11) and `scope.test.ts` (3). `flows.test.ts` pinned "an array literal of a non-array type is an internal error": replaced by the new behaviour (touches amended).
- **Mutations (19, all killed; each restores one fix and runs the named test):** M1 `push(...trust)` back (`scale-sweep` 600,000 case); M2 depth guard removed (4 shapes); M3 bound 128->256 (first SURVIVED: the bound tests are relative to the constant; fixed by pinning the documented value, now killed); M4 `>=` for `>`; M5 depth never grows; M6 `elementAt` throws again; M7 tuple index place throws again; M8 slot lookup scans again (75 s, perf case); M9 scope check copies per `let` (51 s, perf case at 40,000 locals); M10 translate `expr.ts` spread back; M11 drt `Math.max(...)` back; M12 smt `String.fromCharCode(...)` back; M13 `pushAll` written as a spread; M14 refusal omits the file count; M15 TSL-E006 missing from the catalogue (`loaderRefusals` misses it); M16 `extractTypeValid` stops refusing on project errors; M17 smt `orAll` back to a spread; M18 effects `unionAll` back to a spread; M19 `arrayTarget` throws again. M6 was first run with a stray `; true` (reported SURVIVED); re-run, killed.
- **Acceptance / gates:** `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-lean-seam.mjs` ok; `node scripts/check-plan.mjs` 509 tasks valid (trackers advisory on a branch); five `scripts/gen-*.mjs --check` exit 0 (goldens 48, corpus 129 files byte-identical, grids, tokens, loop examples). No D-11 artifact moved (goldens, corpus and the digest are byte-identical; `80-drt-pr` ran inside the check and passed; nothing to regenerate, so nightly is not required). Census: `node scripts/tsl-census.mjs` on this branch vs a clean `main` worktree: `.reports/tsl/census/qadi.json` byte-identical (`cmp`); the tracked file was restored (`git checkout -- .reports`) and never committed. **One full `pnpm check` on the pre-rebase tree (`f5ce9fb0`): exit 0, 9312 tests passed, exactly 3 KNOWN-FAILURE evaluate-decision lines, ratchet "0 unexpected failure(s), 3 known failure(s) still failing: OK"; no load-only timeouts.** Two earlier full runs failed and were fixed, not tolerated: step 82 (`packages/cli/src/lean/` imports `@ts-lean/tsir`) and `tests/check-builtin-ids.test.ts` (pins lines 441 and 444 of `smt/src/reify.ts`; the new import now shares an existing line). After the rebase onto `29d3d9ea` (T-OUT-18 merged; two spec Change History conflicts resolved keeping both entries, revisions bumped to 008 1.43 and README 1.231) I re-ran typecheck, hygiene, the seam gate, the spec checks and the touched test files; the rebased tree's `pnpm vitest run --project unit packages/tsir packages/front packages/translate packages/smt packages/drt packages/cli` passes: 142 files, 7343 tests, exit 0. The reviewer's R4 full run on the rebased tree is still required.
- **Files outside the original `touches` (§6.3, ordering by V8 edges in the plan commit `8f26d046`):** `packages/front/src/extract.ts` (the filed `lower/extract.ts` does not exist), the spread conversions in 30 `packages/*/src` files (listed in the front matter), `nesting.ts`, `bulk.ts`, `spread-calls.test.ts`, `scale-bound.test.ts`, `scope.test.ts`, `flows.test.ts`, and spec 005/008/README. Nine open tasks that share one of those files now depend on T-CHK-16 (T-TRK-19, T-BLT-23, T-RUN-09, T-PIPE-07, T-CLAIM-09, T-CHK-15, T-CHK-23, T-OUT-09, T-OUT-16).
- **Not done / gaps (filed, plan commit `8f26d046`):** C09.47 / T-CHK-44: the nine call spreads of `lower/module.ts` (T-CHK-14's file, claimed): listed as pending in `spread-calls.test.ts` with that task's id, so the guard cannot go green by silence; `rg '\.push\(\.\.\.' packages/*/src` therefore still prints those nine lines (and two comments). C09.48 / T-CHK-45: `containFailure`'s checkpoint is quadratic in the declarations of a module (5,000 interfaces 3.7 s, 20,000 about 50 s). Not ours and not filed: the native checker's cost on a function with 20,000 locals (32 s) and on a nested array type; the bound limits the nesting that makes it cubic. The fixtures under `fixtures/scale-sweep/**` were not needed (everything is generated in the test).
- **Probes:** no Node-vs-real-Lean probe: no translation semantics changed (the spread conversions are order-preserving appends; the flow changes only add "no site" answers for positions no type-valid program reaches; the translator ran on every source at the bound and emitted).
- Open: the reviewer should rebase again if `main` moves, re-run the generators in D-11 order (nothing is expected to move), and run the full gate once.
