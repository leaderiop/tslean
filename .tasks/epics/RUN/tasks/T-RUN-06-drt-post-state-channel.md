---
id: T-RUN-06
title: "The DRT oracle protocol carries post-state: backward functions are run and compared on result and on every mutated argument, on both the return and the throw path"
phase: RUN
lane: drt
status: done
owner: claude-impl-T-RUN-06
claimed_at: 2026-10-08T04:01Z
size: L
priority: critical-path
depends_on: [T-OUT-03, T-CLAIM-04, T-RUN-04, T-VAL-06, T-P4-07, T-P2-55, T-CLAIM-05]
human_gate: null
touches:
  - "packages/translate/test/backward-mode.test.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt-post-state.test.ts"
  - "packages/cli/test/fixtures/drt-post-state/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "packages/translate/test/support/backward-module.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/replay-target.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-012]
evidence: []
ccr: CCR-EL-220
decision: [D-05, D-06, D-10]
findings: [C06.7]
fulfils: []
relates: [T-P4-05, T-P3-10]
---

# T-RUN-06 — The DRT oracle protocol carries post-state: backward functions are run and compared on result and on every mutated argument, on both the return and the throw path

## Goal

The Lean oracle answers a **backward-mode** declaration (T-OUT-03, ADR-EL-012) with its result **and** the post-state of each mutated argument, on both paths:

- `{"okPost": [v, [p₁, …, pₖ]]}` on normal completion;
- `{"throwPost": [e, [p₁, …, pₖ]]}` on a JavaScript throw. The post-state on the throw path is part of the backward function (ADR-EL-012).

Each value is encoded through the VAL codec's forms (`leanCodec(form)` for the parameter's declared type), and the `pᵢ` follow parameter order. A model fault and divergence carry no post-state (`fail`/`none`, out of model, ADR-EL-014).

The DRT harness then **runs** declarations that declare mutated parameters, instead of counting them as harness failures:

- The Node side's post-state (`TsOutcome.argsAfter`, encoded at each mutated parameter's type) is compared with the Lean `post` using the same equivalences as values.
- A mismatch is a divergence, `post/ok` or `post/throw`, naming the argument.
- A missing, extra or wrongly sized `post` is a harness failure, never agreement.
- A mutation of an argument the effect summary does *not* declare mutated stays a `shape` violation, as today.

Spec 009 §7–§8 are revised. Node-vs-Lean probes over the backward fixtures agree, and a seeded post-state bug is caught and shrunk by DRT.

## Why

- **C06.7.** The oracle protocol has no post-state channel (EL-COMP-009 §7.2: `ok`/`throw`/`fail`/`none`/`error`). T-P4-05's review fix 1 made every declaration with a declared-mutated parameter "not run" and a **harness failure** (`drt/src/run.ts:977–982`; `BLIND_SPOTS` `:699`).
- **T-OUT-03** rebuilds backward functions as a mode of the main emitter, but has to refuse their oracle entries: "backward function: the tsl-oracle protocol answers no post-state (EL-COMP-009 §7.2, ADR-EL-014)".
- **ADR-EL-014** requires DRT to compare results **and observable post-state of mutated arguments**. Without this task, every translated backward function is PROVEN-capable but never validated against the real TypeScript: a translator bug in write-back, in lifting a throw, or in `settle` would be invisible to the translation-validation gate.

## Findings addressed

- **C06.7**, closed fully:
  - the protocol channel (Lean library and TS parser);
  - the oracle rendering for backward entries;
  - the harness comparison;
  - the spec;
  - probes and a seeded bug.

## Decision

- **D-06.** The runner returns `argsAfter` on both `returned` and `threw` (the `TsOutcome` of T-RUN-01), and encoding is the consumer's job. DRT's `captureNode` encodes post-state with `codec.encodeAt`.
- **D-05 / D-10 §9.**
  - `translate()`'s outcomes carry `backward: { mutated: [param ids] }` (T-OUT-03), and the oracle dispatch table is rendered by `translate/src/oracle.ts` from those outcomes.
  - This task replaces T-OUT-03's refused entry with a real one. This is the one place the dispatch changes: no other emitter code is touched.
- **D-04 / T-VAL-05.** Post values go through `leanCodec(codec.form(paramType))`. A mutated parameter whose type has no form refuses the entry with the form's refusal text, and the harness then reports "not run" with that text (T-VAL-06's rule).
- **Protocol shape, decided here within D-06's scope.**
  - Two new answer tags, `okPost` and `throwPost`, each with the payload `[value, [post…]]`.
  - This keeps the protocol invariant "an answer has exactly one key" (`compare.ts#onlyKey`, spec 009 §7.2), and leaves every existing answer unchanged.
  - The request line is unchanged (`{fn, args}`).

## Read first

- `.tasks/epics/OUT/tasks/T-OUT-03-backward-mode.md`:
  - Deliverables and Interface: the `JsResult (E × P) (R × P)` signature, `settle`/`lift`, `backward.mutated`, and the refused oracle entry this task replaces;
  - its probe table (rows 1–8) and `packages/translate/test/fixtures/backward/**`.
- `spec/decisions/012-tier1-ownership.md` and `spec/decisions/014-differential-random-testing-gate.md`.
- `.plan/phases/P4-drt/tasks/T-P4-05-*.md`, the handoff (review fix 1: "a declaration with a declared-mutated parameter is a harness failure").
- `lean/TsLean/Oracle.lean:252–363` (`Outcome`, `observe`, `Outcome.toJson`, dispatch).
- **Where the DRT proxy tests are now.** T-PIPE-05 (b8f19e7f) moved the real-oracle sections ("the real oracle behind a mutating proxy", the T-P4-12 sentinel strings, "determinism", the `rerunMinimal` tests) from `packages/drt/test/run.test.ts` to `packages/cli/test/drt-gate.test.ts`. `drt/test/run.test.ts` keeps the fake-oracle Node-side sections ("Node-side observations against a fake oracle", the bigint `captureNode` section). A test or instruction in this task that concerns the mutating proxy, the real oracle or the harness failure for a declared-mutated declaration is therefore in `drt-gate.test.ts` (that file is in `touches`); locate with `rg -n 'mutat' packages/cli/test/drt-gate.test.ts packages/drt/test/run.test.ts`. T-CLAIM-04 also edits `drt-gate.test.ts` and this task depends on it (V8).
- `packages/translate/src/oracle.ts`, as T-VAL-05 and T-OUT-03 left it (`leanCodec`, `renderEntries`, the refused-entry path).
- `packages/drt/src/compare.ts`:
  - `:37–75` (`LeanAnswer`, `NodeCapture`);
  - `:84–119` `parseLeanLine`;
  - `:427–487` (`DivergenceKind`, `Verdict`, `CompareSignature`, `classify`).
- `packages/drt/src/run.ts`:
  - `DrtFunction.mutatesParams` doc (`:55–59`);
  - `captureNode`'s post-state loop (`:600–611` on `main` @ 87316129);
  - `runDrt`'s not-run rule (`:977–982`);
  - `BLIND_SPOTS` (`:697–708`).
- `packages/drt/src/probe.ts` (T-RUN-03). `packages/cli/src/pipeline/oracle-build.ts#buildProgramOracle` (T-RUN-04). `packages/cli/src/pipeline/drt-corpus.ts#corpusFunctions` (T-PIPE-05).
- `spec/components/009-drt-encoding.md` §7.2, §7.3, §8.1–§8.3, §8.6.

## Deliverables

- **`lean/TsLean/Oracle.lean`:**
  - `Outcome` gains `okPost (value) (post : List TslValue)` and `thrownPost (value) (post : List TslValue)`.
  - `Outcome.toJson` writes `{"okPost": [v, [p…]]}` and `{"throwPost": [v, [p…]]}`.
  - `observeBackward {ε α P} (enc : α → TslValue) (encErr : ε → TslValue) (encPost : P → List TslValue) (reachesExternal : Bool) (c : JsResult (ε × P) (α × P)) : Outcome` maps:
    - `.ok (a, p)` → `okPost`;
    - `.error (.thrown (e, p))` → `thrownPost`;
    - model → `fail`;
    - `none` → `bottom`.
  - No `axiom`/`sorry`.
- **`lean/TsLean/Tests/Oracle.lean`:** `#guard`s for each `observeBackward` case and each new JSON shape, including a two-parameter post and the throw path.
- **`packages/translate/src/oracle.ts`:**
  - A backward-mode outcome renders a real entry: decode the args, call the declaration, and pass the result to `observeBackward` with `encPost` built from `leanCodec(form)` of each mutated parameter's type, in parameter order. `P` is a single value for one parameter and a tuple otherwise, matching T-OUT-03's `P`.
  - T-OUT-03's "answers no post-state" refused entry is deleted.
  - A mutated parameter type without a form refuses the entry with the form's refusal text.
- **`packages/translate/src/translation.ts`:** if the dispatch table's entry record needs the mutated parameter indices for the harness cross-check, it gains `post: readonly number[]`. Otherwise it is unchanged, and the handoff says which.
- **`packages/translate/test/oracle-post-state.test.ts`** (new): the backward fixtures (T-OUT-03's `packages/translate/test/fixtures/backward/**` plus their synthetic TSIR) go through `translate()`, then the generated oracle runs in real Lean through `test/support/lean-probe.ts`. For each of T-OUT-03's probe rows 1–8, the answer line (result + post, ok and throw paths) equals Node's, compared through `codec.encode` at the declared types.
- **`packages/drt/src/compare.ts`:**
  - `LeanAnswer`'s `ok` and `throw` gain `post?: readonly TslValue[]`, and `parseLeanLine` reads `okPost`/`throwPost`. A malformed payload is `garbled`, as for other tags.
  - `NodeCapture`'s `ok` and `throw` gain `post: readonly TslValue[]`.
  - `CompareSignature` gains `mutated: readonly { index: number; type: TsirType }[]`.
  - `DivergenceKind` gains `post/ok` and `post/throw`.
  - `classify`, after the value comparison:
    - `sig.mutated` is non-empty but Lean has no `post` → `harness` ("the oracle answered no post-state for a declaration with declared-mutated parameters");
    - `post` is present with an empty `sig.mutated` → `harness`;
    - the lengths differ → `harness`;
    - otherwise each `post[i]` is compared with `node.post[i]` at `mutated[i].type` → a `post/ok` or `post/throw` divergence, with `$arg<index>` in the detail.
- **`packages/drt/src/run.ts`:**
  - The not-run rule for `mutatesParams` and its harness record (`:977–982`) are deleted.
  - `captureNode` encodes `argsAfter[i]` at `params[i]` with `codec.encodeAt` for each `i` in `mutatesParams` into `post`. An encode failure is `unencodable`, with what `"post"`. The "argument mutated by the call" violation stays for every *other* argument.
  - `signatureOf` fills `mutated`.
  - `BLIND_SPOTS`: the post-state entry becomes "post-state is compared only for parameters the effect summary declares mutated; any other argument mutation is a shape divergence".
  - The `DrtFunction.mutatesParams` doc comment is updated, and the stale comments "the translator refuses it today, TSL-E501" (around `:699` and `:980` on `main`) are rewritten: T-OUT-03 emits backward functions and this task compares them.
- **`packages/drt/src/probe.ts`:** the probe's `ProbeRun` carries the post comparison through `classify`. There is no new field; confirm it with a test.
- **`packages/drt/test/compare.test.ts`:**
  - parser rows for `okPost`/`throwPost`, well-formed and malformed;
  - classify rows: post agree (ok and throw paths); post diverge (ok and throw); missing post; unexpected post; length mismatch; post equivalences (−0 vs 0, absent vs `undefined` optional field in a mutated record).
- **`packages/drt/test/run.test.ts`** (the fake-oracle Node-side section left after T-PIPE-05):
  - a declared-mutated fixture function now **runs**;
  - a fake oracle answering the right post → agree;
  - a wrong post → a confirmed `post/ok` divergence;
  - the "declared-mutated → harness failure" test is deleted.
- **`packages/cli/test/drt-post-state.test.ts`** and **`packages/cli/test/fixtures/drt-post-state/**`** (new), end to end, over a fixture program of backward functions:
  - (a) **agreement.** The TS source and synthetic TSIR carry the ownership facts, because the front end does not yet admit mutated parameters (T-P3-10). `buildProgramOracle` (T-RUN-04) builds the oracle, `corpusFunctions` builds the functions, and `runDrt` runs 200 cases per function. Every function runs (none "not run"), with 0 divergences and 0 harness failures.
  - (b) **seeded bug on the throw path.** A copy of the generated module drops the throw-path write-back (`throwJs (e, entryP)` in place of `throwJs (e, currentP)`). The rebuilt oracle makes DRT report a **confirmed** `post/throw` divergence with a shrunk minimal input.
  - (c) **seeded bug on the ok path.** The returned `P` component is the entry value. DRT reports a confirmed `post/ok` divergence.
- **`.reports/tsl/drt/pr.json`, `nightly.json`:** regenerated. The corpus has no backward functions, so the only expected change is the `blindSpots` entry. Any other change is triaged in the handoff.
- **`spec/components/009-drt-encoding.md`:**
  - §7.2: the `okPost`/`throwPost` answers, the payload order, and no post-state on `fail`/`none`;
  - §7.3: post codecs per mutated parameter, from value forms;
  - §8.1/§8.2: post-state comparison, the `post/ok`/`post/throw` kinds, and the missing/extra post harness rows;
  - §8.3: an undeclared mutation is still a shape violation;
  - §8.6: the blind spot rewritten.

  Revision bumped; CCR.

## Interface

```lean
-- lean/TsLean/Oracle.lean
inductive Outcome where
  | ok (value : TslValue) | thrown (value : TslValue)
  | okPost (value : TslValue) (post : List TslValue)        -- {"okPost": [v, [p…]]}
  | thrownPost (value : TslValue) (post : List TslValue)    -- {"throwPost": [e, [p…]]}
  | fail (reason : String) | bottom (reason : String) | error (message : String)
def observeBackward {ε α P : Type} (enc : α → TslValue) (encErr : ε → TslValue) (encPost : P → List TslValue)
    (reachesExternal : Bool) (c : JsResult (ε × P) (α × P)) : Outcome
```
```ts
// packages/drt/src/compare.ts
export type LeanAnswer =
  | { readonly k: "ok"; readonly value: TslValue; readonly post?: readonly TslValue[] }
  | { readonly k: "throw"; readonly value: TslValue; readonly post?: readonly TslValue[] }
  | /* fail | none | error | timeout | crash | garbled — unchanged */ …
export interface CompareSignature {
  readonly result: TsirType
  readonly throws: TsirType | "opaque" | null
  readonly mutated: readonly { readonly index: number; readonly type: TsirType }[]   // declared-mutated params, in order
}
// DivergenceKind gains "post/ok" | "post/throw"
```

**Contract (ADR-EL-012, ADR-EL-014).** For a declaration with declared-mutated parameters `M`, a case agrees if and only if both sides completed the same way, the values are equal, and for every `i ∈ M` the post-states are equal, all under spec 009 §2/§7.4's equivalences. Lean `fail`/`none` is out of model, with no post comparison.

## Instructions

1. Claim this task when T-OUT-03, T-CLAIM-04, T-RUN-04, T-VAL-06, T-P4-07 and T-P2-55 are `done`.
2. **Baseline:** `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt0`, and record the `notRun` list and the harness count.
3. **Lean library first:** the `Outcome` constructors, `observeBackward`, `toJson` and the `#guard`s. Build with `lake build TsLean.Tests.Oracle`.
4. **The TS parser and comparator** (`compare.ts`) with the table tests (red, then green).
5. **The harness:** `captureNode` post-state, the not-run rule deleted, `signatureOf`, `BLIND_SPOTS`. Update the fake-oracle test in `run.test.ts`.
6. **The oracle rendering** for backward entries (`oracle.ts`, plus `translation.ts` if the entry needs `post` indices). Add `oracle-post-state.test.ts` (real Lean).
7. **The end-to-end test** `drt-post-state.test.ts`, with its fixture program and the two seeded bugs. The seeded variants are produced inside the test by rewriting one generated line in a temp copy; no committed file carries a bug.
8. **Regenerate the reports:** `pnpm ts-lean drt --profile pr --jobs 4`, then `--profile nightly --jobs 8`. Check that `git diff .reports/tsl/drt` touches only `blindSpots`.
9. Revise spec 009, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - `lean/TsLean/Tests/Oracle.lean` guards for `observeBackward` and the new shapes;
  - `packages/translate/test/oracle-post-state.test.ts` (generated oracle vs Node, T-OUT-03 rows 1–8);
  - the `compare.test.ts` post rows;
  - `packages/cli/test/drt-post-state.test.ts` (end-to-end agreement plus the two seeded bugs caught and shrunk).
- **Deleted as waste:**
  - the `run.test.ts` test asserting that a declared-mutated declaration is not run and is a harness failure;
  - T-OUT-03's assertion that a backward entry is refused with "answers no post-state". That line lives in `backward-mode.test.ts`, created by T-OUT-03 (a dependency of this task); the file is in this task's `touches`, so update or replace the assertion here; see Pitfalls.
- **Kept unchanged (regression guards):**
  - every existing DRT gate and report (only `blindSpots` changes);
  - `scripts/drt-mutation.mjs` (100 %);
  - the "argument mutated by the call" shape violation for undeclared mutations;
  - T-OUT-03's `backward-mode.test.ts` semantic rows.

## Acceptance criteria

- [x] `lake build TsLean.Tests.Oracle tsl-oracle` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [x] `pnpm vitest run packages/drt/test/compare.test.ts packages/drt/test/run.test.ts packages/translate/test/oracle-post-state.test.ts` → green (T-OUT-03 rows 1–8 agree with Node on result and post-state, ok and throw paths)
- [x] `pnpm vitest run packages/cli/test/drt-post-state.test.ts` → (a) every backward function runs, 0 divergences, 0 harness failures; (b) the throw-path seeded bug gives a confirmed `post/throw` divergence with a minimal input; (c) the ok-path seeded bug gives a confirmed `post/ok` divergence
- [x] `rg -n 'answers no post-state|mutatesParams\.length > 0.*notRun|not run.*mutat' packages/*/src` → no match
- [x] `pnpm ts-lean drt --profile pr --jobs 4` and `--profile nightly --jobs 8` → 0 divergences, 0 harness failures; `git diff .reports/tsl/drt` shows only the rewritten `blindSpots` entry
- [x] `node scripts/drt-mutation.mjs` → 100 % detected, same counts as before
- [x] Spec 009 §7.2, §7.3, §8.1–§8.3, §8.6 revised; spec scripts → exit 0
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Post-state on the throw path is required** (ADR-EL-012: "A mutated argument's post-state on the `throw` path is part of the backward function because JavaScript preserves partial mutation"). Seeded bug (b) exists to prove the harness sees it. Never compare post-state only on `ok`.
- **The Node post-state is the clone after the call.** `TsOutcome.argsAfter` is captured in the worker after the call returns or throws (T-RUN-01). A post-state with erased facts (a class instance, an accessor) is a shape violation, as for results.
- **`fail`/`none` carry no post-state.** A model fault is out of model, so a missing `post` there is not a harness failure.
- **Exactly one key per answer.** Do not add a second key next to `ok`, because `onlyKey` rejects it. The new tags keep the invariant and every existing parser row unchanged.
- **The front end does not admit mutated parameters yet** (T-P3-10, T-P0-48), so the committed corpus has no backward functions. The end-to-end test uses a synthetic-TSIR fixture program, as T-OUT-03's probes do (D-10 §9). When the front end admits them, the corpus exercises this path through the normal gate with no further change.
- **T-OUT-03's `backward-mode.test.ts`** may assert the refused-entry reason this task deletes. If it does, change it here: the file is in `touches`, and this task depends on T-OUT-03, which created it.

## Out of scope

- Admitting mutated parameters in the front end: T-P3-10.
- The SMT side of backward functions (the encoder has no post-state model): not a finding here.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T06:35Z · claude-impl-T-RUN-06 · in-progress → review
- Did: the DRT oracle protocol carries post-state; backward-mode declarations are run and compared on result and on every mutated argument, on the return and on the throw path (CCR-EL-220, spec 009 revision 1.10).
  - **Lean** (`lean/TsLean/Oracle.lean`): `Outcome.okPost` / `thrownPost`; `observeBackward` (`.ok (a, p)` -> `okPost`, `.error (.thrown (e, p))` -> `thrownPost`, model -> `fail`, `none` -> `bottom`); `toJson` writes `{"okPost": [v, [p..]]}` / `{"throwPost": [e, [p..]]}`. No axiom/sorry. `Tests/Oracle.lean`: 15 `#guard`s (each case, one / two / three mutated parameters, the throw path, fail/none carrying no post, the exact JSON, a backward entry behind the line protocol).
  - **Translator** (`packages/translate/src/oracle.ts`): a backward-mode outcome renders a real entry: decode the args, call the declaration, `observeBackward` with `encPost` built from the mutated parameters' own value forms (`fun p0 => [enc p0]`, `fun (p0, p1, ..) => [..]`), in parameter order; T-OUT-03's "answers no post-state" refused entry is deleted; a mutated parameter type with no form still refuses the entry with the form's text. `OracleEntry` gains `post: readonly number[]` (the mutated parameter indices; `[]` for forward, constant and refused entries). The type lives in `oracle.ts`, `translation.ts` only re-exports it and is UNCHANGED. Forward entries are byte-identical (gen-corpus-lean --check exit 0).
  - **Comparator** (`packages/drt/src/compare.ts`): `LeanAnswer.ok/throw.post?`, `parseLeanLine` reads `okPost` / `throwPost` (malformed payload = `garbled`; one key per answer kept), `NodeCapture.ok/throw.post`, `unencodable.what` gains `"post"`, `CompareSignature.mutated`, `DivergenceKind` gains `post/ok` / `post/throw`; `classify` compares after the value comparison and before the shape check: missing / unexpected / wrongly sized post = `harness`, a difference = `post/ok|post/throw` with `post-state $arg<index>.<path>` in the detail.
  - **Harness** (`packages/drt/src/run.ts`): the not-run rule for `mutatesParams` and its harness record are deleted; `captureNode` encodes `argsAfter[i]` at `params[i]` with `codec.encodeAt` for each declared-mutated `i` into `post` (encode failure = `unencodable`, what `"post"`); the "argument mutated by the call" violation stays for every other argument (message unchanged); `signatureOf` fills `mutated` (parameter order, deduped); `BLIND_SPOTS` entry and `DrtFunction.mutatesParams` doc rewritten, the stale "TSL-E501" comments are gone; `describeNode` / `describeLean` show the post-state (forward text unchanged). `probe.ts` is UNCHANGED (no new `ProbeRun` field): a test in `drt-post-state.test.ts` pins the key set and the verdicts on both paths.
  - **CLI**: `commands/drt.ts` (the header's `N functions`) and `pipeline/drt-corpus.ts#profileCases` dropped their `mutatesParams.length === 0` filters (T-PIPE-09 wrote them because such a function was not run; it is now), with `drt.test.ts` updated.
  - **Tests**: `compare.test.ts` (+13 tests: parser rows ok/malformed, classify rows for agree/diverge both paths, missing, unexpected, length mismatch, equivalences, ordering, out-of-model, unencodable); `run.test.ts` (the "declared-mutated -> harness failure" test deleted; +10 tests: 5 against the fake oracle (runs and agrees on both paths, wrong post = confirmed `post/ok|post/throw` shrunk, missing and extra post = harness, undeclared mutation still `shape`) and 5 `captureNode` / `signatureOf` tests); `translate/test/oracle-post-state.test.ts` (new, 5 tests: T-OUT-03 rows 1-3, 5-8 and the mix / onlyB / three-parameter orders run in a NATIVE oracle compiled by real Lean against the Node runner's `argsAfter`, ok and throw paths, fail carries no post); `translate/test/support/backward-module.ts` (the synthetic TSIR of T-OUT-03's probes, MOVED out of `backward-mode.test.ts` so both tests share it); `backward-mode.test.ts` (the refused-entry assertion replaced by a real-entry one); `cli/test/drt-post-state.test.ts` + `fixtures/drt-post-state/{backward.ts,module.ts,tsconfig.json}` (new, 8 tests: (a) agreement over 4 backward + 2 forward functions at 200 cases each, none "not run", 0 divergences / harness failures, both paths exercised; (b) a seeded throw-path bug (the throw carries the entry value) = confirmed `post/throw` with a shrunk minimal input that re-diverges on fresh processes; (c) a seeded ok-path bug = confirmed `post/ok` (and `useBump`, the caller, `ok/ok`: the stale post-state reaches it); lying `mutatesParams` both ways = harness; blind-spot text; probe). The seeded variants rewrite one generated line in the build workspace between write and Lake build (`inFunction` throws if the rewrite changes nothing); no committed file carries a bug. `drt-gate.test.ts` / `replay-target.test.ts`: type-only (`post: []`, `mutated: []`). `vitest.config.ts`: the two new spawning files in `SPAWNING_TESTS`.
  - **Spec**: 009 revision 1.10 (7.2 table + paragraph, 7.3 post codecs, 8.1 rows, 8.2 post-state paragraph, 8.3 rewritten, 8.6 blind spot), `spec/README.md` 1.221, CCR-EL-220.
- Acceptance (final tree 36969fa3, run in the worktree `../tsl-T-RUN-06`):
  - `~/.elan/bin/lake build TsLean.Tests.Oracle tsl-oracle` exit 0 (169 jobs); `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean)
  - `pnpm vitest run packages/drt/test/compare.test.ts packages/drt/test/run.test.ts packages/translate/test/oracle-post-state.test.ts` exit 0 (3 files: compare 43 tests, run 32, oracle-post-state 5)
  - `pnpm vitest run packages/cli/test/drt-post-state.test.ts` exit 0 (8 tests: (a), (b) `post/throw` confirmed + minimal, (c) `post/ok` confirmed)
  - `rg -n 'answers no post-state|mutatesParams\.length > 0.*notRun|not run.*mutat' packages/*/src` exit 1 (no match)
  - `pnpm ts-lean drt --profile pr --jobs 4` exit 0 (PASS, 16603 cases, divergences 0, harness 0); `pnpm ts-lean drt --profile nightly --jobs 8` exit 0 on the 2nd run (PASS, 1000070 cases, divergences 0, flaky 0, harness 0); the 1st nightly run exited 1, see Flakes. `git diff .reports/tsl/drt` after both: only the `blindSpots` entry in `pr.json` and `nightly.json` (`divergences.json` is byte-identical after nightly, which writes it last). Order: pr, then nightly LAST.
  - `node scripts/drt-mutation.mjs --out .tmp/mutation-new.json --jobs 4` exit 0: 290 mutants, killed 234, survived 0, equivalent 6, uncompared 28, outside-only 20, unreachable 2, stillborn 0, errors 0, score 100 % (identical counts to the T-RUN-03 handoff; the committed `mutation.json` is stale before this task, T-RUN-07, and was not written)
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (5 registries, 176 links, 217 CCRs cited)
  - generators `--check`, each exit 0 and byte-identical: `gen-tsir-goldens` (48), `gen-corpus-lean` (129 corpus files), `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens`. No regeneration; the digest is unchanged (the Lean corpus is, `verify.test.ts` is green in the full run).
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-lean-seam.mjs` exit 0 (after the review of my own diff: the new test spelled an elan path; it uses `resolveLake()`); `node scripts/check-plan.mjs` exit 0 (470 tasks; both trackers stale on this branch by design, PROTOCOL 5); `node .tasks/tracker.mjs` exit 1 on the branch ONLY for "`.tasks/TRACKER.md` is stale" (the shim has no advisory form; the tracker is regenerated on main at merge)
  - ONE full `pnpm check` on 36969fa3 (the diff touches `vitest.config.ts`): load average 46.9 at start (polled `uptime` from 2.5 h of load 100-420 until the 1-minute value fell below 50), exit 0 ("run-check: all steps passed"), 260 files (259 passed, 1 failed = the evaluate-decision differential), 8786 tests (8783 passed, 3 failed), exactly 3 `KNOWN-FAILURE` lines (plus the control test's name, which contains the word), step 80-drt-pr ok, 80-lake-oracle ok, 72/74/77 generators ok, 82-lean-seam ok. Not a load-only timeout run: no §11.10 rerun was needed.
  - Census `cmp` of qadi.json: not run (the diff touches no front end, census or ../qadi); nothing was written under ../qadi.
- Tree: 36969fa3a4b8b6acf6780926e56770f21f148d10 is the code HEAD before this entry (`git rev-parse HEAD^{tree}` is recorded by the next commit); base main fb40a793 (claim 4f4117c7, then the V8 plan commit).
- Baseline-only: yes (the only failures are the 3 known evaluate-decision differential tests).
- Probes (mutation, 57 mutants of the new code, each run against the named test files): compare.ts 18 (parse tag swapped, length check `<`, array check dropped, post dropped on ok / on throw, missing-post agree, unexpected-post agree, `||` -> `&&`, one-sided length checks, type -> null, kind swapped, first parameter only, wrong index in the detail, comparison removed, after the shape check, before the value comparison): 18 killed (the array check dropped first SURVIVED, because the parse error is `garbled` either way; fixed by pinning the non-array message in `compare.test.ts`, then killed; a comment-only mutant is not counted); run.ts 18 (declared parameter treated as undeclared, extras of a declared parameter dropped, descending order, post never pushed, unencodable post ignored, `what` wrong, `signatureOf` unsorted / not deduped / out-of-range kept, `describeLean` ok / throw ignoring the post, `postText` always empty, blind-spot text reverted, post empty on throw / on return, nothing declared, undeclared-change check removed, the not-run rule restored): 18 killed; Lean 11 (post list dropped on ok / on throw, tags mixed, ok forgets the post, model -> bottom, external flag inverted, JSON key renamed, order swapped, `throwPost` -> `throw`, post emptied in JSON): 11 killed by `lake build TsLean.Tests.Oracle`; oracle.ts 8 (encoder order reversed / dropped / names collided, all parameters instead of the mutated, `post` dropped from the entry, forward `observe` for a backward entry, encoders of all parameters, single-parameter branch bypassed): 7 killed, 1 SURVIVOR E7 (`encs.length === 1` -> `=== 0`) which is EQUIVALENT: `fun (p0) => [..]` is the same term as `fun p0 => [..]`; cli 2 (the two `mutatesParams.length === 0` filters restored): 2 killed. Total 57: 56 killed, 1 equivalent survivor, 0 hang-class mutants (the new code has no loop that waits). The mutation harness (`.tmp/mut.mjs`) is not committed. `drt-mutation.mjs` above is the existing 290-mutant corpus check.
- Regenerated artifacts: unchanged for goldens, Lean corpus, digest, grids, tokens, loop examples. Changed: `.reports/tsl/drt/pr.json`, `nightly.json`, one line each (`blindSpots`), regenerated pr then nightly; `divergences.json` equals the committed one after nightly. `bench.json` / `mutation.json` untouched. Corpus digest claims part: not affected (no TSIR, Lean corpus, proof, register or report-format input moved).
- Flakes: (1) the FIRST `pnpm ts-lean drt --profile nightly --jobs 8` exited 1 with `flaky 1`: a runner `fault` divergence on `v:apps/decision-fold.ts#evalNode` case 12048, "the module's own pending timer or request blocked the worker for more than 5100 ms while the runner waited for it after a call returned" (the settle-bound path of T-RUN-03/T-RUN-08), `divergences 0`, `harness 0`, at a 1-minute load of about 66 with other agents running; not reproducible (a confirmation that does not reproduce is `flaky`). The identical command re-run immediately: exit 0, 1000070 cases, flaky 0 (load 66 at start, 101 at the end). The committed `nightly.json` is that second run's. A load-only runner fault, not a post-state effect (the failing function is forward, and `evalNode` agrees on every other run). Rerun alone, recorded; no §11.10 timeout in the full check. (2) none else; `tests/test-tree-purity.test.ts` did not flake.
- Evidence: `.reports/tsl/drt/pr.json`, `.reports/tsl/drt/nightly.json`; branch `tsl/T-RUN-06-drt-post-state-channel` (commits f5cc5a9d, f08e2cf3, 68a754a7, bf499a3c, 36969fa3).
- Deviations:
  1. `touches` amended (PROTOCOL 6.3; the front matter on this branch): `spec/README.md`, `packages/translate/test/support/backward-module.ts`, `packages/cli/src/commands/drt.ts`, `packages/cli/src/pipeline/drt-corpus.ts`, `packages/cli/test/drt.test.ts`, `packages/cli/test/replay-target.test.ts`, `vitest.config.ts`. Each is a file the diff edits. ACCEPT/REJECT: reviewer.
  2. V8 ordering (plan commit fb40a793 on main, taken under the lock from the primary checkout, both trackers regenerated, `--check-trackers` exit 0): `vitest.config.ts` and `pipeline/drt-corpus.ts` overlapped open tasks, so `T-PIPE-07` and `T-RUN-09` (both `todo`) gained `T-RUN-06` in `depends_on`. T-PIPE-07 is the head of the existing vitest.config.ts chain (T-TRK-14 -> T-TRK-16 -> T-BLT-21 already depend on it), so one edge orders all four. Reviewer: confirm the edges, or ask for the opposite order (only possible while those tasks are unclaimed).
  3. The `mutatesParams.length === 0` filters of `commands/drt.ts` and `profileCases` (T-PIPE-09) were removed and their tests rewritten: not in the task text, but left in place they would drop a running backward function from the header count and from the nightly case arithmetic (a wrong number of cases per function once the corpus has one).
  4. The synthetic TSIR of T-OUT-03 was MOVED from `backward-mode.test.ts` to `support/backward-module.ts` (no content change) so `oracle-post-state.test.ts` shares it rather than duplicating 330 lines; `backward-mode.test.ts` shrinks by that block and imports it.
  5. `OracleEntry.post` was added (the task allowed it for the harness cross-check, and put the type in `translation.ts`; the record is in `oracle.ts` and `translation.ts` is unchanged). The cross-check is a test (`drt-post-state.test.ts`: the entry's `post` equals the effect-summary-derived `mutatesParams` of `corpusFunctions` for every function); `corpusFunctions` still derives `mutatesParams` from the summary, so a disagreement is a harness failure at run time, not hidden.
  6. Instruction 2 (a baseline `drt --profile pr --out /tmp/drt0`) was not run separately: the committed `pr.json` is the deterministic baseline and the regenerated one differs from it only in `blindSpots` (same `notRun` list: 17 not-exported declarations; harness 0).
  7. A fixture `tsconfig.json` was added in `fixtures/drt-post-state` (as T-OUT-03's `fixtures/backward`); no provenance row in `fixtures/README.md` (the directory is under `packages/cli/test/fixtures`, not `fixtures/`).
- Open / gaps (a separate filer files these on main; none filed by this task):
  - `scripts/drt-mutation.mjs` seeds no post-state mutant: the corpus has no backward-mode function (the front end admits none, T-P3-10), so the harness's detection of a dropped write-back is proven only by `drt-post-state.test.ts` (b)/(c). When T-P3-10 puts a backward function in the corpus, add mutant classes (drop the throw-path post, return the entry value) to the mutation harness (T-RUN-07 owns that script's last change; file as a follow-up of T-P3-10 or T-RUN-07).
  - The SMT side has no post-state model (stated out of scope); an `analyze` replay of a backward function now reports `post/ok|post/throw` divergence kinds through `leanReplayOf` (their `diverge` text carries the post), but SMT inputs never constrain the post-state.
  - Carried from the T-OUT-03 review, unchanged: a throwing function-typed value crossing a backward boundary is a loud Lean type error, not a translator refusal (T-P3-10); EL-COMP-007 section 13 still says a function with `mutatesParams` is refused until backward functions are emitted (the next task that edits 007).
  - The first nightly run's load-only runner `fault` (Flakes): the settle bound of 100 ms plus 5 s waits is load-sensitive on a 66-100 load; known class (T-RUN-08), no new task.
- Next: reviewer: re-run the acceptance list above from a clean checkout of the branch (the five commands for 43/32/5, the e2e file, the generators, spec scripts, `drt` pr then nightly LAST, `drt-mutation`), the rebase onto main (spec/README.md Change History cell is the likely conflict: keep both rows, re-bump the revision; CCR-EL-220 is held), R4 (generators unchanged here), then the full gate once and the merge snippet. Whoever admits backward functions in the front end (T-P3-10) gets this path in the normal gate with no further change; add the mutation-harness mutants then (Open, first bullet).

### 2026-10-08T07:30Z · claude-review-T-RUN-06 · review → done
- Did: independent review, rebase onto main a9b7910f (6 commits, no conflict; spec/README.md keeps revision 1.221 above main's 1.220; CCR-EL-220 occurs only in this task and in 009/README, unique), merge. No code change by the reviewer; the branch had no tracker edit (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty).
  - Diff read against Deliverables, Out of scope, Pitfalls: every deliverable present; nothing from Out of scope (no front-end admission, no SMT post model). Throw-path post-state is compared (Pitfall 1); `fail`/`none` carry none; one key per answer kept; undeclared mutation still `shape`.
  - Soundness read of `comparePost`: a missing, extra or wrongly sized post (Lean side or Node side) is `harness` before any agreement; post is compared at the declared parameter type with the value equivalences; an unencodable Node post is an `unencodable` divergence, never skipped.
- Acceptance (rebased tree ee5634fb, real exit codes, own runs):
  - `lake build TsLean.Tests.Oracle tsl-oracle` exit 0; `check-lean-axioms.mjs TsLean` exit 0 (clean)
  - `pnpm vitest run compare.test.ts run.test.ts oracle-post-state.test.ts` exit 0 (80 tests); `drt-post-state.test.ts drt.test.ts backward-mode.test.ts` exit 0 (64 tests)
  - `rg` stale-pattern over `packages/*/src` exit 1 (no match)
  - five `gen-*.mjs --check` (corpus-lean, tsir-goldens, loop-examples, lean-grids, lean-tokens) exit 0, forward entries byte-identical
  - `pnpm ts-lean drt --profile pr --jobs 4` exit 0, then `--profile nightly --jobs 8` LAST exit 0 (1000070 cases, 0 divergences, 0 flaky, 0 harness; load 21 at start); `git diff main -- .reports` is exactly the `blindSpots` line in `pr.json` and `nightly.json`
  - `node scripts/drt-mutation.mjs --out .tmp/mutation-rev.json --jobs 4` exit 0: 290 mutants, killed 234, survived 0, equivalent 6, uncompared 28, outside-only 20, unreachable 2, errors 0, score 100 %
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam`, `check-plan`, spec `check-registries`/`check-links`/`check-ccr`: all exit 0
  - ONE full `pnpm check` on the rebased final code tree: exit 0 ("run-check: all steps passed"), 261 files (260 passed, 1 failed = the evaluate-decision differential), 8856 tests (8853 passed, 3 failed), exactly 3 KNOWN-FAILURE lines; 1-minute load 17.8 at start, 6.6 at the end. (A first attempt exited 1 only because my own scratch file under `.tmp/` tripped check-step 82-lean-seam; moved out of the tree, rerun clean.)
- Re-run after main moved (T-BLT-12 and T-SRC-EXIT merged, a9b7910f -> 7b41ee7e; T-BLT-12 touches packages/translate/src and vitest.config.ts): rebased again (clean), the five gen-*.mjs --check exit 0, `drt --profile pr --jobs 4` exit 0 then `--profile nightly --jobs 8` LAST exit 0 (reports byte-identical to the previous run), and a SECOND full `pnpm check` on the rebased tree: exit 0, 262 files (261 passed, 1 failed = the evaluate-decision differential), 8867 tests (8864 passed, 3 failed), exactly 3 KNOWN-FAILURE lines, load 6.1 at start and 10.0 at the end. The earlier results above were on the tree before this rebase.
- Tree: see the commit of this entry; base main 7b41ee7e.
- Baseline-only: yes (only the 3 known evaluate-decision failures).
- Probes (own, through the real Lean oracle `lake build tsl-oracle` and Node; scratch files outside the tree, not committed): a fourth e2e fixture program (`probe4.ts` with hand-built TSIR: record with string/number/array/Map/Set/optional fields, two-parameter `swap`, a partial-mutation-then-throw `partial`): agreement over 2401 generated cases (300 per function), 0 divergences, 0 harness; targeted values agree: NaN, -0, +/-Infinity, unicode with lone surrogates and U+0000/U+2028, a 30000-element array, a 3000-entry Map and Set, an absent and a present optional field. Ten seeded translation bugs each caught as a CONFIRMED divergence of the right kind, only on the seeded function, with a minimal input that re-diverges on fresh processes: wrong-parameter write-back (`swap` returns `(b, a)`: `post/ok $arg0`), missing write-back to the second parameter only (`post/ok $arg1`), a string write-back dropped, an array write-back reversed, Map and Set write-backs dropped, an optional field write-back dropped, ok-path entry value (`post/ok`), throw path carrying the entry value (`post/throw`), throw path carrying a later mutation (`post/throw`). The implementer's three scenarios (agreement, seeded throw, seeded ok) are in `drt-post-state.test.ts` and pass. Mutations of the implementation, 34 of my own (not the implementer's): compare.ts 13, run.ts 9, oracle.ts 5, Oracle.lean 7; 33 killed, 1 SURVIVOR: `oracle.ts` O3, the `reachesExternal` flag of a backward entry hard-coded `false` (no test runs a backward entry whose call closure reaches an external, so `{"none":"external"}` vs `"divergence"` is unpinned for backward entries; the Lean side of the flag is pinned by a `#guard`; both are `outside` buckets, only the reason label differs). Not a bounce; see Open.
- Regenerated artifacts: unchanged for goldens, corpus, digest, grids, tokens, loop examples; DRT reports regenerated pr then nightly LAST on the rebased tree, byte-identical to the implementer's (only `blindSpots`).
- Flakes: the implementer's first nightly run (exit 1, `flaky 1`, a runner `fault` on `evalNode`, load ~66, "blocked the worker for more than 5100 ms"): judged a PRE-EXISTING runner flake and not a post-state effect. The message is the settle-bound path of T-RUN-03/T-RUN-08 (`tsrunner.ts#fault`, 100 ms settle bound plus 5000 ms wall-clock slack), the function is forward, and the committed nightly history on main shows no earlier flaky entry because those runs were at lower load. My nightly at load 21 ran clean (exit 0). DRT exit semantics: a lone `flaky 1` fails the gate by design (`pass` requires `flaky === 0`, `run.ts` finalizeReport; the exit-code table in `commands/drt.ts`); not changed here. Risk to record: at a 1-minute load above ~60 a nightly run can fail on a single starved worker. The rest of the review ran at load 6 to 60+.
- Evidence: `.reports/tsl/drt/pr.json`, `nightly.json`; branch `tsl/T-RUN-06-drt-post-state-channel`.
- Deviations (reviewer decisions on the implementer's list): 1 `touches` amendment incl. `vitest.config.ts`: ACCEPTED (each file is in the diff). 2 V8 edges (plan commit fb40a793: T-PIPE-07 and T-RUN-09 gain T-RUN-06; they touch `vitest.config.ts` and `pipeline/drt-corpus.ts`): ACCEPTED, `check-plan` exit 0. 3 `mutatesParams.length === 0` filters removed in `commands/drt.ts` and `profileCases`, `drt.test.ts` rewritten with literals: ACCEPTED (without it a running backward function would drop out of the header count and the nightly case arithmetic). 4 synthetic TSIR moved to `support/backward-module.ts`: ACCEPTED (content unchanged). 5 `OracleEntry.post`, `translation.ts` unchanged: ACCEPTED. 6 no separate baseline drt run: ACCEPTED (the committed `pr.json` is the deterministic baseline; the regenerated one differs only in `blindSpots`). 7 fixture tsconfig: ACCEPTED.
- Open (gaps for a separate filer on main; none filed here): (a) `oracle.ts` backward entry `reachesExternal` has no test (survivor O3); add a backward fixture whose call closure reaches an external and pin `{"none":"external"}`, with T-P3-10 or T-RUN-07. (b) The implementer's gaps stand: `scripts/drt-mutation.mjs` has no post-state mutant class until the corpus has a backward function (T-P3-10, T-RUN-07); EL-COMP-007 section 13 still carries the superseded "refused until backward functions are emitted" sentence; the SMT side has no post-state model. (c) Shrinking leaves unrelated fields of a record argument unshrunk (observed on a 6-field record: the minimal input kept a non-empty string), not a correctness issue. (d) There is no run-time check that the oracle entry's `post` indices equal the corpus `mutatesParams` (only the length is compared at run time; the equality is a test over the fixture); a disagreement between two parameters of the same type would still be caught as a post divergence only if the function changes them.
- Next: merged by the reviewer; whoever admits backward functions in the front end (T-P3-10) gets this path in the normal gate and should add the post-state mutants to `drt-mutation.mjs`.
