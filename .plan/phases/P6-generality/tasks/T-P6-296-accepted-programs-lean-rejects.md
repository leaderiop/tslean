---
id: T-P6-296
title: "A field write on a `let` of a tagged union is emitted, and Lean rejects the project"
phase: P6
lane: front
status: done
owner: wf191-impl-T-P6-296
claimed_at: 2026-12-26T19:51Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/test/accepted-then-rejected.test.ts"
  - "packages/translate/test/fixtures/accepted-then-rejected/**"
  - "fixtures/README.md"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/007-ownership-tier1.md"
  - "packages/translate/test/recorded/**"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-424
---

# T-P6-296 — accepted programs lean rejects

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
Each of these programs builds in Lean, or is refused at its place.

## Why
```ts
const b = Object.assign({ ...a }, { n: 2 }); return a.n * 10 + b.n          // Lean: Invalid field notation
let s: Sh = { kind: "c", r: 1 }; s.r = 4; return s.r                        // Lean: Union_Sh is not a structure
```

The first has an external whose result type Lean cannot infer. The second is admitted because `admittedInteriorAssignments` asks only for a `ref` type, and the emitter writes `{ s with r := 4 }` on a union. Each one fails the whole `verify`. The same happens for `Reflect.getPrototypeOf(o) === null`, which T-P6-241 can cover: its rule is the type of a result no argument fixes.

## Read first
- `packages/front/src/lower/receiver-mutation.ts#admittedInteriorAssignments`
- T-P6-241

## Instructions
1. Red first: the programs above in real Lean, and the write on each member of the union, on a field two members share, and after a narrowing.
2. The result of `Object.assign`: use the rule of T-P6-241 (it depends on that task), not a second one.
3. A write on a union value whose variant is known rebuilds that variant; where it is not known, refuse it.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/accepted-then-rejected.test.ts` → exit 0, red before the fix, and the fixture builds in real Lean
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `Object.assign`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T19:51Z · wf191-impl-T-P6-296 · plan amendment with the claim (PROTOCOL §6.3)
- Scope: the union write only. The `Object.assign` program (the first of *Why*, instruction 2) goes to T-P6-241, whose rule it needs; that task waits on T-P6-360, so `depends_on` is empty here and `externals.ts` leaves `touches`.
- `touches` += the front test of the same rule and the `TSL-E314` row of EL-COMP-008; CCR-EL-424 reserved. EL-COMP-007 is held by T-P6-337 and is not edited; `packages/front/src/lower/stmt.ts` for the known variant.

### 2026-12-26T20:29Z · wf191-impl-T-P6-296 · in-progress → review
- Did: a field write on a `let` of a union is judged on the final program by the record it writes. Known member (initialiser, assignment or test, as the checker narrows it): the write is the rebuild of that record, `s = { ...s, f: v }`. No single known member, or a field the record has not: `TSL-E314` at the write. The lowering records the value each field place is read at (`recordWrittenValue`); `extract.ts` refuses before the ownership passes and rebuilds after them. Rebuilding before them was tried and is wrong: `try { return s } finally { s.side = 9 }` was then accepted with a false value (Node 9, Lean 0).
- Also fixed: `o.toString = f` on a record stopped the extraction with an internal error; it is `TSL-E314` now (`no-field.ts`).
- Tree e46b26fda, base main a5fd40f69.
- Acceptance:
  - `npx vitest run packages/translate/test/accepted-then-rejected.test.ts` → exit 0, 3 passed (real Lean, every fixture function against Node). Red: with the three source files of `main`, exit 1, 3 failed, Lean says ``Union_… is not a structure`` (`no-field.ts` emptied for that run, since its internal error hides the rest).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not run, box unticked.
- Mutants, by hand: 19 on the final rule, 19 killed. By `accepted-then-rejected.test.ts`: record check always true; record check never; variant field check dropped; tag not a field; tag name not compared; written value not recorded; uncarried writes not refused; constants not refused; no rebuild; rebuild before the ownership passes; constants not rebuilt; functions not rebuilt; count dropped; record writes rebuilt; aliased roots admitted. By `receiver-mutation.test.ts`: uncarried refused with `keepReceiverMutation`; rebuild in the ownership report; base node shared; tag of any union. The last two survived at first; a row was added for each and that mutant run again.
- Affected tests: 72 files (front ownership, lowering and mutation rows, translate `mutation-expr-s*`, unsound programs, CLI pipeline and scale bound, every guard) → exit 0, 5341 passed, on the tree before the last rebase (it brought T-P6-376: `vitest.config.ts`, scripts and their tests, no package source). After it: the 2 files of this task, `vitest-projects` and `walk-guard` → 85 passed. A first run of the 72 had 12 failures, all from this change and all fixed: a write to the tag of a record variant was refused (11 rows of `text-cast-to-a-tag.test.ts`), and the rewrite was a hand-rolled walk (`walk-guard.test.ts`), so it now changes the statement in place.
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-extract-callers` (after the last rebase); `check-plan`, `check-plan --touches-diff T-P6-296`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `check-registries`, `check-links`, `check-ccr`, and 23 check steps by `run-check.mjs --step`, 71, 72, 73, 74, 88 and 89 among them (before it). No golden, corpus or census file changed.
- Deviations:
  - `extract.ts` was edited in the worktree a few seconds before the amendment of `touches` was on `main` (ef4f6ceb0). No active task held it.
  - EL-COMP-007 §4a (R-InteriorAssignment) does not mention the new trigger: T-P6-337 holds the file. The rule is in the `TSL-E314` row of EL-COMP-008.
  - `vitest.config.ts`: one line of `SPAWNING_TESTS` (append-only list).
- Not changed, refused before and after: `s!.f = v` and a second write through a cast (`TSL-E215`), and a write on a `let` of an intersection type (`TSL-E314`).
- Open: the `Object.assign` program of *Why* is T-P6-241's, with its sample.

### 2026-12-26T21:31Z · wf191-rev-T-P6-296 · review → done (approved)
- Verdict: approved, merged under §9.2. `pnpm check` exits 0: deferred to the sentinel (§9.2). baseline-only: yes, one failing test, which `main` alone fails too (below).
- Read: the diff against the task, both trackers untouched, `check-plan --touches-diff T-P6-296` → exit 0. The three deviations are sound; the second is closed here: T-P6-337 merged, so EL-COMP-007 §4a, R-InteriorAssignment, now states the carried write (revision 1.49, `touches` amended on `main` first).
- Added by the reviewer:
  - A row for the place and the count of the refusal: the mutant that reports another write survived before it.
  - T-P6-363 merged during the review, and its guard refuses a new translator test that starts the front end. `accepted-then-rejected.test.ts` reads recorded TSIR now. Its refusal rows moved to `packages/front/test/receiver-mutation.test.ts`, with a row that counts the 52 rebuilds of the fixture and the two writes left in place.
- Mutants, by hand, on the final tests (`receiver-mutation.test.ts -t T-P6-296`): 24 run, 24 killed. They are the written value not recorded (by dot, by key); rebuild or base typed at the union; refusal at another write, with another code, for the first module only, for no constant, not at all, under `keepReceiverMutation`; a record always taken as carried, or never; variant field unchecked; tag no field, tag name not compared, tag of any union; no rebuild in nested bodies, after the first write, of constants, of functions; rebuild before the ownership passes, before their facts, in the ownership report; base node shared.
- Probes, about 60 programs in real Lean against Node: a union of another module, a boolean tag, a recursive union, a generic function, async writes, early `continue`/`break`, labelled loops, a throwing call in `try`, two tags, untagged unions, compound and logical assignments, a tag written into records with a required or an optional tag. Every accepted one agrees with Node or fails in Lean for the cause below; every other one is refused.
- Filed: T-P6-394. `JSON.parse` in a `try` that carries a local is emitted and Lean rejects it, for a plain `let` too.
- Pre-merge gate, on the rebased tree: `heavy.mjs --parts` → exit 3, so the front suite ran whole: 11568 passed, 1 failed; `packages/translate` → exit 0, 4663 passed (record 5f3dfa7cc5018922). Static steps → exit 3 (their pass); steps 71, 71, 72, 73, 88, 89-unsound-programs → exit 0; loop examples, registries, links, ccr, `check-plan` → exit 0; guards and `recorded-tsir-fresh` → 291 passed; the fixed list with `scale-bound` and `pipeline` → 384 passed; the corpus digest → 1 passed. No regenerated artifact of the task (R4: nothing to regenerate; the `--check` forms are green).
- After the last rebase (T-P6-364, T-P6-365: translator tests and recordings, no `src`): recordings, guards, both test files of the task, `vitest-projects`, `typecheck:packages`, hygiene, extract callers, spec checks → exit 0.
- Red on `main`, not of this task: `receiver-mutation.test.ts`, "is set by no production source: not the CLI, not a generator, not a script". `scripts/record-tsir.mjs` (T-P6-363) names `keepReceiverMutation`. Run alone in the primary checkout at 41000c226: fails the same.
