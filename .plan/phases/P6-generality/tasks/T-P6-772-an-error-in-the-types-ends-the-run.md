---
id: T-P6-772
title: "An error of ts-lean in the types or codecs of one declaration ends the translation of the whole project"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T07:43Z
size: M
priority: normal
depends_on: [T-P6-770]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/defects.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/monotone.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/an-error-in-each-stage.test.ts"
  - "packages/translate/test/support/planted.ts"
  - "packages/cli/test/a-defect-is-loud.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - "docs/cli.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-772.md"
  - "packages/translate/test/mutation-type-decls-audit.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-772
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
4. Conditions of the coordinator (2026-12-31): the error refuses everything that depends on the item, never less. Where the dependents are not exactly known, the run ends as today, with a text that names the declaration or the file. The refused names are counted. A seam that throws at each of the six stages tests it. A stage that would need a large change stays loud, with the reason written down.

## Acceptance criteria
- [ ] A row for a planted error in a type and in a codec: that type and its users are refused, another declaration is emitted, the defect is listed
- [ ] A row for a shape that two types share
- [ ] The Lean files of these programs are accepted by the real Lean compiler
- [ ] No recorded program changes (`compare-outputs`)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T07:43Z · obj-O9 · claimed
- Branch `tsl/T-P6-772`, on ca631ba12 (T-P6-770, in review), on the coordinator's order.
