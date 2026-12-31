---
id: T-P6-731
title: "Three programs that we call translated and that Lean refuses: a generator that writes a local of its function, the tag of an Option in a type predicate, a file named nul.ts"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: "2026-12-30T23:22Z"
size: M
priority: critical-path
depends_on: [T-P6-722, T-P6-742]
human_gate: null
touches:
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/test/**"
  - "packages/front/test/**"
  - "scripts/lean-of-recordings.mjs"
  - "tests/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-731 — Three programs that Lean refuses

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6. Found by T-P6-722, whose `scripts/lean-of-recordings.mjs` lets Lean compile every recorded program and every fixture project.

## Goal
Lean accepts these declarations, or the translator refuses them by name.

## Why
They are called translated and are not. Nothing false is claimed of them: the build fails.
- `packages/front/test/fixtures/mutation-stmt-gen`, `assignsOuter`: the function of `Effect.gen` writes `let n` of the function around it. The text assigns `n` inside a lambda, and Lean says "Variable `n` cannot be mutated". JavaScript shares the variable, so a copy would be wrong when it is read after the effect has run: refuse it, unless the write cannot be seen.
- `packages/front/test/fixtures/library-container-names/merged`, `isMySome` and `isOptionZ`: `x is MySome => x._tag === "Some"` on an `Option` gives `x._tag`, and the Lean `Option` has no such field. The same test outside a predicate to an heir of `Some` is translated; find what differs.
- `packages/front/test/fixtures/refused-writer-forms/nul.ts`: the module is named `….Nul`, and Lean 4.34 refuses it: "module name is not portable: 'Nul' is a reserved file name on some operating systems". `scripts/lean-of-recordings.mjs` does not see it, because it joins the modules of a program in one text.

## Instructions
1. For the names, take the list from Lean's own check (`con`, `prn`, `aux`, `nul`, `com1`…, `lpt1`…, in any case) and look at every part of a module name, folders too.
2. Take the two entries of `REFUSED` in `scripts/lean-of-recordings.mjs` out, and let the script name a module that Lean would refuse for its name.

## Acceptance criteria
- [ ] Each of the three is accepted by Lean or refused by name, with a row that was red before
- [ ] `REFUSED` names only the types that are too large, and the script is green
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
