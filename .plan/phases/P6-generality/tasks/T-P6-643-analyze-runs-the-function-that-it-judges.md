---
id: T-P6-643
title: "`analyze` can run another function than the one it judges: `export { g as f }` beside an own `f`"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-29T16:44Z
size: M
priority: critical-path
depends_on: [T-P6-628]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "packages/front/src/export-names.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "tests/mutation-scope.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-641.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-641
---

# T-P6-643 — Node runs the declaration that is judged, or nothing

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order, critical-path. Found by a868d9042a7000864 in the review of T-P6-628; it is older than that task.

## Goal
`analyze` and `drt` run the declaration whose result they judge. Where the module does not export it, nothing is run.

## Why
```ts
function f(x: number): number { return x - 1 }
export function g(x: number): number { return x > 0 ? 1 : 2 }
export { g as f }
```
The replay asks Node for the export `f` and runs `g`. It then prints a false "encoder bug" and a false "translation divergence", and a violation in `g` would confirm a counterexample of `f`. The same with a class (`export { D as C }`) and with `export * from` a module that exports an `f`.

`drt` calls only declarations whose own statement says `export`, whose name no other export of the module can have, but one: a member of `export default class C` is asked for as `C.member`, and `export { D as C }` beside it is legal.

## Instructions
1. Red first: the programs above, a default export of each form, `export { f as other }`, a type export, and the same function under two names.
2. The names come from the syntax of the module, not from a guess about what Node gives. The name of a function in Node is no proof: another module can have an `f` too.
3. A declaration exported only under another name is run under that name.

## Acceptance criteria
- [x] Each program of instruction 1: the row is that of the function judged, or `not replayed`; red before the change
- [x] `drt` runs the static method and the object of a default class beside an export of its name
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T16:44Z · obj-O6 · todo → claimed
- Claimed with the filing. Branch `tsl/T-P6-643` on aa9356f13 of T-P6-628; it lands after it. `CCR-EL-641` is reserved.
- Other tasks hold `extract.ts`, `module.ts` and `schema.ts` too. This one adds a line or two to each and moves nothing.
- T-P6-642 (`flat()`) waits for this one: its change is written and not committed.

### 2026-12-29T16:56Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the recordings are those of `packages/translate`; the front end's test writes its programs itself, so no fixture and no row in `fixtures/README.md`.

### 2026-12-29T17:22Z · obj-O6 · claimed → review
- Did: `packages/front/src/export-names.ts` reads from the syntax of a module which local name its own `export { … }` and `export default f` give to Node; `analyze` hands that to the replay (`replay-target.ts`). A declaration that the module does not export is not run ("the module does not export `f`", with the advice to export it), and one exported under another name is run under that name. `drt` had the same fault in one place: a member of `export default class C` was asked for as `C.member`, and `export { D as C }` beside it is another class. Such a member now carries `defaultExport`, and `exportNameOf` gives `default.member`.
- Acceptance: the fixture `analyze-members` (`names`, `others`, `default-class`, `default-name`) gave 7 false rows before (encoder bug, translation divergence); now each is the verdict of the function judged, or `not replayed`. `npx tsc -p packages/tsconfig.json --noEmit` exit 0. `npx vitest run` of the 16 files that the change touches: 658 passed. `record-tsir --check`, `gen-corpus-lean --check`, `check-extract-callers`: exit 0.
- Tree: code 3e1ef702167c57f15a4ea9535a21ae9d8122a4ac, on aa9356f13 of T-P6-628
- Baseline-only: no
- Probes: 21 hand mutants, 21 killed
- Regenerated artifacts: one recording of `packages/translate/test/recorded` (a default class); the corpus is byte-identical
- Flakes: none
- Evidence: this entry
- Deviations: none
- Open: `export * from` another module gives a name that this module's syntax does not show. It is no fault: a name that the module declares itself wins over a star, and a function that it does not declare is not judged here.
- Next: lands after T-P6-610 and T-P6-628. T-P6-639 stands on it.

### 2026-12-29T18:00Z · obj-O6 · note (review of a868d9042a7000864)
- `export-names.ts` is in `front-core` of `.plan/mutation-scope.json`, and in the list that `tests/mutation-scope.test.ts` pins. Check-step 67: exit 0. `mutation-scope`, `program-config`, `export-names`, `version`: 206 passed.

### 2026-12-29T18:00Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `.plan/mutation-scope.json`, `tests/mutation-scope.test.ts`: check-step 67 asks for the new file `export-names.ts` in `front-core` (review of a868d9042a7000864).

### 2026-12-29T18:11Z · obj-O1-rev-430 · review → done (head 1248f8c01)
- **Did:** read the whole change. It was sent back once, for `export-names.ts`, which was in no list of the mutation scope.
- **Acceptance:** all boxes but `pnpm check` are met.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached.
- **Probes:** a default under another name, two aliases of one function, swapped aliases, a string name, `export * as ns`, a re-export through a second file, class members through an alias, a default and swapped names, inherited members, generics, `__proto__` and `toString` as names, an anonymous default class, arrow constants. Each runs the function that is judged, told apart by its values, or is "not exported". With Lean: 21 rows agree, none disagrees, 7 not replayed.
- **Mutants:** 4 of 4 found (names counted from a re-export, a type listed as a value, the alias taken for the local name, a member of a default class not marked).
- **Commands:** `export-names`, `mutation-scope` pass; `analyze-lean-replay` passes on aa53593c5, which stands on this code. Static steps: 10 fails only because T-P6-628 is done and T-P6-610 is not; with that set aside only 86 fails, on 53 old DRT results, as it does on the base aa9356f13. Main has them measured again (31dddbec3).
- **Not run by me:** `drt-blind-spots`, `program-config` and `version` (my runs met their time limit; the author's passed), `pnpm check`, macOS, Windows, `export =` (Node cannot run it from TypeScript text).
- **Limits:** a module that exports the name `then` never loads through `import()`; each attempt says so after 60 s. As before this task.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move whose range-diff shows only "=". Static steps are to be run again when T-P6-610 is under it.
