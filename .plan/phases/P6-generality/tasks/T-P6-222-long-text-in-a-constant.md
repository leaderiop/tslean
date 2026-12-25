---
id: T-P6-222
title: "A constant that reads a long text (`T.length + 1` with 200 units) is emitted and rejected by Lean"
phase: P6
lane: translate
status: done
owner: wf179-impl-T-P6-222
claimed_at: 2026-12-25T15:02Z
size: S
priority: normal
depends_on: [T-P6-209]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/fixtures/constant-long-text/**"
  - "packages/translate/src/funs.ts"
  - "lean/TsLean/String.lean"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/mutation-stmt-constants.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "lean/TsLean/Map.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/PermissionKey.lean"
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/translate/src/print.ts"
  - "fixtures/README.md"
  - "packages/translate/test/name-capture.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-398
---

# T-P6-222 — the reference run does not charge the units of a text Lean unfolds

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-209: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
A module constant whose evaluation unfolds a long text is Node's value in Lean, or a located refusal.

## Why
```ts
export const text = "x…x"            // 200 units
export const textLength = text.length + 1
```
`textLength` is emitted with the proof `rfl`, and Lean answers `maximum recursion depth has been reached`: `JsString.ofUtf16` builds its list of units by recursion, one level per unit. The reference run answers that it completes. Measured with `length`: 100 units pass in a block of their own, 120 fail. T-P6-209 charges the units (`UNIT_COST`) of the keys of a plain object and of a trimmed text only; a comparison, a concatenation, a template, `split`, `at`, an index read, `Map#get` and `Set#has` by a text key and `JSON.stringify` charge none.

## Read first
- `packages/translate/src/model-run.ts`: `UNIT_COST`, `keysDepth`, `trimRow`, `ReferenceCall.nest`
- `lean/TsLean/String.lean`: `ofString`, `ofUtf16`, `encodeChar`

## Instructions
1. Record the Lean error red for each form above, with the shortest text that fails.
2. Prefer a definition of `ofString` that evaluates deeper to a refusal, if one does and no existing theorem statement changes (amend `touches` for it). Else charge the units in one place, for every operation that unfolds a text, and none for one that only passes it on.
3. A short text loses no emission: `constant-initialiser-17.test.ts` stays green.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows below the limit and a located refusal above it for each form
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The depth of lists and maps (`ELEMENT_COST`, `BUILD_COST`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T16:23Z · wf179-impl-T-P6-222 · in-progress → review
- Did:
  - `funs.ts#emitConstant`: the completion proof of a constant is `(by decide +kernel)`, not `_root_.rfl`. The kernel evaluates it, no axiom is added and the proposition is the same.
  - `lean/TsLean/String.lean`: `ofString` decodes the UTF-8 bytes in one structural pass, where `String.toList` is a well-founded recursion. `append`, `strictEq` and `DecidableEq JsString` go along the list of units. `ofString_eq` and `append_eq` state the former definitions; no existing statement changes. `Map.lean`: `sameValueZero` of two texts is `==`. Four proof scripts adapted, statements unchanged.
  - `model-run.ts`: `UNIT_COST` is gone. `Run.read`, `compares`, `test` and `keyed` count the text a run reads, in one place, and a text only passed on costs nothing. `TEXT_LIMIT` is 1200 bytes for one text, `TEXT_BUDGET` 10000 for one constant. `parseInt`, `parseFloat` and `Number` count the same way.
  - EL-COMP-008 1.121, CCR-EL-398 (`spec/README.md` 1.404).
- Measured (Lean 4.34.0):
  - `rfl`: with `length`, 100 units pass and 200 fail. At 200 units each of the 26 forms of the fixture fails (run over the new library definitions). The shortest failing text was not searched form by form (Instruction 1).
  - `by decide +kernel` with the former definitions: 200 units 8 s, 400 units 43 s, 2000 fail.
  - With the new ones: 1500 units in 2 to 5 s for the whole Lean run, whatever the form. A literal of 1600 bytes passes and one of 1800 is `(kernel) deep recursion detected`, whatever its characters.
  - `set_option maxRecDepth` in the emission lets 20000 units pass, but the kernel replay of the audit has the default depth and would reject them. It is not used, which is why a refusal stays above 1200 bytes.
  - The audit program, run on the compiled `input.ts` fixture (texts at the limit), reports no finding.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, 58 tests. Red with `_root_.rfl` put back in `funs.ts`: both Lean rows fail. 26 forms at 200 and at 1196 units and four character widths at 1200 bytes are Node's value; each form at 2000 units is a located refusal, and Lean rejects each when it is emitted unchecked.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → exit 0 each
  - 49 affected test files (every one that names `model-run`, `TSL-E502` or the proof, `mutation-expr-s*`, `tests/vitest-projects.test.ts`) → exit 0, 1483 tests; `constant-initialiser-17.test.ts` is among them
  - check-steps 10 to 13, 49 to 53, 60, 70, 71 (both), 72 to 86, 88, 89 → all passed (before the rebase over T-P6-154); the static list of §9.2 rule 3 as amended by c5a86289a, `65-mutation` included, after it → exit 0
  - 16 guard, `elaboration-depth-spec` and `check-plan` test files → exit 0, 526 tests; `packages/cli/test/verify.test.ts` → exit 0, 22 tests
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `check-lean-axioms TsLean`, `check-lean-axioms TsLeanProofs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P6-222` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Tree: f1d15233961eee58f1bef0e4ed44503f74a62f08 before this entry; base 6f39b88ad
- Baseline-only: not run (no full check)
- Probes: 70 mutants of `model-run.ts`, one per guard, branch and charge. 65 killed at once. Four survivors got a row in `constant-long-text.test.ts` and are killed: the texts of a compared set, those of a compared map, a nil on the left of `===`, the test of a conditional spread. The fifth showed a dead charge in `fromEntriesRow`, always below the one of its seeding, which is deleted. The proof put back to `rfl` → "is Node's value in Lean". Four mutants of `String.lean` (the 3-byte bound, the `0xFFFF` bound, the low surrogate, the order of `append`) → `ofString_eq` or `append_eq` no longer proves.
- Regenerated artifacts: goldens, Lean corpus and loop examples unchanged. Digest and `.reports/tsl/verify/report.json` regenerated: claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) identical; 341 of 956 theorems lose axioms (`Classical.choice` mostly), none gains one; the replay counts 2852 declarations, 2851 before.
- Flakes: none.
- Evidence: the numbers above; probes in the worktree's `.tmp/cal`.
- Deviations:
  1. Estimate miss: a second area (Lean library, four proof scripts, spec, digest) beyond the filed touches, by the preference of Instruction 2. Every path was amended on `main`; those under edit were free of active tasks.
  2. Two assertions of `constant-initialiser-17.test.ts` changed because Lean is now stronger. `LONG_TOTAL` (400 elements) and `SORTED_DEFAULT` (`sort()`) are still refused, though the kernel computes them. `KERNEL_COMPUTES` names both exactly, and the depth family asserts that Lean computes every row. T-P6-227 removes them.
  3. `TEXT_LIMIT` is applied to the text read, not to the literals it was made of, so a concatenation past 1200 bytes of shorter literals is refused though Lean computes it (measured with 2 × 1500).
  4. `append` copies its first operand when compiled, where it extended the array in place: `@[csimp]` is forbidden in the audited library. Check-step 80 (27604 DRT cases) showed no divergence; no separate benchmark was made.
- Open: T-P6-227 (the depth budget, the `sort()` rows and the power threshold still describe the elaborator), T-P6-228 (`text[0]` of a text of a literal type is emitted as an array read).
- Next: the reviewer runs the whole suites of `packages/translate` and `packages/cli` (§9.2 rule 3), and `--step 76-lake-proofs`.

### 2026-12-25T16:39Z · wf179-rev-T-P6-222 · review → in-progress (changes requested)
- Verdict: changes requested. One defect in the code, reproduced in real Lean; the rest of the review is clean.
- Findings:
  - [ ] **F1. `split` is charged less than Lean evaluates, so a constant the run says completes is rejected by Lean and the whole module fails (the Goal of this task).** `splitRow` charges the bytes of the text and of the separator. `JsString.splitGo` / `findFrom` compare the separator at every position of the text, which costs the sum of the units they share from each position. Measured with `A` = 1200 × `a` (`TSL_LEAN_PROBE_CACHE=off`, 1-minute load 32 to 48):
    - separator 600 × `b`: type checking 1.5 s;
    - separator 100 × `a` + `b`: 11.5 s;
    - separator 600 × `a` + `b`: 75.8 s, for one `A.split(…).length + 1` whose count is 1801 of 10000;
    - `A.split(s600).length + A.split(s601).length + A.split(s602).length + A.split(s603).length + 1` (`sN` = N × `a` + `b`; count about 7200): emitted, then `(deterministic) timeout …, maximum number of heartbeats (200000) has been reached`, and the module fails.
    The comment of `TEXT_BUDGET` ("It bounds the time … whatever the form") is false for this form. Fix the rule: count what the search compares through the same counter (`spend`, as `keyed` does with `sharedPrefix` for keys), at the positions `splitGo` visits, or give the library a search that is linear in the kernel with no statement changed. Add rows: the count of a `split` whose separator matches in part, one that matches whole, the refusal of the four-split constant above, and Node's value in Lean just below the budget.
  - [ ] **F2. A template of many parts read by a constant is emitted and rejected** (`` `x${B}x${B}…`.length + 1 ``, 1200 parts, 1200 bytes in all: `maximum recursion depth has been reached`). A function that returns the length of the same template fails the same way, so the cause is the depth of the emitted term (`funs.ts#ELABORATION_BUDGET`), not the units of a text. File a task for it (§6 step 5), unless one covers it; no fix is asked here.
- Checked, no finding:
  - diff against the task, touches (`--touches-diff` exit 0, 30 paths), tracker diff empty. Deviations 1, 2, 3 and 5 accepted. Deviation 4 accepted: `Array` append reduces quadratically in the kernel, and `@[csimp]` is forbidden.
  - `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, 58 tests; `gen-corpus-lean.mjs --check` → exit 0
  - `constant-initialiser-17`, `constant-from-plain-object`, `es-global-functions`, `model-run`, `constant-calls-function` → exit 0, 113 tests; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0; `--step 76-lake-proofs` → passed
  - `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `check-lean-axioms` for `TsLean` and `TsLeanProofs` → exit 0
  - 14 mutants of `model-run.ts` (both limits by one, nil guard, shared prefix of the keys and of the key sought, lone key of a plain object, text of a known constant, reset and restore of the count, surrogates, separator, `<`, spread of a set, texts of a map) → all killed
  - About 60 constants at or near the limits against real Lean and Node (nested `trim`, escapes and control characters in `JSON.stringify`, leading zeros and blanks in `Number` / `parseInt` / `parseFloat`, eight reads of 1200 bytes, comparisons that differ at the last unit, a read under 24 binds and under 12 calls, 14 keys sharing 90 units, eight keys of 1101 digits, all UTF-8 widths and their bounds): each is Node's value or a located refusal, but for F1 and F2.
- Not run: the rebase, R4, the whole package suites and the rest of the pre-merge gate (§9 step 5, only when approving).
- Baseline-only: not run (no full check)

### 2026-12-25T18:38Z · wf179-impl-T-P6-222 · in-progress → review
- F1, fixed by one count of what the kernel does over texts, in `Run.spend` (`model-run.ts`). Its unit is a step along a list of code units, measured at 0.26 thousand heartbeats. `TEXT_BUDGET` is 400000 steps, the work of reading 10000 bytes, about half of the 200000 heartbeats Lean gives a declaration.
  - `split`: the units compared at each position `splitGo` visits, and one for the position, up to the last match its limit wants (`Run.searches`).
  - Two keys: 4 steps for each unit they share (`KEY_COST`).
  - A byte read: 40 steps (`BYTE_COST`).
- Found while probing F1, the same cause, fixed here:
  - **A literal of varied characters costs the square of its length.** Every probe and fixture so far used a repeated character, which the kernel evaluates once. One varied literal of 1200 bytes takes 183 thousand heartbeats, and the sum of the lengths of two is rejected by Lean at a count of 2400 bytes of 10000. `jsStringTerm` (`print.ts`) now writes a text past 64 bytes in pieces, `(TsLean.JsString.ofUtf16 ["…", "…"])`; `JsString.ofStrings` decodes them, and `ofStrings_eq` proves it `ofString` of the joined text. The same two constants take 12 and 24 thousand. No corpus text changes.
  - **A concatenation copies the parts before each part.** 200 parts in 1200 bytes took 35 thousand heartbeats against 12 for a plain text. `Run.join` counts the copies, and they are charged only when the text is read.
- F2: filed as T-P6-234 (250 parts pass, 300 fail; also in a function).
- Also filed: T-P6-236. With pieces, `TEXT_LIMIT` (1200) is needed only by an equality, which passes at 4000 units and fails at 4900. The refusal message now says it is the translator's limit, not Lean's.
- Measured (heartbeats in thousands; Lean 4.34.0): each reading form at 1196 varied bytes 11.5 to 13.8; the two rows not measured then (`at`, `setLoop`) pass in the test. Eight varied texts of 1200: 94. Separator 325 × `a` + `b` over 1200 × `a`, count 399590 of 400000: 93. The four-split constant of the review: 217, rejected.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, 76 tests. Texts are varied now. New rows: the count of a separator that matches in part, whole, and up to a limit; Node's value in Lean just below the budget (325); the refusal one unit past it (326) and of the four-split constant, which Lean rejects when it is emitted unchecked; a template of 200 parts.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates, on the tree rebased onto cf3989418:
  - 101 test files (all that name the changed modules, the guards, `verify.test.ts`) through the heavy-run queue → exit 0, 2484 tests
  - check-steps 70 to 86, 88, 89 → exit 0. Steps 10 to 13, 49 to 53, 60, 65 to 67 passed in the run before it, which stopped at 70 on a word in a comment of `print.ts`, since reworded.
  - `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-222`, `check-registries`, `check-links`, `check-ccr`, `check-lean-axioms` for `TsLean` and `TsLeanProofs` → exit 0
- Tree: 6f962e1b3cbecdfef1369bd403b05d1469367d3a before this entry; base cf3989418
- Regenerated artifacts: `ts-lean verify --gate` → exit 0; the digest and `.reports/tsl/verify/report.json` came out unchanged by this fix.
- Baseline-only: not run (no full check)
- Mutations: 31 on `model-run.ts` and `print.ts` (each charge, the skip of a match, the limit, the reset, restore and carry of the copies, both weights, the budget by one, the piece bound, its reset, its unit) → 30 killed by `constant-long-text.test.ts`. The survivor charged the first part of a concatenation, which is always 0, so the branch is deleted. Three mutants of `ofStrings` → `String.lean` no longer compiles. `TEXT_PIECE` = 1e9 → the rejection above.
- Audit: the program of `kernel-audit.ts` over the compiled `input.ts` fixture printed its summary and no finding.
- Flakes: none.
- Deviations:
  1. Touches +`print.ts`, amended on `main` first (6b6d58027).
  2. The control "Lean rejects each form at 2000 units" is gone, since Lean computes most of them now. The control of `constant-from-plain-object.test.ts` uses a key of 5000 units.
  3. The Lean rows take longer with varied texts: the file ran in 328 s at a 1-minute load of 68. The probe cache keeps the result.
- Next: the reviewer runs the whole suites of `packages/translate` and `packages/cli`.

### 2026-12-25T19:49Z · wf179-rev-T-P6-222 · review → done (approved)
- Verdict: approved. F1 is fixed by a general count, F2 is filed (T-P6-234).
- One finding, a gap in a test that the whole suite of `packages/translate` showed and the implementer's targeted runs had not: `name-capture.test.ts` ("over every translator fixture") read `by`, `decide` and `kernel` of the new completion proof as free identifiers. Real Lean shows no capture: declarations and locals of these names leave the proof and Node's value intact. Closed by the reviewer (§9.2 rule 2); touches +`name-capture.test.ts` amended on `main` first (a1edca3a6):
  - `name-capture.test.ts`: the tokenizer leaves out the exact text `(by decide +kernel)`, so the same words elsewhere are still judged. Mutant: the exclusion removed → the validator row fails.
  - `constant-long-text.test.ts`, constant `proofWords`: a constant `kernel`, a function `decide` and locals `decide`, `kernel`, `by`, in Lean against Node. Mutants: two proofs written as a term that names `decide` → rejected by Lean with these names, accepted without them.
- Acceptance: `npx vitest run packages/translate/test/constant-long-text.test.ts` with `TSL_LEAN_PROBE_CACHE=off` → exit 0, 76 tests; again with the new row → exit 0. `gen-corpus-lean.mjs --check` → exit 0. `pnpm check`: deferred to the sentinel (§9.2).
- Mutations: 25 of the reviewer's own (18 of `model-run.ts`, 5 of `print.ts`, `truthy` for `&&`, one of the test) → all killed.
- Probes: about 50 constants against real Lean (default 200000 heartbeats) and Node; each is Node's value or a located refusal. Highest cost of an emitted one: 87 thousand heartbeats, at a count of 376390 of 400000. Among them: a heavy `split` read six times through a constant, a local, a parameter and a callback; periodic texts; 12 keys that share 479 units; a `split` that matches 595 times; seven texts of 1200 to 1190 bytes split into units; 110-part templates; lone surrogates; escapes; astral text. A function or a pure constant with a literal of 160000 bytes still elaborates (19 thousand heartbeats; the cost is linear).
- Diff: tracker diff empty; `--touches-diff` exit 0. The three deviations accepted; the third (slower Lean rows) is the price of texts that show the real cost.
- R4 after the rebase: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → exit 0. Digest: `verdict`, `steps`, `summary`, `register`, `theorems` equal to `main`; only the size and the hash of the report move, and they are those of the committed `.reports/tsl/verify/report.json`.
- Pre-merge gate (base a1edca3a6):
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → first run exit 1 (the finding above, 4203 of 4204); on the final tree exit 0, 4204 tests, record 821e0b729c51aff6
  - `heavy.mjs --kind suite -- npx vitest run packages/cli` → exit 0, 994 tests, record 53d12a0586adb590 (before the test-only commit)
  - static steps of §9.2 rule 3 → exit 3 (its pass); check-steps 49 to 53, 71 (both), 72, 73, 75, 76, 78, 80 (both), 81, 88, 89 → exit 0
  - `verify.test.ts -t "exits 0, writes a schema-valid report"`, the source guards, the eight named files → exit 0
  - `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `check-lean-axioms` for `TsLean` and `TsLeanProofs` → exit 0
- Tree: 1c524c7636c21941e546b284904cef2c2181cece before this entry
- Flakes: none.
- Baseline-only: not run (no full check)
