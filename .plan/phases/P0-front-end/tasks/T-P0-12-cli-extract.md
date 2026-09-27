---
id: T-P0-12
title: "`ts-lean extract` CLI"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T23:35:21Z
size: S
priority: normal
depends_on: [T-P0-11, T-P0-10]
human_gate: null
touches:
  - "packages/cli/src/main.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/test/extract.test.ts"
  - "package.json"
kpis: []
adrs: []
evidence: []
---

# T-P0-12 — `ts-lean extract` CLI

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-11](T-P0-11-tsir-serialize-determinism.md), [T-P0-10](T-P0-10-effects-trust.md)
> **Unblocks:** [T-P0-13](T-P0-13-census-v2.md), [T-P0-14](T-P0-14-corpus-parity.md), [T-P0-16](T-P0-16-bdd-extract.md)

## Goal

`pnpm ts-lean extract --project <tsconfig> [--out dir] [--json]` prints located diagnostics (`file:line:col: TSL-E### …`), writes TSIR, and exits 0 (all extracted), 1 (some refused), or 2 (project refused: ill-typed/options).

## Why

It's the first user-visible entry point of the new pipeline, needed by the census, the corpus goldens and BDD scenarios.

## Read first

- `src/cli.ts` (the legacy CLI's argument style and exit codes, to stay familiar)

## Deliverables

- `packages/cli/src/main.ts` (a dispatcher that auto-loads `commands/<name>.ts`, so later subcommands add a file without touching shared code; review B4) and `commands/extract.ts`; a root `package.json` script `"ts-lean": "node --experimental-strip-types packages/cli/src/main.ts"`
- tests invoking the CLI as a child process on a temp project

## Instructions

1. Parse args without dependencies (the same style as `src/cli.ts`).
2. The summary line format is stable: `extract: <n> declarations, <x> extracted, <r> refused, <e> error diagnostics`.

## Acceptance criteria

- [ ] `pnpm ts-lean extract --project fixtures/tsconfig.json --out /tmp/tsir` exits 0 or 1 with the summary line
- [ ] `pnpm vitest run packages/cli` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Exit codes are part of the contract (BDD scenarios assert them). Document them in `--help`.

## Out of scope

- translate/verify subcommands (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
