---
id: T-P6-804
title: "No assumption says that the installed `effect` behaves like the release that our rows were written for: a fork whose `map` ignores its function is extracted with the normal rows"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01T05:03Z
size: M
priority: critical-path
depends_on: [T-P6-802, T-P6-803]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/declared-types.ts"
  - "packages/tsir/src/function-input.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/function-sources.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/test/golden/**"
  - "spec/components/007-ownership-tier1.md"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/front/test/t-p5-15-effect-version-policy.test.ts"
  - "packages/front/test/t-p5-17-effect-sequential-assumption.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/effect-release-report.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/declared-types.test.ts"
  - "packages/front/test/fixtures/function-parameter-determinism/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-814.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-814
---

# T-P6-804 — The report names the installed copy of `effect` that its rows rely on

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O6, on the order of the coordinator. Found by obj-O7-rev-421 in the work on the seams of Effect (T-P6-793).

## Goal

Every program that uses an Effect row names the assumption that the installed `effect` behaves as the rows say, with the version found, and says whether that copy has the files of the release that the rows were written for. Nothing is refused for it.

## Why

The adapter knows Effect by the name and the version range of the package. `effect@4.9.9` from a fork, whose `map` ignores its function, is inside the range. `export const two = (n: number) => Effect.map(Effect.succeed(n), (x) => x + 1)` is modelled as `n + 1`, Node gives `n`, and no assumption covers the difference.

## Decided by the coordinator

- Only 4.0.0-rc.117 is pinned. No record shows that anybody read a whole release, so no sentence says "read".
- Same content: "the installed effect@4.0.0-rc.117 has the code of the published release that our rows were written for, in every module that they reach; we assume that it behaves as they say".
- Anything else, a missing or an extra file included: "the installed effect@4.9.9 is not a copy that we compared with our rows; we assume that it behaves as they say".
- What counts: the 203 files behind `dist/index.js` (compared as the folders that hold them, so that a missing or an added file shows), and package.json. They are read once per process, and only for a program with an Effect row.
- The part that changes with the version stands in one field, not in many sentences.
- It lands last in a round.
- Amended 2027-01-01: the entry on a port operation also says how the operation ends: "a port operation ends with exactly one of these: a value, one typed failure, or one defect; never with a failure and a defect in one cause, an interruption or an empty cause". For a cause with both, rc.117 runs the handler of `catch`, `catchTag`, `result` and `option`, and 4.1.2 leaves it a defect (found by a472f874521f06b62 in T-P6-805). An Effect that the caller gives, and one that a function of the caller returns, do the same without a port, so their entries say it too.
- Each release in the table has a sentence of its own, so that 4.1.2 can be added with other words (T-P6-805). Only rc.117 is pinned here.

## Measured before the work

- The installed copy is the published one: all 2,546 files have the digests of pnpm's own record, whose name is the integrity hash of the lockfile.
- All 139 modules `dist/<Module>.js` are behind `index.js`, `effect/Schema` too. Most files of `effect/unstable/…` are not; no row matches a declaration there (EL-COMP-011 §1).
- Reading and hashing the 203 files: 4 to 8 ms, about 61 ms with a cold disk, on a loaded machine.
- 9 goldens and 29 of 969 recordings name an Effect row.

## Plan

1. A file of its own holds the digest of the release and compares a package folder with it.
2. The copy compared is the one whose declarations were recognised, also in a folder of another name; two copies in a program are both named.
3. One entry for a program, in the register of the report, with its family and a program that breaks it.
4. The spec says what is compared and what is not.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/effect-release.test.ts packages/cli/test/effect-release-report.test.ts` → exit 0: the fork, a patched file, a missing file, an extra file, another version, an alias and two copies have the second sentence, the installed release has the first, and a program without an Effect row has neither and reads none of the files
- [x] No program is refused or lost by it, and its TSIR is the same apart from the entry and the version field
- [x] Each entry about an effect that the program does not build says how it ends, a program breaks the sentence, and an entry about a function that answers no effect has its old text
- [x] The time of the comparison is measured in an `extract`, warm and cold
- [x] Hand-applied mutants of the comparison are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T06:58Z · obj-O6 · claimed → review
- Did: `packages/front/src/adapters/effect-release.ts` (new) compares the installed copy with the files of 4.0.0-rc.117; `declared-types.ts` says which modules have a result that leads to Effect, and `extract.ts` gives those, and no others, the entry `a:installed-effect.1`. The version and what is known of the files stand in one field of the manifest (`installedEffect`), from which the report makes the sentence (`verify.ts`). `external-reads.ts` adds to the entry of each Effect that the program runs and does not build how it ends (duty `ends`). Spec: EL-COMP-001, 005, 011 §1 and §5, 013, BEH-EL-025, INV-EL-021 (CCR-EL-814).
- Acceptance:
  - `npx vitest run packages/cli/test/assumption-texts.test.ts packages/cli/test/effect-release-report.test.ts packages/front/test/effect-release.test.ts` exit 0
  - `drt --profile pr` exit 0: 229 of 229 functions agree; `verify --gate` exit 0, 58 proved as before
  - quick checks at 43cee0bb7: type check of packages and tests, documents, static-steps, guards, source-readers, source-rows, test-lists green. NOT RUN: the whole front, translate, drt and cli suites; they come from the gate. Before the rebase 27 neighbouring Effect test files were green (1,615 tests, e1d469bbd).
- Tree: 8aea31ea01e8052ef2da6b63a30e25743c8e659f; base aef9c58f4 (T-P6-802, with T-P6-803 under it)
- Baseline-only: no
- Probes: 42 mutants by hand in two rounds, before the rebase. First round 22: two survive, which change only speed. Second round 20, on the narrowing and the second sentence: 15 killed; two more killed by new rows; three stood in code that nothing needed, which is gone.
- Regenerated artifacts: 15 goldens and the manifest, 44 recordings changed and 6 new, `drt/pr.json` (hashes only), report and digest. The claims part of the digest gains `a:installed-effect.1` and nothing else. In goldens and recordings only assumptions, the field and the hash of the content change. One exception is not of this task: the constant `MA` of `schema-tagged-struct` is `typeOnly` since T-P6-802.
- Flakes: none
- Evidence: 43cee0bb7
- Deviations:
  1. The entry is on the modules that lead to Effect, not once for the program: the format has no place for that (order of the coordinator: narrow it).
  2. A callback that the program does not show has no emission (TSL-E500), so the row for callbacks has one that is written in the program and answers a given Effect.
- Open:
  - T-P6-805 adds 4.1.2: one entry in `COMPARED_RELEASES`, with its own words.
  - A package that brings a second copy of the same version under another name than `effect` is not seen (EL-COMP-011 §1).
  - Each stored comparison with Node is tied to the whole TSIR, its assumptions included: a change of a note makes `drt/pr.json` old, and the digest then counts fewer proved ones until it is made again.
- Next: it lands last in its round. Time of the new step on a loaded machine: a small program 15 ms the first time and 1 to 2 ms after; the corpus (53 modules) 6 to 48 ms of 11 to 15 s. Place 2 carries another copy of the recording 63933a53… (5fc37ba42): on a joined tree run `node scripts/run-generators.mjs <base>`, and `drt --profile pr` before the digest when the TSIR moved.

### 2027-01-01T08:33Z · obj-O9 · review → done (code head 3835a402f)
- **Read:** the whole change on 09c015a8d, then the 6 files of 8210f63ef and the two table rows of 3835a402f.
- **One finding, repaired in 8210f63ef:** the sentence for the release said that the copy has "the files" of the release. A copy without `dist/unstable/ai` and with a `dist/unstable/cli/Argument.js` that throws at load had it too. It now says "has the code … in every module that they reach"; EL-COMP-011 §1 says what is not compared, and that copy is a row.
- **Own checks on 09c015a8d:** 4.1.2, a copy named 4.9.9 and a copy with a changed `dist/internal/core.js` are "not a copy that we compared"; my own walk over the imports gives the same 203 files behind `dist/index.js`; 19 functions that are given an Effect or a function that answers one: 15 run it and have the new words, 2 hand it back and have no entry, 2 are refused TSL-E214. The three test files were green there (76 tests).
- **Generated files of the joined head e755df514, compared with those of the commit below d1f2054a2 by my script:** the 49 recordings and the manifest differ in `installedEffect`, the hash and the new entry only.
- **Gate of landing place 2 on 6fd5ce070 (T-P6-806, 511 and 804 joined), its numbers:** front 401 files with 23,507 tests, translate 460 with 5,861, cli 128 with 3,125, drt 51 with 1,114 and 1 skipped; `drt --profile pr` 229 of 229 functions, 44,407 cases, no divergence. One check was red, gate-readers: no row ran `effect-release-report` when a golden or `fixtures/DEVIATIONS.md` changes. 3835a402f adds both rows. The place runs gate-readers again on e755df514 and merges only when that is green.
- **Not run by me:** the whole suites, `drt`, the test files on 8210f63ef and 3835a402f. Nobody ran `pnpm check` or mutation tests.
- **Open:** the pin of 4.1.2 is T-P6-805. The three points under "Open" in the handoff stay.
