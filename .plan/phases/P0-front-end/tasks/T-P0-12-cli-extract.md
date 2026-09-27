---
id: T-P0-12
title: "`ts-lean extract` CLI"
phase: P0
lane: front
status: review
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

### 2026-09-28T00:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/cli/src/main.ts` — dispatcher that discovers `commands/<name>.ts` at runtime (readdirSync + dynamic import), prints top-level help with the command list, exit 2 on unknown command (review B4: new subcommands add a file, no shared-code edits). `packages/cli/src/commands/extract.ts` — `ts-lean extract --project <tsconfig> [--out dir] [--json]` with `--help` documenting the exit-code contract (0 all extracted / 1 some refused / 2 project refused); dependency-free arg parsing; passes a repoRoot-relative tsconfig path to `extractProgram` (front stores the raw path in `project.tsconfig`, which the TSIR RelPath schema requires to be relative); prints located diagnostics `file:line:col: TSL-E### …` from `program.diagnostics`, or JSON with `--json`; writes TSIR via `writeProgram`; stable summary line `extract: <n> declarations, <x> extracted, <r> refused, <e> error diagnostics`. `packages/cli/src/node-cli.d.ts` — ambient Node stubs (fs/url/os/child_process/process/ImportMeta.dirname) following the workspace's tiny-stub pattern, avoiding names other packages' `@ts-expect-error` directives rely on staying undeclared (`existsSync`, `node:path.relative`). `packages/cli/test/extract.test.ts` — 4 child-process tests (help/missing-project/extract-exit-0/refused-exit-1) on temp projects. Root `package.json` script `ts-lean`. `packages/front/package.json` — one subpath export `./write.ts` so the CLI can reach `writeProgram`.
- Acceptance: `pnpm ts-lean extract --project /tmp/t012/tsconfig.json --out /tmp/t012/tsir` → exit 0, wrote `index.tsir.json` + `program.tsir.json`, summary line printed; refused fixture (`class C { constructor(public x: number) {} }`) → exit 1, 2× TSL-E121 diagnostics located `index.ts:1:18`; `pnpm vitest run packages/cli/test/extract.test.ts` → 4 passed; `pnpm check` → exit 0 (72 files / 489 tests, all Lean + axiom gates green); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P0-12-extract-cli`; commits `d296dd0` (start) + HEAD (implementation).
- Deviations: `packages/front/package.json` +1 subpath export (`./write.ts`) — outside `touches`, but the smallest possible seam: front's `index.ts` exports `extractProgram` but not `writeProgram`, and editing front's `index.ts` would collide with T-P0-04's in-flight work. No CCR: additive package.json export, no normative change.
- Open: none. T-P0-13 / T-P0-14 / T-P0-16 unblocked.
- Next: census/corpus/BDD tasks can shell out to `pnpm ts-lean extract` and assert on the summary line and exit codes.
