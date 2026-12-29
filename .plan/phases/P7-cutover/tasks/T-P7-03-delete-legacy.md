---
id: T-P7-03
title: "Delete the legacy pipeline and withdraw legacy specs"
phase: P7
lane: legacy
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P7-02]
human_gate: null
touches:
  - "src/**"
  - "tools/tsgoparse/**"
  - "scripts/build-tsgoparse.sh"
  - "lean/EffectLean/**"
  - "proof/Proof/**"
  - "fixtures/golden/*.elir.json"
  - "fixtures/golden/*.lean"
  - "fixtures/golden/*.map.json"
  - "lakefile.toml"
  - "spec/components/002-effect-ir-v1.md"
  - "spec/subset/**"
  - "spec/README.md"
  - "docs/**"
  - "spec/scripts/**"
  - "scripts/*.mjs"
  - "tests/**"
  - "features/**"
  - "fixtures/assumptions/**"
  - ".github/workflows/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P7-03 — Delete the legacy pipeline and withdraw legacy specs

> **Status:** `todo` · **Size:** M · **Lane:** legacy · **Priority:** critical-path
> **Depends on:** [T-P7-02](T-P7-02-repoint-gates.md)
> **Unblocks:** [T-P7-04](T-P7-04-rename.md), [T-P7-05](T-P7-05-docs.md)

## Goal

Legacy code, goldens, the Lean library and proofs are removed. `spec/components/002` (ELIR) and the subset docs are marked **Withdrawn** (IDs kept, EL-PROC-01 §3), each pointing to its successor (TSIR 005, the semantics docs 006/007/012). The docs are updated.

## Why

Two pipelines forever means two sources of truth. Withdrawal, not deletion, keeps the ID history valid.

## Read first

- EL-PROC-01 §3 (withdrawn identifiers keep their numbers)
- `spec/README.md` register

## Deliverables

- the deletions + withdrawal notes + CCR rows

## Instructions

1. Find every importer of legacy code first: `git grep -l -E "src/(extract|emitLean|elir|parseTree|report|cli|effect-adapter)"` (spec/scripts, scripts, tests, features, CI; review I15). Migrate or delete each one in the same change.
2. Do it in two commits: (1) withdraw specs and docs, (2) delete code. Run `pnpm check` after each.
3. `scripts/g3-pack.mjs` goes too: it wrote the evidence of a gate that is closed (T-P6-557, T-P6-566). Its reason in `NO_TEST_NEEDED` of `scripts/lib/gate-rules.mjs` goes with it, and that of `build-tsgoparse.sh`.

## Acceptance criteria

- [ ] `pnpm check` exits 0
- [ ] `git grep -n "parseViaTsgo\|extractModule\|EffectLean"` finds only withdrawn-doc mentions
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The census history (`.reports/pilot/`) is evidence. Keep it.

## Out of scope

- The rename (T-P7-04)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
