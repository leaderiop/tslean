---
id: T-RUN-06
title: "The DRT oracle protocol carries post-state: backward functions are run and compared on result and on every mutated argument, on both the return and the throw path"
phase: RUN
lane: drt
status: in-progress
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

- [ ] `lake build TsLean.Tests.Oracle tsl-oracle` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [ ] `pnpm vitest run packages/drt/test/compare.test.ts packages/drt/test/run.test.ts packages/translate/test/oracle-post-state.test.ts` → green (T-OUT-03 rows 1–8 agree with Node on result and post-state, ok and throw paths)
- [ ] `pnpm vitest run packages/cli/test/drt-post-state.test.ts` → (a) every backward function runs, 0 divergences, 0 harness failures; (b) the throw-path seeded bug gives a confirmed `post/throw` divergence with a minimal input; (c) the ok-path seeded bug gives a confirmed `post/ok` divergence
- [ ] `rg -n 'answers no post-state|mutatesParams\.length > 0.*notRun|not run.*mutat' packages/*/src` → no match
- [ ] `pnpm ts-lean drt --profile pr --jobs 4` and `--profile nightly --jobs 8` → 0 divergences, 0 harness failures; `git diff .reports/tsl/drt` shows only the rewritten `blindSpots` entry
- [ ] `node scripts/drt-mutation.mjs` → 100 % detected, same counts as before
- [ ] Spec 009 §7.2, §7.3, §8.1–§8.3, §8.6 revised; spec scripts → exit 0
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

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
