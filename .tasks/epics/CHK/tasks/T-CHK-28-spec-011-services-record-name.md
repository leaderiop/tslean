---
id: T-CHK-28
title: "Spec 011 names the synthesized services record Services<Keys>-<12 hex>, as T-CHK-11 made it"
phase: CHK
lane: adapters
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-CHK-11, T-P5-05]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-003]
evidence: []
ccr: null                     # reserve in the claim commit (spec text changes)
decision: [D-09]
findings: [C09.28]
fulfils: []
relates: [T-CHK-11]
---

# T-CHK-28 — Spec 011 says `Services<Keys>-<12 hex>`

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CHK-11 implementer's gap (1). **Checked first:** `rg --hidden "Services<Keys>"` finds the stale text only in `spec/components/011-effect-adapter.md:393` and T-CHK-11's handoff; no open task fixes it. `depends_on: [T-P5-05]` is the V8 order on `spec/components/011-effect-adapter.md` and `spec/README.md` (T-P5-05 is a todo `.plan` task that edits both; if it is claimed first, wait; if this one is, T-P5-05 gains the edge by a plan commit).

## Goal
Line ~393 of spec 011 describes the record `Services<Keys>-<12 hex>`: the digest of the structural key (port key, mapped operations type, optional, exactness), so two ports under one key with different shapes get two records and the id never depends on traversal order.

## Why
T-CHK-11 (merged) made the record identity structural (`packages/front/src/adapters/effect.ts#servicesRecord`, `registerAnonymousRecord`); the spec row still gives the bare name.

## Findings addressed
- C09.28: closed.

## Decision
- D-09 (record identity by structure). Documentation only.

## Read first
`spec/components/011-effect-adapter.md:393` and neighbours, T-CHK-11's handoff (Did, servicesRecord attacks), `spec/README.md` Change History conventions, PROTOCOL §8 (CCR numbering; reserve one above all used).

## Deliverables
- The spec 011 row updated (and any other sentence naming the bare `Services<Keys>`; `rg -n "Services<" spec`), a new revision row in `spec/README.md` citing the reserved CCR, the component's own revision header bumped as its convention requires.

## Interface
Documentation only.

## Instructions
1. Reserve the CCR in the claim commit. 2. Edit the row and bump revisions. 3. Run the spec gates.

## Tests replaced (deleted / moved)
- None.

## Acceptance criteria
- [ ] `rg -n 'Services<Keys>[^-]' spec` → no match
- [ ] `node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs`, `check-doc-examples.mjs` exit 0 (cite exit codes)
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Keep every existing Change History entry; renumber only your own on a rebase conflict (T-RUN-04 precedent).

## Out of scope
- The digest in user-facing diagnostic text and the untestable E108 guard (T-CHK-11 gaps 2 and 3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
