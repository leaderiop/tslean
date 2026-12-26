---
id: T-P8-03
title: "Research memo (ADR candidate): tag-correlated narrowing of written any (zod getParsedType pattern)"
phase: P8
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - ".plan/reports/P8-tag-correlated-any-memo.md"
kpis: []
adrs: [ADR-EL-006]
evidence: []
---

# T-P8-03 — Research memo (ADR candidate): tag-correlated narrowing of written `any` (zod `getParsedType` pattern)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P6-332 (see the last log entry)
> **Unblocks:** nothing (a research memo; implementation is re-planned only after an accepted memo and an owner decision on ADR-EL-006)

## Goal

A memo records the "tag-correlated narrowing of written `any`" pattern found by H-19 as a generality finding, states the gradual-type design that would be required to verify it, and states the input hypotheses any property over such code needs. It ends with a recommendation on whether to propose an ADR-EL-006 amendment after P6.

## Why

[D-18](../../../../.tasks/decisions/D-18-zod-row3-waiver.md) (H-19, option (b) amended, owner-delegated agent panel wf_c500faeb-881) waived KPI-GATES P6 row 3 for zod and kept the pattern as a real generality finding, explicitly outside P6. zod's `_parse` bodies read `input.data: any` as an already-narrowed type (`OK(input.data)` as `ParseReturnType<boolean>`, `types.ts:1766`; `input.data.length`, `types.ts:694`; `input.data < check.value`), guarded only by the runtime tag `getParsedType(input.data)` (`util.ts:166`), which `tsc` cannot see. Retyping the four written-`any` sites as `unknown` takes `tsc` from 0 to 85 errors ([report appendix](../../../reports/P6-generality-c.md)). Validation libraries commonly use this shape, so it bounds TSL-C3 on real code.

## Read first

- [D-18](../../../../.tasks/decisions/D-18-zod-row3-waiver.md) (Facts, Soundness risks, Costed construct list)
- [`.plan/reports/P6-generality-c.md`](../../../reports/P6-generality-c.md) and its appendix
- ADR-EL-006 as amended by H-14 (clause (d): written `any` is never verified) and the H-14 resolution row in [DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md) (a `dyn`/gradual type was rejected for P6)
- `lean/TsLean/Value.lean` (`TsLean.Unknown`, the `other` `typeof` tag)
- `fixtures/generality/zod@ca42965/src/helpers/util.ts` (`getParsedType`), `src/types.ts` (`_parse` bodies), `src/helpers/parseUtil.ts`

## Deliverables

- the memo, `.plan/reports/P8-tag-correlated-any-memo.md`

## Instructions

1. Record the finding: the pattern (a runtime tag function over a written-`any` carrier decides the static type the body then assumes), where it occurs in zod, and the substitution measurement (0 → 85 `tsc` errors) showing that "written `any` fed only from `unknown`" admits nothing by itself.
2. State the design a verification would require: a gradual `dyn`/JsValue type with tag-correlated casts (each cast justified by a proved tag test), how it interacts with clause (d), the front end, the translator and the proofs, and why H-14 rejected it for P6.
3. State the input hypotheses any property needs, openly: a plain-data input (no getters, no Proxy; `getParsedType` reads `data.then`), and error maps that do not throw (the failure path calls user and global error maps, `overrideErrorMap` is mutable module state, and `handleResult` throws when no issue was recorded). Note that `TsLean.Unknown` models objects as plain field lists.
4. Recommend: propose an ADR-EL-006 amendment (owner gate), or keep clause (d) as is. Give effort ranges, using D-18's costed construct list as the starting point.

## Acceptance criteria

- [ ] the memo exists, covers instructions 1-4, and ends with a recommendation and effort ranges
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- This is not a route to raise P6's TSL-C3 or to revisit H-19's waiver: it depends on T-P6-EXIT, and it never changes ADR-EL-006 itself (an amendment is an owner gate).
- Do not hide hypotheses: a property stated without the plain-data and error-map hypotheses is false in real JS.

## Out of scope

- Implementation, and any change to ADR-EL-006, D-13 §6 or the zod fixture

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-15T21:45Z · plan-D18 · (new) → todo (filed by D-18, H-19 resolution)
- Filed as the post-P6 research/ADR-candidate item D-18 requires ("Tag-correlated narrowing of written `any` (zod getParsedType pattern)"). Placed in P8 because P8 is the plan's post-P6 research track (memos first, implementation re-planned after acceptance); it is not heap work, and it is neither a P6 task nor a T-P6-EXIT dependency.

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` T-P6-EXIT → T-P6-332. The recommendation is decided (D-31, H-20): `any` becomes a universal value tested at each use, so the memo no longer asks whether to amend ADR-EL-006. It designs how a tag test narrows that value, as input of T-P13-01.
