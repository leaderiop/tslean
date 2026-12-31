---
id: T-P6-772
title: "An error of ts-lean in the types or codecs of one declaration ends the translation of the whole project"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-770]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/defects.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/test/a-defect-refuses-one-declaration.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-772 — An error of ts-lean in the types or codecs of one declaration ends the translation of the whole project

> **Filed under PROTOCOL §16** (O9) by obj-O9, as the part of T-P6-770 that is larger than it.

## Goal
An error of ts-lean while it writes the type, the codec or the canonical shape of one declaration refuses that type with `TSL-E599` and what uses it with `TSL-E507`, and the rest is translated.

## Why
An error in the body of a function or a constant (T-P6-464) or in its entry of the oracle (T-P6-770) refuses that declaration alone. An error in `emitTypes`, `codecBlock`, the shapes, the externals, the layout or the link still ends the run (EL-COMP-008, `TSL-E599`, *Not covered*). No program that shows it is known today: this is read in `translation.ts`, not run.

## What makes it larger than T-P6-770, and what it could hide
- Those passes walk a whole module or program, so the error does not say whose it is. Each needs a place where one declaration is named.
- A type has no way to be refused in `translate()` today: its users would have to be refused through the link, those in other modules too.
- A shape is shared by several types. An error there belongs to each of them. If only the first is refused, the others name a shape that is not written, and Lean shows that as a fault of the program.

## Scope
1. Types and codecs: the declaration is named, refused `TSL-E599`, and its users `TSL-E507`.
2. Shapes and externals: the same where each declaration that shares the item can be named. Otherwise the run ends as today.
3. It stays loud: `defects`, exit code 4, never counted as judged.

## Acceptance criteria
- [ ] A row for a planted error in a type and in a codec: that type and its users are refused, another declaration is emitted, the defect is listed
- [ ] A row for a shape that two types share
- [ ] The Lean files of these programs are accepted by the real Lean compiler
- [ ] No recorded program changes (`compare-outputs`)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
