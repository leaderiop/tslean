---
id: T-P6-25
title: "Amend ADR-EL-006 to \"Types are an input\" (clauses a to e) and rewrite the matching spec text (008 project loader, subset 002 Type input, 014 reference) under one CCR"
phase: P6
lane: process
status: in-progress
owner: wf18-impl-T-P6-25
claimed_at: "2026-12-01T05:28:36Z"
size: M
priority: critical-path
depends_on: []
human_gate: H-14
touches:
  - "spec/decisions/006-type-valid-input-only.md"
  - "spec/decisions/index.yaml"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
  - "spec/scripts/check-subset-rules.mjs"
kpis: [TSL-C3]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-262
---

# T-P6-25 — Amend ADR-EL-006 to "Types are an input"

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** critical-path · Human gate: **H-14** (Resolved 2026-12-01, [DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** —
> **Filed by:** wf17-plan-H14 (H-14 plan change 2). The owner approved the amendment text below on 2026-12-01; this task lands it through the spec change-control process (a CCR reserved at claim, PROTOCOL §8), which a plan commit cannot do.
> **Unblocks:** [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md), [T-P6-04](T-P6-04-any-typed-boundaries.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

ADR-EL-006 carries the owner-approved amendment "Types are an input" (clauses (a) to (e)), and the spec text that today disagrees with it (ADR-EL-006:15 says the loader checks `noUncheckedIndexedAccess`/`exactOptionalPropertyTypes`; spec 008:87-90 says their absence is a `compilerOption` assumption) is rewritten to the single clause-(e) rule. Subset 002 states the rule as a normative "Type input" section, and spec 014 references clause (e).

## Why

H-14 (owner, 2026-12-01). The decision (P6 judge panel, approved by the owner) is summarised in DECISIONS-NEEDED H-14 and D-13; the amendment text below is the approved text of its §1. ADR-EL-006 is Accepted (P0 exit, CCR-EL-130), so it changes only by an amendment with a CCR; the status stays **Accepted** (the owner approved the amendment, no phase exit is needed to accept it).

## Read first

- [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md), [spec 008](../../../../spec/components/008-tsl-diagnostics.md) lines 85-92 (the project-loader paragraph) and rows `TSL-E002`, `TSL-E100`
- [subset 002](../../../../spec/subset/002-supported-subset-v1.md) §R-2, §R-4; [spec 014](../../../../spec/components/014-jsarray-semantics.md) §3 (`a[i]` out of range is `none`)
- [D-13](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) (the corpus rule built on this amendment)
- `packages/front/src/project.ts:175-204` (`compilerOptionAssumptions`, `strictOptionError`: today's behaviour, changed by T-P6-26 and T-P6-27, not here)

## Deliverables

- ADR-EL-006: the Decision paragraph (line 15) rewritten, and an `## Amendment (2026-12-01, H-14): Types are an input` section with clauses (a) to (e) as below; the `> **Change:**` line gains the new CCR; the title in `spec/decisions/index.yaml` updated if the ADR title changes (recommended title: "Types are an input: only checked, sound-configured types are evidence; error-category diagnostics refuse; plugin suggestions are advisory")
- spec 008: the project-loader paragraph (lines 87-90) rewritten to clause (e); the `TSL-E002` row states it is raised per strict-family flag (the message names the flag); the `TSL-E100` row states that `any` of every origin (written, JSDoc, `.d.ts`, implicit) and the checker's error type are refused and the message names the origin (T-P6-04 implements the origin); the flag-dependent located codes are **not** allocated here (T-P6-27 allocates them in its lane block)
- subset 002: a normative "Type input" section (after R-1, or as R-0) restating clauses (a) to (e) with their codes
- spec 014: one sentence in §3 that, when `noUncheckedIndexedAccess` is off, an index read whose use needs the element is refused at its site or lowered option-typed per clause (e) of ADR-EL-006
- the CCR row (spec/README.md Change History) and a citation in at least one other touched doc

## Instructions

1. Reserve the next free `CCR-EL-NNN` in the claim commit (PROTOCOL §8).
2. Replace ADR-EL-006's Decision paragraph (line 15) with:

   > The project loader requires every strict-family flag of the TypeScript compiler (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `useUnknownInCatchVariables`, `alwaysStrict`) for every verified project, and refuses the project configuration when any one of them is off, even when `strict: true` is set. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are not required at project level; the constructs whose translation depends on them are handled per construct (clause (e) of the 2026-12-01 amendment). Syntactic, binding, and semantic diagnostics in the TypeScript `Error` category refuse affected input before lowering. Diagnostics from plugins and all non-error categories are reported as advisory information and do not change the verification verdict.

   and the `missing required strict flag` line of the code block with `strict-family flag off            -> refuse project configuration (TSL-E002, per flag)`.
3. Append the amendment section, verbatim in substance (wording may be tightened, meaning may not change):

   > ## Amendment (2026-12-01, H-14): Types are an input
   >
   > A checker type is evidence only where the pinned checker actually checked it, and only under a configuration that makes it sound.
   >
   > **(a) Per-flag strict gate.** The project gate checks each strict-family flag on its own. If any one is off, the gate refuses with `TSL-E002`, naming the flag, even when `strict: true` is set.
   >
   > **(b) JavaScript sources.** `allowJs` without `checkJs` refuses the project configuration.
   >
   > **(c) Accepted type sources.** TypeScript syntax, checker inference inside checked files, and JSDoc in checked JavaScript. A `.d.ts` or `@types` file types only external or ambient boundaries, through the assumption path; it never types an implementation body.
   >
   > **(d) `any`.** `any` is never verified, whatever its origin (written, JSDoc, `.d.ts`, implicit). The checker's error type is refused with it. `TSL-E100` records the origin.
   >
   > **(e) `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.** They are not refused at project level and are not an assumption. When a flag is off, the checker types it weakens are not evidence: the result type of an index read (`a[i]`, `o[k]` through an index signature) for the first, the presence/`undefined` distinction of optional properties for the second. Each construct whose translation would rest on such a type is lowered from the model's own semantics or refused at its site with a located code. For an index read the model is option-typed (EL-COMP-014: out of range is `none`); a read whose checker type omits `undefined` and whose use needs the element is refused, unless a later ADR-EL-001 construct discharges an in-range obligation. For an optional property, a key-presence observation (`in`, `Object.hasOwn`, `Object.keys`, spread) on an optional field is refused when `exactOptionalPropertyTypes` is off. When a flag is on, the checker type is evidence. The `compilerOption` assumption is retired: no claim is ASSUMED because of these flags.
   >
   > No new trust point is created and no dynamic type is added. The rejected alternative above ("Allow non-strict projects and record one broad assumption") now holds construct by construct: the model represents those runtime cases or refuses them; a broad assumption never stands in for them.
4. Rewrite spec 008 lines 87-90 to: "`strict` and every strict-family flag are required; a flag that is off emits `TSL-E002` at the project config, naming the flag. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are handled per construct (ADR-EL-006 clause (e)): with a flag off, a construct whose translation rests on a type the flag weakens is lowered from the model or refused at its site; no `compilerOption` assumption is recorded." Keep the remaining sentences of the paragraph.
5. Write subset 002's "Type input" section with clauses (a) to (e) as checkable rules, each naming its code (`TSL-E002`, the `allowJs` refusal code T-P6-04 registers, `TSL-E100`, and "the located code T-P6-27 registers" for (e)).
6. Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.

## Acceptance criteria

- [ ] ADR-EL-006 carries the rewritten Decision paragraph and the amendment section; its status stays Accepted — `grep -n 'Amendment (2026-12-01, H-14)' spec/decisions/006-type-valid-input-only.md` → one hit
- [ ] ADR-EL-006 and spec 008 no longer disagree: neither says the two flags are checked at project level or recorded as a `compilerOption` assumption — `grep -n 'compilerOption' spec/decisions/006-type-valid-input-only.md spec/components/008-tsl-diagnostics.md` → only the sentence saying it is retired
- [ ] subset 002 has the Type input section; spec 014 references clause (e)
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with the CCR reserved at claim (PROTOCOL §8)
- [ ] `node scripts/check-plan.mjs` → exit 0
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- This task changes text, not code. The code follows in T-P6-26 (clause a), T-P6-04 (b, d), T-P6-27 (e); until they land the spec is ahead of the code, which is the normal order for an approved ADR amendment. Say so in the CCR narrative.
- Do not re-open the decision: the branches "refuse the two flags at project level" and "keep the `compilerOption` assumption" were rejected by the owner (H-14).
- `spec/components/005-tsir-v0.md` and `013-tsl-report.md` still list the `compilerOption` assumption kind; T-P6-27 decides whether the schema keeps the literal, and edits those two.

## Out of scope

- Implementing any clause (T-P6-26, T-P6-04, T-P6-27)
- PRD.md (H-14 leaves it unchanged; a Generality subsection is a separate human gate via T-P7-04/H-3)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
