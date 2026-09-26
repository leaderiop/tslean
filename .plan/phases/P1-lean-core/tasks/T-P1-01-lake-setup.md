---
id: T-P1-01
title: "Lake libraries, test harness and the axiom gate"
phase: P1
lane: lean
status: in-progress
owner: codex-p1-01
claimed_at: 2026-09-26T10:37:33Z
size: S
priority: normal
depends_on: [T-M0-02, T-M0-13, T-M0-10b]
human_gate: null
touches:
  - "lakefile.toml"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-steps/50-lake-tslean.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
kpis: [TSL-S5]
adrs: [ADR-EL-007]
evidence: []
---

# T-P1-01 — Lake libraries, test harness and the axiom gate

> **Status:** `in-progress` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-M0-02](../../M0-stabilize/tasks/T-M0-02-pin-toolchains.md), [T-M0-13](../../M0-stabilize/tasks/T-M0-13-check-steps.md), [T-M0-10b](../../M0-stabilize/tasks/T-M0-10b-adrs-batch-b.md)
> **Unblocks:** [T-P1-02](T-P1-02-jsresult.md)

## Goal

`lake build TsLean` builds a new library (alongside `EffectLean`), `lean/TsLean/Tests.lean` hosts `#guard` tests, and `node scripts/check-lean-axioms.mjs <Lib>` fails if any declaration in the library depends on anything beyond `propext`, `Classical.choice`, `Quot.sound`, or if `sorry`/`axiom`/`admit`/`native_decide` appears in the sources.

## Why

TSL-S5 (0 axioms) is a hard gate from the first commit (KPI-19). The library must exist before any generated code can import it (ADR-EL-007).

## Read first

- `lakefile.toml`
- `scripts/run-check.mjs` (how `lake` is invoked: `~/.elan/bin/lake`)
- [Lean carrier notes](../../../reference/LEAN-carrier-notes.md)

## Deliverables

- `lakefile.toml`: `[[lean_lib]] name = "TsLean" srcDir = "lean"` (root `TsLean`)
- `lean/TsLean.lean` (imports submodules as they appear)
- `lean/TsLean/Tests.lean`
- `scripts/check-lean-axioms.mjs`: generates a temp Lean file that imports the library and runs `#print axioms` for every theorem/def in the `TsLean` namespace (list them via a `lean --run` metaprogram or `#eval` over the environment), parses the output, and scans sources for forbidden tokens **outside comments** (`--` and `/- -/`); a plain `\b(axiom|sorry)\b` grep matches prose like 'no axiom here' (review minor)
- check-step modules: `lake build TsLean` + the axiom check
- `lean/TsLean/Tests.lean` is an import-only aggregator. Every test module is added to it as an append-only import line (PROTOCOL §8)

## Instructions

1. Keep `EffectLean` untouched.
2. For enumerating declarations, a small `#eval` in a generated file that walks `(← getEnv).constants` filtered by the `TsLean` prefix is fine. Print names, then `#print axioms` each.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLean` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] adding a `theorem bad : False := sorry` in a scratch copy makes the check exit 1 (describe it in the handoff)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Stay on `leanprover/lean4:4.34.0` (the repo pin). Upgrades go through H-7.

## Out of scope

- Library content

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
