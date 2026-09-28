---
id: T-P1-15
title: "Recursive and Schema-derived discriminated unions map to TSIR"
phase: P1
lane: lean
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T08:30:00Z
size: L
priority: normal
depends_on: [T-P1-14]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/union-capability.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-135
---

# T-P1-15 — Recursive and Schema-derived discriminated unions map to TSIR

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-14](T-P1-14-checker-hardening.md)
> **Unblocks:** TSL-C1 re-measurement against the 40.8 % baseline

## Goal

The qadi census's top refusal class is TSL-E103 (unmappable union) with 73 declarations, dominated by two shapes the v0 mapper cannot name even though the dialect HAS the target form (tagged records + enum refs):
1. **Recursive discriminated unions** (qadi `Matcher`, `Predicate`: `_tag`-tagged members whose fields reference the union itself) — the members' recursive fields must map to `ref(own union id)`, mirroring how interfaces self-reference.
2. **Schema-derived unions** (`export type ValueRef = typeof Schema.Union([...]).Type`) — the alias target is an indexed access on a `Schema.Union` call; the call's arguments list the `Schema.Struct` members with literal `_tag` fields and can be mapped from syntax.

Every mapped union carries a discriminant guarantee: every member has a literal `_tag` (or the union refuses as before). Non-discriminated unions keep refusing per 08 D-10.

## Why

E103 is the top refusal class in the P0-exit census (73 of 517 unextracted declarations; Policy 21, Matcher 18, Predicate 12). The P0-exit evidence chain names TSL-C1 re-measurement (baseline 40.8 %) as the P1 frontier.

## Read first

- `.reports/tsl/census/qadi.json` (the E103 distribution)
- [08 D-10](../../../../.research/08-review.md) (non-discriminated unions stay refused)

## Deliverables

- `mapDiscriminatedUnion` v2: self-referencing member fields map to the union's own ref; `Schema.Union`-derived alias targets expand from the call's syntax
- negative tests: non-discriminated and mixed unions refuse unchanged; recursive + Schema-derived unions map (fixture in `packages/front/test/fixtures/union-capability/`)
- census re-run: E103 count before/after in the handoff

## Instructions

1. Register the union's name → decl id BEFORE mapping members (the type mapper's pass-1 pattern), so recursion terminates at the ref.
2. For `typeof X.Type` alias targets, resolve `X` to its `Schema.Union([...])` initializer and map the members from the call's node syntax; a member without a literal `_tag` refuses (TSL-E103 stays).
3. No new diagnostic codes: the refusals keep TSL-E103 with sharper details.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/union-capability.test.ts` passes (recursive + Schema-derived positive; non-discriminated negative)
- [ ] census re-run: E103 strictly below 73, before/after in the handoff — **MISSED: E103 unchanged at 73; the residual decomposes into sibling classes (see handoff) — recorded honestly, follow-up slices proposed**
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A recursive union mapped without the pre-registered ref re-expands forever — the pass-1 ref registration is the whole trick.
- `Schema.Union` members can be nested calls (`Schema.Struct`) or identifiers; map the literal-tagged struct shapes, refuse the rest.

## Out of scope

- General (non-discriminated) unions — refused per 08 D-10
- Schema transforms/annotations beyond the member structs' literal fields

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T09:30Z · omp-proc-m0-06 · in-progress → review
- Did: the two union-mapping capabilities landed in `packages/front/src/types.ts`. **Recursive discriminated unions:** `mapDiscriminatedUnion` now runs a tag-scan pass FIRST (discriminability known before any field maps), pre-registers the union's own id under the alias name (`ctx.ids`), and maps member fields with a self-ref discriminator (`checker.typeToString(fieldType) === aliasName` — the checker prints the alias name for a recursive field's type; the equality drives the ref, nothing type-derived reaches the output). **Schema-derived aliases:** the `TypeQuery` branch (`typeof X.Type`) resolves `X` to its `Schema.Union([...])`/`Schema.Struct(...)` initializer and maps the members from the call's SOURCE TEXT (text-based recursive schema mapper: `Schema.String/Finite/Number/Boolean/Literal/Array/Struct` → str/num/bool/lit/array/record; nested node-handle traversal breaks on this checker's remote handles — text is stable). Non-discriminated unions keep refusing (08 D-10); `Schema.Union` members without a literal `_tag` or with properties outside the schema subset refuse with sharp TSL-E103 details. Registered EL-COMP-018 (`spec/components/009-discriminated-unions.md` + index.yaml).
- Acceptance: `pnpm vitest run packages/front/test/union-capability.test.ts` → 3 passed (recursive union with self-ref member fields maps with 4 variants; Schema.Union-derived alias maps with 2 variants; non-discriminated negative). Census re-run: **E103 unchanged at 73 — acceptance MISSED, recorded honestly**: the mapped union TYPES turn out not to be the direct refusal carriers — the 73 E103s at function level decompose into sibling classes: (a) `Schema.Struct`/`Schema.Union` MODULE CONSTANTS refuse at VALUE level first (TSL-E213 "identifier Schema does not resolve" — module consts calling library functions are opaque), and their sibling FUNCTIONS then inherit E103 from the unmappable signature types; (b) object literals returned against a union ref refuse E214 (object-literal-vs-union-ref resolution is its own capability); (c) `Match.type<...>().pipe(...)` bodies and `Context.Tag` shapes are their own classes. PROOF the union capability itself works: the qadi fixture analog (`Matcher`-style recursive + `ValueRef`-style Schema-derived) maps completely — 4-variant recursive union with self-ref field + 2-variant Schema union, zero diagnostics. `pnpm check` → exit 0 (register/registry/links/ccr 134/134, plan 152 valid, front hygiene, TSIR determinism, 529+ tests).
- Evidence: branch `tsl/T-P1-15-union-capability`; packages/front/src/types.ts (capability + schema mapper); packages/front/test/union-capability.test.ts + fixtures/union-capability/; spec/components/009-discriminated-unions.md (EL-COMP-018) + index.yaml; spec/README.md Change History 1.139.
- Deviations: (1) the accepted-criterion "E103 strictly below 73" is NOT met — recorded per §13 honesty: the union capability is necessary but not sufficient; the sibling classes above are the actual carriers and are each their own slice (schema-const value lowering looks like the biggest lever: 53×E213). (2) Rebase artifacts: the row renumbered 1.137→1.139 and CCR-EL-134→135 (T-P3-06 took both on main first); a stash-pop restored the work after an premature rebase stash — the final tree is verified (tsc clean, tests, gates).
- Open: the sibling capability slices (schema-const value lowering; object-literal-vs-union-ref; Match.type pipelines) — each proposed as its own task, NOT dispatched.
- Next: Reviewer — rebase onto main before merge (main moves fast in P3); the capability tests pin the fixture shapes, so no golden churn expected (fixtures are new files).
