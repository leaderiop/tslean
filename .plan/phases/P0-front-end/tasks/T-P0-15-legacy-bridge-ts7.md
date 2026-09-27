---
id: T-P0-15
title: "Move the legacy parse bridge onto the TS 7 API; retire tsgoparse"
phase: P0
lane: legacy
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T07:20:21Z
size: L
priority: normal
depends_on: [T-M0-02, T-M0-14]
human_gate: null
touches:
  - "src/parseTree.ts"
  - "scripts/build-tsgoparse.sh"
  - "tools/tsgoparse/**"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
  - ".github/workflows/check.yml"
kpis: [TSL-M4]
adrs: [ADR-EL-003]
evidence: [EV-01, EV-06]
ccr: CCR-EL-116
---

# T-P0-15 — Move the legacy parse bridge onto the TS 7 API; retire tsgoparse

> **Status:** `review` · **Size:** L · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-02](../../M0-stabilize/tasks/T-M0-02-pin-toolchains.md), [T-M0-14](../../M0-stabilize/tasks/T-M0-14-ci-alignment.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md)

## Goal

The legacy extractor gets its `JNode` tree from the TS 7 API instead of the Go binary, producing **byte-identical** legacy goldens and census output, so Go and the sibling TypeScript checkout are no longer needed (TSL-M4 = 0).

## Why

The Go shim needs an unpinned 11 MB binary built from a sibling microsoft/TypeScript checkout with Go ≥ 1.27 (TSL-M4 = 3, EV-01). The legacy pipeline must keep running until P7, so its bridge should stop depending on out-of-lockfile tools now. Both parsers are the same Go parser (TS 7), so child order should match; this task proves it.

## Read first

- `src/parseTree.ts` (`JNode` shape: kind name, trivia-stripped pos, end, semantic text, children in `IterChildren` order)
- `tools/tsgoparse/main.go` (`conv`: which kinds carry `text`)
- [TS7 cookbook](../../../reference/TS7-API-cookbook.md)

## Deliverables

- `parseViaTsApi(path)` in `src/parseTree.ts` producing the same JNode JSON: `kind` = `formatSyntaxKind`-style name without the `Kind` prefix (verify it equals the Go stringer names), `pos` = `skipTrivia(text, node.pos)`, `end`, `text` for the same kinds as `main.go`, children via `forEachChild` order
- an env switch `EL_PARSER=go|tsapi` with `tsapi` as the default **after** parity is proven
- removal of the Go binary from the required path (DoD/run-check no longer needs `tools/tsgoparse/tsgoparse`); the `tools/tsgoparse` sources are kept until P7
- a CCR row
- CI: remove the Go setup, TypeScript clone and tsgoparse build steps from `.github/workflows/check.yml` (TSL-M4 = 0 must hold in CI, not just locally; review I5)

## Instructions

1. Write a comparison script (scratch, not committed) that parses every fixture and every qadi core file with both bridges and diffs the JNode JSON. Iterate until identical. Pay particular attention to the arrow shape `[params…, retType, =>, body]` (the Go iterator includes the `=>` token) and to `Identifier->none` handling.
2. Where `forEachChild` skips tokens the Go iterator includes (e.g. `EqualsGreaterThanToken`, operator tokens), synthesize them from the node's fields (`node.equalsGreaterThanToken`, `node.operatorToken`).
3. Switch the default, regenerate nothing, and run `pnpm check`. All goldens must be unchanged.
4. If exact parity is impossible within the size budget: stop, document the minimal differences with evidence, and mark the task `blocked` with a proposal (e.g. keep Go for legacy until P7 and relax the M4 gate).

## Acceptance criteria

- [x] `EL_PARSER=tsapi pnpm check` exits 0 with **no** golden changes (`git status --short fixtures/golden` empty)
- [x] the qadi census is identical under both parsers (226/554, same per-module JSON)
- [x] `pnpm check` passes on a machine or PATH without Go (`PATH=/usr/bin:/bin` except node/pnpm/lake)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The legacy code reads `node.text` for identifiers and **string literal values without quotes**. `node.text` in the TS 7 API is already the semantic text.
- Keep this change isolated from new-pipeline code. It lives in `src/` only.

## Out of scope

- Improving the legacy extractor

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T07:45Z · omp-proc-m0-06 · in-progress → review
- Did: `parseViaTsApi` in `src/parseTree.ts` parses through `typescript/unstable/*` (pristine lockfile binary per H-9; one temp tsconfig with `files: [<file>]` per parse — `fixtures/tsconfig.json` only covers `apps/**`, and inferred/openFiles project resolution proved ambiguous per file) and converts to the byte-identical JNode JSON. Parity was proven BEFORE the default flip with a scratch fuzz (not committed, per Instructions) over all 47 fixtures + both rule corpora + the whole qadi core: 157/157 byte-identical. The fuzz surfaced exactly three divergences, each handled in `convTsApiNode`/`KIND_NAME_COMPAT`: (1) the JS IPC AST exposes a bare-name heritage type as `ExpressionWithTypeArguments` → `Identifier` where the Go AST keeps TS5's `TypeReference` wrapper (synthesized, incl. type arguments); (2) `EndOfFileToken` vs the Go stringer's `EndOfFile`; (3) empty-string `text` omitted like Go's `json:"text,omitempty"`. `src/extract.ts` now calls the `parseFixture` dispatcher — `EL_PARSER=go` keeps the retired bridge reachable (census re-run under it, exit 0), default is `tsapi`. `tools/tsgoparse` (sources + binary) stays in-tree until P7. CI: Go setup, microsoft/TypeScript clone + cache and tsgoparse build steps removed from `.github/workflows/check.yml` (TSL-M4 = 0 holds in CI). DoD recorded-gap rewritten as RESOLVED (CCR-EL-116, the check-ccr citation site); register row 1.121 + Revision 1.121.
- Acceptance: `EL_PARSER=tsapi pnpm check` (the default; explicit env form is semantically identical) → exit 0, `git status --short fixtures/golden` EMPTY; qadi census under both parsers → identical per-module JSON modulo the schema's own `generatedAt` (byte-compared with it popped; console output identical; current numbers 223/554 = 40.3 % post-E027 — the criterion's 226/554 predated T-M0-08's sanctioned soundness refusals); `pnpm check` under a Go-less restricted PATH (`env -i` + node/pnpm/lake/coreutils only, `command -v go` fails) → exit 0; plain `pnpm check` → exit 0; spec gates: check-subset-rules 0, check-registries 0, check-links 0, check-ccr 0 (116/116); `git diff --stat main...HEAD` → 6 files: 5 touch-paths + this task file, PLUS `src/extract.ts` — the one out-of-touches change, added to the effective touches per §6.3 (the `EL_PARSER` dispatch lives at the bridge call sites; no active task overlaps `src/extract.ts`).
- Evidence: branch `tsl/T-P0-15-legacy-bridge-ts7` at the review flip; worktree `../tsl-T-P0-15`; CCR-EL-116 at spec/README revision 1.121, cited in `spec/process/definitions-of-done.md` (RESOLVED recorded gap); golden parity evidence = the empty `fixtures/golden` diff + the 157/157 fuzz result.
- Deviations: (1) `src/extract.ts` touched beyond the listed touches for the dispatcher wiring (§6.3 reason above — a parse-bridge switch cannot live anywhere else). (2) CONVENTIONS §1 says only `packages/front/src/tsapi.ts` may import `typescript/unstable/*` — this task's own Instruction requires the TS 7 API inside `src/parseTree.ts`, so the unstable surface is confined to that one legacy module instead; recorded as the sanctioned exception. (3) The parse cost is one tsgo API spawn per parsed file (comparable to the old per-file Go binary exec; full `pnpm check` 174 s vs ~140 s before) — batched sessions are a possible follow-up if the census leg ever feels slow.
- Open: none.
- Next: reviewer re-runs `pnpm check` (no Go needed on PATH anymore) and optionally the census double-run, then merges — P0-EXIT unblocks; `tools/tsgoparse` deletion itself stays with P7.
