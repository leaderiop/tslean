---
id: T-P6-402
title: "The DRT mutation report has one key for all its results, and the key misses most of what a result depends on"
phase: P6
lane: drt
status: done
owner: obj-O9
claimed_at: 2026-12-27T12:15Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/lib/drt-mutant-run.mjs"
  - "scripts/lib/drt-goldens.mjs"
  - "scripts/check-plan.mjs"
  - "scripts/lib/drt-mutation-key.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-key.test.ts"
  - "tests/drt-mutation-fresh.test.ts"
  - ".tasks/decisions/D-35-drt-mutation-result-keys.md"
  - ".tasks/decisions/D-22-drt-mutation-report-class.md"
  - "spec/process/definitions-of-done.md"
  - "spec/components/009-drt-encoding.md"
  - ".reports/tsl/drt/mutation.json"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-439
---

# T-P6-402 — one freshness key for each result of the DRT mutation report

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O9, from its line under O9 (found in T-P6-322).

## Goal
Each result of `.reports/tsl/drt/mutation.json` carries a key over all that the result depends on. `--check-fresh` compares every key, and a run repeats exactly the mutants whose key changed.

## Why
The report has one digest, over the generated corpus modules and the synthetic program. A change of `lean/TsLean/**`, `lean/TsLeanCorpus/Shapes.lean`, a corpus `Oracle.lean`, `packages/drt/src/**` or `packages/tsir/src/value.ts` leaves it green, although it can change a result. A change of one corpus module, on the other hand, repeats all 600 mutants (hours).

## Read first
- `scripts/drt-mutation.mjs`, `scripts/check-steps/86-drt-mutation-fresh.mjs`, `tests/drt-mutation-fresh.test.ts`
- D-22, rules M1 to M5

## Instructions
1. The key of a mutant covers: the edit, each corpus module that reaches it with its oracle, `Shapes.lean`, the modules of `lean/TsLean` it imports, the Lean version, the harness and the value codec, the TypeScript source, the seed and the settings.
2. A run keeps a result whose key is current and repeats the others.
3. A decision text changes D-22 M5: what the report claims from now on, and what a change of the harness costs.
4. The report without keys stays valid under the old rule until the next complete run.

## Acceptance criteria
- [x] `npx vitest run tests/drt-mutation-key.test.ts` → exit 0: for each kind of input one planted change that makes exactly the right mutants stale and one that makes none stale
- [x] A partial run gives the bytes of a full one on a small selection, in real Lean
- [x] `node scripts/drt-mutation.mjs --check-fresh` → exit 0 on the committed report without keys
- [x] `npx vitest run tests/drt-mutation-fresh.test.ts tests/drt-mutation-post-state.test.ts` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- The complete run itself: it is made once, for T-P6-262 and T-P6-322.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T13:33Z · obj-O9 · claimed → review
- Did: `scripts/lib/drt-mutation-key.mjs` makes the key of a result (`mutation`, `program`, `shared`); `scripts/lib/drt-mutant-run.mjs` takes over, unchanged in what it does, what decides a result, so that the rest of `scripts/drt-mutation.mjs` is an input of none. The generator repeats what is stale, `--check-fresh` compares every key, check-step 86 runs it with `--scope program`. D-35 changes D-22 M1, M3 and M5; CCR-EL-439.
- **For the reviewer to judge:** D-35 K4 and K5 (a result that is stale only by a shared input is counted and named by step 86, not failed). `main` had 111 commits in two weeks that change a shared input.
- Acceptance:
  - `npx vitest run tests/drt-mutation-key.test.ts` exit 0, 31 tests: 23 plant changes and compare the keys of all 600 mutants, 8 run `main()` with the build and the gate stubbed.
  - Real Lean, `--jobs 6`, 10 mutants: complete run 77 s; one module changed: 4 repeated in 28 s, the bytes of the complete run of 70 s (`cmp`). 5 mutants with the program's runner changed: the 4 synthetic ones repeated, same bytes.
  - `node scripts/drt-mutation.mjs --check-fresh` exit 0 on the committed report without keys. The same report given keys in a scratch edit: exit 0, 600 keys, 1.1 MB, about 3 s from a cold start.
  - `tests/drt-mutation-fresh.test.ts`, `-survivors`, `-survivors-nightly-baseline`, `packages/drt/test/mutation.test.ts` exit 0; `TSL_CHECK_PROFILE=local npx vitest run tests/drt-mutation-post-state.test.ts` exit 0, 45 tests (real oracles).
  - `pnpm check`: deferred to the sentinel, not run. No complete drt-mutation run was made.
- Probes: 46 hand mutants, 34 killed; 7 more by tests added after; 1 was redundant code and is gone. The 4 left: one keeps the text of a table line instead of its hash, one drops that text but keeps the count of lines, one was no change (`[] && x`), and one is the seed written when only synthetic mutants are repeated, which the real run above shows (1592606800).
- Test changed: the first case of `tests/drt-mutation-fresh.test.ts` accepts a committed report with keys, so that the complete run lands alone.
- Regenerated artifacts: unchanged.
- Deviations: (1) EL-COMP-009 §8.7 says `tsl-drt-mutation/0`; T-P6-262 and T-P6-352 hold the file. (2) PROTOCOL §8 repeats D-22 M1, M3, M5; T-P6-385 holds it. Both need one paragraph after those merge.
- Next: the complete run (for T-P6-262 and T-P6-322) writes all keys and removes the old rule from `checkFresh` (D-35 K6).

### 2026-12-27T13:53Z · obj-O9-rev-402 · review → done
- Did: independent review, **approved**. The question was whether a kept result could come out differently.
  - *Every file a run reads.* All files of the repository that `drt` and its workers load, traced in a real process for each of the 48 different sets of modules, compared with the key: none is missing but `schema-alias-widening.ts`, which every run loads for a schema that only its own module uses (there it is in the key), and the two parts that are in the key by value.
  - *Partial equals full, real Lean, 16 mutants of my choice* (five modules and `post-short`): complete 88 s; nothing changed: 0 repeated, same bytes; a Lean module and a TypeScript file changed: 5 repeated in 17 s, the bytes of `--all` (62 s); the library and one module with `--scope program`: 3 repeated, 13 listed as older.
  - *Step 86* on the committed 600 results given keys: silent when current; after a change of `Num.lean` or `compare.ts` 600, of `Shapes.lean` 583 results older, the file named, exit 0, strict 1; after a change of `JsonKeys.lean` exit 1.
- Repaired here: (1) a build that dies for a reason of the machine was `stillborn`, a result that is kept and fails nothing; it is an `error` now and is repeated. (2) The report says what it claims and lists the results that are older than a shared input (`claim`, `olderThanShared`, D-35 K3). (3) A nightly case count that changes during a run stops it, as every other input. (4) Rows for the text of a table line, `lake-manifest.json` and a dynamic import.
- Probes: 16 faults with `scripts/hand-mutants.mjs`: 14 killed; `manifest-out` and `dynamic-import-out` survived, got a row and are killed. The author's 4 survivors: the hash or the text of a table line is no difference; the count of lines alone is killed by the new row; `[] && x` is no change; the seed of a run of synthetic mutants alone is right by reading, without a row.
- Acceptance: `npx vitest run tests/drt-mutation-key.test.ts` → exit 0, 33 passed. The gate of §9.2 ran on the tree rebased onto main before the merge. `pnpm check`: deferred to the sentinel (§9.2).
- Regenerated artifacts: none. No complete drt-mutation run was made.
- Flakes: none.
- Open: the environment of a run is in no key (D-35, risks); a run that is stopped writes nothing, so hours are lost with it; a divergence of kind `timeout/*` that load confirmed twice would be kept as a kill (none in the committed report). EL-COMP-009 §8.7 and PROTOCOL §8 as the author says.
- Next: the complete run.

### 2026-12-27T17:45Z · obj-O9 · repair: a run and the key without the assumptions → review
- Did: `scripts/lib/drt-goldens.mjs` writes a copy of the TSIR goldens without the assumptions; `runMutants` gives it to every run with `--tsir`, and the TSIR part of a key is the digest of the text of that copy. The copy names what it leaves out, so a later field of the schema is in the key. The goldens hold no `contentHash`. The versions of the goldens are a new shared input.
- On the way of a run the assumptions are read by the decoder, which gets `[]`, and by `moduleHash` for `tsirHash` in the DRT report, which the judge of a mutant does not read.
- New keys once, without a run: all 600 results of the complete run (ee4e7cf5f) were current by the old rule on their own tree, and got the new `program` part. Their `shared` part stays, so all 600 are listed in `olderThanShared`. The tool is not in the repository: after this commit no key of the old rule is left for it.
- Acceptance: 11 cheap mutants repeated in real Lean give the results and the `mutation` and `program` keys of the report (9 killed, 1 equivalent, 1 uncompared). `tests/drt-mutation-key`, `-survivors`, `-post-state` 58 passed; `-fresh` and `packages/drt/test/mutation.test.ts` 46 passed; `--check-fresh --scope program` exit 0. `pnpm check`: deferred to the sentinel (§9.2), not run.
- Probes: 7 hand mutants, all killed.
- Measured: the train at 4e6f1199c leaves 156 of 600 mutants to repeat, 598 by the old rule.
- Regenerated artifacts: `.reports/tsl/drt/mutation.json` (keys and `olderThanShared` only).

### 2026-12-27T18:45Z · obj-O3-rev-385 · review of the repair (1811edfff) → approved
- A run on the copy is a run on the goldens: `ts-lean drt --profile pr` over the whole corpus, once with each, gives reports of 27,604 cases that differ in `tsirHash` alone. The gate reads the TSIR through `--tsir` and nowhere else; the synthetic program's runs read no goldens.
- The new keys: the report of the complete run is fresh by the old rule on 9e27facb8, without `--scope`. Against it all 600 results, their `mutation` and `shared` parts and the inputs of `shared` are equal; 583 `program` parts are new, the other 17 have the same value. The 11 repeated mutants agree in result, `mutation` and `program`.
- `--check-fresh --scope program` exits 0; without `--scope` it exits 1, as it has to (the harness changed): the complete run before the phase exit is still owed (K5).
- Probes: 7 mutants, all killed (the assumptions kept, the schema domains or `externals` left out, the raw goldens given to all runs or to the nightly ones, no versions, no `--tsir`). `-key`, `-fresh`, `packages/drt/test/mutation`, purity, vitest-projects: 127 passed. Steps 10, 11, 12, 60, 82, 86 green.
- It lands after O5 + T-P6-352, on whose report it stands.
