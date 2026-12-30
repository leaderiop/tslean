---
id: T-P6-694
title: "The assumption about a function from outside names every value that the model holds as one"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-30
size: S
priority: critical-path
depends_on: [T-P6-521]
human_gate: null
ccr: null
touches:
  - "packages/tsir/src/merged-values.ts"
  - "packages/tsir/src/index.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-694 — The assumption names every value that the model holds as one

> **Filed and claimed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order; found while T-P6-680 was built. The missing argument, the name of a function and the values of `unknown` were found by a868d9042a7000864.

## Goal
A claim that rests on a function from outside names, in its assumption, everything that this function must not tell apart. No claim is printed as true beside a function that breaks it and that the text allows.

## Why
`export function own(f: (o: Opt) => number): boolean { return f({ a: undefined }) === f({}) }` is accepted. Lean proves that it is never `false`; Node gives `false` for `f = (o) => "a" in o ? 1 : 0`. The claim rests on `a:function-input.own.1`, whose text lists what `f` must not tell apart and leaves this pair out.

On main the text names five kinds that are still merged after T-P6-680 (0 and -0, the key order, the identity and the frozen state of an object, the text of a function) and two fractions. Missing, each with a program that Node and Lean answer differently:

- an own key that holds `undefined` and a missing one
- a key that the type does not name
- how a key is defined (not enumerable, a getter)
- the class that made an object
- the identity, the name and the number of parameters of a function
- an argument that is `undefined` and a missing one
- a hole in a list and an `undefined`
- two values at the type `unknown` that the model does not look into, such as two bigints

Asked and refused by the front end, so not in the text: what `this` is in a call (TSL-E214), a value of type `Error` (TSL-E101).

## Instructions
1. One list, `MERGED_VALUES`, makes the text. Each entry has a row that runs its program in Node and proves the claim in Lean; the types make a row without an entry, or an entry without a row, an error.
2. Pairs that the model keeps apart have a row that proves it.
3. EL-COMP-013 names the list. It is a search and no proof that nothing else is merged; the spec says so.

## Acceptance criteria
- [x] Each entry has its row in Node and in Lean; the entries that are new are missing in the text before the change
- [x] In goldens and recordings nothing but the sentence and the hashes changes
- [x] Hand-applied mutants of the list and of its use are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
What the screen says of the assumption, and the docs (question 2 of the coordinator, a task of its own). Fractions leave the list with T-P6-680, -0 with T-P6-683.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T12:40Z · obj-O1 · claimed → review
- Did: `MERGED_VALUES` in `packages/tsir/src/merged-values.ts` has 16 entries and makes the list in the text of `a:function-input.<name>.<n>` (`packages/front/src/external-reads.ts`). `packages/cli/test/merged-values.test.ts` runs each entry in Node and in Lean, holds the pairs that the model keeps apart, and asks for different words in each entry. EL-COMP-013 names the list, and says that it comes from a search and is no proof.
- Acceptance: 67 files that read the assumption, the goldens, the recordings or the digest: 66 ran, 3492 tests passed, exit 0; `tests/mutation-ledger.test.ts` is left out by the configuration of vitest. `tsc`, static-steps, test-lists, `record-tsir.mjs --check`, `gen-tsir-goldens.mjs --check`: exit 0. DRT profile pr and `verify --gate`: exit 0.
- Tree: 57db3d58cd7afc4f54b9321e64342d8a539d61fb; head 5159b0d7c on 2b893a7f1 (T-P6-521)
- Baseline-only: no
- Probes: 4 hand-applied mutants (last entry lost, first entry lost, the list out of the text, two entries with the same words), 4 killed
- Regenerated artifacts: 88 files (4 goldens, 82 recordings, the DRT record, the verify report). With the old list replaced by the new one, each old file is the new file, hashes apart (921 places). In the digest only the size and the hash of the report change.
- Flakes: none
- Evidence: `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json`, 5159b0d7c
- Deviations: none
- Open: T-P6-680 takes `fractions` out of the list, T-P6-683 `zeros`. What the screen says is a task of its own.
- Next: a value that turns out to be merged is one entry in the list and one row in the test; the types ask for the row.

### 2026-12-30T12:46Z · obj-O1-rev-430 · review → done (head 500dfbbab)
- **Did:** read 7e6419333 whole, and 500dfbbab, which changes the spec only. Tried two pairs of my own that the list did not have. No code changed by me.
- **Acceptance:** the first three criteria hold. Whole suites: in the gate. `pnpm check` is left to the sentinel (PROTOCOL §9.2).
- **Tree:** 500dfbbab on 2b893a7f1 (T-P6-521). The branch has no task file, so this entry is a commit on main, task file only.
- **Probes:** found by me: how often a handed function calls another one is merged and was in no entry. `f(once) === f(twice)` is `false` in Node for an `f` that counts the calls, and `(A.calls f).run ≠ some (.ok false)` is PROVEN on 5159b0d7c. Main has the same hole and this change does not make it worse; EL-COMP-013 names it now, with how often and in which order a function reads what it is given (found by the author), and T-P6-680 adds both to the list. `n + 1` beside `1 + n`, told apart by handing over a text, is covered by `c:callers`.
- **Recordings, regenerated artifacts:** by a script of mine, 7e6419333 against 5159b0d7c: 88 files, the old list replaced by the new one in 921 places, are equal but for hashes; no old text is left. The digest differs in the size and the hash of the report.
- **Commands:** on 5159b0d7c nine test files, 244 passed: `merged-values`, `function-parameter-determinism`, `program-config`, `same-node-guard`, `builtin-facts-guard`, `source-rows-guard`, `import-layers-translate`, `translate-front-free-guard`, `spread-calls`.
- **By the author, not repeated by me:** 66 files, 3492 passed, `tsc`, `record-tsir --check`, `gen-tsir-goldens --check`, the DRT profile and `verify --gate`, on 5159b0d7c or its tree; static steps and test lists on 500dfbbab; 4 hand mutants, 4 killed.
- **Not run by me:** any test on 500dfbbab; the whole suites; `pnpm check`. `scale-sweep` is red on this base without the repair of T-P6-554 (4f463b4af or d3b3f438b), so the round needs that repair.
- **Limits:** the list comes from a search and is no proof that nothing else is merged.
- **Flakes, baseline-only:** none.
- **Valid for:** this head, and a move of it whose range-diff shows only "=" in the source, tests and spec. Generated files that are made again on a join are judged by their own checks.
