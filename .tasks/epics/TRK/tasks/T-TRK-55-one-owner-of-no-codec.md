---
id: T-TRK-55
title: "One owner decides 'no tsl-value/0 codec': the oracle, the thrown-value encoder and record fields agree"
phase: TRK
lane: translate
status: done
owner: wf145-impl-T-TRK-55
claimed_at: 2026-12-24T17:40:13Z
size: M
priority: critical-path
depends_on: [T-P6-129]
human_gate: null
touches:
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-04]
findings: [C04.2]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-55 — One owner decides 'no tsl-value/0 codec': the oracle, the thrown-value encoder and record fields agree

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). It is filed in TRK because VAL's epic exit is `done` (V3). Priority critical-path: a disagreement between the oracle and the throw path is a spurious or missed DRT divergence. T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
Whether a TSIR type has no `tsl-value/0` codec because it holds `unknown`, a `RegExp`, a `Date` or an Effect value is decided in one place, with one list of reasons. The oracle, the thrown-value encoder and record-field codecs call it before `codec.form`, so they give the same verdict and the same reason for the same type.

## Why
C04.2 (FINDINGS.md:171): "Is type T encodable, and how?" had three owners that disagreed; D-04 decision 4 made `ValueCodec.form` "the only place that decides whether a TSIR type has a `tsl-value/0` form … and the reason when it has none". On `main` `3adfc98b2` the translator takes the no-codec decision again, outside `codec.form`, at three sites with different coverage:

| Site | Checks | Missing |
|---|---|---|
| `translate/src/oracle.ts:170-173` (`codecOf`), plus `:205` (`channelCodec`, Effect data) | unknown, RegExp, Date, Effect | none |
| `translate/src/codec.ts:263-270` (record fields) | unknown, RegExp, Effect, Date | none, but in another order, so a record with two such fields names a different first reason |
| `translate/src/stmt.ts:650` (`thrownValue`) | RegExp only, then `ctx.program.facts.codec.form` | unknown, Date, Effect |

The reason constants live in four files: `EFFECT_NO_CODEC` (`types.ts:160`), `UNKNOWN_NO_CODEC` (`oracle.ts:164`), `DATE_NO_CODEC` (`codec.ts:442`), `REGEXP_NO_CODEC` (`regex-term.ts:63`). A thrown `Date` or `unknown` value under the opaque carrier reaches `codec.form` without the precheck; whether it is then refused with the same reason as on the oracle path is not tested.

## Findings addressed
- C04.2: closed again, for the translator's carrier prechecks.

## Decision
- D-04 decision 4 (one owner of encodability) and decision 5 (Lean codecs rendered from forms; TSL-E509 is "no form"). This task restores D-04 as written; it does not move the carrier checks into `@ts-lean/tsir` `ValueCodec.form`, whose consumers include DRT and SMT (that would be a D-04 change).

## Read first
- `.tasks/decisions/D-04-tsl-value-codec.md` §Decision 4-5 and §Verification.
- `packages/translate/src/oracle.ts:160-215`, `codec.ts:255-275` and `:440-465`, `stmt.ts:630-660`, `types.ts:135-162`, `regex-term.ts:60-85`.
- `packages/tsir/src/value.ts:375-400` (`ValueCodec`).

## Deliverables
- `packages/translate/src/codec.ts`: one function, for example `noCodecReason(type: TsirType): string | undefined`, that checks unknown, RegExp, Date and Effect in one fixed order and returns the one reason constant; the four constants are exported from this module (re-exported from their old modules only if a test needs the old import path).
- `oracle.ts` (`codecOf`), `codec.ts` (record fields) and `stmt.ts` (`thrownValue`) call it before `codec.form`. `channelCodec`'s Effect-data refusal (`oracle.ts:205`, `EFFECT_DATA_NO_CODEC`) stays: it is a channel rule, not a no-codec reason.
- `packages/translate/test/no-codec-agreement.test.ts`: a probe table over {`RegExp`, `Date`, Effect value, Effect `Option`/`Result`, `unknown`} × {parameter, result, thrown value, record field} asserts the same verdict and reason on the oracle path and the throw path, through the translator's interface.

## Interface
```ts
// packages/translate/src/codec.ts
/** Why a TSIR type has no tsl-value/0 codec because it holds a carrier the wire cannot encode; undefined otherwise.
 * Called before `codec.form` by the oracle, the thrown-value encoder and record-field codecs. */
export function noCodecReason(type: TsirType): string | undefined
```

## Instructions
1. Write the probe table first and record, on `main`, every cell where the oracle path and the throw path disagree today (the handoff lists each, with its before and after).
2. Add the owner, then switch the three sites to it one at a time.
3. A cell whose refusal text changes is justified per PROTOCOL §8 R3; a cell whose verdict changes (refused vs encoded) stops the task under §10 unless the probe shows the old verdict was the disagreement this task removes.

## Tests replaced (deleted / moved)
- **New at the interface:** `no-codec-agreement.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/translate/test/oracle.test.ts`, `codec-block.test.ts`, the regex, `Date`, `unknown` and Effect oracle suites; `packages/tsir/test/value*.test.ts`.

## Acceptance criteria
- [x] `rg -n 'mentions(RegExp|Date|Effect|Unknown)\(' packages/translate/src` → only inside `noCodecReason` and the definitions of the four predicates (`codec.ts`, `regex-term.ts`, `types.ts`), plus the `channelCodec` Effect-data rule at `oracle.ts`
- [x] Every pre-existing disagreement found by the probe table is listed in the handoff, with its resolution
- [x] `npx vitest run packages/translate/test/no-codec-agreement.test.ts packages/translate` → exit 0
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical), or each changed file is justified per PROTOCOL §8 R3; the corpus `Oracle.lean` files are unchanged
- [x] `node scripts/drt-mutation.mjs --check-fresh` → exit 0 (D-22 M1; if it exits 1, PROTOCOL §8 M2 applies before any regeneration)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The order of the checks decides the reason a record with two such fields reports. Pick one order (the oracle's: unknown, RegExp, Date, Effect) and record each text change in the handoff.
- `drt-mutation --check-fresh` exiting 1 means the corpus text changed: the report must then be listed in `touches` on `main` before the generator runs (D-22 M2), and the hours-long run is scheduled, not skipped.

## Out of scope
- The DRT generator and Node capture's view of encodability (`ValueCodec.form`, `drt/src`): unchanged.
- One oracle protocol shared by Lean and DRT: programme 2, epic ORCL (T-ORCL-02 depends on this task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T18:05Z · wf145-impl-T-TRK-55 · in-progress → review
- Did: `codec.ts` owns `noCodecReason(type)` (order unknown, RegExp, Date, Effect) and the four reason constants. `codecOf` (`oracle.ts`), `thrownValue` (`stmt.ts`) and the record codecs (`codec.ts`) ask it before `codec.form`. `oracle.ts`, `types.ts` and `regex-term.ts` re-export the constant an unchanged test imports from there. New `packages/translate/test/no-codec-agreement.test.ts` (14 tests through `translate()`).
- Pre-existing disagreements (the probe table run on the claim commit `8939bbef5`: 6 of 14 tests failed), before → after:
  - thrown `unknown`, `Date`, Effect value, Effect `Option`, Effect `Result`, alone and inside an array: emitted → `TSL-E509` with the reason the oracle gives for the parameter and the result. The verdict changes, and the old one is the disagreement this task removes (Instructions 3): the emitted `throwJs x` did not elaborate. Real Lean, five of these types: `Application type mismatch: The argument x has type JsDate.Cell but is expected to have type TslValue`, and the same for `Unknown`, `Option JsNum`, `Lib.Effect.EffM Unit Empty JsNum` and `List JsDate.Cell`; the control `throw` of a number elaborates.
  - thrown value holding `unknown` and a RegExp: the RegExp reason → the `unknown` reason (the oracle's order).
  - a record with a `Date` field and an Effect field: named the Effect field → names the `Date` field (the oracle's order; text only).
  - agreed already: `RegExp` at every position; every carrier as a parameter, a result and a record field.
- Not a disagreement: an Effect function's result is answered as a run (EL-COMP-009 §7.6), so that one cell stays encoded; the table states it.
- Acceptance:
  - `rg -n 'mentions(RegExp|Date|Effect|Unknown)\(' packages/translate/src` → `noCodecReason`, the predicate definitions, and `channelCodec` at `oracle.ts:199` only
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` (it includes `no-codec-agreement.test.ts`) → exit 0, 3535 passed, 232 files; record `8ea16bb914605b32`
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical (`Oracle.lean` files unchanged); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0
  - `node scripts/drt-mutation.mjs --check-fresh` → exit 0 (600 mutants)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-55` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2)
- Tree: 5325135f155a52633a381a6a50f0cf6989191c2a (before this entry); base `8939bbef5`
- Baseline-only: yes
- Probes: 12 mutations, 12 killed, all by `no-codec-agreement.test.ts`. Each of the four checks removed → that carrier's two tests; each adjacent pair swapped (3) → "two carriers in one value"; record guard off → the record-field tests; record names the first field with any reason → "two carriers"; `unknown` field wording dropped → "unknown: a record field"; oracle guard off, thrown guard off → the parameter/result/thrown tests.
- Regenerated artifacts: unchanged
- Flakes: one targeted run of 35 files had 3 failing files, all green when re-run alone (24 passed). 1-minute load 322 after the failing run (not sampled during it), 27 after the rerun. `effect-oracle.test.ts` and `oracle.test.ts`: `lake build` failed because clang died with exit 135 (swap was full when checked afterwards). `tests/t-p5-08-adapter-boundary.test.ts`: 30 s timeout. The first two were green again in the package suite.
- Evidence: this branch
- Deviations:
  1. A record field that holds `unknown` keeps its shorter wording (`UNKNOWN_FIELD`): the corpus files and the unchanged `oracle.test.ts` carry it. The verdict and the choice of reason come from `noCodecReason`.
  2. The translate suite was run, though the wave prompt says no whole suite for the implementer: call sites moved to a new owner, so §9.2 rule 1 with §7 exception (c) asks for it. The protocol wins.
- Open: the `TSL-E509` row of `spec/components/008-tsl-diagnostics.md` does not name the carriers (it did not name `RegExp` either); it is outside `touches`. From source, the front end already refuses a thrown `unknown` (`unknown-uses.ts`), so that cell is reachable only from hand-built TSIR.
- Next: T-ORCL-02 can call `noCodecReason`.

### 2026-12-24T18:30Z · wf145-rev-T-TRK-55 · review → done
- Verdict: approved, merged under §9.2.
- Diff: inside `touches` (`--touches-diff T-TRK-55` → exit 0), no tracker edit, matches the Deliverables; `channelCodec` unchanged.
- Acceptance, re-run by me: `rg` of the four predicates → `noCodecReason`, the definitions and `channelCodec` only; `no-codec-agreement.test.ts` → exit 0; `gen-corpus-lean --check` → exit 0, 158 files byte-identical; `drt-mutation --check-fresh` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0.
- Verdict change checked: with `stmt.ts` of `main`, a thrown `Date` and a thrown Effect `Option` do not elaborate (`Application type mismatch … expected to have type TslValue`), and a thrown number does. From TypeScript source, `throw` of a `Date`, a `Date[]` (also through an alias), a `Date | undefined`, an Effect `Option` and a `RegExp` is now `TSL-E509` with the oracle's reason; a thrown `unknown` and a rethrown catch binding were already refused by the front end (`TSL-E101`), so no translated program loses a rethrow.
- Mutations: 10, of which 7 killed at once. Survivors, each "ask `noCodecReason` after the form": in `thrownValue` and in `codecOf` → killed by the row I added (`the carrier is asked about before the form`, commit "reviewer row"); in `declCodec` → equivalent, because `declCodecRefusal` and `ValueCodec.form` report a record the form refuses before `declCodec`'s reason is read. The new row pins that both paths then report the form's reason.
- Pre-merge gate on the rebased tree: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3540 passed, 233 files, record `3f8afa63aa82aaf0`; the 8 files the wave names → exit 0, 312 passed; `run-check --step 74-corpus-lean`, `gen-loop-examples --check` → exit 0.
- `main` moved after that suite (T-TRK-53, T-P6-128, filings). Rebased, and re-run what they can affect: typecheck, hygiene, corpus, loop examples, `--check-fresh` → exit 0; 27 files (their new tests; the model-run, oracle, codec, `Date`, Effect, regex, `unknown` and throw suites; `tests/vitest-projects.test.ts`) → exit 0, 386 passed.
- Deviations: 1 accepted (the wording is pinned by the corpus; the verdict has one owner). 2 accepted (§9.2 rule 1).
- `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2). Baseline-only: yes. Regenerated artifacts (R4): none listed, none changed.
- Filed: T-P6-143, the `TSL-E509` row of the diagnostics spec does not name the four carriers.
