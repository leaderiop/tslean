---
id: T-OUT-18
title: "A module constant that reads a constant declared after it (`export const C = LATER; export const LATER = 5`) is emitted although Node throws a ReferenceError at module load"
phase: OUT
lane: translate
status: in-progress
owner: impl-out18
claimed_at: 2026-10-10T20:41Z
size: S
priority: critical-path
depends_on: [T-OUT-15]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-232
decision: [D-05]
findings: [C10.15]
fulfils: []
relates: [T-OUT-15, T-OUT-13, T-OUT-16, T-OUT-17]
---

# T-OUT-18 — A constant that reads a constant declared after it

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-15 review (`[reviewer-out15]`). Soundness: Lean accepts a module that Node refuses to load. Pre-existing on `main`; T-OUT-15 closed only the through-a-function half.

## Goal
A module constant whose initialiser reads (directly, or through a chain of constants and total pure functions) a constant of the same module that starts after it is a located refusal (`TSL-E502`, detail naming the later constant and the temporal dead zone), because JavaScript throws a `ReferenceError` when the module loads. Constants read in declaration order are unchanged.

## Why
- Reproduced on `main` (verified 2026-10-10, scratch probe: `extractProgram` + `translate` + real Lean + Node):
  - `export const C: number = LATER; export const LATER: number = 5` -> Node: `ReferenceError: Cannot access 'LATER' before initialization` (load exit 3). The front end does not refuse (TS2448 is not a refusal), `translate` emits both (`C:emitted,LATER:emitted`), real Lean elaborates (exit 0).
  - `export const C = LATER; export const D: number = C + 1; export const LATER = 5` -> the same, with `D` following `C`.
  - Control, declaration order `LATER`, `C`, `D`: Node loads (exit 0), all emitted.
- T-OUT-15's TDZ rule lives in `funs.ts#evaluationBlocker`, which (a) runs only for a constant whose emission needs bindings, so `C = LATER` (a pure term) never reaches it, and (b) states "Constants it reads are not followed", so `D = C + 1` is judged on its own. It refuses only a constant that reaches a later declaration through a function. The direct constant-to-later-constant read, and the chain, need the same rule.
- T-OUT-13's `emitOrder` (`program.ts`) puts every constant that reaches a function after the functions and orders constants callee-first, which hides the TDZ: Lean accepts what Node rejects. The refusal must therefore use the SOURCE order (`span.start`), not the emit order.

## Findings addressed
- **C10.15**: closed by Deliverables.

## Decision
- **D-05:** the check belongs in the translator next to `emitOrder`/`evaluationBlocker` (the front end has no refusal for it and the TSIR holds the spans). Where exactly (a walk in `emitConstant` that runs for every constant, before the bindings branch; or a `ProgramIndex` query beside `emitOrder`) is the implementer's, recorded in the handoff. A constant that is refused makes every declaration that reads it `TSL-E507`, as for any refused constant.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker` (the `declared after` rule and the `decl.kind === "constant"` skip), `#emitConstant`; `packages/translate/src/program.ts#emitOrder`; the T-OUT-15 handoff (finding (2), TDZ) and review (gap (a)); `packages/translate/test/constant-calls-function.test.ts` (`late-constant`, `late-function`).

## Deliverables
1. The rule, applied to every constant (pure-term or binding initialiser): refuse when the initialiser reaches, over `call`/`value` edges and through constants and functions, a constant of the same module whose span starts after the reading constant. Cross-module reads cannot be in a dead zone (import cycles are `TSL-E511`).
2. Tests in `constant-calls-function.test.ts` + fixtures, Node vs real Lean: the direct read, the chain `D = C + 1`, a read through a function (still refused as before), the declaration-order control (emitted, Lean value equals Node's), a self-read (`export const S = S + 1`, Node: ReferenceError; refusal or `TSL-E500`, whichever exists today stays). Each refused fixture is asserted to fail to load in Node.
3. Interplay: a hoisted `function` declared below stays T-OUT-16's; do not change that rule here.

## Instructions
1. Reproduce (above). 2. Test first (the fixtures must fail on `main`), then the fix. 3. `pnpm exec vitest run packages/translate`; the five `scripts/gen-*.mjs --check`; `pnpm check` once. 4. A new spawning test file would need `vitest.config.ts` SPAWNING_TESTS: this task extends the already registered test file instead.

## Tests replaced (deleted / moved)
- **New at the interface:** the rows above in `constant-calls-function.test.ts`. **Kept:** the T-OUT-15 rows (`late-constant`, `late-function`, `cycle`).

## Acceptance criteria
- [ ] The refused shapes fail to load in Node and are `TSL-E502` located at the reading constant; the control agrees with Node in real Lean — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10 (span comparison `>` vs `>=`, the chain step, the pure-term path, the cross-module exemption).
- [ ] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] Sweep: `main` vs branch over the fixture projects; every newly refused constant is shown to be a Node load failure.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- Do not judge by emit order: `emitOrder` is callee-first on purpose (T-OUT-13) and would make every case look fine.
- If spec 008's `TSL-E502` wording must change, amend `touches` and `depends_on` per §6.3 first (spec 008 and `spec/README.md` are touched by other open tasks; V8).

## Out of scope
- The hoisted-function exemption (T-OUT-16); model failures (T-OUT-17); over-refusal of library-using callees (T-OUT-19).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T21:10Z · impl-out18 · claimed (plan amendment, PROTOCOL §6.3)
- Why: the check refuses a pure-term constant (`C = LATER`) that the `TSL-E502` row of spec 008 does not describe (it speaks of a fallible initialiser), so the row must change: `spec/components/008-tsl-diagnostics.md` and the `spec/README.md` Change History are added to `touches`, and CCR-EL-232 is reserved (CCR-EL-231 is T-CHK-16's). `program.ts` stays listed but is not expected to change (the check lives in `funs.ts`).
