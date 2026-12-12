---
id: T-P0-74
title: "Template literal types over string parameters (`PermissionKey` = `${string}:${string}`) are refused TSL-E110: decide and implement their mapping"
phase: P0
lane: front
status: in-progress
owner: wf47-impl-T-P0-74
claimed_at: 2026-12-12T01:20:09Z
size: M
priority: normal
depends_on: [T-P0-31]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/template-literal-string-keys.test.ts"
  - "packages/front/test/fixtures/template-literal-string-keys/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-295
---

# T-P0-74 — Template literal string keys (TSL-E110)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** wf43-impl-T-P0-31 (2026-12-11), after T-P0-31 made `Role<string>` a declaration.

## Goal

`fixtures/apps/permission-support.ts` declares `type PermissionKey<TResource extends string = string, TAction extends string = string> = \`${TResource}:${TAction}\``. Every declaration whose type mentions it is refused TSL-E110 ("template literal type"): `permissionKey__str_str`, and since T-P0-31 `apps/iterative-role-names.ts#flattenPermissions` and `#flattenAll` (return type `ReadonlySet<PermissionKey>`); in the qadi census, `Role.ts#flattenPermissions` and `#flattenAll` moved from TSL-E118 to TSL-E110 in T-P0-31. Decide, with evidence, how a template literal type whose holes are all `string` maps (for example to `str` with the pattern recorded as an assumption or a refinement, or a refusal kept with a narrower message), and implement it.

## Why

T-P0-31's acceptance named the three `iterative-role-names` functions; its implementation removed their TSL-E118, and the refusals left are not generic-interface work (T-P0-31 handoff). T-P2-24 (the 15 IterativeRoleNames theorems) waits on them.

## Read first

- `packages/front/src/types.ts` (`facts.has("templateLiteral")` in `mapType`); ADR-EL-005; ADR-EL-006 (soundness of a widened input domain: a DRT generator must not produce strings outside the pattern).
- T-P0-31 handoff (`.plan/phases/P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md`).

## Acceptance criteria

- [ ] `permissionKey__str_str`, `apps/iterative-role-names.ts#flattenAll` no longer refused TSL-E110 (extracted, or refused with a code that names the remaining gap); the mapping decision is recorded with its soundness argument
- [ ] regenerated TSIR goldens → Lean corpus → digest (R3), qadi census (check-step 71) and DRT pin (check-step 80) in the same change
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A template literal type is a strict subset of `string`: mapping it to `str` widens a parameter's domain, so DRT inputs and proofs would range over strings TypeScript rejects.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
