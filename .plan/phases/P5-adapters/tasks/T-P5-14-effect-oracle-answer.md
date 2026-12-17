---
id: T-P5-14
title: "The Lean oracle answers an Effect function: the services record as an oracle input, the Exit on its three channels, and the port calls"
phase: P5
lane: translate
status: done
owner: wf105-impl-T-P5-14
claimed_at: "2026-12-17T13:41Z"
size: L
priority: normal
depends_on: [T-P5-03b, T-P5-03c]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/effect-oracle*.test.ts"
  - "packages/translate/test/fixtures/effect-oracle*/**"
  - "packages/translate/test/oracle.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/effect-oracle*.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Lib/Effect.lean"
  - "lean/TsLean/Lib/EffectOracle.lean"
  - "lean/TsLean.lean"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-332
---

# T-P5-14 — The Lean oracle answers an Effect function

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md), [T-P5-03c](T-P5-03c-effect-drt.md)
> **Unblocks:** [T-P5-11](T-P5-11-effect-drt-gate-wiring.md)

## Goal

The generated Lean oracle (`tsl-oracle`) answers a request for a translated Effect function (a declaration whose result is `TsLean.Lib.Effect.EffM R E A`): it takes the function's arguments **and** a services record `R` built from DRT stub replies, runs the computation, and answers its Exit on the three channels of EL-COMP-011 §2 (success at `A`, typed failure at `E`, defect), together with the port calls the run made, in a form `packages/drt` can compare with `TsRunner.runEffect`'s `EffectOutcome` (T-P5-03c).

## Why

T-P5-11 (wire Effect functions into the DRT gate) cannot start: its Instruction 1 requires T-P5-03b's oracle encoding of an Effect function, and T-P5-03b has none. `packages/translate/src/oracle.ts#codecOf` refuses every position whose type mentions Effect (`EFFECT_NO_CODEC`, `packages/translate/src/types.ts`: "an Effect value … has no tsl-value/0 codec: it is modelled as `TsLean.Lib.Effect.EffM`, not as a value"), EL-COMP-011 §10 states "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one", and the T-P5-03b DRT re-pin lists the 8 emitted Effect computations as `notRun` "no oracle: an Effect value has no tsl-value/0 codec". Found by wf103-impl-T-P5-11 (2026-12-17), filed per PROTOCOL §6 step 5 / §10.

## Read first

- `packages/drt/src/effect.ts` (`EffectCall`, `EffectServices`, `PortStub`, `StubReply`, `EffectOutcome`, `portCalls` and its paths `$port<i>.arg<j>`)
- `packages/translate/src/oracle.ts` (`codecOf`, the request/answer rendering), `packages/translate/src/effect.ts` (the `EffM` emission, the services record as the TSIR services-record fields, §10)
- `lean/TsLean/Lib/Effect.lean` (`EffM R E A := R → JsResult (EffFault E) A`, `EffFault.fail/die`), `lean/TsLean/Oracle.lean`
- EL-COMP-009 §7 (requests, outcomes, codecs, what the model cannot represent), EL-COMP-011 §2, §5, §10

## Deliverables

- an oracle request form for an Effect function: its arguments plus, per port key of `R`, one reply per operation decoded at the operation's declared result type (succeed at its `A`, fail at its `E`, die as a defect), from which the oracle builds the `R` record;
- an oracle answer form for the run: `success` (encoded at `A`), `failure` (encoded at `E`; a tagged error is the record of its fields plus `_tag`, as T-P5-03c reads it on Node), `defect`, plus the port-call log (key, op, argument values) when the design keeps it;
- the decision, recorded in EL-COMP-009 §7 and EL-COMP-011 §10 with a CCR, on the two semantic gaps between the Node stubs and a pure `R`: (1) Node stubs answer a scripted reply **sequence** (the last repeats) while a Lean `R` field is a pure function, so either the DRT samples one reply per operation (or a reply keyed by argument) or `R` threads a call counter; (2) Node records `portCalls`, a pure `R` does not, so either the oracle instruments `R` with a call log (a writer over the run) or the comparison of port calls is declared out of the oracle's reach and bounded another way;
- `codecOf`'s `EFFECT_NO_CODEC` refusal narrowed to the positions that still have no codec (an Effect value inside a record field or an argument), not the result of an Effect function;
- tests in task-prefixed files (`packages/translate/test/effect-oracle*.test.ts`) running Node `runEffect` against the oracle answer on the corpus service-port fixtures, for each of the three channels.

## Instructions

1. Design the request/answer forms and the two decisions above first; write them into EL-COMP-009 §7 and EL-COMP-011 §10 (CCR reserved in the claim commit).
2. Keep the T-P5-03c Node contract unchanged unless the decision requires it; if `packages/drt/src/effect.ts` must change (for example, one reply per operation), amend touches per PROTOCOL §6.3 and say why.
3. Regenerate the Lean corpus (`node --experimental-strip-types scripts/gen-corpus-lean.mjs`) and the digest if its inputs change (R3).

## Acceptance criteria

- [x] the oracle answers every emitted corpus Effect computation (no `notRun` "no oracle: an Effect value has no tsl-value/0 codec" left for them) — `packages/translate/test/effect-oracle*.test.ts` → exit 0
- [x] Node `runEffect` and the oracle agree on success, failure and defect for the corpus service-port fixtures under the same stubs, and a swap of the failure and defect channels in the oracle answer is caught by a test
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 after regeneration; check-steps 74, 75, 80-lake-oracle pass
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A port the stub record does not bind is the runtime's own defect on Node (`Service not found`); the oracle's `R` must bind every key of `R` with the same replies, or the comparison is meaningless.
- `never` channels are `_root_.Empty`: no reply can be decoded at them; a stub op whose `E` is `never` has no `fail` reply.

## Out of scope

- Wiring the run into `packages/drt/src/run.ts` and the gate (T-P5-11). Asynchronous effects (a runner verdict, T-P5-03c).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T08:46Z · wf103-impl-T-P5-11 · (new) → todo
- Did: filed from T-P5-11 (PROTOCOL §6 step 5, §10): T-P5-11's Instruction 1 stops when T-P5-03b has no oracle encoding for the services argument; it has none (`EFFECT_NO_CODEC` in `packages/translate/src/oracle.ts#codecOf`, EL-COMP-011 §10). T-P5-11 now depends on this task and is `blocked`. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: the two semantic decisions in Deliverables (reply sequences, port-call log).
- Next: eligible now (T-P5-03b and T-P5-03c are `done`).

### 2026-12-17T15:40Z · wf105-impl-T-P5-14 · in-progress → review
- Claim: `622f290b3` (CCR-EL-332 reserved). Plan amend `130b05a7f` (§6.3): touches −`spec/components/011-effect-adapter.md` (held by the claimed T-P6-72, amended in `20870165b`; §6.3(c): finish without it), +`packages/cli/src/pipeline/drt-corpus.ts`, +`packages/cli/test/effect-oracle*.test.ts`; filed **T-P5-16** (EL-COMP-011 §10 sentence, depends on T-P5-14 and T-P6-72). Filed **T-P5-18** (`670a3117b`): an Effect `Option`/`Result` on an Effect channel. Both added to T-P5-EXIT `depends_on`.
- Did:
  - `lean/TsLean/Oracle.lean` (imports `TsLean.Lib.Effect`): `Outcome.success/failure/defect/unscripted` and their JSON keys; `Reply` (`succeed`/`fail`/`die`, `toEff`), `decReply` (the Node `StubReply` shape), `OpScript` + `decOpScript` (rows keyed by the argument list's model image, `canon` = decode at the parameter types then encode; two rows with one image and different replies → `fail input:portReplyAmbiguous`), `decServices`/`decPort` (every port and operation required, none undeclared), `callOp` (row, else default, else the sentinel defect `variant "tsl:unscripted-port-call" {key, op, args}`), `observeEffect` (the call's `JsResult ε`, then the run on `R`: success at `A`, failure at `E`, defect, unscripted; `fail`/`none` as `observe`).
  - `packages/translate/src/oracle.ts`: an entry whose result (a constant's type) is `Effect<A, E, R>` (through aliases) answers its run: request = arguments + the services script; `OracleEntry.effect` (`success`, `failure`, `ports` with each operation's params/channels) for T-P5-11's reply sampling; the pure `R` is an anonymous structure instance ascribed the services record's Lean name; `never` channels use `encEmpty`/`decNever`. Refused, with the place named: `R` not a services record, an optional/non-record port, an operation that is optional, not a function, rest, not returning an `Effect`, or with a requirement; a channel or operation parameter with no form; an Effect `Option`/`Result` on a channel (`EFFECT_DATA_NO_CODEC`); a backward-mode Effect function. `EFFECT_NO_CODEC` stays for an Effect value as an argument or record field (`types.ts` unchanged: T-P2-158, blocked, holds it).
  - `packages/cli/src/pipeline/drt-corpus.ts`: an answered Effect entry is `refused: EFFECT_NOT_WIRED` for the DRT gate until T-P5-11 wires `runEffect` (otherwise the gate would call it as a plain function and send an arity-short request).
  - Corpus regenerated (`gen-corpus-lean.mjs`): 18 of the 20 corpus Effect computations are answered; `optionRow`, `resultRow` refused `the success channel: EFFECT_DATA_NO_CODEC` (→ T-P5-18).
  - Spec: EL-COMP-009 rev 1.21 §7.6 (new), §7.1, §7.2 rows; `spec/README.md` rev 1.331; CCR-EL-332.
- **Decisions (soundness first; scrutinise):** (1) *reply sequences vs pure R*: a pure `R` answers one reply per argument list's model image; a Node reply sequence of length > 1 has no pure-`R` counterpart, so a comparison runs Node with one-reply sequences (or argument rows) and the oracle with the same replies; a call-counter `R` was rejected (it changes every port operation's type and the meaning the proofs are about). (2) *port-call log*: the oracle keeps none; in the pure model the calls are not part of the meaning except through their replies, and the compiled pure calls may be shared/reordered, so a log would compare compiler choices (spurious divergences). Arguments are observed through argument-keyed rows with no default (a model call with an argument list Node did not use → `unscripted`, a divergence); order/multiplicity stay out of reach, as out of the model's. Written in EL-COMP-009 §7.6.
- Acceptance:
  - `npx vitest run packages/translate/test/effect-oracle.test.ts` → exit 0, 10 passed (native probe of service-port, class-service-port, payment-port, workflow-effect-rows + an Effect-constant module; Node `runEffect` vs oracle under the same stubs: success (activate, lookupName, checkout ×2, 8 rows, allRow), failure (activate ×2, lookupName, checkout, 7 row cases, catchTag), defect (activate ×2, checkout); the failure/defect swap is a disagreement on all ≥ 10 channelled cases; unscripted rows; `-0` model-image key; ambiguity; script validation; throw before the Effect)
  - `npx vitest run packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → exit 0
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → `156 corpus files byte-identical`
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` / `75-lake-corpus` / `80-lake-oracle` / `76-lake-proofs` / `50-lake-tslean` / `51-lake-tslean-tests` / `80-drt-pr` → each `all steps passed` (DRT: 120 functions, 23204 cases, divergences 0, flaky 0, harness 0; the answered Effect entries listed `not run: no oracle: the DRT gate does not run an Effect function yet (T-P5-11)…`)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (321 registered, 321 cited)
  - `pnpm check` exits 0 → deferred to §9 step 5 (§7 exception (b) does not apply: the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only, run via `tests/vitest-projects.test.ts`)
- Pre-review gate: `npx vitest run packages/translate` → 195 files, 3278 passed; `npx vitest run packages/cli` → 38 files, 893 passed (incl. verify.test.ts: the digest is unchanged, so R3 needs no digest touch); check-steps as above.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P5-14` → all 18 paths inside touches; `node scripts/check-lean-axioms.mjs TsLean` → clean.
- Implementer mutations (each hand-applied, `npx vitest run packages/translate/test/effect-oracle.test.ts` unless noted):
  - L1 `observeEffect` failure→defect → killed (typed failure; swap test) · L2 defect→failure → killed (defect) · L3 sentinel not recognised → killed (scripted rows) · L4 rows ignored → killed (rows, model image) · L5 default ignored → killed (6 tests) · L6 ambiguity check removed → killed · L7 ambiguity on equal replies → killed · L8 row key not canonicalised → killed (model image) · L9b `decPort` undeclared ops → killed · L10b `decServices` undeclared ports admitted → killed (script checks) · L11 `Reply.toEff` fail→die → killed · L12 `decReply` fail branch dropped → killed · L14 thrown call → defect → killed (throw before the Effect)
  - T1 never channel not special-cased → killed (9) · T2 Effect data not refused → killed · T3 optional port → killed · T4 non-record port → killed · T5 optional op → killed · T6 rest op → killed · T7 non-Effect op → killed · T8 op requirement → killed · T9 non-record `R` → killed · T10 function Effect branch removed → killed (10) · T11 constant Effect branch removed → killed · T12 backward refusal removed → killed · T13 foreign codec owners of port types dropped → killed (import test) · T14 canon re-encode dropped → killed · T15 alias not followed → killed · T18/T19 refusal place prefix dropped → killed · T16/T17 `drt-corpus` withhold inverted / always → killed (`packages/cli/test/effect-oracle-drt.test.ts`)
  - Survivors of a first round (L9/L10/L13: an `exactFields` required-check redundant with `reqField`) were equivalent; the redundant helper was removed (`decServices`/`decPort`/`decReply` use `recFields` + `reqField`), and its replacements L9b/L10b are killed.
- Hubs: none held.
- Deviations: (1) EL-COMP-011 §10 not edited (held by T-P6-72) → T-P5-16. (2) `optionRow`/`resultRow` are refused with a narrower reason, not answered (no faithful Node capture of an Effect `Option`/`Result`) → T-P5-18; the acceptance's letter (no `EFFECT_NO_CODEC` notRun left) holds. (3) Touches amended (+drt-corpus.ts, +cli test) so the DRT gate stays green until T-P5-11. Load during runs: 13–28 (1-min).
- Open / Next: T-P5-11 reads `OracleEntry.effect`, builds the services script from its sampled one-reply stubs (§7.6), removes `EFFECT_NOT_WIRED` in `drt-corpus.ts`, and may compare argument rows from Node's `portCalls`.


### 2026-12-17T16:30Z · wf105-rev-T-P5-14 · review → in-progress (changes requested)
- Reviewed `81fd8ea41` (merge-base `130b05a7f`; not rebased: the verdict is not approve). §9 step 1: diff inside touches on `main` (`--touches-diff T-P5-14` → 18 paths, all inside); tracker diff empty; deviations 1–6 checked and accepted (T-P5-16 under §6.3(c); `optionRow`/`resultRow` refused with `EFFECT_DATA_NO_CODEC` → T-P5-18, the acceptance's letter holds; `SPAWNING_TESTS` membership-only).
- Acceptance re-run (reviewer, load 17–22): `npx vitest run packages/translate/test/effect-oracle.test.ts packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → 3 files, 18 passed; `gen-corpus-lean.mjs --check` → 156 byte-identical; `run-check --step 74-corpus-lean` / `75-lake-corpus` / `80-lake-oracle` → each all steps passed; spec checks → exit 0 (321 registered, 321 cited).
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0 (747 valid); `check-lean-axioms TsLean` → clean.
- Reviewer mutations (independent; each hand-applied to `lean/TsLean/Oracle.lean`, `npx vitest run packages/translate/test/effect-oracle.test.ts`):
  - R0 `observeEffect` unscripted tag not recognised (`.defect d`) → killed (scripted rows)
  - R1 `callOp` consults the default before the rows → **SURVIVED** (no test scripts rows and a default together)
  - R2 `observeEffect` run stage: `.error (.model _)` and `none` → `.success undef` → **SURVIVED**; reachable: a throwaway probe shows `syncRow(9007199254740991)` answers `{"fail":"unsafeNumber"}` on the branch and `{"success":{"undef":true}}` under R2 (the overflow is inside `Effect.sync`, i.e. in the run, not in the call)
- Findings (fix all, then back to review):
  - [ ] F1 (survivor R2, soundness-bearing: "never coerced into a value", EL-COMP-009 §7.6 Answer) — add a test that a model failure raised INSIDE the run is answered `{"fail": …}`, not a channel: e.g. `oracle.ask({fn: "v:apps/workflow-effect-rows.ts#syncRow", args: [{int: "9007199254740991"}, {rec: []}]})` → `{fail: "unsafeNumber"}` (and, if you can reach it, a `none` at the run stage → `{none: …}`). Show R2 killed.
  - [ ] F2 (survivor R1) — add a test with BOTH rows and a default for one operation: a call matching a row answers the row's reply, a call matching no row answers the default (e.g. `checkout` with a `charge` row at `["p1", 5]` replying `authCode "ROW"` and default `"DEF"`: amount 5 → receipt `R-ROW`, amount 6 → `R-DEF`). Show R1 killed.
  - [ ] F3 (spec contradiction on the decision that bounds the port-call arguments) — EL-COMP-009 §7.2's new row says `{"unscripted": c}` is "Compared? no — the script did not cover the run", while §7.6 Decision 2 says that with rows built from Node's calls and no default an `{"unscripted"}` answer is "a divergence of the arguments". If T-P5-11 follows the table, the only argument check Decision 2 keeps becomes a silent skip (a missed DRT divergence). Make the two agree and state exactly when `unscripted` counts as a divergence (rows built from Node's `portCalls`, no default) and when it is a script gap; keep it under CCR-EL-332 (amend the Change History entries' text, no new CCR).
- Also: `main` moved (`130b05a7f` → `670a3117b`+); rebase before returning to review.
- Verdict: changes requested. baseline-only: n/a (no full gate run; not approving).

### 2026-12-17T16:05Z · wf105-impl-T-P5-14 · in-progress → review (findings F1–F3 fixed)
- Rebased onto `main` `670a3117b` (clean, no conflict).
- F1 (R2): new test "a model failure or a `none` raised INSIDE the run …" in `packages/translate/test/effect-oracle.test.ts`: `syncRow(9007199254740990)` → `{success: {int: "9007199254740991"}}`, `syncRow(9007199254740991)` → `{fail: "unsafeNumber"}` (the overflow is in `Effect.sync`'s thunk, the run stage); a run-stage `none` is reachable and now tested: the probe module gains `syncExternal(n) = Effect.sync(() => viaExternal(n))`, `viaExternal` calling an unmodelled external (`x:es/Probe#unmodelled`, compiled default `none`) → `{none: "external"}` (an external called directly inside an Effect is TSL-E500, hence the helper).
- F2 (R1): new test "an operation scripted with rows AND a default …": `checkout` with a `charge` row at `["p1", 5]` replying `authCode "ROW"` and default `"DEF"`: amount 5 → receipt `R-ROW`, amount 6 → `R-DEF`.
- F3: EL-COMP-009 §7.2's `{"unscripted"}` row and §7.6 Decision 2 now say the same: an operation is **argument-checked** when its script has no default and its rows are exactly the calls Node made to it in the same case; `unscripted` naming an argument-checked operation is a `divergence` (§8.1); naming any other operation it is a gap in the harness's script, a `harness` failure; never an agreement or a silent skip; an operation with a default never answers `unscripted`. Kept under CCR-EL-332: the EL-COMP-009 rev 1.21 and `spec/README.md` rev 1.331 Change History entries' text amended, no new CCR, no revision bump. `Outcome.unscripted`'s doc comment in `lean/TsLean/Oracle.lean` says the same (comment only).
- Mutations (hand-applied to `lean/TsLean/Oracle.lean`, `npx vitest run packages/translate/test/effect-oracle.test.ts`, file restored after each, `diff` clean):
  - R2a run-stage `.error (.model _)` → `.success TslValue.undef` → killed (model failure/none inside the run)
  - R2b run-stage `none` → `.success TslValue.undef` → killed (same test, the `syncExternal` assertion)
  - R1 `callOp` reads the default before the rows → killed (rows AND a default)
- Acceptance / pre-review gate (load 13–21):
  - `npx vitest run packages/translate/test/effect-oracle.test.ts packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → 3 files, 20 passed
  - `npx vitest run packages/translate` → 195 files, 3280 passed; `npx vitest run packages/cli` → 38 files, 893 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` `50-lake-tslean` / `51-lake-tslean-tests` / `74-corpus-lean` / `75-lake-corpus` / `80-lake-oracle` / `76-lake-proofs` → each `all steps passed`
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 156 corpus files byte-identical
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (321 registered, 321 cited)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (749 valid); `node scripts/check-plan.mjs --touches-diff T-P5-14` → 18 paths, all inside touches on main; `node scripts/check-lean-axioms.mjs TsLean` → clean.
- Deviations: none new. Hubs: none held.
- Next: reviewer §9 (T-P5-11 must classify `unscripted` per the §7.2 row: divergence for an argument-checked operation, harness otherwise).

### 2026-12-17T16:55Z · wf105-rev-T-P5-14 · review → review (approved (train))
- Reviewed `b160a85a0` (the F1–F3 fix commit) on the full diff `main...HEAD`; HEAD already on `main` `670a3117b` (no rebase needed, `main` unmoved). §9 step 1: diff inside touches on `main` (`--touches-diff T-P5-14` → 18 paths, all inside); tracker diff empty; no new deviations; hubs: none held.
- Findings of the previous review:
  - [x] F1 (R2): new test asserts `syncRow(9007199254740990)` → `{success}` and `syncRow(9007199254740991)` → `{fail: "unsafeNumber"}`, and the synthetic `syncExternal` → `{none: "external"}` at the run stage. Accepted: the helper `viaExternal` is needed (an external called directly inside an Effect is TSL-E500); the Effect library has no defect-catching combinator, so the unscripted sentinel cannot be swallowed by a handler.
  - [x] F2 (R1): new test, `charge` row at `["p1", 5]` (`ROW`) plus default (`DEF`): amount 5 → `R-ROW`, 6 → `R-DEF`.
  - [x] F3: EL-COMP-009 §7.2 `{"unscripted"}` row and §7.6 Decision 2 now agree (argument-checked operation → `divergence`; otherwise `harness`; never an agreement or a skip); Change History text amended under CCR-EL-332 in EL-COMP-009 1.21 and `spec/README.md` 1.331; `Outcome.unscripted` doc comment matches.
- Acceptance re-run (reviewer, load 13–19): `npx vitest run packages/translate/test/effect-oracle.test.ts packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → 3 files, 20 passed; `gen-corpus-lean.mjs --check` → 156 byte-identical; `run-check --step 74-corpus-lean` / `75-lake-corpus` / `80-lake-oracle` → each all steps passed; `check-registries && check-links && check-ccr` → exit 0 (321 registered, 321 cited).
- Reviewer mutations (hand-applied to `lean/TsLean/Oracle.lean`, `npx vitest run packages/translate/test/effect-oracle.test.ts`, file restored after each, tree clean):
  - R1 `callOp` reads the default before the rows → killed (rows AND a default)
  - R2a run-stage `.error (.model _)` → `.success undef` → killed (model failure/none inside the run)
  - R2b run-stage `none` → `.success undef` → killed (same test)
  - R5 run-stage `none` → `bottom "divergence"` regardless of `reachesExternal` → killed (same test, `{none: "external"}`)
  - R6 run-stage `.error (.model _)` → `.defect undef` → killed (same test)
  - survivors: none
- R4: the task lists `lean/TsLeanCorpus/**` + `lean/TsLeanCorpus.lean`: `gen-corpus-lean.mjs --check` on the tree at `main` → byte-identical, nothing to regenerate; TSIR goldens and digest not listed (cli `verify.test.ts` passes, digest unchanged).
- Pre-merge gate (§9 step 5, train): `npx vitest run packages/translate` → 195 files, 3280 passed; `npx vitest run packages/cli` → 38 files, 893 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` `74-corpus-lean` / `75-lake-corpus` / `80-lake-oracle` / `50-lake-tslean` / `51-lake-tslean-tests` / `76-lake-proofs` / `80-drt-pr` → each all steps passed.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (749 valid); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- `pnpm check` exits 0 → the merge train's full gate (§9.1); not run by the reviewer (not a solo exception: no §7 (a)/(b) diff, not an exit task, `normal` priority).
- Verdict: approved (train). baseline-only: n/a (full gate is the train's).
- train: ready

### 2026-12-17T16:45Z · wf105-train-1 · review → in-progress
- Verdict: **changes requested** (merge train wf105-train-1, §9.1 step 5). This branch leaves the train; it is no longer `train: ready`.
- Stack: detached worktree at `main` 14df59639, T-P5-08 (`tsl/T-P5-08-p508-normative` 07cc230e2) then this branch (085653343). The train resolved the append-only `spec/README.md` Change History conflict, keeping both entries in stack order with this task's entry renumbered to 1.332 and the Revision set to 1.332 (spec register checks: exit 0, 322 registered, 322 cited). That resolution is not on this branch, so the next rebase onto `main` after T-P5-08 lands will hit the same conflict. R4: `gen-tsir-goldens --check` gave 53 byte-identical goldens, and `gen-corpus-lean` regenerated 156 files with no diff.
- Full gate on the stack top (2c110bc22): `pnpm check` exited 1, load 3.88 at start. Vitest ratchet: 17153 tests, 1 unexpected failure, 3 known failures (`evaluate-decision.differential`, baseline).
- Failure: `tests/t-p5-08-adapter-boundary.test.ts > T-P5-08 INV-EL-021: the core models no library; Effect lives in its adapter > TsLean.Lib.Effect is declared in its own module, imported by no core module, and imports only the core`, which reports `expected [ 'lean/TsLean/Oracle.lean', 'lean/TsLean.lean' ] to deeply equal [ 'lean/TsLean.lean' ]` (test line 169). This branch's `lean/TsLean/Oracle.lean:5` `import TsLean.Lib.Effect` makes the core oracle import the Effect library module, and INV-EL-021 (T-P5-08, BEH-EL-025) forbids that.
- Bisect (targeted reruns of that file, no full gates): prefix T-P5-08 (6a2216dbd) gave 5/5 passed; prefix T-P5-08 + T-P5-14 (2c110bc22) gave 1 failed and 4 passed. The failure repeats on every run, so it is not a load flake. The test does not exist on `main` alone.
- [ ] Reconcile with INV-EL-021 once T-P5-08 is on `main`: either keep the oracle core free of `TsLean.Lib.Effect`, for example by moving the Effect run into an adapter-side Lean module that the core does not import, or extend T-P5-08's closed seam set (BEH-EL-025/INV-EL-021 and the test) through a §6.3 scope amendment that names this oracle seam. Then rebase onto `main` and get a fresh review (§9 step 5).

### 2026-12-17T16:20Z · wf105-impl-T-P5-14 · in-progress → review (wf105-train-1 bounce fixed)
- Did: the train finding (core `lean/TsLean/Oracle.lean` imported `TsLean.Lib.Effect`, failing T-P5-08's INV-EL-021 boundary test) is fixed the first way the train named: the core keeps no library import. Scope amendment on `main` eb43b90f8 (`plan(amend): T-P5-14 touches +lean/TsLean/Lib/EffectOracle.lean +lean/TsLean.lean`, under the lock; no active task held either path; `--check-trackers` exit 0); branch rebased onto it. Commit 2d3648312:
  - `lean/TsLean/Lib/EffectOracle.lean` (new, namespace `TsLean.Lib.EffectOracle`, imports `TsLean.Oracle` and `TsLean.Lib.Effect` only): `Reply`/`toEff`, `decReply`, `OpScript`, `argCount`, `decOpScript`, `decServices`, `decPort`, `unscriptedTag`/`unscriptedDefect`, `callOp`, `observeEffect`, moved verbatim.
  - `lean/TsLean/Oracle.lean`: drops `import TsLean.Lib.Effect`; keeps the channel outcomes (`Outcome.success/failure/defect/unscripted`, their JSON) and `decNever` (no Effect dependency). `lean/TsLean.lean` (umbrella) imports `TsLean.Lib.EffectOracle`, so `lake build TsLean` and the `TsLean` axiom audit cover it.
  - `packages/translate/src/oracle.ts`: the Effect helpers are emitted as `TsLean.Lib.EffectOracle.*` (`EO`); a module oracle imports `TsLean.Lib.EffectOracle` iff it has a rendered Effect entry. `lean/TsLeanCorpus/**` regenerated (8 Effect module oracles change: one import line, the qualified names).
  - `packages/translate/test/effect-oracle.test.ts`: the generated names; new assertions: an Effect module oracle's first imports are `TsLean.Oracle`, `TsLean.Lib.EffectOracle`; a non-Effect oracle (`apps/label-lattice.ts`) does not import it; `lean/TsLean/Oracle.lean` imports no `TsLean.Lib.*` module; `EffectOracle.lean` imports exactly `TsLean.Oracle`, `TsLean.Lib.Effect`.
  - `spec/components/009-drt-encoding.md`: §7 intro and §7.6 name the module split; the 1.21 (CCR-EL-332) Change History row says so (same CCR, same unmerged revision).
- Acceptance (re-run on 2d3648312; load 12-18):
  - T-P5-08's boundary test from `tsl/T-P5-08-p508-normative` (1cca5707f) copied into this tree, run, deleted (not committed): `npx vitest run tests/t-p5-08-adapter-boundary.test.ts` exit 0, 5/5 passed (the bounced case included).
  - `lake build TsLean tsl-oracle` exit 0 (247 jobs).
  - `npx vitest run packages/translate` exit 0, 195 files, 3280 passed (the first run before the test update: 1 failure, the stale import-list assertion at effect-oracle.test.ts:192, fixed).
  - `npx vitest run packages/cli` exit 0, 893 passed.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-14` exit 0 (20 paths, all inside touches on main).
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
  - `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean, 23 modules); `node scripts/check-lean-axioms.mjs TsLeanCorpus.Oracle` exit 0 (clean, 122 modules).
  - `node scripts/gen-corpus-lean.mjs --check` exit 0 (156 files byte-identical).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 80-lake-oracle, 84-translate-imports: each exit 0.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Tree: 7346fc234b40080c4399daa98c02c48e8bc57d79 (before this entry); base `main` eb43b90f8.
- Baseline-only: n/a (no full run, §7).
- Probes (implementer mutations, each restored after): import guard `entries.some(e => e.entry.effect !== undefined)` → `true` → killed by "answers an Effect function" (a non-Effect oracle imports `EffectOracle`); → `false` → killed by the same test (the import list); `import TsLean.Lib.Effect` put back into `lean/TsLean/Oracle.lean` → killed by the same test (core `TsLean.Lib.*` import) and by T-P5-08's boundary test (as the train saw).
- Regenerated artifacts: `lean/TsLeanCorpus/Apps/*/Oracle.lean` of the 8 Effect modules changed (imports, qualified names); TSIR goldens and corpus digest unchanged (not regenerated: no TSIR or claims change).
- Flakes: none.
- Evidence: commits eb43b90f8 (main, amend), 2d3648312 (branch).
- Deviations: 1. Touches amended (+2 paths) per §6.3, reason above; not an estimate miss (one new Lean file, the umbrella line).
- Open: T-P5-08 is not on `main` yet, so this branch cannot be rebased onto it. When it lands, the rebase will hit the append-only `spec/README.md` Change History conflict again (the train's resolution, both rows in stack order, this task's renumbered after T-P5-08's, is not on this branch); resolve it the same way. INV-EL-021's text (T-P5-08's) lists `lean/TsLean/Lib/Effect.lean` as the Lean adapter module; `TsLean.Lib.EffectOracle` is a second adapter-side Lean module under `lean/TsLean/Lib/`, which the invariant's rule (no core module imports the adapter; the umbrella builds it) already admits.
- Next: reviewer: re-run T-P5-08's boundary test on the stacked tree; re-run 80-lake-oracle and the Effect DRT test (`packages/cli/test/effect-oracle-drt.test.ts`) after the rebase onto T-P5-08.

### 2026-12-17T17:45Z · wf105-rev-T-P5-14 · review → review (approved (train))
- Reviewed `2d3648312` (the wf105-train-1 bounce fix) on the full diff `main...HEAD`; HEAD already on `main` `eb43b90f8` (no rebase needed, `main` unmoved). §9 step 1: `node scripts/check-plan.mjs --touches-diff T-P5-14` → 20 paths, all inside touches on main (amend `eb43b90f8` adds `lean/TsLean/Lib/EffectOracle.lean`, `lean/TsLean.lean`); tracker diff empty; hubs: none held.
- Bounce finding: [x] core `lean/TsLean/Oracle.lean` no longer imports `TsLean.Lib.Effect`. The moved block (`Reply` … `observeEffect`) was compared against the pre-fix `Oracle.lean`: identical apart from the section header and `decNever`, which stays in the core. `oracle.ts` emits `TsLean.Lib.EffectOracle.*` and imports the module only in oracles that have an Effect entry. No stale `TsLean.Oracle.<moved name>` reference is left in any `.lean`/`.ts`/`.mjs`/`.md` file.
- Deviations judged: (1) the touches amendment is proper §6.3 (plan commit under the lock, on main). (2) T-P5-08 is not yet on main: this is accepted, and the train must resolve the append-only `spec/README.md` conflict. (3) INV-EL-021 text is not edited. This is accepted. Its rule ("the namespace `TsLean.Lib.Effect` is declared in Effect.lean alone; no foundational module imports it except the umbrella; the adapter imports only core") holds: `namespace TsLean.Lib.EffectOracle` does not match `TsLean\.Lib\.Effect\b`, EffectOracle sits under `lean/TsLean/Lib/` (BEH-EL-025 lets an adapter own a Lean module under `TsLean.Lib`), and `Effect.lean`'s imports are unchanged.
- T-P5-08 boundary test: `tests/t-p5-08-adapter-boundary.test.ts` from `tsl/T-P5-08-p508-normative` (1cca5707f) was copied into this tree, run with the acceptance tests, then deleted (not committed): `npx vitest run tests/t-p5-08-adapter-boundary.test.ts packages/translate/test/effect-oracle.test.ts packages/cli/test/effect-oracle-drt.test.ts tests/vitest-projects.test.ts` → 4 files, 25 passed.
- Acceptance re-run (reviewer, load 12–20): `gen-corpus-lean.mjs --check` → 156 byte-identical. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`, one at a time, for `74-corpus-lean`, `75-lake-corpus`, `80-lake-oracle`, `50-lake-tslean`, `51-lake-tslean-tests`, `76-lake-proofs`, `84-translate-imports` and `80-drt-pr` → each all steps passed. `check-registries && check-links && check-ccr` → exit 0 (321 registered, 321 cited).
- Reviewer mutations (independent; each hand-applied, restored, tree clean afterwards; run with `npx vitest run packages/translate/test/effect-oracle.test.ts`):
  - M2: `oracle.ts` emits `TsLean.Oracle.observeEffect` (the old namespace) → killed (native oracle build fails)
  - M3: `lean/TsLean.lean` drops `import TsLean.Lib.EffectOracle` → killed (the native probe, built on the umbrella, has unknown `TsLean.Lib.EffectOracle.*`). The `TsLean` axiom audit also drops from 23 to 22 modules.
  - M5: `EffectOracle.lean` gains `import TsLean.Lib.Json` → killed (the exact-import assertion)
  - survivors: none
- R4: the task lists `lean/TsLeanCorpus/**` and `lean/TsLeanCorpus.lean`. `gen-corpus-lean.mjs --check` on the tree at main is byte-identical, so nothing needed regenerating. TSIR goldens and the digest are not listed; cli `verify.test.ts` passes, so the digest is unchanged.
- Pre-merge gate (§9 step 5, train): `npx vitest run packages/translate` → 195 files, 3280 passed. `npx vitest run packages/cli` → 38 files, 893 passed. The check-steps are listed above.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (749 valid); `node scripts/check-lean-axioms.mjs TsLean` → clean (23 modules); `TsLeanCorpus.Oracle` → clean (122 modules).
- Train note: rebasing onto T-P5-08 hits the append-only `spec/README.md` Change History conflict. Keep both rows in stack order and renumber this task's row after T-P5-08's, as wf105-train-1 did. Then re-run `tests/t-p5-08-adapter-boundary.test.ts` on the stack.
- `pnpm check` exits 0 → the merge train's full gate (§9.1). The reviewer did not run it: this is not a solo exception (no §7 (a)/(b) diff, not an exit task, `normal` priority).
- Verdict: approved (train). baseline-only: n/a (the full gate is the train's).
- train: ready

### 2026-12-17T17:22Z · wf105-train-2 · review → done
- Merge train wf105-train-2 (§9.1), carrying T-P6-68, T-P5-08, T-P5-14 in that order. Stacked by cherry-pick onto main c790e438f (main moved from eb43b90f8 during boarding: T-P6-71 merged by wf104-train-3). Append-only conflicts in `spec/README.md` (Change History cell, Revision) resolved by the train, both rows kept in stack order: T-P6-68 CCR-EL-329 at 1.331, T-P5-08 CCR-EL-330 renumbered to 1.332, T-P5-14 CCR-EL-332 renumbered to 1.333, Revision 1.333 (resolution folded into the picked commits, each message carrying `<id>: train wf105-train-2 resolves append-only conflict (spec/README.md)`); `check-registries`, `check-links`, `check-ccr` exit 0 (323 registered, 323 cited) after each.
- R4 on the stack top (`gen-tsir-goldens.mjs --check` 53 byte-identical → `gen-corpus-lean.mjs --check` 157 byte-identical → `pnpm ts-lean verify --gate … --digest …`: digest unchanged; `.reports/tsl/verify/report.json` byproduct restored); `tsl-census.mjs --corpus generality --check` exit 0. No regeneration commit.
- full gate: train wf105-train-2, `pnpm check` exit 0 on stack top d2f31d0d4 (load 14.15 at start, 6.74 at end): `run-check: all steps passed`; vitest 3 failed | 17171 passed (17174), the 3 being the KNOWN-FAILURE evaluate-decision.differential baseline. baseline-only: yes.
- Main moved during the gate to d8cbb541ae03fdb11d0e220d99c81ccd4265554d (plan-only: T-TRK-43 filing and claim, `.plan`/`.tasks` files only, no package or regenerated-artifact input). §9 step 3 rule: restacked cleanly onto it (code tree identical to the gated stack); re-ran `node scripts/check-plan.mjs` and `--touches-diff` per task.
- Acceptance `pnpm check` exits 0: ticked from this train's full gate. Status done.
