---
id: T-M0-02
title: "Pin TypeScript, Node, record the Lean pin and the TypeScript patch policy"
phase: M0
lane: process
status: in-progress
owner: codex-a
claimed_at: 2026-09-26T07:32:44Z
size: S
priority: normal
depends_on: [T-M0-01]
human_gate: H-9
touches:
  - "package.json"
  - "pnpm-lock.yaml"
  - ".node-version"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-M4]
adrs: []
evidence: [EV-12, EV-21]
ccr: CCR-EL-093
---

# T-M0-02 — Pin TypeScript, Node, record the Lean pin and the TypeScript patch policy

> **Status:** `in-progress` · **Size:** S · **Lane:** process · **Priority:** normal · Human gate: **H-9** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-04](T-M0-04-fixture-typecheck-gate.md), [T-M0-11](T-M0-11-workspace-skeleton.md), [T-P0-15](../../P0-front-end/tasks/T-P0-15-legacy-bridge-ts7.md), [T-P1-01](../../P1-lean-core/tasks/T-P1-01-lake-setup.md), [T-M0-14](T-M0-14-ci-alignment.md)

## Goal

`typescript` is pinned **exactly** (`7.0.2`), the Node version is pinned in `.node-version`, and the Lean toolchain pin (`4.34.0`) is documented as deliberate. The local TypeScript binary is patched by `@effect/tsgo` (`tsc --version` → `7.0.2+effect-tsgo.0.45.0`), and the H-9 decision on that patch (keep it pinned via a reproducible postinstall, or remove it and re-baseline) is implemented and documented.

## Why

`package.json` has `"typescript": "^7.0.2"`. The TS 7 API used by the new front-end is labelled *unstable* (R-2), so a caret range can silently change checker behaviour. SEC-006 in the PRD requires pinned and audited toolchain dependencies. The `.ts`-direct execution model needs a Node version with type stripping (H-8). Review I4: the checker used locally isn't the lockfile's binary, while CI (`pnpm install --frozen-lockfile`) runs the pristine one. EV-20's 377xxx advisories exist only with the patch plus qadi's plugin.

## Read first

- `package.json`
- `lean-toolchain`
- [02-options §TS 7 native API](../../../../.research/02-options-compared.md)
- [DECISIONS-NEEDED H-7, H-8](../../../DECISIONS-NEEDED.md)

## Deliverables

- `package.json`: `"typescript": "7.0.2"` (exact)
- `.node-version` containing the H-8 decision (default recommendation `22.22.0`)
- a DoD 'Recorded gaps'/toolchain note citing the pins, plus a CCR row

## Instructions

1. Run `node_modules/.bin/tsc --version`. If it shows `+effect-tsgo`, apply the H-9 decision: (a) keep it, by making the patch reproducible (a `postinstall` running `effect-tsgo patch`, pinned) and documenting it; or (b) remove it (`pnpm install --force`) and re-run the fixture typecheck to re-baseline.
2. Change the specifier to exact `7.0.2`. Run `pnpm install` and confirm the lockfile changes only in the specifier line(s) (`git diff pnpm-lock.yaml`).
3. Create `.node-version` with the H-8 value. If H-8 is unresolved, use the running version (`node --version`) and mark the task `needs-human` before review.
4. In `spec/process/definitions-of-done.md`, add a short 'Toolchain pins' note (TypeScript 7.0.2 exact, Node, Lean 4.34.0 with its reason: `Std.WP` not yet released, EV-21). Bump the Document Control revision and cite a new CCR-EL row in `spec/README.md` (template T-15).
5. Run the spec gates and `pnpm check`.

## Acceptance criteria

- [ ] `node -p "require('typescript/package.json').version"` prints `7.0.2`
- [ ] `grep '"typescript"' package.json` shows `"7.0.2"` with no caret
- [ ] `node spec/scripts/check-ccr.mjs` exits 0
- [ ] `node_modules/.bin/tsc --version` matches the H-9 decision, and the DoD note says which
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't upgrade Lean here: that's H-7 / T-P1-11.
- `pnpm install` may need network access. If it isn't available, record that and ask for human help rather than editing the lockfile by hand.

## Out of scope

- Adding new dependencies (fast-check, z3-solver: their own tasks)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
