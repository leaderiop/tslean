---
id: T-M0-11
title: "pnpm workspace skeleton for the new packages"
phase: M0
lane: front
status: review
owner: codex-a
claimed_at: 2026-09-26T07:47:35Z
size: M
priority: critical-path
depends_on: [T-M0-02, T-M0-13, T-M0-10a]
human_gate: null
touches:
  - "pnpm-workspace.yaml"
  - "package.json"
  - "pnpm-lock.yaml"
  - "tsconfig.base.json"
  - "packages/*/package.json"
  - "packages/*/tsconfig.json"
  - "packages/*/src/index.ts"
  - "packages/*/test/smoke.test.ts"
  - "packages/tsconfig.json"
  - "vitest.config.ts"
  - "scripts/check-steps/60-typecheck-packages.mjs"
kpis: [TSL-M4]
adrs: [ADR-EL-002, ADR-EL-004]
evidence: []
---

# T-M0-11 — pnpm workspace skeleton for the new packages

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-M0-02](T-M0-02-pin-toolchains.md), [T-M0-13](T-M0-13-check-steps.md), [T-M0-10a](T-M0-10a-adrs-batch-a.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P0-01](../../P0-front-end/tasks/T-P0-01-tsir-schema.md)

## Goal

Six empty packages (`tsir`, `front`, `translate`, `drt`, `smt`, `cli`) exist as a pnpm workspace. Their smoke tests run in `pnpm test`, they type-check with TS 7 under the strict/erasable config, and legacy `pnpm check` is unaffected.

## Why

The new pipeline is built beside the legacy one (strangler fig, ARCHITECTURE §5). The package boundaries enforce the Charon-style split and keep TypeScript API churn contained (ADR-EL-004, ADR-EL-002). This is on the critical path into P0.

## Read first

- [ARCHITECTURE §2–§3](../../../ARCHITECTURE.md)
- [CONVENTIONS §1–§2](../../../CONVENTIONS.md)
- `vitest.config.ts`
- `scripts/run-check.mjs`

## Deliverables

- `pnpm-workspace.yaml` (`packages: ["packages/*"]`)
- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `noEmit`, `module`/`moduleResolution: nodenext`, **`target: esnext`** (review B7: `effect`'s `.d.ts` needs esnext lib types)
- per package: `package.json` (`@ts-lean/<name>`, `private: true`, `type: module`, `exports: {".": "./src/index.ts"}`, deps via `workspace:*` following ARCHITECTURE §3), `tsconfig.json` extending the base, `src/index.ts` exporting a `VERSION` constant, `test/smoke.test.ts`
- `packages/tsconfig.json` as an **include-based** config (`extends: ../tsconfig.base.json`, `include: ["*/src/**/*.ts", "*/test/**/*.ts"]`) and a root script `typecheck:packages` = `tsc -p packages/tsconfig.json`. **Not** a `files: []` + `references` solution file: `tsc -p` on one exits 0 even when a package has type errors (verified, review B6)
- `vitest.config.ts` include extended with `packages/*/test/**/*.test.ts`
- a check-step module running `typecheck:packages`

## Instructions

1. Create the files. Keep `effect` as the only runtime dependency of `@ts-lean/tsir`, and `typescript` only in `@ts-lean/front` (a workspace dependency on the root-installed 7.0.2).
2. Run `pnpm install`. Confirm `node -e "import('@ts-lean/tsir').then(m => console.log(m.VERSION))"` works from `packages/cli` (workspace resolution).
3. Run `pnpm test` (smoke tests plus all legacy tests) and `pnpm typecheck:packages`.
4. Add check-step `60-typecheck-packages.mjs`.

## Acceptance criteria

- [x] `pnpm typecheck:packages` exits 0
- [x] `pnpm vitest run packages` → 6 smoke tests pass
- [x] `pnpm check` exits 0 (legacy intact)
- [x] `grep -rn "from \"typescript" packages --include=*.ts | grep -v packages/front` is empty
- [x] injecting `const x: number = "s"` into a package source makes `pnpm typecheck:packages` exit non-zero (describe it; revert)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `erasableSyntaxOnly` forbids `enum`, `namespace` and parameter properties. Node type stripping would fail on them at runtime anyway.
- The vitest config uses `isolate: false` and `fileParallelism: false`. Package tests must not leak global state.

## Out of scope

- Any real implementation (P0…)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T07:57Z · codex-root (takeover from codex-a) · in-progress → review
- Did: added the six-package pnpm workspace, strict include-based package typecheck, dependency boundaries, package smoke tests, and the `60-typecheck-packages` check step; took over final verification after the original implementer exhausted workspace credits.
- Acceptance: Node 22.22.0 `pnpm typecheck:packages` → exit 0; `pnpm vitest run packages` → 6 smoke tests passed; TypeScript import boundary grep → no imports outside `packages/front`; injected `const x: number = "s"` → typecheck failed with TS2322 and was reverted; workspace import resolution → `@ts-lean/tsir` loaded; full `pnpm check` → exit 0, 52 files / 255 tests.
- Evidence: implementation commit `c35c6b9`; check step `scripts/check-steps/60-typecheck-packages.mjs`.
- Deviations: implementation was produced by codex-a and finalized by codex-root after that agent hit its workspace-credit limit; no scope change.
- Open: none.
- Next: independent reviewer must rebase current main, rerun the injected-error check and full Node 22.22.0 gate, then merge only if the package graph and scope remain exact.

### 2026-09-26T08:05Z · codex-r · review → approved
- Did: independently rebased onto main `905b8b5` and reviewed the exact six-package workspace graph, package metadata/exports/configs, strict include-based aggregate config, root scripts, Vitest inclusion, append-only typecheck step, workspace import resolution, and TypeScript import boundary. Corrected the task record's stale visible status and unticked acceptance boxes after independently satisfying them.
- Acceptance: fresh review worktree under Node 22.22.0: `pnpm typecheck:packages` → exit 0; `pnpm vitest run packages` → 6 files / 6 smoke tests passed; exact graph/config assertion over all six package manifests/configs → exit 0; CLI-workspace `import('@ts-lean/tsir')` → `0.0.0`; TypeScript import boundary search outside `packages/front` → empty; injected `const reviewTypecheckCanary: number = "s"` in `packages/tsir/src/index.ts` → typecheck exited 1 with TS2322, then reverted and clean typecheck passed; `node scripts/check-plan.mjs` → 146 tasks valid; `git diff --check main...HEAD` → exit 0; full `pnpm check` → 52 test files / 255 tests passed and the `60-typecheck-packages` step passed.
- Evidence: reviewed rebased implementation commit `bdbabf4`; package graph is tsir→effect, front→tsir/typescript, translate/drt/smt→tsir, cli→front/translate/drt/smt/tsir; aggregate config includes every package source/test file.
- Deviations: none.
- Open: none.
- Next: fast-forward merge under the main mutex, mark T-M0-11 done, regenerate the tracker, commit, and remove the task/review worktrees.
