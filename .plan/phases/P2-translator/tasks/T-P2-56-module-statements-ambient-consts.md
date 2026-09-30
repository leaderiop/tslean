---
id: T-P2-56
title: "A module-level statement that is not a declaration (`W.A = 5`, `Object.defineProperty(G, …)`) is refused on its own while the constants it changes and every reader stay extracted, and a `declare const k = \"q\"` is extracted as a program constant (SILENT: Lean reads the initial / ambient value, Node the changed one or throws)"
phase: P2
lane: front
status: in-progress
owner: claude-impl-p256
claimed_at: 2026-09-30T12:00:00Z
size: M
priority: critical-path
depends_on: [T-P2-50]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/module-statements/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-S1, TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-176
---

# T-P2-56 — Module-level statements and ambient constants

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path (silent wrong meaning)
> **Found by:** the T-P2-50 review (claude-reviewer-p250, 2026-09-30), reviewer probes (extract → emit → real Lean vs fresh Node) on the T-P2-50 branch. Pre-existing, independent of property keys.

## Goal

No extracted declaration reads a module value that a statement the pipeline does not model can change, and no extracted declaration reads a value the program does not define. A module whose top level runs code the pipeline does not model is refused as a whole (or every declaration that can observe that code is), located; an ambient declaration is never a program constant.

## Why (measured, real pipeline)

1. **Module-level statements.** `lowerModuleStatement` (`packages/front/src/lower/module.ts`) turns every statement that is not an import, export, type, class, function or variable statement into an outcome `v:<file>#unknown-<kind>` `refused` TSL-E230, with no diagnostic pushed (unlocated), and lowers the rest of the module as if the statement did not run:

   ```ts
   const M: { readonly A: number } = { A: 1 }
   const W: { A: number } = M
   W.A = 5
   export const aliasTopVal = (n: number): number => M.A + n
   ```

   `M`, `W`, `aliasTopVal` are `extracted`; Lean `aliasTopVal 0` is `1`, Node `5` (3/3 rows disagree, the module elaborates). Same with `Object.defineProperty(G, "A", { get: () => "p" })` over `const G = { A: "q" as const }`: every reader of `G.A` reads `"q"` in Lean and `"p"` in Node. Any call at the top level (`init()`, `registry.set(…)`) can do the same through a function.

2. **Ambient constants.** `declare const kdi = "q"` (an ambient declaration with a literal initializer, legal TypeScript) is lowered by `lowerModuleConst` as the program constant `"q"`; `export const ambientVal = (n) => (kdi === "q" ? n : -1)` is `extracted` and Lean returns `n`, while Node throws `ReferenceError: kdi is not defined` (nothing defines it at run time). `declare const kd: "q"` (no initializer) is refused TSL-E230, correctly, and its readers E217.

## Instructions

1. A module-level statement the lowering does not model is a located refusal (push the diagnostic at the statement), and it refuses every declaration of its module that can observe its effects — simplest sound rule: every value declaration of the module and, through TSL-E217, their users (or the module as a whole). An expression statement with no effect a declaration can observe may be admitted only if the rule is stated and tested.
2. A variable statement, function, enum or class under a `declare` modifier (or inside `declare namespace`/`declare module`/`declare global`) is ambient: never a program constant; its readers are refused (TSL-E217 or a registered ambient code), located.
3. Rows against Node in real Lean (the two probes above, a top-level call mutating through a function, `Object.defineProperty`), each refused or agreeing; red on main. The corpus stays byte-identical unless a corpus module has such a statement (then regenerate with the generators and the verify digest, and explain).

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-p250 · created
- Probes (reviewer scratchpad fixture, T-P2-50 branch after the review fixes): `aliasTopVal` (3/3 wrong, elaborates), `definedGetter` (3/3 wrong), `ambientVal` (Lean returns, Node throws). A computed key reading such a constant is refused since the T-P2-50 review (keys follow `const` initializers and refuse ambient ones), but a plain value read is not. Added to T-P2-EXIT's depends_on (a silent divergence class, TSL-S2).
