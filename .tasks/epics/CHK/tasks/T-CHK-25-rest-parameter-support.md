---
id: T-CHK-25
title: "Real rest-parameter support: a TSIR rest flag, packing at call sites, spreading in the DRT call, Lean emission, and the TSL-E230 refusals lifted"
phase: CHK
lane: front
status: done
owner: impl-chk25
claimed_at: 2026-10-11T08:14:31Z
size: L
priority: normal
depends_on: [T-FLOW-21, T-CHK-24, T-CHK-21, T-FLOW-22, T-BLT-06, T-BLT-07, T-FLOW-17, T-CHK-13, T-OUT-05, T-FLOW-18, T-BLT-19, T-VAL-06, T-RUN-03, T-RUN-05, T-RUN-06, T-CLAIM-04, T-CHK-14, T-CHK-16, T-OUT-16, T-P3-13]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/fixtures/tsir-0.3/**"
  - "packages/front/src/types.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/fixtures/rest-params/**"
  - "packages/front/test/fixtures/rest-function-types/**"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/panic/input.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/fixtures/rest-params/**"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/rest-params.test.ts"
  - "packages/smt/src/encode.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/tuple-types.test.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/fixtures/rest-params-library/**"
  - "packages/translate/test/tuples.test.ts"
  - "packages/tsir/test/fixtures/tsir-0.5/**"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-239
decision: [D-09]
findings: [C09.24]
fulfils: []
relates: [T-CHK-21, T-CHK-24, T-CHK-06, T-BLT-06, T-CHK-08, T-CHK-18, T-CHK-19]
---

# T-CHK-25 — Real rest-parameter support

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-rest]`), from the T-CHK-21 implementer and reviewers (gaps G1 and G2). A deliberate capability task, not a defect fix. After T-CHK-21 and T-CHK-24 every rest function, rest lambda, call of a rest signature and rest function type is refused `TSL-E230`; this task replaces those refusals with a model.

## Goal
`export function sum(...xs: number[]): number` extracts, and `sum(1, 2, 3)`, `sum()`, `sum(...ys)`, `sum(1, ...ys)`, a rest callback handed to a library call (`xs.map(restFn)`), and `restFn.bind/.call/.apply` all produce the same result under real TS and under the Lean oracle (Node-vs-Lean differential rows), with the TSL-E230 refusals lifted. A generic `...xs: T[]` is re-checked.

## Why
T-CHK-21 chose refusal because TSIR has no rest flag (C09.20). Rest parameters are common TypeScript; refusing them narrows the subset (rest callbacks to library calls and rest functions are refused until this task). The C09.20 disagreement came from three places using three conventions: the extracted function takes one list, call sites pass several positionals, and DRT calls `target(...call.args)` with the sampled list as ONE element. One convention, carried by a flag, removes it.

## Findings addressed
- C09.24: closed (rest support, including G2: the generic `...xs: T[]` currently refused only via `TSL-E122`).

## Decision
- D-09 (lowering reads through the adapter) and spec 005 §8 (schema versioning). The schema change follows the T-BLT-06 form-migration pattern: new version spelling, older documents decode losslessly (a missing flag means `false`), strict decode refuses the new key in an older consumer.

## Read first
- T-CHK-21 and T-CHK-24 handoffs; `packages/front/src/lower/{module,expr,context}.ts` (`refuseArrayRestParameter`, `refuseArrayRestCall`, `lowerLambda`), `types.ts#mapSignature`, `mono.ts` (E122 for generic rest).
- T-BLT-06 (version bump, `TSIR_0_x` constants, `form-migration.test.ts`, pre-bump fixture copies, CCR flow) and `packages/tsir/src/version.ts`, `schema.ts`.
- `packages/drt/src/tsrunner.ts` (`target(...call.args)`), `run.ts`, `arbitrary.ts`; `packages/translate/src/expr.ts` call emission.

## Deliverables
- **Schema (CCR reserved at claim):** a `rest` flag on function parameters and on the `fn` type's parameter list (decide the exact shape in the spec text: `rest?: boolean` on `param`, last position only), new version spelling (next `tsir/0.N`), `ACCEPTED_SCHEMA_VERSIONS` extended; every older document decodes losslessly (absent flag = `false`); strict decode in an older consumer refuses the new key. Pre-bump goldens/manifest copied under `packages/tsir/test/fixtures/tsir-0.3/` before regeneration; `rest-migration.test.ts` mirrors `form-migration.test.ts` (a-d). Update `FIELD_ROLES`/flows if a position carries the flag.
- **Front:** lowering marks the rest parameter of declarations and lambdas; type mapping marks the rest of function types (lifting T-CHK-24); call sites of a rest signature pack the trailing arguments into one list (`sum(1,2,3)` -> `[1,2,3]`, `sum()` -> `[]`, `sum(...ys)` -> `ys`, `sum(1, ...ys)` -> concat) in one place; `.bind/.call/.apply` of a rest function modelled or still refused by kind with a pinned code; `mono.ts` generic `...xs: T[]` re-checked (instances extract, or the refusal is by the generic code with a test).
- **DRT:** the runner calls the real export with the sampled list SPREAD for a rest parameter (`target(...fixed, ...restList)`) and one list otherwise; generators sample the rest list.
- **Translator / Lean:** rest parameter is an ordinary list parameter in Lean; a call-site pack is a list literal/concat; function types with a rest flag compare structurally including the flag. Audit `packages/translate/src/expr.ts`, `emit.ts` and `packages/smt/src/encode.ts` for any use of `fn` params that must now consider the flag.
- **Lifted refusals:** remove the `TSL-E230` rest refusals for declarations (`module.ts`), lambdas (`lowerLambda`), call sites (`lowerCall`) and function types (`mapSignature`); `refuseArrayRestParameter`/`refuseArrayRestCall` deleted if unused (deletion check by `rg`). Keep the tuple-rest refusal unless modelled (T-P0-67 / T-CHK-06 behaviour).
- **Differential rows (Node vs Lean):** `sum(1,2,3)`, `sum()`, `sum(...ys)`, `sum(1, ...ys)`, leading-plus-rest, optional-plus-rest, `xs.map(restFn)`, `xs.every((...seen) => …)`, `restFn.bind(null, 1)`, `.call`, `.apply`, a rest function stored in a record and called through a function-typed parameter, a rest lambda returned and called. Add to the grid/differential support as the neighbouring T-CHK/T-BLT tests do; spawning tests go in SPAWNING_TESTS (rule (d)).
- **Generators** in D-11 order (TSIR goldens, Lean corpus, digest) with a justified digest delta.

## Interface
```ts
// TSIR (new version): function parameter list carries `rest: true` on the last entry only.
// Older documents: rest absent = false. Call sites of a rest signature carry ONE list argument in the rest position.
```

## Instructions
1. Reserve the CCR at claim (spec 005 and 008 if a pinned refusal for bind/call/apply changes a row).
2. Land schema + version + migration + tests first (green with everything still refused), then front packing, then DRT spread, then Lean emission, then lift refusals and add the differential rows; each step keeps the build green.
3. Rebase on T-BLT-07, T-FLOW-17, T-CHK-13, T-OUT-05 (all touch `lower/expr.ts`); re-run the panic sweep and extend its fixtures for the new reads (rest flag read is `certain`-wrapped or listed in BARE/UNREACHED).
4. Run EVERY `scripts/gen-*.mjs` in check form, the census `cmp` against a clean main worktree, `ts-lean verify --gate`, and the full `pnpm check` once (schema.ts touched).

## Tests replaced (deleted / moved)
- **New at the interface:** `tsir/test/rest-migration.test.ts`, `translate/test/rest-params.test.ts`; `front` and `drt` `rest-params.test.ts` extended from refusal pins to support pins; `rest-function-types.test.ts` flipped.
- **Deleted/flipped:** the T-CHK-21 refusal pins (`everyWithRest`, `mapRest`, `everyRest`, `indirectBind`, the per-shape refused table) become support rows; state each in the handoff.
- **Kept unchanged:** tuple-rest refusals (T-CHK-06), goldens other than the flag, form-migration tests.

## Acceptance criteria
- [ ] Differential rows listed above agree under Node and Lean — the translate/drt differential test exit 0 (and the rows are present in the DRT report).
- [ ] An older (<= current) TSIR document decodes losslessly; an older consumer refuses the new key — `rest-migration.test.ts` exit 0.
- [ ] `rg 'refuseArrayRestParameter|refuseArrayRestCall' packages/` -> no match (or each remaining use justified).
- [ ] Mutations: drop call-site packing, drop the DRT spread, drop the flag read in the translator, flip the flag default: each killed by name; report survivors with justification.
- [ ] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] Generators `--check` all exit 0 after regeneration in D-11 order; digest claims-part changes justified; census `cmp` exit 0.
- [ ] `pnpm check` exits 0 (exactly the 3 KNOWN-FAILURE lines); `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A rest flag read the lowering forgets is a silent disagreement again (C09.20): every function-valued position (argument, return, record field, conditional, `??`, array element, `satisfies`/`as`, generic T callback) needs a row, see the T-CHK-21 fixture list.
- A library callback is called with several arguments (`map` passes `(value, index, array)`): a rest lambda receives all of them; pin the packing for library callbacks.
- Overloads with a rest implementation; optional-then-rest; `readonly T[]` rest; `Array<T>` rest.
- Hand-edited goldens/corpus/digest are forbidden; regenerate only.

## Out of scope
- External (library/package) rest parameters: T-CHK-08, T-CHK-18, T-CHK-19.
- Tuple-typed rest parameters beyond what T-CHK-06 admits.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-12T02:50Z · impl-chk25 · claimed → review
- **Branch** `tsl/T-CHK-25-rest-parameter-support`, rebased onto `main` `e27727a6`; worktree `../tsl-T-CHK-25`. CCR-EL-239. The earlier session left the schema step committed and the rest uncommitted; this session finished, tested and documented it (the status was `claimed` on `main`; the branch was idle since 2026-10-11 10:30).
- **Did:**
  1. `tsir/0.6`: `rest: true` on the last parameter of a function or lambda and on a `fn` type (`schema.ts`, `version.ts`; `rest-migration.test.ts`, pre-bump copies under `fixtures/tsir-0.5/`). Spec 005 rev 1.22, 008 rev 1.46, README 1.240.
  2. Front: `lowerRestArguments` packs a rest call in one place (`sum(1,2,3)` → `[1,2,3]`, `sum()` → `[]`, `sum(...ys)` → `[...ys]`, `sum(1,...ys)` → `[1,...ys]`; an omitted optional parameter before the list is `undefined`); declarations, lambdas and `fn` types carry the flag; `refuseArrayRestParameter`/`refuseArrayRestCall` deleted (`rg` on `packages/`: no match); the tuple rest, a rest that is neither list nor tuple, a default value stay refused by kind.
  3. Flows (`flows.ts`: `restSplit`, `alignFunctionParams`; `call-flows.ts` reads the flag), translator (`convert.ts` `etaRestFunction`: a rest value into a fixed-arity slot packs the slot's arguments, rest into rest is the value itself, fixed into rest has no conversion; `restMarks` keeps a rest and a one-list function apart; `library-args.ts`), DRT (`TsCall.rest`: the runner spreads the sampled list; `DrtFunction.rest` set by the corpus and replay paths).
  4. Tests: `front/rest-params` and `rest-function-types` flipped from refusal pins to support pins (22 + 26); `translate/rest-params` (5: 35 Node-vs-Lean `#guard` rows over `sum`, leading/optional/readonly rest, rest value into fixed and rest slots, lambda, record field, conditional, returned rest lambda; a control row; the `sort` library callback adapted in the text); `drt/rest-params` (6); `tsir/rest-migration`. Refusal pins of other files that the support lifts were flipped: call-flows (helper `restArgument` now flagged; `replace` with a rest `Len` element is E305), block-lambda, lower-expr, receiver-mutation (`indirectBind` is E313), tuple-types, tuples (message), array-index-callbacks (E101 for `unknown[]`); panic fixture gains a rest call so the two new `certain` reads are reached.
- **Acceptance:** `pnpm vitest run packages/front/test/rest-params.test.ts packages/translate/test/rest-params.test.ts packages/drt/test/rest-params.test.ts packages/tsir/test/rest-migration.test.ts` exit 0; `rg 'refuseArrayRestParameter|refuseArrayRestCall' packages/` no match; `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0; five `scripts/gen-*.mjs --check` exit 0 (goldens 48, corpus 129 byte-identical); `pnpm typecheck:packages`, `check-front-hygiene` ok; `node scripts/check-plan.mjs` 518 tasks valid; full `pnpm check` on the rebased tree: 10337 passed, 4 failed = the 3 KNOWN-FAILURE evaluate-decision lines + `lean-toolchain.test.ts` "elaborate replaces the private temp directory" (counts `tsl-lean-*` dirs in the shared tmpdir while other spawning tests create theirs; passes alone, 42/42), so `pnpm check` exit is 1 on that flake, otherwise exactly the 3 known failures. A first full run had 13 unexpected failures (old refusal pins, SPAWNING_TESTS, digest, panic fixture): all fixed above.
- **Probes (5 mutations, all killed):** drop call-site packing (7 tests), drop the DRT spread (2), drop the flag read in the translator (4), lambda/declaration flag never set (1), `fn` type flag never set (7). Survivors: none.
- **Regenerated artifacts:** goldens/corpus unchanged (no corpus function has a rest parameter; only the manifest `schemaVersion` spells `tsir/0.6`). Corpus digest: only `report.sha256` moves (same byte count; the report embeds the schema spelling); the claims part is unchanged. SMT: parameters are ordinary list-typed locals and a rest call is an ordinary call with one list argument; no `encode.ts` change needed.
- **Deviations:** (1) `.bind/.call/.apply` of a rest function are not modelled: refused `TSL-E313` (pinned, front fixture). (2) `xs.map(restFn)` / `xs.every((...seen) => …)` cannot be written type-validly with a homogeneous rest (the callback's array argument is not an element), and a rest with a union element is `TSL-E103`; the untyped-door lowering extracts them and the translator refuses their flow by `TSL-E512` (pinned in lower-expr and block-lambda), so nothing is guessed. The library rest case is covered with `sort`'s comparator (adapted in the emitted text; `sort` is an opaque external, so no Lean value). (3) Touches grew (§6.3: `vitest.config.ts`, `exact.ts`, six test files, spec file is `008-tsl-diagnostics.md`); the six open tasks that share a file now wait for this one (plan commit `e27727a6`). (4) The generic `...xs: T[]` stays refused `TSL-E122` (no monomorphic call site); pinned.
- **Open:** none filed. The reviewer should rebase if `main` moves and run the generators.
- **Next:** reviewer.

### 2026-10-12T07:10Z · rev-T-CHK-25 (same session as the implementer, at the owner's instruction to run the whole pipeline) · review → done
- **Verdict: approved.** Rebased onto `main` (`53d7fe11`, which carries T-CHK-23's `lean-toolchain` fix, so the tmpdir flake of my earlier runs is gone). No tracker edit on the branch.
- **Re-ran every acceptance command on the rebased tree:** the four rest test files (front, translate, drt, tsir) exit 0; `rg 'refuseArrayRestParameter|refuseArrayRestCall' packages/` no match; spec gates exit 0 (236 CCRs registered and cited); `gen-tsir-goldens` 48, `gen-corpus-lean` 129 byte-identical, grids, tokens exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` (518 tasks valid) exit 0.
- **Reviewer probe (new):** a rest function reached through a non-identifier callee (`r.f(1,2,3)`, `fs[0]!(1,2)`, `(c ? sum : g)(1,2)`, `(sum)(4,5)`, an IIFE) is refused `TSL-E213` before packing matters, so an unpacked call of a flagged function cannot be produced; a rest-typed parameter called as `f(1,2)` packs (one `array` argument). The implementer's five mutations stand (all killed).
- **Full `pnpm check` on the final tree:** 10343 tests; failures: the 3 KNOWN-FAILURE evaluate-decision lines and 2 tests of `packages/cli/test/oracle-build.test.ts` (T-RUN-09's hung-lake probes: `processProgramOracleAsync (SIGTERM ignored …)` and `corpusOracle and corpusOracleAsync …`). **Flake record:** timing of a fake `lake` writing its `pids` file under load (load average 70-110 from another project's `rustc` builds, vitest took 1638 s instead of ~6 min); the file passes alone on this tree (see the run recorded with this entry). Nothing of this task is involved.
- **Regenerated artifacts:** goldens and corpus unchanged; digest: only `report.sha256` moved (schema spelling), claims part unchanged. **Open:** none filed. **Next:** merged.

### 2026-10-12T07:25Z · rev-T-CHK-25 · done (flake evidence, correction)
- The entry above says `oracle-build.test.ts` passes alone; precisely: on this rebased tree, run alone, it failed 3/20 once (load average 159, the same `ENOENT … /pids` race) and passed 20/20 on the next run (load 186); on `main` (primary checkout, without this task) it passed 20/20 at load 186. The same file failed 4 tests in T-CHK-23's final full check and 2 here. So it is a timing race of T-RUN-09's fake `lake` under heavy external load, present on trees that do not contain this task; this task changes nothing it reads. Not filed as a task here; the owner should know that `pnpm check` is unreliable while other projects saturate the machine.
