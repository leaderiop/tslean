---
id: T-P0-15
title: "Move the legacy parse bridge onto the TS 7 API; retire tsgoparse"
phase: P0
lane: legacy
status: claimed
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

> **Status:** `todo` · **Size:** L · **Lane:** legacy · **Priority:** normal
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

- [ ] `EL_PARSER=tsapi pnpm check` exits 0 with **no** golden changes (`git status --short fixtures/golden` empty)
- [ ] the qadi census is identical under both parsers (226/554, same per-module JSON)
- [ ] `pnpm check` passes on a machine or PATH without Go (`PATH=/usr/bin:/bin` except node/pnpm/lake)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The legacy code reads `node.text` for identifiers and **string literal values without quotes**. `node.text` in the TS 7 API is already the semantic text.
- Keep this change isolated from new-pipeline code. It lives in `src/` only.

## Out of scope

- Improving the legacy extractor

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
