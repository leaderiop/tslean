---
id: T-P6-37
title: "A source file under `@ts-nocheck` is never verified: refuse it"
phase: P6
lane: front
status: in-progress
owner: wf36-impl-T-P6-37
claimed_at: 2026-12-02T13:28:33Z
size: S
priority: normal
depends_on: [T-P6-04]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/ts-nocheck.test.ts"
  - "packages/front/test/fixtures/ts-nocheck/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-279
---

# T-P6-37 — a file the checker skips is refused

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-04 (wf25 implementer and reviewer, deviation 5, 2026-12-01); filed by the orchestrator.

## Goal

A TypeScript or JavaScript source file carrying the `@ts-nocheck` pragma is not type-checked, even under `strict` and `checkJs`, so its declarations carry no type guarantee. Today nothing in `packages/front/src` looks at it (only `@ts-ignore`/`@ts-expect-error` are scanned, as trust assumptions in `trust.ts`), so such a file extracts like a checked one. That breaks ADR-EL-006's premise that every extracted declaration comes from a type-valid program. After this task, a project source file under `@ts-nocheck` is refused with a registered TSL code that names the file, and none of its declarations is extracted.

## Instructions

1. Detect the pragma the way the checker does: read TypeScript's own parse of it (`SourceFile.checkJsDirective`, `enabled: false`), not a text scan, so placement and comment forms match what TypeScript skips. Declaration files (`.d.ts`) and files outside the project's sources are out of scope.
2. Choose the refusal level and justify it in the handoff: project-level next to TSL-E007 (T-P6-04's `javaScriptCheckErrors` in `project.ts`) or per module. Register the code in `spec/components/008-tsl-diagnostics.md`, add the rule to `spec/subset/002-supported-subset-v1.md` (TYPE-IN group), and add a CCR line to `spec/README.md`'s Change History cell (append-only).
3. Tests in `packages/front/test/ts-nocheck.test.ts`: a `.ts` and a `.js` (`checkJs: true`) file under `// @ts-nocheck`, with a type error the checker would otherwise report, are refused with the code and file; the same file with `// @ts-check` or no pragma behaves as today; a `@ts-nocheck` that TypeScript ignores (not in the leading comments) is not refused.
4. Census: the generality corpus should not change (`node scripts/tsl-census.mjs --corpus generality --check` exits 0). If it does change, add `.reports/tsl/census/generality/**` to `touches` (§8 R1) and explain it.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/ts-nocheck.test.ts` green
- [ ] `npx vitest run packages/front` green
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` exits 0
- [ ] implementer mutations: removing the check, or inverting `enabled`, fails a test
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- `@ts-ignore`/`@ts-expect-error` (already trust assumptions).
- `allowJs` without `checkJs` (TSL-E007, T-P6-04).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P6-04's review, deviation 5 (the reviewer confirmed it is real and applies to TypeScript files too).
