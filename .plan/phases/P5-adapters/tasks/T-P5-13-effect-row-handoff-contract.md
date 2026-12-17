---
id: T-P5-13
title: "R-External: an Effect row as a contracted callee (Effect.fail(e) of a record another name reaches)"
phase: P5
lane: adapters
status: review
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
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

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
