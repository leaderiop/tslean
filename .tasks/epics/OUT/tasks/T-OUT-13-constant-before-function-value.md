---
id: T-OUT-13
title: "A module constant that names a module function as a value (`const HANDLER = ENABLED ? dbl : undefined`) is emitted before the function: Lean `Unknown identifier`, translation reports 0 refused"
phase: OUT
lane: translate
status: in-progress
owner: impl-out13
claimed_at: 2026-10-10T15:44Z
size: S
priority: normal
depends_on: [T-FLOW-17, T-OUT-11, T-OUT-12]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/fixtures/constant-names-function/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.10]
fulfils: []
relates: [T-FLOW-17, T-OUT-01, T-OUT-11, T-OUT-12]
---

# T-OUT-13 — A constant that names a function value

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-17 implementation (`[claude-flow17-implementer]`): the module-constant form of an optional callee (`const G: Fn | undefined = ENABLED ? dbl : undefined`) did not elaborate for this reason alone. Pre-existing on `main`; loud (Lean rejects the module). Order: V8 on `packages/translate/src/program.ts` (T-OUT-11) and `translation.ts` (T-OUT-12), so it follows both.

## Goal
A module constant whose initialiser mentions a module function (as a value) elaborates under `lake env lean` and agrees with Node, or is refused with a located code.

## Why
- The module's declarations are emitted "constants in source order, then functions callee-first" (`translation.ts#assembleFunctions`, `lean-names.ts#forDeclaration`'s order check). A constant is therefore always placed before every function. `def HANDLER : Fn := TsLeanCorpus.….dbl` mentions `dbl`, which Lean has not seen yet: `Unknown identifier TsLeanCorpus.….dbl`.
- Reproduced on `main` @ ac0d64c6: `const dbl = (n: number): number => n * 2; export const HANDLER: (n: number) => number = dbl; export const use = (n: number): number => HANDLER(n)` extracts and emits; `lake env lean` reports the unknown identifier. A constant that mentions a function only inside a lambda body is the same.
- The dependency is recorded by the program index for functions (`emitOrder`) but not for the references a constant makes.

## Findings addressed
- **C10.10** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05:** `forDeclaration` enforces one deterministic emission order, byte-identical on the corpus. The choice is the implementer's, recorded in the handoff: (a) a constant that references a function is placed after the functions it references (the order the check enforces becomes the dependency order, constants without a function reference keep their place first), or (b) it is refused with a located `TSL-E5xx` code. (a) keeps the programs the front accepts; either keeps the committed corpus byte-identical.

## Read first
- `packages/translate/src/translation.ts#emitModule`, `#assembleFunctions`; `packages/translate/src/program.ts#emitOrder`; `packages/translate/src/lean-names.ts` (`orderOf`, `forDeclaration`).

## Deliverables
1. The fix chosen above, in the three files only.
2. `constant-names-function.test.ts` + fixtures (Node vs Lean): a constant naming a function, a constant naming a function through a conditional (`ENABLED ? dbl : undefined`), a constant naming a function inside a lambda body, a chain (a constant naming a function that reads another constant), and the control that a program with no such constant is unchanged.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `check-determinism.mjs --lean`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-names-function.test.ts`. **Deleted:** none. **Kept:** the order rows of `translation.test.ts`.

## Acceptance criteria
- [ ] The shapes elaborate and agree with Node (or are refused, located) — `pnpm exec vitest run packages/translate/test/constant-names-function.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED: the reference is ignored by the order -> KILLED; a constant without a reference moves after the functions -> KILLED by the control (byte-identity).
- [ ] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **A function that reads a constant** keeps the constant before it: the order is a dependency order over both kinds, and a cycle (a constant naming a function that reads that constant) is refused.

## Out of scope
- The line bookkeeping after a multi-line constant (T-OUT-12).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
