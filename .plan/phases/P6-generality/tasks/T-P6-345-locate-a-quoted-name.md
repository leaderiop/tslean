---
id: T-P6-345
title: "A failed proof that names a generic instance is reported with no TypeScript declaration"
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-29T00:42Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/lean-names.ts"
  - "vitest.config.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/locate-quoted-name.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-345 — A failed proof that names a generic instance is reported with no TypeScript declaration

> **Filed 2026-12-26 by wf194-impl-T-P6-309**, found while the reader of `name-capture.test.ts` was fixed.

## Goal
`locateLean` lists every declaration the enclosing Lean declaration names, also one with a quoted name, and none that only a string or a comment holds.

## Why
`packages/cli/src/pipeline/locate.ts` reads the text of a proof with `/--.*$/` removed and then the pattern `[A-Za-z_][A-Za-z0-9_'.]*`. The pattern has no `«…»`, so a quoted name is never found; the comment pattern also cuts a line at a `--` in a string or in a quoted name. Measured with `locateLean` on two proof files:
- `theorem t : TsLeanCorpus.A.«lit__lit("a")» = 1` → `ts: []`, expected the declaration;
- `theorem t : TsLeanCorpus.A.plain "a -- b" = TsLeanCorpus.A.after` → only `plain`, expected `plain` and `after`.

The verdict is right, only the location is missing: no false claim.

## Read first
- `packages/cli/src/pipeline/locate.ts`, `locateLean`
- `packages/translate/test/name-capture.test.ts`, `codeOf` and `COMPONENT`: the one-pass reader of emitted Lean

## Deliverables
- `packages/cli/src/pipeline/locate.ts`: the text is read in one pass
- `packages/cli/test/locate-quoted-name.test.ts`

## Instructions
1. Read the text in one pass in which a quoted name, a string, a line comment and a block comment are each one token; a name is components, quoted or plain (every letter Lean allows, not only ASCII), joined by dots.
2. Read the name of the theorem (`DECL_START`) by the same rule: a quoted one may hold a space or a bracket.

## Acceptance criteria
- [x] the two examples above give the expected declarations, as do a quoted name with `--`, a name in a string and a name in a block comment (not listed) — `npx vitest run packages/cli/test/locate-quoted-name.test.ts` → exit 0, red before the change
- [x] each alternative of the reader, removed by hand, is killed by a row
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- A test that spawns no process needs no entry in `SPAWNING_TESTS`.

## Out of scope
- The readers of the translator's tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T01:11Z · obj-O9 · in-progress → review
- Did: `packages/cli/src/pipeline/lean-names.ts` reads the Lean text once (comments, strings, raw strings and characters blanked; names with quoted parts, spelled as Lean prints them); `locateLean` and the name of the theorem use it. `source-scan.ts` only exports what it had, through `judge.ts`.
- A second fault, not in the task: with two imported modules that have the same short name, the last import won, so a wrong function could be named. Now it is the one whose namespace is opened above the proof; when that does not decide, both are given.
- Acceptance: `npx vitest run packages/cli/test/locate-quoted-name.test.ts` → exit 0, 45 rows; 30 of the first 40 were red before the change. lean-audit, pipeline, cross-module-ref, module-isolation, missing-lean-import → exit 0, 184. Types 0. Source-readers, source-rows, static-steps, guards, gate-readers, vitest-projects, touches-diff, affected-tests --run → exit 0 (three listed known failures). `pnpm check` not run (the sentinel, §9.2).
- Tree: 16f690b34dc106aa7d3d0319ec72d24391239aad; base 0502aff19b57986b7f442b2606b9a5e034026eeb
- Baseline-only: no
- Probes: 28 mutants by hand, 24 killed at first; the other four have rows now and are killed. Run before the reader moved from `lean/names.ts` to `pipeline/lean-names.ts` (only its import line changed), not again after.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch `tsl/T-P6-345`, 4a275ce1a and 72a5cf25b
- Deviations: 1. the test is in SPAWNING_TESTS though it starts nothing: the rule follows the type import of `lean/index.ts`, as for the other tests of `locate.ts`.
- Open: none
- Next: a reviewer who has not worked on it; no change of spec/, so no change record.

### 2026-12-29 obj-O9: the seven points of the review (not approved at 72a5cf25b)
- Did: a short name now gives every function that it may mean: everything that the file names after `open`, `namespace` or `export` up to the end of the proof counts as opened, in whatever scope. It gives none when the file declares the name, the proof binds it (parameters, `fun`, `intro`, `obtain`, `let`, an arm of a match) or it may be a type. `_root_.f` is only a whole name. `renaming` and a module that comes through another import are read. The message may name a function too many, never only a wrong one, in the 18 cases of the review.
- Acceptance: `npx vitest run packages/cli/test/locate-quoted-name.test.ts` → exit 0, 98 rows (53 new). With lean-audit, pipeline, cross-module-ref, module-isolation, missing-lean-import → exit 0, 282. Types 0. Source-readers, source-rows, static-steps, guards, gate-readers, vitest-projects, touches-diff, affected-tests --run → exit 0. `pnpm check` not run (§9.2).
- Tree: 8541b42419f6428171625992ed3da47737a7c498
- Baseline-only: no
- Probes: mutants by hand over the new code; 13 lived at first. Three stood on code that nothing needed, which is gone; the others have rows and are killed.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch `tsl/T-P6-345`, b387a1d2f
- Open: none
- Next: the reviewer, at b387a1d2f.

### 2026-12-29 obj-O9: the second review (three points at b387a1d2f)
- Did: `∃ s,` and `∀ x,` bind up to the comma. A short name that nothing opens names no function (it is Lean's, or another file's); an `open` over lines is read, and the name of the theorem opens what is above it. More words that bind are read, a `where` below the proof too; the label of an argument or of a field is no use.
- Acceptance: `npx vitest run packages/cli/test/locate-quoted-name.test.ts` → exit 0, 137 rows; with the five neighbour files 321. Types 0; own checks all 0. The reviewer's program over the 1,248 declarations of proof/TsLeanProofs: 45 lacked a function before, 0 now. Rows changed because the review changed the rule: a short name without `open` gives none; the rows that wrote one so have an `open` now. `pnpm check` not run (§9.2).
- Tree: 6ca11f1433d74246d10e94ad3c57a74a7c3c542b
- Baseline-only: no
- Probes: 35 mutants by hand of the new code; five lived, which gave three rows and took away two conditions.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch `tsl/T-P6-345`, 7eaf9f389
- Deviations: `(plain : T)` in a statement stays a use: it is a type ascription; as a binder it is read after `fun`, `∀` and in the parameters.
- Open: none; names that another proof file declares are not seen (said in the code).
- Next: the reviewer, at 7eaf9f389.

### 2026-12-29T03:13Z · obj-O2 · review → done (head 7eaf9f389)
- Did: read the difference of the three heads. A place is named wrongly nowhere that I could find; where it cannot be decided, both or none are named.
- Acceptance: `npx vitest run packages/cli/test/locate-quoted-name.test.ts packages/cli/test/missing-lean-import.test.ts` → exit 0, 148 of 148. `npx tsc -p packages/tsconfig.json --noEmit` → exit 0.
- Tree: 6ca11f1433d74246d10e94ad3c57a74a7c3c542b
- Probes: 43 programs of my own (short names with and without `open`, binders, comments, strings, two modules with one short name): each right, or both or none where it cannot be decided. 0 of the 1,248 declarations of proof/TsLeanProofs lose a function that stands in their text (45 at the first head). Old against new on them: 1,185 of 1,242 equal, the others that I looked at are better.
- Mutants: the 35 of the author, not repeated.
- Not run: the four other neighbour files (the author: 321 of 321), `pnpm check` (the sentinel, §9.2).
- Valid for: one move, if `git range-diff` shows only "=".
- Baseline-only: no
- Regenerated artifacts: unchanged
- Flakes: none
- Open: none
- Next: the gate.
