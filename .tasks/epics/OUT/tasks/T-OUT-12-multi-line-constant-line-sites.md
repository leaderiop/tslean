---
id: T-OUT-12
title: "A module constant whose initialiser needs a `do` block shifts the `leanLine` of every later declaration: the outcomes and the source map point into the constant's body"
phase: OUT
lane: translate
status: in-progress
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
- [ ] Every `leanLine` is the line of its `def` after a multi-line constant — `pnpm exec vitest run packages/translate/test/constant-line-sites.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED: `place` counts an element as one line -> KILLED.
- [ ] Corpus, TSIR goldens and corpus source maps byte-identical.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not parse the text to find the lines.** Count them where they are produced.

## Out of scope
- The emission order of constants and functions (T-OUT-13).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
