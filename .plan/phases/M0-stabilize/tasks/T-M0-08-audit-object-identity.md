---
id: T-M0-08
title: "Audit `===` on object-typed operands in the legacy subset"
phase: M0
lane: legacy
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T06:02:54Z
size: M
priority: normal
depends_on: [T-M0-01, T-M0-07]
human_gate: null
touches:
  - "fixtures/corpus/negative/*"
  - "src/extract.ts"
  - "spec/subset/002-supported-subset-v1.md"
  - "docs/unsupported-features.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/data/extraction-dashboard.json"
  - "spec/process/definitions-of-done.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-112
---

# T-M0-08 — Audit `===` on object-typed operands in the legacy subset

> **Status:** `review` · **Size:** M · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md), [T-M0-07](T-M0-07-fix-utf16-sort.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

It's known and pinned by a test whether the legacy extractor accepts `===`/`!==` between object-typed operands (which `src/emitLean.ts:363` lowers to structural `=`). If it does, it's refused with a new E-code.

## Why

JS `===` on objects is reference identity; Lean `=` on structures is structural equality. Two equal-looking distinct objects compare `false` in JS and `true` in the model (08 P-6 / review T3). This is a potential unsound acceptance in the current subset.

## Read first

- `src/emitLean.ts` (binop emission, `===`)
- `src/extract.ts` (`BINOP_TOKENS`, `condOf`)
- `fixtures/corpus/negative/` naming convention (`E0NN-<slug>.ts`)

## Deliverables

- a probe fixture comparing two interface-typed values with `===`
- either: a negative corpus file pinning the existing refusal code; or: a new refusal (next free legacy E-code) + negative corpus file + subset rule + docs row + CCR

## Instructions

1. Write `fixtures/corpus/negative/<code>-object-identity-eq.ts` with `a === b` where both are interface-typed records.
2. Run the legacy extractor on it: `node --experimental-strip-types src/cli.ts extract <file>` (and the corpus runner `node --experimental-strip-types spec/scripts/extraction-dashboard.ts`).
3. If it's refused, record which code and keep the file as a pinning test.
4. If it's accepted, add a refusal in `condOf`/binop lowering: when either operand's declared type is a non-primitive (interface/type-literal/array), fail with the new E-code. Register the code in the subset spec and docs. Regenerate the extraction dashboard.

## Acceptance criteria

- [x] the negative corpus file exists and the dashboard reports it as a correct rejection (`misfires: []`)
- [x] `pnpm check` green
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Primitive `===` (string/number/boolean/literal unions) must keep working. Those are most of the corpus.

## Out of scope

- Identity semantics in the new pipeline (T-P3-03)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T06:23Z · omp-proc-m0-06 · in-progress → review
- Did: reserved CCR-EL-112 in the claim commit (main `4a9895e`, race check passed). Probe FIRST (per Instruction 2, before claiming): interface-typed `a === b` extracted and emitted `(a = b)` — structural equality, confirming the unsound acceptance (08 review P-6), so the new-refusal branch of the deliverable applies. `src/extract.ts` (`8c93763` + `566907f` + `901d966`): new E027 refusal at the generic BinaryExpression binop site for `===`/`!==` when EITHER operand's DECLARED type is known non-primitive and the other side is not a literal; backed by `ctx.paramTypes` (a superset of `paramIfaces`, populated on BOTH top-level paths — arrow consts and `export function` declarations) widened through the module's own type aliases via `widenAliasType`, mirroring exactly the resolution `emitType` applies at emission, so a type is classified the way the generated model sees it (`type FieldStrategy = "Union" | "Intersection" | "First"` IS `String` there); value-position `undefined` (an Identifier with text "undefined", per `orOfUndefinedChecks`) counts as a literal operand. Negative corpus: `fixtures/corpus/negative/E027-object-identity-eq.ts` (`// expect-reject: E027`); dashboard regenerated and COMMITTED (36/36 correct rejections, `misfires: []`; the file's own schema carries `generatedAt` — see Deviations). Spec/registration (`1e2590b`): R-2 row SUB-R-210 (E027) in the subset spec, EL-SUBSET-002 → revision 1.3 + Change History; docs/unsupported-features Language row; fixtures/README collective negative row corrected to the actual 36 files + revision 1.19; DoD 12 tallies updated to 32/32 + 36/36 (the quoted 17/17 + 19/19 predated the corpus's growth); spec/README register row 1.117 + Revision 1.117.
- Acceptance: `node --experimental-strip-types spec/scripts/extraction-dashboard.ts` → `positive 32/32 extracted, 32/32 compiled through real lean; negative 36/36 — 0 misfires`, exit 0; the probe file refuses with `extract: E027 7:56` and exit 1 (exact-code match enforced by the dashboard's `// expect-reject:` header); `pnpm check` → exit 0 on the branch (all legacy legs PROVEN incl. every previously-landed UTF-16/sort surface, determinism double-run byte-identical, fixture ratchet 0, Vitest green, TsLean axiom audits clean, package typecheck); `node scripts/check-plan.mjs` → exit 0 (148 tasks); spec gates: check-subset-rules 0 (129 rules, 32 diagnostics — bidirectional with the new E027), check-ccr 0 (112 registered / 112 cited), check-registries 0, check-links 0; primitive-literal passthrough probe (`a === b` strings, `x === undefined` on `T | undefined`, tag-string compares) still extracts — the pitfall's requirement, verified by the full 32/32 positive corpus; `git diff --stat main...HEAD` → 9 files, all inside `touches` + this task file; gate dirt (dashboard regeneratedAt, tracked `.lake` EffectLean artifacts) restored pre-commit except the dashboard's OWN substantive count change which is the deliverable.
- Evidence: branch `tsl/T-M0-08-object-identity` at the review flip; worktree `../tsl-T-M0-08`; CCR-EL-112 registered at spec/README revision 1.117, cited in EL-SUBSET-002 revision 1.3 (R-2 row + Change History), docs/unsupported-features.md, and fixtures/README.md revision 1.19.
- Deviations: (1) the committed dashboard JSON necessarily carries its schema's `generatedAt` timestamp — the file is in this task's touches with an explicit "regenerate" instruction and its precedent is CCR-EL-087..090's own committed dashboards; the no-timestamps safety rule vs this artifact schema is pre-existing tension worth settling once (suggest the exit task). (2) Two corpus sites forced refinements, both caught by running the real gates: value-position `undefined` is an Identifier (not UndefinedKeyword), and alias-typed params must widen before classification — each fix is a separate commit with the failing leg named (policy-field-options, simplify-policy). (3) The refusal under-approximates by design: operands the dialect cannot type (locals, call results, property chains) stay allowed — the dialect has no general type inference, and full identity analysis is T-P3-03.
- Open: none.
- Next: reviewer re-runs the dashboard and `pnpm check` from a clean checkout, reads the extract.ts diff against the Pitfalls (primitives unaffected — verified by the 32/32 positive corpus), then merges; TRACKER regenerates on main at merge.
