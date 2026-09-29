---
id: T-P2-14
title: "Lean output determinism gate"
phase: P2
lane: translate
status: done
owner: omp-translate-08
claimed_at: 2026-09-29T10:10:00Z
size: S
priority: normal
depends_on: [T-P2-09]
human_gate: null
touches:
  - "scripts/check-determinism.mjs"
  - "scripts/check-steps/78-lean-determinism.mjs"
  - "scripts/gen-corpus-lean.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S6]
adrs: []
evidence: []
ccr: CCR-EL-144
---

# T-P2-14 — Lean output determinism gate

> **Status:** `done` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

`check-determinism --lean` translates the corpus twice in separate processes and fails on any byte difference in the generated Lean or source maps.

## Why

TSL-S6 covers every generated artefact, not just TSIR (review missing-task T-P2-14).

## Read first

- `scripts/check-determinism.mjs`

## Deliverables

- the mode + step

## Instructions

1. —

## Acceptance criteria

- [x] the step passes; a scratch nondeterminism makes it fail
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T11:00Z · omp-translate-08 · claimed → review
- Did: `scripts/check-determinism.mjs --lean [--self-test]` and `scripts/check-steps/78-lean-determinism.mjs`; `buildCorpus({ reverse })` option in `scripts/gen-corpus-lean.mjs`; DoD merge-gate 33 (planned reservations 33-38 -> 34-39), CCR-EL-144. Stacked on branch `tsl/T-P2-08-source-maps` (the gate compares the 47 `*.sourcemap.json`, which that task introduces); merge T-P2-08 first.
- Layout finding: the task speaks of generated Lean "and source maps" as if per-module `Types/Funs` directories; reality is one `.lean` per module written by `gen-corpus-lean.mjs` (the emitter's three per-module files are merged), plus `External.lean`, `Shapes.lean`, the root and the maps. The gate compares the whole generated file set (97 files: 47 modules, 47 maps, External, Shapes, root), including the file NAMES.
- Acceptance: `node scripts/check-determinism.mjs --lean` -> exit 0, "97 generated files (47 source maps) byte-identical across two processes"; `--lean --self-test` -> exit 0 (injected difference detected); `pnpm check` -> exit 0 (one earlier run failed only on a load-induced 5 s timeout of `front/test/lower-gen.test.ts`, passes alone; rerun exit 0); `gen-corpus-lean --check` and `gen-tsir-goldens --check` twice -> byte-identical; `lake build TsLeanCorpus` -> success; `check-lean-axioms TsLeanCorpus` -> clean; red gate demonstrated (below).
- Evidence (red gate, each reverted with `git checkout`, tree clean afterwards): (1) `Math.random()` appended to the generated header in `emit.ts` -> `lean-determinism: 47 file(s) differ` (all module files), step 78 status 1; (2) `new Date(0).toLocaleString()` in the header (TZ/locale dependent) -> 47 files differ; (3) a module-visiting counter in the header (order dependent) -> 46 files differ (only the reversed pass sees other numbers); (4) `salt: Math.random()` in `buildSourceMap` -> only the 47 `.sourcemap.json` differ, step 78 status 1. Without injection the reversed order, other TZ/locale/TMPDIR produce identical bytes, so the corpus translation is order-, clock- and locale-independent today.
- Deviations: second pass is perturbed (TZ, locale, TMPDIR, reversed module order) rather than a plain re-run: stronger than the task text requires and it exercises hidden inputs; the plain re-run property is implied.
- Open: the gate covers the translator over the committed TSIR goldens; TSIR extraction determinism is step 71 and golden freshness step 72.
- Next: none.

### 2026-09-29T07:10Z · omp-reviewer · review → done
- Reviewed: diff = `scripts/check-determinism.mjs --lean [--self-test]`, step 78, the `buildCorpus({ reverse })` option, DoD gate 33 (planned reservations 33-38 → 34-39; `check-dod-table`: 33 gate rows, 20 step modules agree), CCR-EL-144 (spec/README rev 1.146, DoD rev 1.96). Rebased on main after T-P2-08 merged (the stacked T-P2-08 commit dropped as already applied); no CCR or gate-number collision.
- Re-ran: `check-determinism --lean` → 97 files (47 maps) byte-identical, 2.2 s; `--lean --self-test` → injected difference detected; `--tsir` pass; lake build of the four targets exit 0; `check-lean-axioms` clean (TsLean/TsLeanCorpus/TsLeanProofs); generators `--check` twice exit 0; spec gates + check-plan exit 0; `pnpm check` exit 0 (step 78 ran), after two runs that failed only on 5 s vitest timeouts at load 140-260.
- Red gates re-verified by the reviewer (each reverted with `git checkout`, tree clean, `gen-corpus-lean --check` identical afterwards): (1) `Math.random()` in the emitter `header()` → 47 files differ, step 78 status 1; (3) a module-visiting counter in `header()` → 46 files differ (the reversed pass sees other numbers), gate red.
