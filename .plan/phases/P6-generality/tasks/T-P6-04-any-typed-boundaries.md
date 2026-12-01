---
id: T-P6-04
title: "Split TSL-E100 by origin (explicit `any` vs an untyped JavaScript binding) and verify JavaScript sources only under `checkJs`"
phase: P6
lane: front
status: in-progress
owner: wf25-impl-T-P6-04
claimed_at: 2026-12-01T11:38:58Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-25, T-P6-26]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/any-typed-boundaries.test.ts"
  - "packages/front/test/fixtures/any-typed-boundaries/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-006]
evidence: []
ccr: CCR-EL-273
---

# T-P6-04 — Split TSL-E100 by origin (explicit `any` vs an untyped JavaScript binding) and verify JavaScript sources only under `checkJs`

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-25](T-P6-25-adr-006-types-are-an-input.md) (ADR-EL-006 clauses (b) and (d)), [T-P6-26](T-P6-26-per-flag-strict-gate.md) (the per-flag gate; both edit `project.ts`)
> **Filed by:** T-P6-02, generality census construct gap **#1** — `TSL-E100` *`any`*: 162 declarations in 2 libraries (luxon 146, zod 16) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

Every TSL-E100 refusal says whether the `any` is written in the source (an annotation, a `JSDoc {*}`, a library `.d.ts`) or is the implicit type of an untyped JavaScript binding, and a project with JavaScript sources is verified only when the checker type-checks them (`checkJs`), so the JSDoc-typed part of a JavaScript library can extract.

## Why

The largest construct gap of the generality census, 162 declarations. 146 of them are luxon's: an `allowJs` project whose JavaScript parameters carry no type the checker can use, so every one is `any`. luxon's gate config (`tsconfig.ts-lean.json`, T-P6-01) sets `checkJs: false`, under which the checker reports no error in a JavaScript file at all: ADR-EL-006 (only type-valid input is verified) is then vacuous for those files, and the 13 luxon declarations the census counts as extracted were never type-checked. zod's 16 are written `any` annotations. The two have different fixes, so the census must be able to tell them apart before anything is admitted.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `v:src/datetime.js#adjustTime`: A value typed `any` cannot be verified: `any`
- `zod@ca42965` `t:src/ZodError.ts#ErrorMapCtx`: A value typed `any` cannot be verified: `any`

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md) (type-valid input only)
- `packages/front/src/types.ts` (the TSL-E100 mapping), the project loader's option checks (`packages/front/src/project.ts` or where the strict-mode check lives)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the TSL-E100 message carries the origin (`explicit any` / `implicit any of an untyped JavaScript binding`), with tests
- the project loader treats `allowJs` without `checkJs` as it treats a missing strict flag (ADR-EL-006), with a registered code and a test
- the regenerated census

## Instructions

1. Classify each `any` at the mapping site: an explicit `any` type node, a `JSDoc` `*`/`any`, a declaration-file `any`, or an implicit `any` (a JavaScript binding with no annotation). Put the class in the message so `constructOf` (T-P6-02) separates the groups.
2. Make `allowJs` without `checkJs` a project-configuration refusal (ADR-EL-006: the checker must have checked what is verified), or, if the owner prefers to keep such projects, a per-declaration refusal of every JavaScript declaration; either way never an extracted declaration the checker did not check. If this needs a decision beyond ADR-EL-006, follow PROTOCOL §10 and propose it in DECISIONS-NEEDED.
3. Measure luxon with `checkJs: true` in a scratch copy of its config (never edit `fixtures/generality/**`, T-P6-01's) and record the error count; report in the handoff whether the human should change the gate config (H-4 owns the corpus).
4. Leave explicit `any` refused: admitting it is not sound; the zod rows stay TSL-E100 with the explicit origin.

## Acceptance criteria

- [ ] each origin has a test whose message names it — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] an `allowJs` project without `checkJs` never yields an extracted JavaScript declaration (a test)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Do not treat the implicit `any` as `unknown` or as an opaque value to get extraction: that is a soundness change, not a construct (ADR-EL-006).
- The census's luxon numbers move when this lands; TSL-C3 may go DOWN (the unchecked JavaScript declarations stop counting). That is the point; say so in the handoff.

## Out of scope

- Changing the generality corpus or its gate configs (H-4, T-P6-01)
- Inferring types for untyped JavaScript

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo → todo (plan amendment, PROTOCOL §6.3: H-14 settles instruction 2 and moves instruction 3 to the controls)
- Scope kept. H-14 (owner, 2026-12-01) amends ADR-EL-006 ("Types are an input", T-P6-25) and settles this task's open choices:
  - Instruction 2: take the **project-level** branch: `allowJs` without `checkJs` refuses the project configuration (ADR-EL-006 clause (b)). The per-declaration alternative is withdrawn; no DECISIONS-NEEDED entry is needed.
  - Implicit `any` is unreachable in an admitted project: it is TS7006 (an error-category diagnostic) under the per-flag gate (`noImplicitAny`, T-P6-26), so the project is refused before lowering. Keep the `implicit` origin in the classification for completeness, and state in the handoff that no admitted project can produce it.
  - Instruction 4 stands and is now clause (d): `any` of every origin (written, JSDoc, `.d.ts`, implicit) is never verified, and the checker's error type (`types.ts:1260`) is refused with it; `TSL-E100` names the origin.
  - Instruction 3 (luxon with `checkJs: true`): luxon@4262a38 is now a census **control** (D-13 §7), not a corpus member. The measurement exists (713 errors, 365 TS7006; panel evidence `.tmp/p6dec/lux-checkjs.txt`); record it in the handoff as controls evidence for T-P6-29 instead of re-deciding the gate config. "Changing the generality corpus" stays out of scope (D-13, T-P6-01b).
- `depends_on`: += T-P6-25 (the amended clauses), T-P6-26 (shares `project.ts`).
- The census acceptance stands; T-P6-29 depends on this task (the controls' "0 declarations extracted from unchecked input" rests on the `allowJs` refusal).

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/any-typed-boundaries.test.ts`, `packages/front/test/fixtures/any-typed-boundaries/**`, `packages/front/test/types.test.ts`, `packages/front/test/project.test.ts`, `packages/front/test/diagnostics.test.ts`
