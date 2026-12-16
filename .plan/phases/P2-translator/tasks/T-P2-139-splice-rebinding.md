---
id: T-P2-139
title: "Rebind Array#splice on an owned local builder: a Lean model of splice's clamping, a REBINDINGS row, TSL-E313 narrowed"
phase: P2
lane: translate
status: done
owner: wf85-impl-T-P2-139
claimed_at: 2026-12-15T21:51Z
size: M
priority: normal
depends_on: [T-P2-31]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "packages/translate/src/builders.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/test/splice-rebinding*.test.ts"
  - "packages/translate/test/fixtures/splice-rebinding*/**"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-316
---

# T-P2-139 — `splice` on an owned local builder

> Filed by wf54-impl-T-P2-31 (PROTOCOL §6 step 5): T-P2-31's title names `splice`, which it did not deliver (handoff deviation 2: no Lean model of its clamping in `lean/TsLean`).

## Goal
`out.splice(start, deleteCount, ...items)` as a statement on an owned, non-escaping local builder (spec 007 §4a) extracts and is emitted as a rebinding `out := TsLean.Array.splice out start deleteCount items`, whose clamping of negative / out-of-range `start` and `deleteCount` (ECMA-262 §23.1.3.31) matches Node.

## Read first
- `packages/translate/src/builders.ts` (`REBINDINGS`), `packages/front/src/lower/receiver-mutation.ts` (`REBINDABLE_MEMBERS`), spec 007 §4a
- ECMA-262 §23.1.3.31 `Array.prototype.splice`

## Deliverables
- a `TsLean.Array.splice` model (number arguments as `JsNum`: `ToIntegerOrInfinity`, the relative-index clamping, an omitted `deleteCount`); `#guard`s against Node for the clamping edges (negative, NaN, ±Infinity, past the end);
- the `Array#splice` row in both tables (the test pinning them equal stays), the statement form only (a kept result stays `TSL-E313`);
- spec 007 §4a and the spec 008 `TSL-E313` row narrowed, with a CCR.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/splice-rebinding.test.ts` exit 0 with splice builders extracted and `#guard`ed against Node; a kept `splice` result stays `TSL-E313`
- [x] `node scripts/check-lean-axioms.mjs TsLean` clean; `lake build` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `lean/TsLean/**` changes trigger the full DRT mutation run for the reviewer (§9 exceptions).

## Out of scope
- `sort`, `reverse`, `fill`, `copyWithin` (no rebinding planned).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; acceptance test path moved to the task-prefixed file. Reason (judge): Its new tests move from the shared `local-builder-rebinding.test.ts` and its fixtures to task-prefixed files. The same plan commit updates the task body's test paths. Then only T-P2-138 edits the shared rebinding test, so T-P2-138 and T-P2-139 run in parallel.

### 2026-12-15T23:35Z · wf85-impl-T-P2-139 · todo → claimed → in-progress → review
- Claim: `2a3bc37f6` (CCR-EL-316 reserved), §6.3 amendment `f62fb2189` (touches + `packages/translate/test/local-builder-rebinding.test.ts`, + `packages/translate/test/fixtures/local-builder-rebinding/input.ts`: the shared test pins `REBINDINGS` at 10 rows and lists its fixture's `spliced` as `TSL-E313`, and both change with the splice row). No §8.1 hub held. The `cat /proc/loadavg` reading just before the claim script ran was 24.76, 0.76 over the guard; the earlier reading was 21.33. I record it as a deviation.
- Did:
  - `lean/TsLean/Array.lean`: `clampedCount` (the step 10.c delete count: `nan` is 0, `posInf` is the room, `negInf` and a negative count are 0, `frac` fails `nonIntegral`) and `splice xs start deleteCount items` (start clamped by the existing `clampedBound`, then `take s ++ items ++ drop (s + d)`). Theorem `splice_int_prefix`. 15 `#guard`s on the clamping edges, each value checked against Node (`node -e` on `[1,2,3,4,5]`).
  - `packages/front/src/lower/receiver-mutation.ts`: `splice` added to `REBINDABLE_MEMBERS`. A new `rebindableArgs` admits it only when `start` is given and `start`/`deleteCount` are typed `num` or a numeric literal. A `number | undefined` count stays `TSL-E313`: passed `undefined` means 0, but an omitted count means delete to the end.
  - `packages/translate/src/builders.ts`: an `Array.splice` row, fallible (`monadic: true`), with arguments `out start (deleteCount | posInf when omitted | int 0 with no start) (List.ofArray items)`. `REBINDING_NAMES` gains `TsLean.Array.splice`, `TsLean.JsNum.int` and `TsLean.JsNum.posInf`.
  - Tests: new `packages/translate/test/splice-rebinding.test.ts` and fixture `fixtures/splice-rebinding/` (6 extracted, 4 `TSL-E313`: kept result, maybe-undefined count, parameter, alias). The file pins the emitted rebinding, has 198 `#guard`s computed by running the fixture in Node (12 bounds: 0, 1, 2, 4, 5, 9, -1, -2, -9, NaN, ±Infinity; four functions × 12 plus `replaceRun` × 12 × 12, plus 4 `dropEveryOther` and 2 `frac` → `nonIntegral` guards), a control guard that contradicts Node and must fail, and a unit test of the row. It is classified in `SPAWNING_TESTS` (membership-only hunk). In `receiver-mutation.test.ts`, `localSplice` moves to the admitted list, and a new describe block covers the argument guard on synthetic TSIR. In `local-builder-rebinding.test.ts`, `spliced` moves to EXTRACTED, the row count is 11, and the fixture comment is updated.
  - Spec: EL-COMP-007 1.24 (§4a bullet and new paragraph *The splice rebinding*), EL-COMP-008 1.80 (`TSL-E313` row narrowed, examples replaced), spec/README 1.312 with CCR-EL-316.
- Acceptance:
  - `npx vitest run packages/translate/test/splice-rebinding.test.ts` → exit 0, 5 passed (splice builders extracted and `#guard`ed against Node; `keptResult` stays `TSL-E313`)
  - `node scripts/check-lean-axioms.mjs TsLean` → clean (2939 declarations); `lake build` → exit 0 ("Nothing to build" after `lake build TsLean.Array` succeeded)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception applies: the `vitest.config.ts` hunk only adds a `SPAWNING_TESTS` entry)
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → "front hygiene: ok". `node scripts/check-plan.mjs` → exit 0 (723 tasks valid; warnings are stale trackers on the branch, by design, and append-only spec overlaps with T-P0-46). `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0 (308 registered, 308 cited). `npx vitest run tests/vitest-projects.test.ts packages/translate/test/splice-rebinding.test.ts` → exit 0, 12 passed. Touches diff: `--touches-diff` has not landed, so I compared `git diff --name-only main...HEAD` with `git show main:<task file>` by hand. Every path is inside, the task file aside, and the vitest.config.ts hunk is `SPAWNING_TESTS` only.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 154 files / 8542 tests. `npx vitest run packages/translate` → exit 0, 183 files / 3217 tests. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus and 76-lake-proofs → each "all steps passed". The tree was clean afterwards, so no regenerated artifact changed (no corpus file has a `splice` statement on a builder). After the final Lean edit I re-ran 76-lake-proofs (passed), check-lean-axioms (clean) and the three affected test files. The first of those runs reported 1 failed of 68 at 1-minute load 25.8 (5-minute 37.6). The output was not kept, so the failing test is unknown. Two re-runs straight after, at load 25.6 and 26.4, passed 68/68 (§11.10). I record it as a load flake and do not claim to know which test it was.
- Implementer mutations (mutation → killing test):
  - M1 drop `rebindableArgs` from `rebindableStatement` → splice-rebinding "statement form … stay TSL-E313" (`maybeCount`), receiver-mutation "refuses a missing start …"
  - M2 `owner !== "Array" || member !== "splice"` → `&&` → receiver-mutation "the guard is splice's own" and "admits the owned local builders"
  - M3 missing start admitted → receiver-mutation "refuses a missing start …"
  - M4 any deleteCount admitted → receiver-mutation "refuses … a delete count that may be `undefined`", splice-rebinding "statement form"
  - M5 numeric literal not a number → receiver-mutation "admits a `number` or numeric-literal start …", splice-rebinding "statement form" (`removeAt`)
  - M6 any literal is a number → receiver-mutation "refuses … a non-number start"
  - M7 `num` type not a number → receiver-mutation "admits a `number` …"
  - M8 `splice` removed from `REBINDABLE_MEMBERS` → splice-rebinding "statement form" and "type-checks … Node results"
  - M9 row `monadic: false` → splice-rebinding "the row", "each splice is a fallible rebinding", Lean type-check
  - M10 omitted count `posInf` → `int 0` → splice-rebinding "the row" and the `truncateFrom` Node guards
  - M11 zero-arg count condition inverted → splice-rebinding "the row" and the Node guards
  - M12 missing-start fallback → splice-rebinding "the row"
  - M13 items `slice(2)` → `slice(1)` → splice-rebinding "the row" and the Node guards
  - M14b negative count by `natAbs` → `#guard sp (.int 1) (.int (-3))` (lake build of TsLean.Array fails)
  - M15 `nan` count → room, M16 `+inf` count → 0, M17 `-inf` count → room, M18 `frac` count → 0, M21 start not counted from the end (`clampedCount` in place of `clampedBound`) → each killed by its `#guard` (lake build fails)
  - M19 `drop d` in place of `drop (s + d)`, M20 items first → `splice_int_prefix` (and the guards)
  - Equivalent: the first M14, `min (max k 0) room` → `min k room`, survived because `Int.toNat` already sends a negative to 0, so I removed the redundant `max` (commit 25333dbdd). The second M14, no upper clamp (`k.toNat`), is killed only by `splice_int_prefix`. On outputs it is equivalent, since `List.drop` past the end is `[]`. I kept the clamp to match step 10.c, and the theorem pins it.
- Open:
  - `spec/components/014-jsarray-semantics.md` (outside touches) has no `splice` row yet. A follow-up could add one.
  - `lean/TsLean/**` changed, so per the task's Pitfalls and §9 the reviewer runs the DRT mutation run. The file I changed already existed, so §9's exception calls for the full command, not a sample.
  - T-P2-140 (`depends_on` T-P2-139) can proceed once this merges.


### 2026-12-16T04:38Z · wf85-rev-T-P2-139 (reviewer) · review → review (approved (train))
- Verdict: **approved (train)**. Merge train §9.1 named by the wave; not a solo exception (no §7 (a)/(b) path: the `vitest.config.ts` hunk only adds a `SPAWNING_TESTS` entry; not an exit task; `priority: normal`). Full gate left to the train; the "`pnpm check` exits 0" line stays unticked until the train's line.
- Step 1 (diff): read against Deliverables / Out of scope / Pitfalls; `TsLean.Array.splice` (start by `clampedBound`, count by `clampedCount`, `take s ++ items ++ drop (s + d)`) matches ECMA-262 §23.1.3.31 steps 4-10 for `int`/`nan`/`±inf`; `frac` fails `nonIntegral` (never a value). Front guard `rebindableArgs` admits only `num`/numeric-literal start and count; translator row `monadic: true`, omitted count `posInf`. Tracker diff empty (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing). `node scripts/check-plan.mjs --touches-diff T-P2-139` (landed with T-TRK-42) → "14 changed path(s), all inside its touches on main", exit 0. No §8.1 hub held. Deviations judged: (1) load 24.76 at claim, recorded, not repeated by me; (2) §6.3 amendment f62fb2189 is on main before the edits and needed (the shared test pinned 10 rows and `spliced` refused) — accepted; (3) `#guard`s in `Array.lean` rather than `Tests/*` — accepted (touches); (4) spec 014 has no `splice` row — open item, not a deliverable of this task; (5) DRT full run — done below; (6) `--touches-diff` now exists and passes.
- Step 2 (acceptance, re-run by me): `npx vitest run packages/translate/test/splice-rebinding.test.ts` → exit 0, 5 passed (6 extracted, 4 `TSL-E313`, 198 Node guards, control fails as required). `node scripts/check-lean-axioms.mjs TsLean` → clean (2939 declarations). `lake build` → exit 0 ("Nothing to build"; check-steps 50/51/52 below rebuild TsLean). `pnpm check` → train.
- Pitfall / §9 exception (existing `lean/TsLean/**` file changed): full `node scripts/drt-mutation.mjs --jobs 2 --out .tmp/rev-drt-mutation.json` (pr, default seed; on the first rebase, base `1541df812`) → exit 1: `472 mutants: killed 359, survived 7, equivalent 6, uncompared 93, outside-only 5, unreachable 2, stillborn 0, errors 0; score 98.09 %`, wrongEquivalenceClaims 0. The 7 unregistered survivors (`group-by-head.ts#groupByHead:const+1:1`, `:const-1:1`, `:if-negate:1`, `json-parse.ts#entryCount:drop-right-and:0`, `json-parse.ts#scoreOf:const+1:0`, `:const-1:0`, `number-guard-erasure.ts#isBoundedValue:drop-left-and:0`) all survive identically on a detached worktree of the base `1541df812` without this task (`--only` the 7 ids → `killed 0, survived 7`). Baseline, not this diff (no corpus file reaches `splice`; check-step 74 byte-identical). Pre-existing finding, reported to the orchestrator, not a bounce. Note: the `iterative-role-names.ts` `rel-flip gt->ge` / `const-1` mutants (non-terminating loops, outside-only by timeouts) take ~2 h each pair under load; the run took 5 h.
- Step 3 (independent probes, mine): mutations → result: Ra `drop (s + d)` → `drop (s + d + 1)` killed (`splice_int_prefix` + `#guard`s, lake build TsLean.Array fails); Rf room `xs.length - s` → `xs.length` killed only by `splice_int_prefix` (output-equivalent: `drop` past the end is `[]`; the theorem pins it); Rk `min k room` → `min (k - 1) room` killed (theorem + guards); Rl start by `clampedCount` (no negative-from-end) killed (`#guard` l.169); Rc `isNumber` drops the `num` case killed (receiver-mutation "admits a `number`…", splice-rebinding outcome/body/Node tests); Re omitted count `posInf` → `negInf` killed (splice-rebinding body, Node guards, row); Rb missing start admitted killed (receiver-mutation "refuses a missing start…"). Test mutations: T1 guard `v == expected` → `v == v` killed by the control test; T2 guard `| _ => false` → `| _ => true` survives (it only weakens the test against a model that errors wrongly; the `Array.lean` `#guard`s compare `some v` and catch that). Throwaway probes at the public interface (fixture deleted, not committed): `out.splice(1, 1, ...ys)` and `out.splice(...a)` → `TSL-E214` (spread refused upstream); `out.splice(-1, 1)`, `out.splice(1.5, 1)` (→ `nonIntegral` at run time), `i: 0 | 1`, nested-array items, `out.splice(out.length - 1, 1, out.length)` extract and their `#guard`s against Node values pass in Lean (`[1,2,3]→[1,2]`, `[]→[0]`, `[1,2,3]→[1,3]`); `void out.splice(0, 1)` → `TSL-E203`; `n: any` → `TSL-E100`. No defect found.
- Rebase: onto `main` `a1a8b00e5`. Append-only conflicts only (§8): `spec/README.md` Change History + Revision, `spec/components/008-tsl-diagnostics.md` Change History + Revision. Kept both entries; this task's entries renumbered: spec/README **1.320** (was 1.312), EL-COMP-008 **1.82** (was 1.80; the README entry's "EL-COMP-008 revision" updated to 1.82). EL-COMP-007 stays 1.24. `check-registries` / `check-links` / `check-ccr` → exit 0 (310 registered, 310 cited). R4: the task lists no regenerated artifact; steps 72/74/75 confirm none changed (tree clean after the gate).
- Pre-merge gate on the rebased tree (final): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` 0 (732 tasks valid; warnings stale trackers by design and active overlaps of other tasks); `check-lean-axioms TsLean` clean; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/splice-rebinding.test.ts` 0 (12 passed); `npx vitest run packages/front` 0 (155 files / 8597 tests); `npx vitest run packages/translate` 0 (186 files / 3232 tests); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command, for 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 88-census-generality-fresh → each "all steps passed" (1-min load 11.6-19.0).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- train: ready

### 2026-12-16T05:21Z · wf85-train-1 (merge train §9.1) · review → done
- Train wf85-train-1 carried T-P6-15, T-P2-139 (in that order). T-P2-139 rebased onto T-P6-15 without a stop.
- R4: T-P2-139 lists no regenerated artifact; the train re-ran the generality census (T-P6-15's listed artifact) on the stack top: byte-identical, so no regeneration commit on this branch. Check-steps 72/74/75 passed in the full gate.
- full gate: train wf85-train-1, `pnpm check` exit 0 (run-check: all steps passed) on the stack top 4da436b4e = main 72023989a + T-P6-15 + T-P2-139; the only failing tests are the 3 KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` tests (baseline-only, listed as KNOWN-FAILURE by the run); 1-minute load 8-18 during the gate. `main` moved during the gate by one plan-only commit d9cbc1d49 (the T-P0-77 task file); the stack was rebased onto it (tree diff against the gated top: that file only) and `node scripts/check-plan.mjs` re-run, exit 0 (§9.1 step 6, §9 step 3 rule).
- `pnpm check` exits 0 ticked from that run. Status: done.
