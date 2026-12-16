---
id: T-P2-157
title: "`ts-lean verify` dependency closure: a Lean matcher shared by two declarations (`<decl>.match_N`) is not a corpus dependency of the declaration that reuses it"
phase: P2
lane: evidence
status: in-progress
owner: wf91-impl-T-P2-157
claimed_at: 2026-12-16T07:15:01Z
size: S
priority: normal
depends_on: [T-P0-76]
human_gate: null
touches:
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/fixtures/lean/audit-source-token.scenario.json"
  - "packages/cli/test/fixtures/lean/broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/project-introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/project-sorry.scenario.json"
  - "packages/cli/test/fixtures/lean/skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/sorry-proof.scenario.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-157 — Shared Lean matchers are not corpus dependencies in the verify report

> **Found by:** wf77-impl-T-P0-76 (2026-12-15), while regenerating the corpus verify report for T-P0-76.

## Goal

The `deps` of a declaration row in `.reports/tsl/verify/report.json` list only the corpus declarations its Lean definition really uses: a matcher auxiliary that Lean shares between two declarations of a module (`containsValue.match_1`, reused by `lengthOf`) is followed through, never recorded as a dependency on the declaration whose name it carries.

## Why

T-P0-76 emits a constructor test of an `unknown` local as `match v with | .arr xs => … | _ => …`. Lean generates one matcher per distinct match shape and reuses it: in `TsLeanCorpus.Apps.JsonPredicates`, `lengthOf` uses `TsLeanCorpus.Apps.JsonPredicates.containsValue.match_1`. The introspection closure (`packages/cli/src/lean/introspect.ts`, `closure`) records every corpus constant it reaches, and `verify.ts` maps `containsValue.match_1` to `containsValue` (`entryOf` strips suffixes), so the report gained the row edge `v:apps/json-predicates.ts#lengthOf` → `v:apps/json-predicates.ts#containsValue` (T-P0-76's report diff). The edge is an over-approximation (a theorem about `lengthOf` now also reaches `containsValue`'s assumptions and model fault): sound, but not precise, and every new match form the translator emits can add more such edges. The digest claims part did not change for T-P0-76.

## Read first

- `packages/cli/src/lean/introspect.ts` (`closure`, `reach`), `packages/cli/src/commands/verify.ts` (row `deps`, theorem `reach`), `packages/cli/src/pipeline/locate.ts` (`entryOf`).
- Lean: `Lean.Meta.isMatcherCore env n` (a matcher auxiliary).

## Deliverables

- `closure` follows a matcher auxiliary's definition but does not insert it into `deps`.
- A test (`packages/cli/test/verify-matcher-deps.test.ts`) with two declarations that share a matcher, pinning that neither lists the other.
- The regenerated report and digest (R3: the claims part compared against `main`, every change justified).

## Acceptance criteria

- [ ] `v:apps/json-predicates.ts#lengthOf` has no dependency on `containsValue` in the regenerated report — `jq '.declarations[] | select(.id=="v:apps/json-predicates.ts#lengthOf") | .deps' .reports/tsl/verify/report.json` → `[]`
- [ ] the new test passes, and fails when the matcher filter is removed (implementer mutation)
- [ ] digest regenerated (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`, gate `packages/cli/test/verify.test.ts`), claims-part changes justified
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A matcher's definition can itself reference corpus constants only through its motive and alternatives, which are arguments at the use site: following it must not drop a real dependency of the caller.

## Out of scope

- Changing what the translator emits (T-P0-76 owns the match form).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
