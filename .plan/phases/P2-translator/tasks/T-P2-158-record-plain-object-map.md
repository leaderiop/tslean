---
id: T-P2-158
title: "TSIR tells a `Record<string, V>` plain object from an ES `Map` (a marker on the `map` type): DRT decodes and encodes it as a plain object, and the translator models its own-property reads (a prototype-chain key a model failure)"
phase: P2
lane: translate
status: done
owner: wf107-impl-T-P2-158
claimed_at: 2026-12-17T11:18Z
size: L
priority: normal
depends_on: [T-P2-143, T-BLT-22]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "packages/drt/src/arbitrary.ts"
  - "lean/TsLean/Map.lean"
  - "packages/tsir/test/record-plain-map*.test.ts"
  - "packages/translate/test/record-plain-map*.test.ts"
  - "packages/drt/test/record-plain-map*.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/front/test/string-relational-comparison.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "packages/translate/test/record-map-reads.test.ts"
  - "packages/drt/test/record-map-values.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/record-plain-map*.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/verify/report.json"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - "packages/front/test/types.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - ".reports/tsl/drt/pr.json"
  - "packages/tsir/test/form-migration.test.ts"
kpis: [TSL-S2, TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-328
---

# T-P2-158 — A Record-sourced `map` is a plain object in TSIR, DRT and the model

> **Found by:** wf85-impl-T-P2-143 (2026-12-15), PROTOCOL §6 step 5.

## Goal

A TSIR `map` type records whether its source is a string-keyed plain object (`Record<string, V>`, a `{ [k: string]: V }`
index signature, T-P2-25) or an ES `Map`. With that marker: the value codec (`packages/tsir/src/value.ts`) decodes a
plain-object `map` to a plain object (own enumerable string keys in ECMA-262 own-key order, §10.1.11.1) and encodes a
plain object back, so DRT hands a `Record`-typed parameter the value its TypeScript type declares; and the plain-object
reads T-P2-143 refuses (`m[k]`, `m.k`, `m?.[k]`, `m?.k`) become modelled own-property reads whose prototype-chain case
(`toString`, `constructor`, `__proto__`, … on a key the object does not own) is a model failure, never `undefined`.

## Why

- T-P2-143 found that TSIR erases the distinction: `mapType` in `packages/front/src/types.ts` maps `Record<string, V>`
  to `{ k: "map", key, value }`, the same as `Map<string, V>`, and `TsirParam`/`DrtFunction` carry no TypeScript type,
  so neither the codec nor `packages/drt` can build a plain object for a `Record` parameter. T-P2-143 therefore refuses
  every plain-object read at the front end (`TSL-E214`, decided on the checker's index signature) and keeps the
  `Map` decode, which no admitted declaration can observe (a `Record` value is only passed through).
- T-P6-46 (`Object.entries` / `Object.fromEntries` over records) needs this distinction first: a plain object's
  `entries` order is not a `Map`'s insertion order.

## Read first

- `.plan/phases/P2-translator/tasks/T-P2-143-record-map-reads.md` (its handoff), `.plan/reports/P2-proof-port/T-P2-25.md`.
- `packages/tsir/src/schema.ts` (`TsirType` `map`), `packages/tsir/src/value.ts` (`decodeChecked`, `encodeAt` `map`),
  `packages/front/src/types.ts` (`refName === "Record"` and the index-signature path), `packages/front/src/lower/expr.ts`
  (`refusePlainObjectRead`, T-P2-143), `lean/TsLean/Map.lean`.

## Instructions

1. Add the marker to the `map` type (schema and version bump, every consumer that compares or prints map types).
2. Decode/encode a plain-object `map` as a plain object in the codec; keep the `Map` form for an ES `Map`.
3. Model the own-property read in Lean (a lookup that fails the model on a key outside the own keys that the prototype
   chain defines) and lift T-P2-143's front refusal for the modelled forms.
4. DRT rows against Node, including the keys `toString`, `constructor`, `__proto__` and array-index keys.

## Acceptance criteria

- [x] a `Record<string, V>` parameter reaches Node as a plain object and a `Map<K, V>` parameter as a `Map`; a test pins both
- [x] `m[k]`, `m.k`, `m?.[k]`, `m?.k` on a `Record` are modelled own-property reads that agree with Node, and a prototype-chain key is a model failure; a translator test pins each
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- `Object.entries` / `Object.fromEntries` (T-P6-46). Writes and reflective operations (refused by the front end).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T12:36Z · wf104-impl-T-P2-158 · in-progress → blocked
- Did: (claimed fresh on main 893ecf945; the prompt said a reviewer had asked for changes, but the task was `todo` and had no branch or worktree) schema `tsir/0.14` (`packages/tsir/src/version.ts`, `schema.ts`): `{k:"map", key, value, plain?: true}` marks a string-keyed plain object; `validatePlainMaps` refuses the key on a document older than tsir/0.14 and on a key that is not `str` or a string literal. Value codec (`value.ts`): a plain map encodes `Object.keys` in [[OwnPropertyKeys]] order, checks that order, and decodes by `Object.fromEntries` (an own `__proto__` stays an own data property); an ES `Map` keeps the Map form. Front end: `types/structural.ts` (the `Record` reference and the string index signature) and `types/naming.ts` (alias syntax `Record<K, V>`) mark the map; `Map`/`ReadonlyMap` stay unmarked. `lower/expr.ts` (hub, local helpers only): a plain-object read is no longer refused; a key that is not a string (`m[0]`) is refused TSL-E214 at the key; an ES-Map non-builtin read is still refused TSL-E214; with `noUncheckedIndexedAccess` off a property read `m.k` follows the T-P6-27 rule (option-typed where its use takes `undefined`, TSL-E246 where it needs the value). Translator `expr.ts` (hub): `emitPlainObjectRead` emits `TsLean.JsMap.ownGetM` for `m[k]`, `m.k`, `m?.[k]`, `m?.k`; an option-typed read keeps the option, a value `V | undefined` joins once (`Option.join`), a read typed as the value narrows by `.getDM`; a value `V | null` and a read type narrower than the value are refused TSL-E500; the key of a chained read runs only when the receiver is present. Lean `TsLean/Map.lean`: `ownGetM` (an own key → `some v`; an absent `Object.prototype` key → `failModel .unsupported`; else `none`) with `ownGetM_own`, `ownGetM_absent`, `ownGetM_prototype`. DRT `arbitrary.ts`: a plain map is built by `Object.fromEntries` with keys mixed from `PLAIN_OBJECT_KEYS` (prototype-chain and array-index names), its smallest value `{}`, and correlation reaches its own-key values. Spec: EL-COMP-005 rev 1.32, EL-COMP-008 rev 1.88 (TSL-E214, TSL-E500 triggers), spec/README rev 1.330 (CCR-EL-328). New tests: `packages/tsir/test/record-plain-map-codec.test.ts` (10), `packages/drt/test/record-plain-map-values.test.ts` (6), `packages/translate/test/record-plain-map-reads.test.ts` (6, Lean `#guard` probes against Node; in SPAWNING_TESTS), `packages/front/test/record-plain-map-lowering.test.ts` (4). Updated tests pin the marker or strip it for older spellings (`version.test.ts`, `rest-migration.test.ts`, `types.test.ts`, `record-unknown-widening-model.test.ts`, `callable-object-types.test.ts`, `flag-dependent-types.test.ts`, `unknown-passthrough-params.test.ts`, `record-map-reads.test.ts`, `record-map-values.test.ts`, `string-relational-comparison.test.ts`).
- Acceptance: `pnpm typecheck:packages` exit 0. `npx vitest run packages/tsir` exit 1: 2077 passed, 1 failed (`form-migration.test.ts` (b): see Blocker). `npx vitest run packages/drt` exit 0, 443 passed. `npx vitest run packages/translate` exit 0, 3272 passed. `npx vitest run packages/front` (after the test updates) exit 0 for the 4 changed files, 727 passed; the whole-suite run before them: 8820 passed, 8 failed, all in those 3 files, now fixed. `npx vitest run packages/cli` exit 1: 891 passed, 1 failed (`drt-gate.test.ts` "the committed pin is fresh": `.reports/tsl/drt/pr.json is stale`, see Blocker). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for each of 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 83-builtin-ids, 84-translate-imports, 85-extract-callers, 88-census-generality-fresh, 89-generality-proofs. `--step 80-drt-pr` exit 1: 120 functions, 23204 cases, divergences 0, flaky 0, harness 0, 0 rises, 2 stale modules. `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` exit 0 each. `node scripts/check-front-hygiene.mjs` exit 0. `node scripts/check-plan.mjs` exit 0 (745 valid). `node scripts/check-plan.mjs --touches-diff T-P2-158` exit 0: 41 paths, all inside touches on main. `node scripts/check-registries.mjs` 5 OK, `check-links` 261 OK, `check-ccr` 320/320. `pnpm check` not run (§7 exception (a) applies, schema.ts changed): deferred until the pin can be regenerated, since step 80 fails until then.
- Tree: 7dd782d4ca04bb4aa286f0b5fb4fe6aefd9905f2 (c20d8781e, before this entry); base 4aad4cb0b.
- Baseline-only: no.
- Probes: 31 hand-applied mutants (`front` marker sites, plain bypass, key refusal, string-literal key, flag-off rule; translator plain paths, V|null and narrowed refusals, join, getDM, chain, marker check; Lean `isPrototypeKey`, check order, `__proto__`; codec ordinary-object check, decode form, order check, index bound, index sort, null prototype, leading zero; schema version gate and key check; DRT fromEntries, key pool, empty value, slots). 30 killed; the first run's survivors M22, M25, M30, M31 were killed by tests added for them. M1 (the `refName === "Record"` branch of `structural.ts` unmarked) survives as unreachable: a probe that throws there fires in none of the 232 test files that spell `Record<` (a checker-typed `Record` maps through its string index signature, which M2 covers); the marker is kept there for consistency.
- Regenerated artifacts: changed. TSIR goldens `apps__schema-struct-widening`, `apps__record-unknown-widening`, manifest (`plain: true`; anonymous record `RecordAdvisoryAttributesId-fd7d62be5bda` renamed `-01af014cfaf5`, which `proof/TsLeanProofs/SchemaStructWidening.lean` names), `lean/TsLeanCorpus/Apps/SchemaStructWidening*`, `.reports/tsl/verify/report.json` and the corpus digest: claims part `{verdict, steps, summary, register, theorems}` identical to main (826 PROVEN, TSL-C3 252/320). qadi census: `resourceIdOf` TSL-E214 → TSL-E213. Generality census: tempo `escapeTokens` TSL-E214 → TSL-E246. Extracted counts unchanged.
- Flakes: none observed. One environment fault: a truncated `.lake/build/ir/TsLean/Value.c.o.export` (736 bytes, no symbols) in this worktree failed every `lake build tsl-oracle` link; after deleting it and rebuilding, every oracle test passed.
- Evidence: branch commits 45602e2cc, 43a9707ff, 944b5effa, 24c0b9897, c20d8781e; plan commits on main 893ecf945, 4aad4cb0b, b2b2aea60, f1f29e94f, a822e1e77.
- Deviations: 1. Blocked (§6.3(c)) on T-BLT-22, which holds two paths this change needs: `.reports/tsl/drt/pr.json` (the DRT pin is keyed by module `tsirHash`; check-step 80 and `drt-gate.test.ts` fail until it is regenerated) and `packages/tsir/test/form-migration.test.ts` (its (b) row relabels the goldens tsir/0.2 and must strip the plain marker first, as `version.test.ts` and `rest-migration.test.ts` now do). 2. `packages/drt/src/compare.ts` (held by T-P5-11): `recordParts` does not descend into plain-object values, so an undeclared field of a record nested in a `Record` value is not compared; not changed here.
- Open: the compare.ts gap above (for T-P5-11 or a follow-up). Branch conflicts with main in `spec/README.md` (append-only revision) and the corpus digest (regenerate after rebase, R4); the task file is reconciled to main here.
- Next: when T-BLT-22 is done, (1) amend touches by plan commit: +`.reports/tsl/drt/pr.json`, +`packages/tsir/test/form-migration.test.ts`; (2) rebase on main and resolve `spec/README.md` (keep both entries, renumber) and regenerate the digest; (3) in `form-migration.test.ts` strip `plain` from `map` types before relabelling (the `stripPlainMarkers` helper of `version.test.ts`); (4) `pnpm ts-lean drt --profile pr` writing `.reports/tsl/drt/pr.json` and commit it; (5) run `pnpm check` once (§7 exception (a)), then set status review. Hubs: `packages/front/src/lower/expr.ts` shared with T-P6-70 (`git merge-tree` against `tsl/T-P6-70-record-class-argument-unobservable`: clean), `packages/translate/src/expr.ts`.

### 2026-12-17T18:35Z · wf107-impl-T-P2-158 · in-progress → review
- Did: unblocked (T-BLT-22 done, T-P5-14 merged) by plan commit 1baacff7d on main: touches += `.reports/tsl/drt/pr.json`, `packages/tsir/test/form-migration.test.ts`; status in-progress, owner wf107-impl-T-P2-158. Rebased the branch onto main 1baacff7d: `vitest.config.ts` SPAWNING_TESTS keeps both entries (`loose-equality-same-type`, `record-plain-map-reads`); `spec/README.md` my entry renumbered 1.330 → **1.334** (Revision 1.334, after T-P5-14's 1.333); `spec/components/008-tsl-diagnostics.md` my entry renumbered 1.88 → **1.89** (Revision 1.89, after T-P6-68's 1.88), and the EL-COMP-008 revision cited in spec/README and EL-COMP-005 1.32 follows (1.89); regenerated artifacts taken from main and regenerated (R4/R5); the task file front matter is main's. `form-migration.test.ts`: `withoutPlainMarkers` strips `plain` from every `map` type of the goldens before they are relabelled as an older spelling (tsir/0.2 refuses the key, like spans and instance links). Re-pinned the DRT PR report.
- Acceptance:
  - [x] Record → plain object, Map → Map: `packages/tsir/test/record-plain-map-codec.test.ts`, `packages/drt/test/record-plain-map-values.test.ts` (in the full check below, passed).
  - [x] modelled own-property reads, prototype-chain key a model failure: `packages/translate/test/record-plain-map-reads.test.ts` (Lean `#guard` probes against Node), `packages/front/test/record-plain-map-lowering.test.ts` (passed in the full check).
  - [ ] `pnpm check` exits 0: the reviewer's. My §7 exception (a) run (schema.ts): see below.
- Commands:
  - `npx vitest run packages/tsir/test/form-migration.test.ts` → exit 0, 28 passed.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 53 goldens, no change against the rebased branch; `gen-corpus-lean.mjs` → 157 files, `Apps/SchemaStructWidening{,/Oracle}.lean` changed (the rebased inputs); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 935 PROVEN, TSL-C3 269/335 (80.30 %); digest claims part `jq -S '{verdict, steps, summary, register, theorems}'` identical to main.
  - `node scripts/tsl-census.mjs` → qadi.json: `resourceIdOf` TSL-E214 → TSL-E213, `evaluateHasRelationship` TSL-E214 → TSL-E230 (a refusal moves to the next refusal once the plain read is admitted; extracted counts unchanged). `node scripts/tsl-census.mjs --corpus generality` → tempo `escapeTokens` TSL-E214 → TSL-E246 (noUncheckedIndexedAccess off), extracted counts unchanged.
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --pin .reports/tsl/drt/pr.json --out .tmp/drt-pinned` → exit 1 only for the 2 STALE PIN modules (record-unknown-widening, schema-struct-widening), 0 rises. Then `… drt --profile pr` → exit 0, PASS, 122 functions, 23604 cases, divergences 0, flaky 0, harness 0; committed `.reports/tsl/drt/pr.json` (the 2 tsirHash values, the renamed anonymous record in a reason, and the not-run reasons in main's T-P5-14 wording). `.reports/tsl/drt/divergences.json` (only its `profile` label changed) restored: not in touches.
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → exit 0 (750 valid, 23 warnings, none on this task). `node scripts/check-plan.mjs --touches-diff T-P2-158` → exit 0, 42 paths inside touches on main. `check-registries` 5 OK, `check-links` 289 OK, `check-ccr` 324/324.
  - Full `pnpm check` once (§7 exception (a), schema.ts), tree 976c39d07 (a0539e48e): exit 1. Every check-step 10…90 ran and passed (STEP-SUMMARY: 97 steps, only `vitest` FAILED); vitest 17199 tests, 4 failed: the 3 known `evaluate-decision.differential` (baseline) and 1 unexpected, `tests/mutation-gate.test.ts` "exit-scope: …" `Test timed out in 30000ms` at load1 ≈ 28–32 (§14 guard was 18.9 at start). Re-run alone (§11.10): `npx vitest run tests/mutation-gate.test.ts -t "exit-scope"` → 1 passed, loadavg 17.80 21.46 27.57. Not a file this task touches. Baseline-only: yes, with that load flake recorded. No second full run (it would confirm no fix).
- Mutations (this round): `withoutPlainMarkers` removed from the goldens map → `form-migration.test.ts` (b) ×2 fail (killed). Earlier round's 31 hand-applied mutants stand (entry above).
- Hubs: `hub packages/front/src/lower/expr.ts shared 1/2`: clean (no other active task lists it; T-P6-70 done). `hub packages/translate/src/expr.ts shared 1/2`: clean (no other active holder). `git merge-tree --write-tree --name-only main HEAD` → clean against main 2ac497d72 (main moved by plan commits and T-TRK-43 only, no file of this task).
- Tree: 976c39d077fd414ad4fb83853385c341e4af617d (a0539e48e, before this entry); base main 1baacff7d.
- Deviations: `packages/drt/src/compare.ts` gap (entry above) still open, for T-P5-11 or a follow-up. T-P6-72 waits on this task for the DRT pin.
- Next: reviewer: rebase onto main, R4 (goldens → corpus → digest), re-pin check (step 80), §9 step 5 (solo: §7 exception (a)).

### 2026-12-17T21:00Z · wf107-rev-T-P2-158 · review → done
- Verdict: **approved** (solo: §7 exception (a), the diff changes `packages/tsir/src/schema.ts`; `train: solo`). Reviewer is a different agent from wf104-impl/wf107-impl-T-P2-158.
- §9 step 1: diff read against Goal, Instructions, Acceptance and Out of scope: tsir/0.14 marker (`schema.ts` `validatePlainMaps`, `version.ts`), codec plain-object encode/decode with the [[OwnPropertyKeys]] order check (`value.ts`), front marking (`structural.ts` Record reference and string index signature, `naming.ts` alias `Record<K, V>`), the lifted refusal and the non-string key refusal (`lower/expr.ts`, local helpers only: no rename/signature change of a dispatching symbol, §8.1 rule 2), translator `emitPlainObjectRead` (`expr.ts`, new functions and new branches only), Lean `TsLean.JsMap.ownGetM` + 3 theorems, DRT `arbitrary.ts`. `Object.prototype`'s 12 own keys in `objectPrototypeKeys` match Node's. Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P2-158` → exit 0, 43 paths all inside touches on main (the `vitest.config.ts` hunk is a `SPAWNING_TESTS` membership-only addition). Deviations judged: the renumbered revisions (spec/README 1.334, EL-COMP-008 1.89) are the §8 append-only rule; restoring `.reports/tsl/drt/divergences.json` (not in touches, only its profile label changed) is right; the implementer's full run under exception (a) with one load timeout passing alone is consistent with my own run below.
- §9 step 2 (acceptance, re-run from the branch): `npx vitest run packages/tsir/test/record-plain-map-codec.test.ts packages/drt/test/record-plain-map-values.test.ts packages/front/test/record-plain-map-lowering.test.ts packages/translate/test/record-plain-map-reads.test.ts packages/tsir/test/form-migration.test.ts` → exit 0, 5 files, 54 passed (the translator file evaluates every read form in the real Lean compiler against Node, with a control that rejects wrong expectations).
- §9 step 3, independent probes:
  - Throwaway extraction + translation probe (not committed) under `noUncheckedIndexedAccess` on and off: writes (`m[k] = v`, `m.foo = v`, `delete m[k]`, `m[k] = (m[k] ?? 0) + 1`, `m[k]!++`), `k in m`, `m.hasOwnProperty(k)`, `m.constructor`, destructuring (`{ a }`, `{ [k]: v }`) and a number key `m[k: number]` → all refused; template-literal key, `Readonly<Record>`, `Partial<Record>` (joined option), nested `m[a]?.[b]`, narrowing `if (m[k] !== undefined) return m[k]!`, a union value narrowed by `typeof` → extracted, and the whole module elaborates in Lean (exit 0). `m.toString()` is an `es/Object#prototype.toString` external call (unchanged path, an assumption, not this task's read).
  - Mutations (hand-applied, targeted vitest files): 16 run, 15 killed, 1 equivalent. Killed: Lean `__proto__` dropped from `objectPrototypeKeys` (reads test, Lean); translator `V | null` refusal off; translator narrowed-type refusal off; translator `Option.join` off; codec order check off; codec prototype check (`return true`); codec array-index bound `4294967294 → 4294967295`; codec decode `Object.fromEntries → new Map`; schema version gate off; schema string-key check off; DRT prototype/array-index key mixing off; front flag-off property-read rule off; front non-string key refusal off; `naming.ts` marker dropped; `structural.ts` index-signature marker dropped. Equivalent: `arbitrary.ts` `slotsOf` setter `Object.defineProperty(o, k, …) → o[k] = v` (443 drt tests pass): the loop visits only `Object.keys(o)`, so `k` is always an own data property, which shadows `Object.prototype`'s `__proto__` accessor, and `[[Set]]` writes that own property in both forms.
- §9 step 4, cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (751 valid; tracker stale by design on a branch); `node spec/scripts/check-registries.mjs` 5 OK, `check-links` 289 OK, `check-ccr` 324/324; `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` → exit 0 each.
- §9 step 5: rebased onto main 2ac497d72 (no conflict; main's new commits touch only plan files, `scripts/check-plan.mjs` and `tests/check-plan.test.ts`). R4: `gen-tsir-goldens.mjs` (53), `gen-corpus-lean.mjs` (157 files), `pnpm ts-lean verify --gate --report … --digest …` (verdict pass, TSL-C3 269/335) → no tracked change; digest claims part `jq -S '{verdict, steps, summary, register, theorems}'` byte-identical to main's (sha256 a7e86c7b…); the only digest change against main is the report sha, as the implementer explained. Hubs after rebase: `packages/front/src/lower/expr.ts` shared 1/2 and `packages/translate/src/expr.ts` shared 1/2, no other active holder: clean.
- Full gate: `pnpm check` once, detached, on ab6d356fb (load1 14.5 at start) → exit 0, `run-check: all steps passed` (every check-step incl. 80 DRT pin, 88 generality census, 89 generality proofs); vitest 17205 tests, 3 failed, all the known `evaluate-decision.differential` baseline. **baseline-only: yes.** Ticks the `pnpm check` acceptance line.
- Open (not blocking): the `packages/drt/src/compare.ts` `recordParts` gap (it does not descend into a plain object's values; unreachable from the admitted corpus today, writes to a plain object being refused) is filed as T-P2-163 by this reviewer (depends on T-P5-11, which holds the file).

