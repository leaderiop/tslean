---
id: T-P6-654
title: "An annotation above a function whose name has a letter outside ASCII is refused, naming a part of the name"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T22:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-654 — `//@ ensures` above `export function größe`

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. Found by the reviewer of T-P6-635 and T-P6-636; main has it too.

## Goal
A `//@` block belongs to the declaration below it, whatever letters its name has.

## Why
`packages/front/src/specs.ts` (`declName`) reads the name with the pattern `[A-Za-z_$][\w$]*`. For `größe` it finds `gr`, and the annotation is refused with TSL-E261, which names `gr`. It is never a false theorem: the annotation is refused, not given to another function.

## Instructions
1. Take the name from the syntax tree (the declaration that begins on the line after the block) and not from a pattern over the text.
2. Look at the other forms that the pattern reads or misses: `export default async function`, a name written with an escape (`\u0061`), a name on the next line.

## Acceptance criteria
- [ ] Rows with `größe`, a name in another script and an escaped name: the annotation is read, red before the change.
- [ ] The annotations that are refused today for another cause stay refused, with the full name in the message.
- [ ] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
