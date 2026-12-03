---
id: T-P6-33
title: "H-15: one TSL-C3 counting definition shared by the census and `ts-lean verify` (re-exports out of the denominator, type-only outcomes reported apart, end-to-end counting, a refusal-transparency row); the ≥ 60 % hard threshold does not move"
phase: P6
lane: evidence
status: in-progress
owner: wf39-impl-T-P6-33
claimed_at: 2026-12-03T06:45:08Z
size: M
priority: critical-path
depends_on: [T-P6-29]
human_gate: H-15
touches:
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/census-generality.test.ts"
  - "packages/cli/src/**"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/generality/**"
  - ".plan/KPI-GATES.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C3, TSL-C5]
adrs: []
evidence: []
ccr: null
---

# T-P6-33 — TSL-C3 counting definition (H-15)

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** critical-path (the P6 exit gate is measured with it) · Human gate: **H-15** (Resolved 2026-12-01: TSL-C3 ≥ 60 % stays a hard P6 exit gate; this task writes the counting definition the ruling asks for)
> **Depends on:** [T-P6-29](T-P6-29-census-controls-and-type-input.md) (the scored/controls split and the re-measured D-13 corpus)
> **Filed by:** wf17-plan-H14 (H-15; H-14 plan change 12).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

TSL-C3 has one written counting definition, implemented once and used by both `node scripts/tsl-census.mjs --corpus generality` and `ts-lean verify`, so the two report the same number on the same library. The definition (1) removes re-exports from the denominator, (2) reports type-only outcomes separately, (3) counts a declaration only when it is extracted, translated and Lean-typechecked (end to end), and (4) is accompanied by a hard refusal-transparency row. **The P6 exit threshold stays TSL-C3 ≥ 60 %, hard** (H-15): a stricter definition never moves it.

## Why

H-15 (owner, 2026-12-01). Today the two tools disagree: on compare-versions the census counts 1/21 extracted and `ts-lean verify` 7/21 (T-P6-03a handoff); `scripts/lib/census-generality.mjs` (~line 306) divides by every outcome, re-exports and type-only outcomes included; and an extracted declaration the translator refuses still counts.

## Read first

- DECISIONS-NEEDED H-15 (the ruling and its resolution-log row)
- `scripts/lib/census-generality.mjs` (`extractionRate`), `scripts/tsl-census-generality.mjs`; the summary line of `ts-lean verify` (`packages/cli/src/commands/verify.ts` and the report format, spec 013)
- `.plan/KPI-GATES.md` (P2 row 8, P4 row 6 and P6 rows 1-3: the TSL-C3 rows), `.research/09-kpis.md:38` (read-only)

## Deliverables

- the written definition, in `.plan/KPI-GATES.md` under a "TSL-C3 counting definition (H-15)" heading: numerator (declarations extracted, translated and Lean-typechecked), denominator (all declaration outcomes except re-exports; type-only outcomes reported on their own line), the unit (a declaration of a scored library; controls never counted)
- one implementation (a module both tools import; `scripts/**` importing `packages/cli/src` is existing practice, D-12) and tests that the census and `verify` agree on each generality library
- the refusal-transparency row added to KPI-GATES' P6 table: every refusal of a scored library has a registered root cause, and each consequence refusal links to the refusal that caused it; TSL-C5 (refusal precision) ≥ 98 % on a sample of n = 50; 0 declarations extracted from unchecked input in the controls group (T-P6-29). It is **hard** (H-14 plan change 12)
- the re-measured TSL-C3 under the definition, per library and for the corpus, in the census report

## Instructions

1. Write the definition first and get it into the handoff before changing code.
2. Re-base the P2 and P4 soft TSL-C3 rows (KPI-GATES P2 row 8, P4 row 6) only if the definition changes what they measure, and say so in the handoff; never change the P6 row 1 threshold (60 %) or its hard status.
3. If a point of the definition needs a judgment that items (1)-(4) do not settle, follow PROTOCOL §10: write the options under H-15 in DECISIONS-NEEDED and do not decide it.

## Acceptance criteria

- [ ] the census and `ts-lean verify` report the same TSL-C3 numerator and denominator on each scored generality library — the agreement test → exit 0 (named in the handoff)
- [ ] re-exports are not in the denominator and type-only outcomes are a separate line — `npx vitest run tests/census-generality.test.ts` → exit 0
- [ ] KPI-GATES carries the definition and the refusal-transparency row; P6 row 1 still reads "≥ 60 %" and "hard" — `grep -n "TSL-C3" .plan/KPI-GATES.md`
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] if the verify report format changes: the digest is regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` and `packages/cli/test/verify.test.ts` passes (§8 R2/R3); spec 013 is updated with a CCR reserved at claim, and `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `node scripts/check-plan.mjs` → exit 0
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5; the diff touches `scripts/**`, so the implementer runs it once too, §7 exception (a)), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Do not re-baseline the 60 % target or turn the row soft: H-15 decided it stays hard. A lower rate under a stricter definition is the honest number.
- End-to-end counting needs the Lean typecheck of each library: the census then spawns Lean; keep it out of `pnpm check`'s hot path if it is slow, and say how long it takes.

## Out of scope

- Corpus membership (D-13, T-P6-01b, T-P6-29); PRD.md (unchanged by H-14/H-15)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/cli/test/**` → `packages/cli/test/verify.test.ts`

### 2026-12-03T00:00Z · wf39-impl-T-P6-33 · claimed → in-progress (Instruction 1: the definition, before code)
- The definition is written in `.plan/KPI-GATES.md` § "TSL-C3 counting definition (H-15)". Unit: a front-end declaration outcome of a scored library (`v:` or `t:`; a synthesized structural type is not a declaration). Denominator: every outcome except re-exports (`extracted` + `typeOnly` + `refused`, values and types). Numerator: extracted (or `typeOnly`) **and** translated to a Lean declaration of its own id **and** in the Lean-typechecked build (`ts-lean verify --project`, `build: "built"`). Type-only outcomes reported on their own line (type-only, of which end to end, refused types) beside the value line. Rate over the scored corpus = summed numerators / summed denominators.
- Reading of item (2) for the reviewer: the Deliverables name the denominator as "all declaration outcomes except re-exports", so only re-exports leave it; type-only outcomes stay in it and can reach the numerator when translated and built, and are broken out on their own line. The alternative (type declarations out of the fraction entirely) would drop zod's 169 refused `t:` outcomes (its classes) from the denominator; it contradicts the Deliverables' wording, so it is not an open judgment under Instruction 3, but it is named here.
