---
id: T-P6-71
title: "Admit a nominal brand on a string (`string & Brand.Brand<T>`, `Schema.brand`) as its base string, and port the four blocked SchemaAliasWidening/SchemaStructWidening facts"
phase: P6
lane: front
status: in-progress
owner: wf104-impl-T-P6-71
claimed_at: 2026-12-17T12:36:27Z
size: M
priority: normal
depends_on: [T-P5-04d]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/brand.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/branded-string-intersection*.test.ts"
  - "packages/front/test/fixtures/branded-string-intersection*/**"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - "proof/TsLeanProofs/SchemaAliasWidening.lean"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
kpis: [TSL-C3, TSL-E3]
adrs: [ADR-EL-016]
evidence: []
ccr: null
---

# T-P6-71 — Admit a nominal brand on a string as its base string; port the four blocked schema-widening facts

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P5-04d](../../P5-adapters/tasks/T-P5-04d-effect-proof-port-d.md)
> **Filed by:** T-P5-04d (wf102-impl-T-P5-04d), PROTOCOL §6 step 5: four legacy facts are BLOCKED on a refusal no task owned.

## Goal

`t:apps/schema-alias-widening.ts#RoleName`, `#SubjectId`, `v:…#describeRole`, `t:apps/schema-struct-widening.ts#Signature` and `v:…#describeSignature` extract (today TSL-E108, "intersection with a non-object member", `packages/front/src/types.ts`), with a branded string mapped to its base `str`, and the four legacy facts T-P5-04d recorded as BLOCKED (`describeRole_format`, `RoleName = String`, `SubjectId = String`, `describeSignature_format`) are stated and proved over the emitted definitions, or each is recorded obsolete with a concrete reason.

## Why

T-P5-04d (`.plan/reports/P5-proof-port/T-P5-04d.md`) restated 12 of the 14 legacy schema-widening theorems and recorded one legacy `example` obsolete; two theorems and two `example`s sit on declarations the front end refuses TSL-E108. A brand (`string & Brand.Brand<"Tag">`, or the type `Schema.brand` gives) is TypeScript-only nominal typing: `Brand.nominal` does no runtime check, and the value at run time is the string itself. T-P5-12's *Out of scope* names "branded refinements" as type-mapper work; no task owned it.

## Read first

- `packages/front/src/types.ts` (the TSL-E108 site, `typeDiagnostic(ctx, "TSL-E108", …, "intersection with a non-object member")`)
- `fixtures/apps/schema-alias-widening.ts`, `fixtures/apps/schema-struct-widening.ts`; `fixtures/golden/tsir/manifest.json` `refused`
- `.plan/reports/P5-proof-port/T-P5-04d.md`; the legacy `proof/Proof/SchemaAliasWidening.lean`, `proof/Proof/SchemaStructWidening.lean`
- `.plan/reports/P2-proof-port/T-P0-29-frontier.md` (rows for these declarations)

## Deliverables

- the type-mapper change and its tests (`packages/front/test/branded-string-intersection*.test.ts`)
- regenerated TSIR goldens, Lean corpus and verify digest (R1–R3)
- the four facts in `proof/TsLeanProofs/SchemaAliasWidening.lean` / `SchemaStructWidening.lean`, and a handoff table mapping each to its new theorem

## Instructions

1. Recognise only the brand shape: an intersection of exactly one primitive `string` member with object members whose every property is keyed by a `unique symbol` brand key (Effect `Brand.Brand<K>`, the `Schema.brand` output). Map it to `{k:"str"}`. Any other intersection with a non-object member keeps TSL-E108.
2. `describeSignature` also renders `${s.signedAt}` (a `number` in a template literal); if that is refused once the brand is admitted, record the code and stop at that frontier (file, do not widen scope).
3. Regenerate in order: TSIR goldens → Lean corpus → digest; compare the digest's claims part against `main` (R3).
4. State the four facts over the emitted definitions (`JsResult ε`, `JsString`), the way T-P5-04d states the others.

## Acceptance criteria

- [ ] the five declarations above leave `refused` in `fixtures/golden/tsir/manifest.json`, or each remaining refusal is a different, recorded code — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (check-step 72)
- [ ] a non-brand `string & { x: number }` intersection still refuses TSL-E108 (test)
- [ ] `lake build TsLeanProofs` exits 0 and `node scripts/check-lean-axioms.mjs TsLeanProofs` is clean
- [ ] every one of the four facts appears in the handoff with its new theorem or an obsolete reason
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A brand must not become a distinct Lean type: equality and string operations must stay those of `JsString`.
- Do not admit a refinement's runtime check (`Schema.isPattern`) as a fact about the value: it is a decode-boundary constraint (T-P5-07 owns schema domains).

## Out of scope

- Number-to-string formatting semantics beyond recording a refusal (step 2).
- Schema decode domains (T-P5-07, T-P5-12).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
