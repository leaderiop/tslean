---
id: T-P5-13
title: "R-External: an Effect row as a contracted callee (Effect.fail(e) of a record another name reaches)"
phase: P5
lane: adapters
status: done
owner: wf102-impl-T-P5-13
claimed_at: 2026-12-17T07:13Z
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/test/effect-row-handoff*.test.ts"
  - "packages/front/test/mutation-registry.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/effect-row-handoff*/**"
  - "fixtures/README.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-327
---

# T-P5-13 — R-External: an Effect row as a contracted callee

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)

## Goal

Decide, and implement, how R-External (EL-COMP-007, `TSL-E309`, `packages/front/src/ownership/external.ts`) judges a value handed to an Effect row (`pkg:effect/Effect#fail`, `#succeed`, and the other `pkg:effect/…` library calls), so the basic shape `Effect.fail(e)` of a record parameter is either admitted soundly or refused with a reason that names the row's contract.

## Why

T-P5-03b removed the TSL-E400 gate, and the ownership passes now judge Effect computations. Every `pkg:` library call is an UNCONTRACTED external there (a `libCall` carries no `TsirExternal.contract`), so a record that another name reaches, handed to `Effect.fail` / `Effect.succeed`, is refused `TSL-E309`: `packages/front/test/fixtures/effect-adapter/rows.ts#failRow` (`Effect.fail(e)`, `e: AppError` a parameter) and `#genRow` (`yield* Effect.fail(onNegative)`), a local bound to an object literal, and a call's result (T-P5-03b reviewer finding F6). An object literal is accepted (uniquely owned). An Effect row does not write its argument, but it CAPTURES it: the effect description retains the value until it runs, so a write between building and running the effect would change the failure JavaScript carries while the model's copy does not change. The rule must say which places of each row are `captures` (and that none is `modifies`), and when a captured record another name reaches is still safe (for example: the value is never written by anyone, R-UniqueParam / readonly-by-use facts).

## Read first

- `packages/front/src/ownership/external.ts` (the contracted case: `contractedHandOff`; `holdsWritable`)
- `packages/front/src/registry/effect.ts` (the Effect rows' registry entries)
- EL-COMP-007 R-External; EL-COMP-011 §2, §4 and §10 (*v0 limits of the emission*)
- the T-P5-03b handoff (reviewer finding F6)

## Deliverables

- a contract (places `captures`, no `modifies`) for each Effect row the front end lowers to a `libCall`, read by R-External, or a documented decision that the refusal stays, with the reason in its message;
- if admitted: a sound condition under which a captured record another name reaches is accepted, with a negative test where a write between building and running the effect is refused;
- `rows.ts#failRow` / `#genRow` status recorded (extracted, or refused with the contract's reason); the regenerated TSIR goldens, Lean corpus and digest if any corpus declaration's status changes.

## Instructions

1. Read F6 in the T-P5-03b handoff. Decide the rule against EL-COMP-007; if it changes the rule, it needs a CCR.
2. Keep every case that a write after the hand-off could make observable refused.

## Acceptance criteria

- [x] `npx vitest run packages/front` exits 0, with the new tests
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- An Effect value itself holds no writable slot (`holdsWritable`, T-P5-03b); its ARGUMENTS can.

## Out of scope

- The translator's v0 emission limits (EL-COMP-011 §10).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-16T22:00Z · wf97-impl-T-P5-03b · filed (todo)
- Filed from the T-P5-03b review round (finding F6): with the TSL-E400 gate gone, `Effect.fail(e)` of a record another name reaches is refused `TSL-E309` (R-External treats every `pkg:effect/…` row as an uncontracted external).

### 2026-12-17T09:40Z · wf102-impl-T-P5-13 · in-progress → review
- Claim: `6069c8e29` (CCR-EL-327 reserved); touches amended on `main` under the lock: `b35c861f2` (+`fixtures/README.md`, provenance row; append-only, co-listed by T-BLT-22), `a9d4e4570` (+`packages/front/test/mutation-registry.test.ts`, +`packages/front/test/ownership-exact.test.ts`: both pinned what the contract changes; no active holder). Not an estimate miss (no `src` file added).
- Decision (Instructions 1, against EL-COMP-007 §9; CCR-EL-327, spec 007 rev 1.26, spec 011 rev 1.9, spec/README rev 1.328): ADMIT. Every `pkg:effect/Effect#…` row the adapter lowers to a `libCall` (`EFFECT_ROWS`, plus `Effect.gen`) carries a contract `{ modifies: [], captures: [every argument place] }` (`EffectRow.contract`, `effectRowContract()` in `packages/front/src/registry/effect.ts`; the registry's `LibraryModelEntry.contract` is for `opaque` entries only, so the contract lives in the adapter's row table). `ownership/external.ts` reads it for a `libCall` and accepts an operand at a captured place of an Effect row whoever else reaches it: the capture is MODELLED (the retaining value is the row's result, and the EL-COMP-011 §10 Lean term holds the operand too), unlike an external's, which code outside the model keeps. The port forms (`Context#Service`, `Context#Service.op`) stay uncontracted.
- Why it is sound (Instructions 2, evidence from probes over extracted programs before writing the rule): (a) a write by the program after the hand-off is already refused by the write rules: `const eff = Effect.fail(e); e.code = 2` TSL-E314, `Effect.succeed(xs); xs.push(1)` TSL-E313 (local.ts counts an external's argument as escaping), the same write after a program function that returns `Effect.fail(e)` TSL-E314; a lambda may not write its parameter (TSL-E230), and the front end admits no function that writes a parameter; (b) the same retention was already admitted through a closure (`Effect.sync(() => b)`, `Effect.map(ea, () => b)` of a record parameter were extracted before this change), and through data (`(e) => ({ inner: e })`); (c) a write by code whose body is not in the program needs the Effect value: since T-P5-03b `holdsWritable` said an Effect value never holds a writable slot, so `run(Effect.fail(e))` / `run(Effect.sync(() => b))` with `run` a function-value parameter were accepted although `run` can run the effect and write what it fails or succeeds with. Closed here: an `Effect<A, E, R>` holds a writable slot exactly when `A` or `E` can (`R` is provided by the runner, not carried); both are now TSL-E309.
- Status changes: `packages/front/test/fixtures/effect-adapter/rows.ts#failRow` and `#genRow` TSL-E309 → extracted (F6); `packages/front/test/fixtures/ownership-exact/effect/input.ts#effectRecordSucceed` TSL-E309 → extracted (`ownership-exact.test.ts` updated); new fixture `effect-row-handoff/input.ts`: 9 `kept*` extracted, `refusedWriteAfterFail`/`refusedWriteAfterCall` TSL-E314, `refusedPushAfterSucceed` TSL-E313, `refusedHandFailure`/`refusedHandSuccess` TSL-E309 (the latter shape was extracted before: the tightening of (c)). No corpus declaration changes status: TSIR goldens, Lean corpus, census and generality census byte-identical (below), so the digest's inputs are unchanged and it is not regenerated (§8 R3: claims part unchanged by construction); the 15 Effect fixtures' refusal set in `adapter-effect.test.ts` is unchanged.
- Acceptance:
  - `npx vitest run packages/front` → exit 0, 166 files, 8827 passed (pre-review gate, whole front suite; first run 2 failures, both expectations the contract changes: `mutation-registry.test.ts` row shape, `ownership-exact.test.ts#effectRecordSucceed`, fixed after the touches amendment)
  - `npx vitest run packages/front/test/effect-row-handoff.test.ts` → exit 0, 20 passed
  - `pnpm check` exits 0: deferred to §9 step 5 (§7 amended 2026-12-01; no §7 exception (a)/(b): no `scripts/**`, `package.json`, lockfile, Lean toolchain, schema or `vitest.config.*` change)
- Pre-review gate check-steps (one module each, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): `71-census-freshness` ok · `71-tsir-determinism` ok · `72-tsir-goldens` ok (and `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 52 goldens byte-identical) · `73-assumptions` ok · `74-corpus-lean` ok · `88-census-generality-fresh` ok.
- Other tests: `npx vitest run packages/translate/test/record-fn-field-error-type.test.ts packages/translate/test/flow-conversions.test.ts tests/vitest-projects.test.ts tests/check-fixture-types.test.ts` → 4 files, 47 passed (rule (d): the new test spawns nothing, not in `SPAWNING_TESTS`).
- Cheap gates: `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → ok · `node scripts/check-plan.mjs` → exit 0 · `node scripts/check-plan.mjs --touches-diff T-P5-13` → 12 paths, all inside touches on `main` · `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (coverage OK) · tracker diff vs `main` empty.
- Implementer mutations (hand-applied, `npx vitest run packages/front/test/effect-row-handoff.test.ts`; D-21: no Stryker run):
  - M1 drop the modelled-capture skip in `external.ts` → killed (`keptFailParam`, `keptSucceedParam`, `keptFailLocal`, … is extracted)
  - M2 no row contract for a `libCall` → killed (same tests)
  - M3 an Effect value never writable (T-P5-03b rule) → killed (`refusedHandFailure`, `refusedHandSuccess`, hand-built channel test)
  - M4 success channel only → killed (`refusedHandFailure`, channel test) · M5 error channel only → killed (`refusedHandSuccess`, channel test) · M6 requirement channel counted → killed (channel test: `Effect<number, never, Rec>` accepted)
  - M8 no `Effect.gen` contract → killed (contract interface test) · M10 only place 0 captured → killed (row contract test) · M11 unanchored model regex → killed (`x:pkg:effect/Effect#fail`, `#fail.x` undefined) · M12 a row modifies its operand → killed (row contract test and every `kept*` with a record operand)
  - M7 `clause === "captures" && row !== undefined` → `row !== undefined` (skip a `modifies` clause of a row too): SURVIVES, equivalent on every reachable input: no row modifies a place (the row-contract test pins `modifies: []` for all ten rows and `gen`; M12 shows that test kills a modifying row).
  - M9 drop the `Object.hasOwn` guard in `effectRowContract` (`EFFECT_ROWS[name]?.contract`): SURVIVES, equivalent: an inherited key (`toString`, `constructor`, `__proto__`) names a function or `Object.prototype`, which has no `contract` property, so the answer is `undefined` either way (both are asserted).
- Hubs: none held (`external.ts`, `registry/effect.ts` are no §8.1 hub).
- Lean: no Lean, proof or generated Lean change; `check-lean-axioms` not applicable.
- Open: none. No follow-up filed: the residual found in (c) is closed in this change rather than filed.

### 2026-12-17T11:30Z · wf102-rev-T-P5-13 · review → review (approved (train))
- Verdict: **approved (train)**. Reviewer is a different agent from the implementer (wf102-impl-T-P5-13); nothing below is taken from the implementer's log.
- §9 step 1: diff read against Deliverables / Out of scope / Pitfalls. Every row the adapter lowers to a `libCall` (`EFFECT_ROWS` + `Effect.gen`) gets `{ modifies: [], captures: [all places] }`; R-External skips a `captures` clause of a row only (port forms and every other `pkg:` model stay uncontracted). The Pitfall ("an Effect value holds no writable slot; its ARGUMENTS can") is addressed by the `holdsWritable` change (Effect writable iff its success or error channel is); I accept that deviation: without it `run(Effect.fail(e))` would hand a record to code outside the model (Instruction 2), and it changed no corpus status (steps 71/72/74/88 below). Touches amendments `b35c861f2`, `a9d4e4570` were committed on `main` under the lock before the edits (§6.3); `--touches-diff T-P5-13` → 12 paths, all inside. Tracker diff vs `main`: empty. Translator emission untouched (Out of scope). The fresh claim (task was `todo`) is consistent with the tracker; no deviation to bounce.
- Independent soundness probes (throwaway fixture through `extractProgram`, deleted after): `Effect.gen` writing a field of `yield* Effect.succeed(b)` (param and local) → TSL-E314; `Effect.succeed(b); b.v = 2` on a parameter → TSL-E314; alias `const c = b; c.v = 2` after the capture → TSL-E314; a program function that writes its parameter called after the capture → callee TSL-E314, caller TSL-E217; a nested `sync` lambda writing a `flatMap` callback parameter → TSL-E302; writing `r.failure.v` of `Effect.result(Effect.fail(b))` in a gen block → TSL-E314; `Effect.all([Effect.succeed(b), Effect.succeed(b)])` with no write → extracted (same as returning `[b, b]`). No write after the hand-off reaches an extracted declaration.
- §9 step 2 acceptance (pre-rebase, base `a9d4e4570`): `npx vitest run packages/front` → exit 0, 166 files, 8827 passed.
- §9 step 3 reviewer mutations (hand-applied, D-21: no Stryker run), 4 run, 4 killed, 0 survivors:
  - R1 `holdsWritable`: Effect channels `.some` → `.every` → killed (`refusedHandFailure`, `refusedHandSuccess`, hand-built channel test)
  - R2 skip a `captures` clause of ANY contracted callee (drop `&& row !== undefined`) → killed (`external-and-callback-mutation.test.ts` contractKeepParam ×2)
  - R3 row contract places shifted by one (`place + 1`) → killed (row-contract test). Note: the behavioural fixture cannot see this one (a place outside both lists is accepted anyway); the interface test pins it.
  - R5 (test mutant) delete the `e.code = 2` write of `refusedWriteAfterFail` → killed (`refusedWriteAfterFail is refused TSL-E314`)
- §9 step 4 cheap gates (pre-rebase): `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs` ok · `node scripts/check-plan.mjs` exit 0 · spec registries/links/ccr exit 0 · check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh each ok.
- §9 step 5: rebased onto `main` `0b02d7c86` (T-P0-80, T-P6-69 train). One conflict, `spec/README.md` Change History (append-only): both entries kept, T-P6-69's CCR-EL-326 at 1.328, this task's CCR-EL-327 renumbered to **1.329**, Revision 1.329 (the implementer entry above saying "spec/README rev 1.328" now reads 1.329).
- R4 (regenerated artifacts listed): `gen-tsir-goldens.mjs` → 52 goldens, no diff; `gen-corpus-lean.mjs` → 153 files, no diff; `pnpm ts-lean verify --gate --digest .tmp/rev-digest.json` → verdict pass, digest byte-identical to `packages/cli/test/golden/corpus.report.digest.json` (claims part unchanged; no regeneration commit).
- Pre-merge gate on the rebased tree: `npx vitest run packages/front` → exit 0, 167 files, 8832 passed · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 71-census-freshness ok, 71-tsir-determinism ok, 72-tsir-goldens ok, 73-assumptions ok, 74-corpus-lean ok, 88-census-generality-fresh ok · `pnpm typecheck:packages` exit 0 · front hygiene ok · `node scripts/check-plan.mjs` exit 0 · `--touches-diff T-P5-13` 12 paths all inside · `check-registries && check-links && check-ccr` exit 0 (319 registered, 319 cited) · tracker diff empty.
- Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal): full `pnpm check` left to the merge train (§9.1); the "`pnpm check` exits 0" acceptance line stays unticked until the train's full gate. baseline-only: n/a (no full run by the reviewer).
- Hubs: none held.
- train: ready

### 2026-12-17T12:45Z · wf102-train-2 · review → done
- Train: wf102-train-2 (PROTOCOL §9.1), carried T-P5-04c, T-P5-04a, T-P5-04e, T-P5-13 in that order; every branch ended with `train: ready`. Stacked on `main` `69ef76c87` for the gate (gated top `48aa66525`), then rebased onto `main` `f1f29e94f` before the merge: 4 plan-only commits (T-P2-158 claim and touches amends: its task file and `.plan/TRACKER.md`), none in this train's paths, so only `node scripts/check-plan.mjs` was re-run (exit 0) per the §9 step 3 rule.
- Train work on this branch: the stack pick of `9c0e83cff` stopped on `spec/README.md` (append-only Change History cell): both entries kept, T-P6-58's CCR-EL-324 stays 1.329 and this task's CCR-EL-327 entry is renumbered to **1.330** with Revision 1.330 (the earlier handoff lines saying 1.328/1.329 now read 1.330); `check-registries`, `check-links`, `check-ccr` exit 0 (320 registered, 320 cited). R4 on the stack top (TSIR goldens → Lean corpus → digest): `gen-tsir-goldens.mjs` and `gen-corpus-lean.mjs` no diff; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 931/931 PROVEN, TSL-C3 78.75 %; committed as `T-P5-13: train wf102-train-2 regenerates packages/cli/test/golden/corpus.report.digest.json after rebase`. Claims part vs `main`: `verdict`, `steps`, `register` identical; `theorems` +105 added, all PROVEN (T-P5-04c 30: LedgerAccounting 23, TransferSafety 7; T-P5-04a 30: ClassServicePort 3, ServicePort 15, PaymentPort 10, SignatureHistory 2; T-P5-04e 45: TaggedDataUnion 13, MatcherUnion 32), 0 removed or changed; `summary` theorems/proven 826 → 931, declarationsWithProvenTheorems 207 → 248, theoremsAboutNoDeclaration 159 → 176, each justified by the three proof-port handoffs. `.reports/tsl/verify/report.json` (in none of the carried tasks' touches) was restored, not committed.
- full gate: train wf102-train-2, `pnpm check` on the stack top `48aa66525` → exit 1 at check-step 68-test-time-budget, baseline-only: yes (no failure is the train's). (1) Step 68: `packages/front/test/lower-panic.test.ts > … > unknown-inspection: typeAt` over its 20020 ms allowance, still over when re-run alone (27423 ms, load1 16.66); it reproduces on `main` `69ef76c87` alone (27316 ms and 30470 ms, load1 13.8-16.9) as on the stack top (24825 ms and 32024 ms, load1 14.1): not the train's (§9.1 step 5, §11 rule 10). Every other test over budget in step 68 was within budget alone (load). (2) Because the gate aborts at step 68, the rest was run on the same top: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 70-front-hygiene … 90-report-claims (all 21 modules) → exit 0, each ok; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --vitest-only` → 17127 tests, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and 1 unexpected, `packages/cli/test/drt-gate.test.ts > … > leakyExit (shared worker, 3 cases)` ("expected 0 to be greater than 0" on the fault count), which passes re-run alone (`-t leakyExit`: 2 passed, load1 21.18): a load flake (§11 rule 10), outside the train's diff (no `packages/cli/src` or `packages/drt` change). Steps 10-67 and the static/Lean checks before 68 all ok in the full run (load1 19.4 at start, 51-69 during the front suite).
- Acceptance: `pnpm check` exits 0 → ticked from the train's full gate as baseline-only (above).
- Status: done.
