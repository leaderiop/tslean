---
id: T-P7-04
title: "Rename to ts-lean and amend the PRD scope (H-3)"
phase: P7
lane: process
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P7-03]
human_gate: H-3
touches:
  - "package.json"
  - "packages/*/package.json"
  - "lakefile.toml"
  - "lean/**"
  - "proof/**"
  - "docs/**"
  - "spec/**"
  - "PRD.md"
  - "README.md"
kpis: []
adrs: []
evidence: []
---

# T-P7-04 — Rename to ts-lean and amend the PRD scope (H-3)

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** critical-path · Human gate: **H-3** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-P7-03](T-P7-03-delete-legacy.md)
> **Unblocks:** [T-P7-05](T-P7-05-docs.md), [T-P7-EXIT](T-P7-EXIT-p7-exit.md), [T-P7-06](T-P7-06-p706-normative.md)

## Goal

With H-3 approved: package names and the CLI binary (`ts-lean`, with an `effect-lean` alias for one release), Lean namespaces, docs, spec and PRD scope (any TypeScript; Effect as an adapter) are renamed and amended. ADR-EL-017 is accepted later, in T-P7-EXIT.

## Why

The product direction changed (user direction 2026-09-25). The name and the PRD should say what the tool is.

## Read first

- [DECISIONS-NEEDED H-3](../../../DECISIONS-NEEDED.md)
- PRD §4 (scope), §9 (non-goals)

## Deliverables

- renames + the PRD amendment **drafted for the human** (the human applies/approves PRD edits) + CCR rows

## Instructions

1. Prepare the PRD amendment as a diff in the handoff log for human review. Don't commit PRD edits without explicit approval.

## Acceptance criteria

- [ ] `pnpm check` exits 0
- [ ] H-3 is recorded as resolved with the date
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Renaming Lean namespaces invalidates proof names referenced in reports. Regenerate the reports.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
