---
id: T-P7-05
title: "Documentation set for ts-lean"
phase: P7
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P7-03, T-P7-04]
human_gate: null
touches:
  - "docs/**"
  - "README.md"
kpis: []
adrs: []
evidence: []
---

# T-P7-05 — Documentation set for ts-lean

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-P7-03](T-P7-03-delete-legacy.md), [T-P7-04](T-P7-04-rename.md)
> **Unblocks:** [T-P7-EXIT](T-P7-EXIT-p7-exit.md)

## Goal

`docs/` covers Getting started (any TS project), the semantics summary (numbers, strings, identity, ownership, async, Effect), unsupported features with `TSL-E` codes, claim levels, writing proofs with `TsLean.Spec`, and DRT/SMT usage. The top-level README describes ts-lean.

## Why

The harness DOCS practices: the docs are the user-facing projection of the spec.

## Read first

- the `.harness/06-docs-writing/` practices
- spec components 005–013

## Deliverables

- the docs set

## Instructions

1. Every code block in docs is executed or type-checked by an existing gate where possible.

## Acceptance criteria

- [ ] `node spec/scripts/check-links.mjs` exits 0
- [ ] a reviewer followed Getting started on a fresh temp project successfully (logged)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
