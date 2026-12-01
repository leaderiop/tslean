---
id: T-P0-69
title: "Module-state rule precision (T-P2-56): five qadi lookup constants are refused TSL-E244 because a refused Effect initializer's reach writes something — make the write/reach analysis precise enough to keep them, soundly"
phase: P0
lane: front
status: in-progress
owner: wf19-impl-T-P0-69
claimed_at: 2026-12-01T05:01:18Z
size: M
priority: normal
depends_on: [T-P2-56, T-CHK-13]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/front/test/fixtures/module-statements/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-261
---

# T-P0-69 — Module-state rule precision

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-56 reviewer (2026-09-30), extracting qadi core (`packages/core/tsconfig.src.json`, whole project, `ts-lean extract --json`) on main and on the T-P2-56 branch.

## Goal

The EL-COMP-005 §2.1 rule stays sound and stops refusing state no unmodelled code actually writes, as measured on qadi.

## Why (measured)

Main extracts 36 of qadi core's declarations, the T-P2-56 branch 31 (identical before and after the review's fixes, which change no qadi outcome). The five newly refused are read-only lookup tables:

| declaration | tainted by (the unmodelled unit whose reach "writes") |
|---|---|
| `src/Decision.ts#TRACE_TAGS_BY_TAG` | the initializer of `permitted` (`src/Qadi.ts:159`) |
| `src/DecisionCache.ts#CACHE_OUTCOMES_BY_OUTCOME` | the initializer of `decisionCacheLayer` (`src/DecisionCache.ts:315`) |
| `src/Evaluate.ts#POLICY_TAGS_BY_TAG`, `#EVALUATION_ERROR_TAGS_BY_TAG` | the initializer of `evaluate` (`src/Evaluate.ts:1480`) |
| `src/PortMetrics.ts#PORT_NAMES_BY_NAME` | the initializer of `evaluateNode` (`src/Evaluate.ts:892`) |

The rule taints EVERY state-holding declaration in a writing unit's reach, whatever the write targets, and a write is recognised by member name (`set`, `add`, `next`, `delete`, …). A refused Effect program that writes a local `Ref`/`Map` or calls a user method named `set` therefore taints every table it reads.

## Instructions

1. Find, for each row, the write(s) that make the reach write (log them), and classify: a real write to module state, a write to a value only that code allocates, a name-based false positive (a user or package method named like a built-in mutator).
2. Make the analysis precise where it is sound to: e.g. taint only the declarations a write's target can alias (points-to over the reach), resolve mutating members by origin (`mutatingMemberOf` on the resolved built-in) instead of by name, trust package methods per EL-COMP-007 §9. Every precision step keeps the review probes of T-P2-56 (`module-statements.test.ts`) refused.
3. Report the qadi delta (`ts-lean extract --json` on qadi core, main vs branch).

## Acceptance criteria

- [ ] every probe of `module-statements.test.ts` still refused or agreeing with Node in real Lean
- [ ] the qadi rows above extracted, or each refusal justified by a real write in the handoff
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
