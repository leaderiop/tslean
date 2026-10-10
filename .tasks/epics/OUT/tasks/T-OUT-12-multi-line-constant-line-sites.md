---
id: T-OUT-12
title: "A module constant whose initialiser needs a `do` block shifts the `leanLine` of every later declaration: the outcomes and the source map point into the constant's body"
phase: OUT
lane: translate
status: done
owner: claude-out12-implementer
claimed_at: 2026-10-10T10:46Z
size: S
priority: normal
depends_on: [T-FLOW-17]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/fixtures/constant-line-sites/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.9]
fulfils: []
relates: [T-FLOW-17, T-OUT-01, T-OUT-02]
---

# T-OUT-12 — `leanLine` after a multi-line constant

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-17 implementation (`[claude-flow17-implementer]`): the validator of `name-capture.test.ts` ("over every translator fixture") reported 221 problems on a fixture with a function-valued constant whose body needs a binding. Pre-existing on `main`. Not a wrong value: a wrong source-map line.

## Goal
`DeclarationOutcome.leanLine` of every declaration is the line of its `def` in the emitted file, whatever the declarations before it look like; the source map (`buildSourceMap`) and the outcome slices (`declarationLines`) are correct after a constant whose emission has several lines.

## Why
- `translation.ts#assembleFunctions` records `sites.set(id, lines.length)` and then pushes each element of the emission's `lines` as ONE line (`for (const line of text) lines.push(...)`). A constant is emitted as a single element holding a multi-line term: `def MAYBE : (Option (JsNum → JsResult ε JsNum)) := (if FLAG then (some (fun (n : JsNum) => do\n  let mul_1 ← …\n  pure mul_1)) else none)`. Every declaration after it is recorded `k` lines too early, where `k` is the number of newlines inside the constant.
- Reproduced on `main` @ ac0d64c6 with `const FLAG: boolean = true; export const MAYBE: ((n: number) => number) | undefined = FLAG ? (n: number): number => n * 2 : undefined; export const after = (n: number): number => n + 1`: `after` has `leanLine` 16, and line 16 of the file is `    let mul_1 ← TsLean.JsNum.mul n …`, inside `MAYBE`. T-OUT-01 requires "`leanLine` holds its name or refusal code" (exit check 2); it holds on the corpus only because no corpus constant is multi-line.
- `name-capture.test.ts` cuts each declaration's text with `declarationLines`, so it reads the neighbour's text and reports binders as not invented. T-FLOW-17's fixture avoids the shape (its constants are pure one-line terms) and says so.

## Findings addressed
- **C10.9** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05:** `leanLine` is recorded while assembling, never searched for in the text (T-OUT-01). The fix keeps that: split the element on `\n` when placing it (or place it with its own line count).

## Read first
- `packages/translate/src/translation.ts#assembleFunctions` (`place`), `packages/translate/test/support/translate-one.ts#declarationLines`, `packages/translate/src/sourcemap.ts`.

## Deliverables
1. `translation.ts`: `place` counts every physical line of an element (the offsets of the declarations after a multi-line element are exact); a mutual block and the `indent` argument unchanged.
2. `constant-line-sites.test.ts` + fixture: a multi-line constant followed by functions and a constant; for every emitted declaration, the line at `leanLine - 1` starts with `def <name>`; the source map's line for each. A function whose body is multi-line is the control (already right).

## Instructions
1. Write the test; it fails before the change. 2. Fix. 3. `pnpm exec vitest run packages/translate packages/cli/test/sourcemap*`; `gen-corpus-lean --check`, `check-corpus-sourcemaps.mjs` (expected unchanged), `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-line-sites.test.ts`. **Deleted:** none. **Kept:** `translation.test.ts` completeness rows, `name-capture.test.ts` (T-FLOW-17 may then add a multi-line constant to its fixture).

## Acceptance criteria
- [x] Every `leanLine` is the line of its `def` after a multi-line constant — `pnpm exec vitest run packages/translate/test/constant-line-sites.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED: `place` counts an element as one line -> KILLED.
- [x] Corpus, TSIR goldens and corpus source maps byte-identical.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not parse the text to find the lines.** Count them where they are produced.

## Out of scope
- The emission order of constants and functions (T-OUT-13).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T13:25Z · claude-out12-implementer · claimed → review
- Did: `translation.ts#assembleFunctions` `place` now splits each element on `\n` when placing it (`lines.push(...\`${indent}${line}\`.split("\n"))`), so `lines.length` is the true 0-based line of the next declaration; the indent still goes to the first line of an element only (file bytes unchanged), the mutual block untouched. New `constant-line-sites.test.ts` over the fixture `constant-line-sites/` (two multi-line function-valued constants separated by a plain one, a trailing constant, a multi-line function as control, a mutual pair, `after`): (1) the shape is multi-line, (2) every declaration's `leanLine - 1` line starts with `def <name>`, (3) `buildSourceMap` + `verifySourceMap` round-trip for all 9 entries, (4) order and the mutual block (`mutual` right before the first member, `end` closing). The test needs no child process (not in SPAWNING_TESTS).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-line-sites.test.ts` → exit 0, 4 passed; before the fix 3 of 4 failed (control)
  - `pnpm exec vitest run packages/translate packages/cli/test/sourcemap` → exit 0, 71 files, 772 passed (before adding the new file's mutual assertions and the REPO change; the new file alone re-run: 4 passed)
  - `node scripts/gen-corpus-lean.mjs --check`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples`, `gen-tsir-goldens --check` → exit 0 each; `node scripts/check-corpus-sourcemaps.mjs` → exit 0 (47 modules, unchanged)
  - `pnpm check` (full, on the final tree) → exit 0, "all steps passed", exactly 3 KNOWN-FAILURE evaluate-decision lines. A first full run failed on `tests/vitest-projects.test.ts (d)` because my test imported `REPO` from `support/lean-probe.ts` (a spawning module); fixed (local `REPO`), re-ran the file (11 passed) and the whole gate once more.
  - `node scripts/check-plan.mjs` → exit 0 (490 tasks valid, at claim)
- Tree: 787741cad228b158dc7d5cfd22044e3a0085b97a; base 83b5fcd7 (claim commit on main)
- Baseline-only: yes (3 evaluate-decision.differential KNOWN-FAILURE)
- Probes: 14 mutations of `place`/`assembleFunctions` against the new test: 11 KILLED (one line per element = the old code; site +1; site -1; site recorded after push; split drops all but the first line; split on `\n\n`; whole declaration as one element; multi-line counted as two; last physical line dropped; site keyed to the element's end; `mutual` opener not pushed), 3 SURVIVED and are equivalent for the property (split only unindented elements: indented elements are single-line; a blank line pushed after a multi-line element and a blank line before a refused constant: text and sites move together, so every `leanLine` stays exact).
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, digest, corpus source maps byte-identical: no corpus constant is multi-line).
- Flakes: none in the final run (load average 23 at the end).
- Deviations: none. Files touched are exactly `touches`, plus this task file.
- Open: none. A multi-line constant can now be added to the `name-capture` fixture (T-FLOW-17 left that to a later change).
- Next: T-OUT-13 (emission order) can rely on `sites` being physical lines.

### 2026-10-10T14:05Z · claude-out12-reviewer · review → done
- Verdict: approved, no change requested. Rebased onto main a59228c8 (no conflicts; the diff against main is the five files of the implementer: task file, translation.ts, the test, the fixture); no tracker edit on the branch; no `.lake`/`.tmp` leftover committed.
- Probes: (a) ground truth over ALL 504 declarations of the 47 corpus goldens (translated as the corpus and as the whole golden set): every constant/function `leanLine - 1` starts with `def <name>` (refused ones carry their code), every type line starts a type declaration: 0 wrong. (b) An own probe file (multi-line `do` constants, string literals with `\n` escapes, template literals with raw newlines, multi-line functions, two mutual blocks with multi-line members, comments, plus the same file with CRLF line endings): 14 declarations, 0 wrong lines, `buildSourceMap` 14 entries, `verifySourceMap` 0 problems, in both variants. (c) Instrumented `place`: over the whole corpus, `gen-corpus-lean --check` and the probe, no element with a newline is ever placed with a non-empty indent, and none contains a blank or trailing-space continuation line.
- Mutations: 14 against `place`/`sites`/the outcome base, tests = new file + name-capture. KILLED 10: old one-line behaviour (4 fail), split on `\r\n`, indent dropped, site +1, site -1, keep two lines, `mutual` opener plus blank, constant truncated to its first line, funBase off by one. SURVIVED 4, all equivalent for the property (bytes only, or no-op): `site - 0` (identity), indent on every physical line (unreachable: indented elements are single-line, instrumented), drop blank continuation lines and trimEnd (unreachable: no such continuation line exists in the corpus or the probe), blank line after `end` (changes bytes, sites move with text; `gen-corpus-lean --check` is what covers bytes). No unfiled gap.
- Control: reverting `place` makes the new file fail (shape test passes, the three leanLine/source-map/order tests fail), as the implementer reported.
- Acceptance re-run on the rebased tree: constant-line-sites 4 passed; five `scripts/gen-*.mjs --check` exit 0 (129 corpus files byte-identical); `check-corpus-sourcemaps.mjs` exit 0 (47 modules); `pnpm check` exit 0, "all steps passed", exactly the 3 KNOWN-FAILURE evaluate-decision lines; no flake, no PROTOCOL 11.10 tolerance needed.
- Baseline-only: yes
