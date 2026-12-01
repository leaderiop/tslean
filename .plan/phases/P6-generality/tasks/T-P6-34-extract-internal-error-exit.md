---
id: T-P6-34
title: "`ts-lean extract` reports an internal error it catches as a project refusal (exit 2) instead of `ts-lean internal error` (exit 1)"
phase: P6
lane: front
status: in-progress
owner: wf27-impl-T-P6-34
claimed_at: 2026-12-01T09:02:35Z
size: S
priority: normal
depends_on: [T-P6-28]
human_gate: null
touches:
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/test/extract-internal-error.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-34 — extract keeps internal errors apart from refusals

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-28's review (wf24, 2026-12-01); filed by the orchestrator.

## Goal

`ts-lean extract` exits 2 with `project refused` only for a `ProjectRefused`. Any other exception caught around `extractTypeValid` / `tsirGoldenFiles` is reported as `ts-lean internal error: <message>` on stderr, exit 1, nothing written: the same convention `ts-lean analyze` and `claims` use (spec 010 §7, `CLAIMS_INTERNAL`).

## Why

`packages/cli/src/commands/extract.ts:88-97`: after the `ProjectRefused` branch, the fallback prints `extract: project refused: <message>` and returns 2. A front-end defect (the class T-P6-28 fixed: a thrown TypeError in instance naming) therefore looks like a refusal of the user's project. That hides defects from the crash-freedom gate and from users, and it miscounts a crash as an honest refusal.

## Read first

- `packages/cli/src/commands/extract.ts` (both `catch` blocks; the second, around `staleTsirFiles`, is a user-facing refusal of the output directory and stays exit 2)
- `packages/cli/test/extract-crash-freedom.test.ts` (T-P6-28): how it detects a crash; it must still distinguish crash from refusal after this change
- how `analyze` reports `ts-lean internal error` (spec 010 §7)

## Instructions

1. Test first: inject a throwing extractor (or a module path that makes the front throw a plain `Error`) and assert exit 1 and stderr `ts-lean internal error:`; assert a `ProjectRefused` still exits 2 with its diagnostics.
2. Change the fallback branch only. Keep the `staleTsirFiles` refusal as it is.
3. Check that `extract-crash-freedom.test.ts` still passes and that its crash detection still works with the new message (amend it under §6.3 if it matched the old text).

## Acceptance criteria

- [ ] `npx vitest run packages/cli/test/extract-internal-error.test.ts packages/cli/test/extract-crash-freedom.test.ts` → exit 0
- [ ] an injected plain `Error` → exit 1, `ts-lean internal error:`; a `ProjectRefused` → exit 2, unchanged output
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Other commands' error handling.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- From T-P6-28's reviewer open item (a).
