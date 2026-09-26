---
id: T-P0-03
title: "TS 7 API adapter and project loader with the type-validity gate"
phase: P0
lane: front
status: blocked
owner: codex-p0-03
claimed_at: 2026-09-26T10:55:30Z
size: M
priority: critical-path
depends_on: [T-P0-02, T-M0-04]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/project.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S1, TSL-P2]
adrs: [ADR-EL-003, ADR-EL-006]
evidence: [EV-19, EV-20]
ccr: CCR-EL-100
---

# T-P0-03 — TS 7 API adapter and project loader with the type-validity gate

> **Status:** `blocked` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-02](T-P0-02-diagnostics-spans.md), [T-M0-04](../../M0-stabilize/tasks/T-M0-04-fixture-typecheck-gate.md)
> **Unblocks:** [T-P0-04](T-P0-04-origin-registry.md)

## Goal

`loadProject({ tsconfig, repoRoot })` opens the program through the only TS-API adapter, partitions diagnostics into **errors** (refuse the file with `TSL-E001`) and **advisory** (recorded), checks required and recommended compiler options, lists the project's own source files, and always closes the API process.

## Why

ADR-EL-006: only type-valid input is verified. EV-20 shows the gate must use the diagnostic **category**: Effect LSP plugin suggestions (codes 377xxx) appear as semantic diagnostics on clean projects (qadi: 20 advisory, `tsc` exit 0).

## Read first

- [TS7 cookbook](../../../reference/TS7-API-cookbook.md) (open/close, diagnostics, file filtering)
- [EV-19, EV-20](../../../../.research/evidence/EVIDENCE-LOG.md)
- `node_modules/typescript/dist/api/sync/api.d.ts` (API, Snapshot, Project, Program)

## Deliverables

- `tsapi.ts`: re-exports only what the front-end uses (`API`, `DiagnosticCategory`, `SyntaxKind`, `SymbolFlags`, `TypeFlags`, `skipTrivia`) plus a `withApi(cwd, fn)` helper that closes in `finally`
- `project.ts`: `loadProject` returning `{ program, checker, sourceFiles, errors, advisory, options, assumptions }`. Required options: `strict: true` (else `TSL-E002`, refuse the project). Recommended options: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` (if absent, record an `Assumption{k:'compilerOption'}`)
- tests: the fixtures project loads and reports **exactly** the errors listed in `fixtures/type-baseline.json` (empty once T-M0-05 lands; no dependency on it); a temp project with a type error gives TSL-E001 for that file only; a synthetic advisory diagnostic (a fake object fed to the partition function) is classified as advisory; the API process is closed even when the callback throws

## Instructions

1. `program.getSemanticDiagnostics(file)` takes a **file name** (`DocumentIdentifier`). Passing a SourceFile object crashes with 'Converting circular structure to JSON' (verified, review I3).
2. Implement the partition as a pure function `partitionDiagnostics(diags)` so it can be unit-tested without the API.
3. Filter source files: exclude `program.isSourceFileFromExternalLibrary(sf)` and `isSourceFileDefaultLibrary(sf)`.
4. Record timings (program open, diagnostics) in the result, for the census benchmark (T-P0-13).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/project.test.ts` passes
- [ ] `grep -rn "typescript/unstable" packages --include=*.ts` lists only `packages/front/src/tsapi.ts`
- [ ] a script run against `../qadi/packages/core/tsconfig.src.json` (if present) reports `errors: 0` and records the advisory count (20 on the **patched** TypeScript with qadi's plugin, EV-20; possibly 0 on a pristine binary; review I4). The count is informative, not a pass condition
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Forgetting `api.close()` leaves Node hanging, and the vitest run times out.
- `declarations[].path` and some file names come back lower-cased on macOS (EV-18). Never use them for output paths; map them back through `program.getSourceFileNames()`.

## Out of scope

- Lowering anything

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T11:00Z · codex-p0-03 · in-progress → blocked
- Did: built a minimal loader spike matching the stated return shape, with `withApi(... finally api.close())`, fixture/error/advisory/strict-option tests, and timings. The focused suite passed 5/5 before the lifetime probe.
- Evidence: after `const p = loadProject(...)` returned, invoking `p.checker.getTypeAtLocation(node)` failed immediately with `SyncRpcChannel is closed`. The TS 7 `Program`/`Checker` objects are RPC proxies owned by the `API`; closing the API before returning makes the mandated `{ program, checker, ... }` result unusable for T-P0-04 and later lowering tasks.
- Blocker: the task simultaneously requires `loadProject` to return live `program`/`checker` handles and to always close the API process before returning. Both cannot hold for the synchronous TypeScript 7 API.
- Recommendation: amend the contract to callback-scoped `withProject(input, use)` (recommended), passing `{ program, checker, ... }` to `use` while the API is live and closing it in `finally`; alternatively return an explicitly disposable session and move the close obligation to the caller. The former preserves the stated always-close invariant.
- Open: requires plan-owner confirmation of the lifetime contract. No implementation or normative spec changes are retained; only this blocked-state evidence remains on the task branch.
