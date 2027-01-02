---
id: T-P6-861
title: "A declaration file says that a name is one of ours, and the code beside it is something else"
phase: P6
lane: front
status: review
owner: obj-O9
claimed_at: 2027-01-01T22:09Z
size: M
priority: critical-path
depends_on: [T-P6-859]
human_gate: null
touches:
  - "packages/front/src/handed-on.ts"
  - "packages/front/src/lower/shown-exports.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/tsapi.ts"
  - "fixtures/provenance/packages_front_test_fixtures_effect-releases_4.0.0-rc.117.json_4.1.2.json_4.2.3.json.md"
  - "packages/front/src/imported-files.ts"
  - "fixtures/provenance/packages_front_test_fixtures_effect-releases.md"
  - "spec/components/005-tsir-v0.md"
  - ".reports/tsl/**"
  - "fixtures/golden/tsir/**"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/front/src/declared-types.ts"
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/translate/test/recorded/**"
  - "spec/traceability.md"
  - "spec/invariants.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "packages/front/src/adapters/effect-copies.ts"
  - "packages/front/test/**"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/**"
  - "tests/fixtures/gate0/**"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/**"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "docs/getting-started.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-861
---

# T-P6-861 — A name that a package hands on

> **Filed 2027-01-01** by obj-O9 on the order of the coordinator, found beside T-P6-859. An edge of T-P6-316. Objective O9. Reviewer a92d7a85af4dcdf1b.

## Goal
No theorem that is false in Node stays PROVEN without a located entry because a declaration file gives a name of ours to other code.

## Why
`kit/index.d.ts` says `export { Effect as Fx } from "effect"`, and `kit/index.js` says `export const Fx = { succeed: Effect.succeed, map: (self, f) => self }`. With the published release alone installed, `second_2` of `t30-a-second-copy-of-effect` is PROVEN (the model gives 2), and Node 22.22.0 gives 1. No entry of the theorem says that the code of `kit` was not checked.

## Decision (coordinator, 2027-01-01)
1. First the whole, with one program for each in Node, before any repair. Which names have a model of ours (Effect, `Map`, `Date`, `Math`, modules of Node, whatever the front end recognises by its declaration)? By which ways can a declaration say "this is that one" while the code is something else: a re-export, `export *`, `typeof Effect.map`, `export declare const M: typeof Map`, `export =`, an alias of a namespace, a declaration file beside own JavaScript of the project, `paths` in the tsconfig, a `declare module` block?
2. A located entry at every theorem that uses such a name, short on the screen. It goes away only where the code itself was read and shows the plain hand-on. What is computed, unread or not understood keeps it.
3. Where the code was read and shows something else, it is a refusal and no entry.
4. The variant of `t30` is a row of `OPEN` in `tests/fixtures/gate0/rows.mjs`. The theorems of our corpus, of qadi and of the outside projects that get the entry are counted, and the processor time is measured.

## Acceptance criteria
- [x] A table of names and ways with what Node gives for each, and a test row for each line
- [x] The entry, the refusal, and the plain hand-on that needs neither
- [x] The row of gate 0 is green
- [x] The two counts are in the handoff log
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Which copy of `effect` runs: T-P6-859.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T15:55Z · obj-O9 · claimed → review
- Did: branch `tsl/T-P6-861-on-main3`, seven commits, head b72b2d7cf. `handed-on.ts` (new) follows each use of a name of ours through the code that Node loads. Code that shows the same value needs no word, code that shows another one is a refusal (TSL-E214), and all else has an entry `a:handed-on.<name>.<n>`. A copy of `effect` that nobody compared with the rows has an entry where it is used, `a:installed-effect.<name>.<n>`, in place of one for the whole program. The rest is in CCR-EL-861.
- Since the accepted 4b077045d, `handed-on.ts` differs in `followAll` alone, which the reviewer accepted at this head: of the questions that wait for one file the first goes on alone. Before, 2,000 uses of a name that 1,500 modules hand on needed more memory than the process may have, and the extraction died.
- Acceptance, all on b72b2d7cf:
  - `handed-on.test.ts`: 166 passed with Node 26.13.0, alone in 160 s and 2,016 MiB. 166 passed with Node 22.22.0, in one run with `effect-release.test.ts` (196 passed, 118 s). A long way is asked in 4 orders and not in 20, and the longest has 1,500 modules.
  - The near tests: 15 files, 712 passed. lower-panic-fixtures, deep-types-cost and construct-coverage: 390 passed, 528 s. `packages/cli/test/verify.test.ts`: 47 passed.
  - The seven quick checks of the gate, `check-gate-readers.mjs --any` and `check-test-types.mjs`: green.
  - Gate 0 study, Node 22.22.0: t20, t30 and t37 ok, 0 red. t30 is named, and t37 has no proof of `second_2`.
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` and `record-tsir`, each with `--check`: exit 0.
- Counts: in the nine packages of qadi (1,382 declarations extracted) and in the four outside projects that are extracted (121), no entry and no refusal of this task. The goldens of our corpus have no such entry either.
- Cost for real projects, per package of qadi with 966 to 1,182 uses: 0.45 to 0.58 s of processor time for the pass, against 0.39 to 0.49 s with the code of 4ac4a9f55. One run each on a busy machine, before the change of `followAll`. So no increase is shown and none is ruled out. main has no such pass, so this is not a comparison with main.
- Cost of many uses of one long way, the whole extraction, one run each on a busy machine:

| uses, modules on the way | before: processor, memory | now: processor, memory |
|---|---|---|
| 2,000, the global itself | 6.3 s, 347 MB | 5.9 s, 361 MB |
| 2,000, 150 | 18.4 s, 1,398 MB | 7.3 s, 375 MB |
| 2,000, 1,500 | died without memory | 8.7 s, 388 MB |
| 4,000, 1,500 | not measured | 14.4 s, 585 MB |

- Tree: 57f6d05171631cae3cc549524d11907c3907a7d0; base 9c17e02ac
- Baseline-only: no
- Probes: 33 by hand in the walk, in `followAll` and in `openNext`: 27 killed, 6 survive. They ran on earlier heads with the same lines. Four of the killed ended by the memory of the process (1, 10, 11, 12), and two by the time limit (4, 5). The survivors:
  - 7, `cut = Infinity`: only leaves answers out of the kept ones.
  - 23, the circle check in `see`: needs a circle of `const` in one file, which TypeScript refuses before (TS2448).
  - 24 and 25, the value that a question gets when it goes on, and `while` for its file: it does not read the value, and the file is read by then.
  - 31 and 32, the earlier project is closed: time and memory alone.
  - In the new `followAll`: the old function, and three changed lines, all killed.
- Regenerated artifacts: 16 goldens, 56 recordings, `drt/pr.json` (229 of 229 functions agree), the report and its digest. In goldens and recordings only `a:installed-effect.1` is gone (94 times), one entry on a copy that was not compared is new, and the content hashes follow. The claims part of the digest: `a:installed-effect.1` has left the register, and nothing else changed.
- Flakes: none
- Deviations: 1. The register loses `a:installed-effect.1` (§8 R3). That is meant: the corpus uses the published copy, which is compared by its hash, and CCR-EL-861 says so. The reviewer is asked to accept it by name.
- Not run: the whole suites of front, translate and cli, and the box. They are for the gate.
- Open: many different names along one long way still keep their steps in memory each.
- Next: the landing place takes the seven commits of this branch.
