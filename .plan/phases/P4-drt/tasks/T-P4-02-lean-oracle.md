---
id: T-P4-02
title: "Lean oracle generation"
phase: P4
lane: drt
status: in-progress
owner: omp-drt-p402
claimed_at: 2026-09-29T19:25:03Z
size: L
priority: critical-path
depends_on: [T-P4-01, T-P2-09]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "lean/TsLeanCorpus/**/Oracle.lean"
  - "lakefile.toml"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/support/node-oracle.d.ts"
  - "packages/translate/test/fixtures/oracle/**"
  - "packages/translate/package.json"
  - "pnpm-lock.yaml"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/check-steps/80-lake-oracle.mjs"
  - "spec/components/009-drt-encoding.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-153
---

# T-P4-02 — Lean oracle generation

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P4-01](T-P4-01-value-encoding.md), [T-P2-09](../../P2-translator/tasks/T-P2-09-corpus-lean.md)
> **Unblocks:** [T-P4-05](T-P4-05-drt-gate.md)

## Goal

For each translated module, the translator emits `Oracle.lean` with a `main` that reads JSON lines `{fn, args}` on stdin and writes `{ok: v} | {throw: v} | {fail: reason}` (plus flushes), and `lakefile.toml` gets an executable target that links all module oracles into one dispatch binary.

## Why

The oracle is the Lean side of every DRT comparison. It must run the **same** definitions the proofs are about (no `implemented_by` substitutes).

## Read first

- `packages/translate` emit entry
- Lake executables (`[[lean_exe]]`)

## Deliverables

- `oracle.ts` (dispatch table + per-type ToTslValue/FromTslValue instances)
- the lake exe target `[[lean_exe]] name = "tsl-oracle"` with an explicit `root` (review minor)
- tests: the oracle answers a hand-written request for a corpus function

## Instructions

1. Divergence (`none`) can't be observed by running, because the process hangs. The DRT runner applies a timeout per call and classifies it `div?` (out-of-model, reported separately).
2. Keep the oracle process alive across requests (don't spawn per case).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build tsl-oracle` exits 0
- [ ] `echo '{"fn":"…","args":[…]}' | .lake/build/bin/tsl-oracle` prints the expected line
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `partial_fixpoint` definitions compile to executable code. Verify one runs (and a known-divergent one times out) in the test.

## Out of scope

- The comparison (T-P4-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
