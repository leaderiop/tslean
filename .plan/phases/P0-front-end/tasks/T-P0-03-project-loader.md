---
id: T-P0-03
title: "TS 7 API adapter and project loader with the type-validity gate"
phase: P0
lane: front
status: review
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
  - "spec/README.md"
kpis: [TSL-S1, TSL-P2]
adrs: [ADR-EL-003, ADR-EL-006]
evidence: [EV-19, EV-20]
ccr: CCR-EL-100
---

# T-P0-03 — TS 7 API adapter and project loader with the type-validity gate

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-02](T-P0-02-diagnostics-spans.md), [T-M0-04](../../M0-stabilize/tasks/T-M0-04-fixture-typecheck-gate.md)
> **Unblocks:** [T-P0-04](T-P0-04-origin-registry.md)

## Goal

`withProject({ tsconfig, repoRoot }, use)` opens the program through the only TS-API adapter, partitions diagnostics into **errors** (refuse the file with `TSL-E001`) and **advisory** (recorded), checks required and recommended compiler options, lists the project's own source files, invokes `use` while the API-backed handles are live, and always closes the API process after `use` returns or throws.

## Why

ADR-EL-006: only type-valid input is verified. EV-20 shows the gate must use the diagnostic **category**: Effect LSP plugin suggestions (codes 377xxx) appear as semantic diagnostics on clean projects (qadi: 20 advisory, `tsc` exit 0).

## Read first

- [TS7 cookbook](../../../reference/TS7-API-cookbook.md) (open/close, diagnostics, file filtering)
- [EV-19, EV-20](../../../../.research/evidence/EVIDENCE-LOG.md)
- `node_modules/typescript/dist/api/sync/api.d.ts` (API, Snapshot, Project, Program)

## Deliverables

- `tsapi.ts`: re-exports only what the front-end uses (`API`, `DiagnosticCategory`, `SyntaxKind`, `SymbolFlags`, `TypeFlags`, `skipTrivia`) plus a `withApi(cwd, fn)` helper that closes in `finally`
- `project.ts`: `withProject<T>(input, use: (loaded: LoadedProject) => T): T`, where `LoadedProject` is `{ program, checker, sourceFiles, errors, advisory, options, assumptions, timings }`. The callback is synchronous; `program`, `checker`, AST nodes, symbols and types are API-backed handles valid only during `use` and must not escape it. Required options: `strict: true` (else `TSL-E002`, refuse the project). Recommended options: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` (if absent, record an `Assumption{k:'compilerOption'}`)
- tests: the fixtures project loads and reports **exactly** the errors listed in `fixtures/type-baseline.json` (empty once T-M0-05 lands; no dependency on it); a temp project with a type error gives TSL-E001 for that file only; a synthetic advisory diagnostic (a fake object fed to the partition function) is classified as advisory; checker operations succeed inside `use`; the API process is closed after normal return and when the callback throws

## Instructions

1. `program.getSemanticDiagnostics(file)` takes a **file name** (`DocumentIdentifier`). Passing a SourceFile object crashes with 'Converting circular structure to JSON' (verified, review I3).
2. Implement the partition as a pure function `partitionDiagnostics(diags)` so it can be unit-tested without the API.
3. Filter source files: exclude `program.isSourceFileFromExternalLibrary(sf)` and `isSourceFileDefaultLibrary(sf)`.
4. Record timings (program open, diagnostics) in the result, for the census benchmark (T-P0-13).
5. Implement `withProject` in terms of `withApi`: open the snapshot and construct `LoadedProject`, call `use(loaded)`, and close the API in `finally`. Do not return a disposable session: caller-owned disposal cannot guarantee cleanup, and closing before return invalidates every RPC-backed handle.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/project.test.ts` passes
- [x] `grep -rn "typescript/unstable" packages --include=*.ts` lists only `packages/front/src/tsapi.ts`
- [x] a script run against `../qadi/packages/core/tsconfig.src.json` (if present) reports `errors: 0` and records the advisory count (20 on the **patched** TypeScript with qadi's plugin, EV-20; possibly 0 on a pristine binary; review I4). The count is informative, not a pass condition
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Forgetting `api.close()` leaves Node hanging, and the vitest run times out.
- Returning `LoadedProject` (or any handle reachable from it) from `use` creates a dead proxy after cleanup. All checker/program work, including later origin and lowering calls, stays inside the callback.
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

### 2026-09-26T11:20Z · codex-review-p0-03 · blocked → in-progress
- Did: independently audited the synchronous TS 7 API declarations and reproduced the lifetime failure: a checker call succeeds only while its owning `API` is open and throws `Error: SyncRpcChannel is closed` immediately after `api.close()`.
- Decision: corrected the contract to synchronous `withProject<T>(input, use: (loaded: LoadedProject) => T): T`. `use` receives live `program`/`checker` handles; `withProject` returns the callback result and closes the API in `finally` after normal return or throw. API-backed handles must not escape the callback.
- Rationale: an explicitly disposable session preserves live handles but makes cleanup caller-owned and therefore cannot satisfy the plan's guaranteed-close invariant. Callback scope satisfies both live-handle access and deterministic cleanup.
- Acceptance evidence: `node --experimental-strip-types --input-type=module -e <open fixture project; close API; checker.getTypeAtLocation(node)>` → `Error: SyncRpcChannel is closed` (expected); `node scripts/check-plan.mjs --write && node scripts/check-plan.mjs` → 146 tasks valid.
- Open: implementation may resume after rebasing `tsl/T-P0-03-project-loader` onto this plan correction; do not reintroduce `loadProject` returning API-backed handles or a caller-disposed session.

### 2026-09-26T16:05Z · codex-p0-03 · in-progress → review
- Did: implemented synchronous callback-scoped `withProject<A>` on the sole `withApi` boundary; categorized native diagnostics by `DiagnosticCategory`; converted TypeScript errors to located `TSL-E001` refusals; enforced `strict` with `TSL-E002`; recorded both recommended compiler options as deterministic assumptions; filtered default/external libraries; captured open/diagnostic timings; and documented the lifecycle/category contract under CCR-EL-100. Added six focused tests, including live checker use inside the callback and API closure after both return and throw.
- Acceptance: focused Vitest → 1 file / 6 tests; exact unstable-import grep → only `packages/front/src/tsapi.ts`; local qadi core probe → 42 source files, 0 errors, 0 advisory on the pristine TypeScript binary, open 54.1 ms / diagnostics 115.0 ms; registries → 5 OK; links → 116 OK; CCR → 100 registered / 100 cited; plan → 146 tasks valid; pinned Node 22.22.0 `pnpm check` → exit 0, fixture baseline matched, legacy determinism passed, 56 test files / 293 tests, TsLean and TsLean.Tests built, axiom audit clean, package typecheck passed.
- Evidence: implementation commit `5222ed9`; fixture loader test observed the current 12 diagnostics in 10 files and matched every unique file/TS-code pair in `fixtures/type-baseline.json`; normal and exceptional lifecycle tests each observed exactly one `API.close()` call.
- Deviations: added `spec/README.md` to `touches` because PROTOCOL §8 requires every normative spec change to register its reserved CCR there; the file is append-only and may need conflict-preserving renumbering during review rebase.
- Open: none. Generated dashboard and untracked Lean build outputs were restored/removed after the full gate. Next: an independent reviewer should rebase, preserve concurrent append-only spec history, rerun every acceptance command, and review the callback lifetime boundary before approval.

### 2026-09-26T16:09Z · codex-review-p0-03 · review → approved
- Did: independently reviewed the callback-scoped API boundary, diagnostic category partitioning, located refusals, strict/recommended-option handling, source-file filtering, timings, normative diagnostic contract, and all six focused tests. `program`/`checker` work occurs while the API is live; `withApi` closes exactly once in `finally` after both normal return and callback throw.
- Acceptance: `pnpm vitest run packages/front/test/project.test.ts` → 1 file / 6 tests passed; unstable-import grep → every match is in `packages/front/src/tsapi.ts`; qadi core probe → 42 source files, 0 errors, 0 advisory; registry/link/CCR gates → 5 registries, 116 links, 100 registered/cited; `node scripts/check-plan.mjs` → 146 tasks valid; `git diff --check` → exit 0; `pnpm check` → exit 0 (47 deterministic fixtures plus qadi, 56 test files / 293 tests, TsLean builds and 4-file/90-declaration axiom audit clean, package typecheck passed).
- Scope: the diff contains exactly this task file and its five declared implementation/spec paths. CCR-EL-100 remains unique after rebase; append-only spec history required no renumbering.
- Findings: none.
- Open: none. Approved for final full-gate rerun and fast-forward merge.
