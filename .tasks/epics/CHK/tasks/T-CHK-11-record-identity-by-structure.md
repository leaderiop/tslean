---
id: T-CHK-11
title: "Key anonymous record identity by the full structural type, so same-named fields with different types are never merged"
phase: CHK
lane: front
status: in-progress
owner: impl-T-CHK-11
claimed_at: 2026-10-05T12:17Z
size: M
priority: critical-path
depends_on: [T-CHK-06]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/record-identity.test.ts"
  - "packages/front/test/fixtures/record-identity/**"
  - "packages/translate/test/record-identity.test.ts"
  - "packages/translate/test/fixtures/record-identity/**"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "proof/TsLeanProofs/InlineObjectParam.lean"
  - "proof/TsLeanProofs/PolicyRelationshipSignature.lean"
  - "proof/TsLeanProofs/VoidAndReturnRecord.lean"
  - "vitest.config.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.9, C09.18]
fulfils: []
relates: [T-CHK-03, T-CHK-06, T-BLT-10, T-NAME-01]
---

# T-CHK-11 — Key anonymous record identity by the full structural type

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-BLT-10 implementer's report. T-BLT-10 and T-CHK-03 are not changed by this task. Priority `critical-path` (soundness): the declared Lean parameter type can be wrong for a program that extracted without a diagnostic; today the wrong type is caught only when a literal or call mismatches in Lean.

## Goal
Two anonymous object types in one module that have the same field names but different field types (`{ readonly a: number[] }` and `{ readonly a: string[] }`) map to two distinct record declarations with distinct, deterministic Lean names, and each function's declared Lean parameter type is the record that its own TypeScript type denotes. Where a distinct declaration cannot be produced soundly, the type is refused with a located diagnostic. No program in which two different structural types share one declaration extracts.

## Why
Reported by the T-BLT-10 implementer while building the `optional-length` fixture (`optLen(o: { readonly a: number[] } | undefined)` is its `Record_RecordA`). With `{ readonly a: number[] }` and `{ readonly a: string[] }` in one module, both anonymous types become `Record_RecordA` with `a : List JsString` (the first one registered wins), so for the `number[]` parameter the declared Lean type is wrong. Lean reports it only when a literal or a call disagrees (a type mismatch on `{ a := [1,2,3] }`); a program whose uses happen to elaborate against the wrong declaration would be a silent miscompile, which is why this is soundness-bearing even though no wrong value was observed.

Cause (verified by reading `main` @ 6a35846e, `packages/front/src/types.ts`): every site that synthesizes a record for an anonymous object type names it from the sorted field names only, `synthesizedName("Record", names)`, derives the id with `declIdFor(ctx, ctx.sourceFile, name)`, and does `caches(ctx).decls.set(id, { k: "record", id, name, fields, exact: true })`. The id is therefore a function of the field names alone. The sites are the type-literal path of `mapAliasTargetNode` (about `:791`), `mapObjectType`'s anonymous-record tail (about `:1563`, after `variantRecordOf` and `namedRecordOf`), the `Schema.TaggedStruct` and `Schema.Struct` text paths (about `:2210` and the neighbouring `Struct` case) and the tag-variant records (about `:1258`, `:1344`, `:1877`). The second type with the same names finds the id already taken and either overwrites the first declaration or reuses it; in both cases one declaration serves two different types. `namedRecordOf` (the "exactly the fields of ONE collected interface" rule) compares field name sets and should be audited for the same gap: its shape comparison (`structural type equality for shape matching`, right after the function) must compare types, optionality and `readonly`, not names only.

Existing evidence that identity is meant to be structural: the comment above `namedRecordOf` ("TypeScript compares records by shape"). The rule is applied to names only.

## Findings addressed
- **C09.9** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 3.

## Decision
- **D-09 (CHK, the type mapper owns its caches):** identity of a mapped type lives in the mapper and is decided once. This task adds no query to `tsapi.ts` (a missing one is a PROTOCOL §6.3 amendment) and does not re-decide the checker seam. Naming goes through the existing injective `declName` spelling in `packages/translate/src/lean-names.ts` (D-05, T-NAME-01 owns that file; this task does not edit it).
- Soundness rule of the programme: a type the model cannot represent exactly is refused, never approximated (the mapper's existing refusal convention).

## Read first
- `packages/front/src/types.ts`: every `synthesizedName("Record"` call, `declIdFor`, `namedRecordOf`, `variantRecordOf`, the structural-equality helper that follows `mapObjectType`, `caches(ctx).decls`, and the detached-mapping API from T-CHK-02 (`createTypeMapContext`, `mapTypeDetached`, checkpoint/rollback: identity keys must live in the private `TypeMapCaches` and roll back with them).
- `packages/translate/src/lean-names.ts#declName` and how `type-decls.ts` and `shapes.ts` turn a record id into the Lean structure; `packages/translate/src/oracle.ts#declCodec` (a second declaration must get its own codec).
- `packages/translate/test/fixtures/optional-length/input.ts` and `optional-length.test.ts` (the control row builds a literal `({ a := [] } : Record_RecordA)`): the T-BLT-10 repro, and the pattern for a Node-vs-Lean row through `lean-probe`.
- `packages/front/test/types.test.ts`, `recursive-types.test.ts`, `types-detached.test.ts`, `record-field-accounting.test.ts` (existing guards on record mapping).
- `fixtures/golden/tsir/**` and `lean/TsLeanCorpus/**` (regenerated artifacts, D-11).

## Deliverables
1. **`packages/front/src/types.ts`:** record identity is keyed by the full structural type of the record: the ordered-by-name list of `(field name, mapped field type, optional, readonly)` plus the record's `exact` flag, where the mapped field type is compared structurally after mapping (so `number[]` and `string[]` differ, a `ref` compares by declaration id, a nested anonymous record compares by its own identity, and a recursive reference compares by the id being defined). One helper owns this key and is the only way any of the synthesis sites obtain an id; the sites call it instead of `declIdFor(ctx, sourceFile, synthesizedName(…))` directly. Two types with equal keys share one declaration; two with different keys never do.
2. **Distinct names, or a refusal.** When several distinct keys have the same field-name set in one module, each gets its own declaration name. The naming is deterministic and does not depend on traversal order (so it cannot differ between a full extraction and a detached or incremental mapping): the discriminator is derived from the structural key (a short digest of a canonical rendering of it) and never from a counter or a first-seen ordinal. The implementer decides, with the reason recorded in the handoff, between "the discriminator is always present" and "present only when the module holds more than one key for that name set" (the latter keeps today's names and goldens for every non-colliding program but needs a pre-pass; the former regenerates goldens). If a key cannot be rendered canonically (a type the mapper cannot name stably), the type is refused with a located TSL diagnostic from the existing set (choose from `spec/components/008-tsl-diagnostics.md`; adding a code is a CCR and is avoided if an existing one fits). The decl name always goes through the injective `declName` spelling, so the digest suffix cannot collide with a user name.
3. **Audit the other name-keyed sites.** `namedRecordOf` and `variantRecordOf` (field-name-set matches against collected interfaces and variant records) must compare field types, optionality and `readonly` too, or refuse when two interfaces/variants have the same names and different types. The audit is a table in the handoff: site, what it keyed on before, what it keys on now, a test row. Anonymous unions of anonymous records (`{a: number[]} | {a: string[]}`) are covered by a row.
4. **Regression tests** (Interface): `packages/front/test/record-identity.test.ts` and `packages/translate/test/record-identity.test.ts`, with fixtures under each package's `test/fixtures/record-identity/`.
5. **Regenerated artifacts only by their generators.** No golden, corpus or digest file is edited by hand (D-11). If the chosen naming changes any (Deliverable 2, "always present"), the task lists the touched artifact in `touches`, regenerates with the generators in the order TSIR goldens, Lean corpus, digest, and the handoff justifies every change in the digest's claims part. If the "only on collision" variant is chosen the expected delta is none, and `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/` or `packages/cli/test/golden/` (the corpus has no colliding programs; the implementer verifies that with a probe first).

6. **`declIdFor` never yields an absolute path (C09.18, amended 2026-10-05 from the T-CHK-18 gap 5; low priority).** `types.ts#declIdFor` falls back to an absolute path when the repository root is not a prefix of the file's real path (unreachable through `extractProgram`, reachable for `files`-gathered declarations). Make it refuse (a located TSL diagnostic from the existing set) or relativize; add a case to `packages/front/test/record-identity.test.ts` that builds a `files`-gathered program outside the root and asserts no absolute path appears in any declaration id.

## Interface
```ts
// packages/front/src/types.ts (module-internal; no exported surface changes)
// Invariant: for any two anonymous object types A, B mapped in one module,
//   id(A) === id(B)  iff  structuralKey(A) === structuralKey(B)
// where structuralKey covers field names, mapped field types, optionality,
// readonly, and exactness. A key that cannot be rendered canonically is
// refused (TSL diagnostic), never merged.
// Names: declName(id) is deterministic from the key alone, independent of
// traversal order, of the other declarations in the module, and of whether
// the type is mapped detached or in a full extraction.
```
Tests:
1. **Front, `record-identity.test.ts` (no Lean):** extract a fixture module holding `{ readonly a: number[] }` and `{ readonly a: string[] }` (as parameters of two functions, and as members of one union) and assert two distinct `record` declarations with different ids and names, each function's parameter `ref` pointing at its own; the same two types in the opposite source order yield the same names (order independence); equal keys (`{a: number[]}` written twice, also once readonly-qualified identically) share one declaration; `readonly` vs mutable, optional vs required, `number` vs `bigint` vs `string`, nested `{ a: { b: number } }` vs `{ a: { b: string } }` all separate. A detached mapping (`mapTypeDetached`) of each type returns the same name as the in-module mapping.
2. **Translate, `record-identity.test.ts` (Node vs Lean):** a fixture with the T-BLT-10 repro shape — `sumNums(o: { readonly a: number[] }): number` and `joinStrs(o: { readonly a: string[] }): string` (and a function taking each in one union) — compiled through `lean()` from `support/lean-probe.ts`; `#guard` rows for `sumNums({a:[1,2,3]})` and `joinStrs({a:["x","y"]})`, with the Node value computed fresh by importing the fixture; plus the pre-fix control (the same Lean text with the two parameter types swapped must be rejected) so the probe is shown able to see the mismatch.
3. Mutation expectations, below.

## Instructions
1. Reproduce first on `main`: the fixture above through `extractProgram`, show one `Record_RecordA` serving both parameters (record the output in the handoff). Write both tests first; they must fail.
2. Introduce the key helper and route every synthesis site through it (Deliverable 1); then the name discriminator (Deliverable 2); then the audit (Deliverable 3). Keep each step green.
3. Probe the committed corpus for colliding name sets before choosing the naming variant; record the probe.
4. Run `pnpm exec vitest run packages/front packages/translate`; if a generator-owned artifact changed, regenerate in the D-11 order and justify. Regenerate the trackers.

## Tests replaced (deleted / moved)
- **New at the interface:** the two `record-identity.test.ts` files (structure and Lean differential).
- **Deleted:** none. If an existing test pins a name-only identity (`rg -n "Record_Record|synthesizedName" packages/*/test`), it is rewritten to pin the structural identity and listed in the handoff; no assertion is loosened.
- **Kept unchanged (regression guards):** `types.test.ts`, `recursive-types.test.ts`, `types-detached.test.ts`, `record-field-accounting.test.ts`, `optional-length.test.ts` (its fixture may keep both `{a: …}` shapes, which then become a positive guard), the Node-vs-Lean suites, and the golden/corpus freshness gates.

## Acceptance criteria
- [ ] Two same-named, different-typed anonymous records are two declarations: `pnpm exec vitest run packages/front/test/record-identity.test.ts` → passes; on the pre-fix `types.ts` it fails (ids equal), recorded in the handoff.
- [ ] Lean agrees with Node on both shapes in one module: `pnpm exec vitest run packages/translate/test/record-identity.test.ts` → passes; on the pre-fix `types.ts` it fails with a Lean type mismatch (control row recorded).
- [ ] Order independence and detached equivalence are asserted in the front test (names are equal when source order is swapped and when mapped detached).
- [ ] The audit table (Deliverable 3) is in the handoff, one test row per site.
- [ ] Mutation expectations hold, each run against the two new test files and recorded in the handoff with KILLED or SURVIVED and a reason for any survivor: (M1) key on names only (restore the old behaviour) KILLED by both; (M2) drop `readonly` from the key KILLED by the readonly row; (M3) drop optionality from the key KILLED by the optional row; (M4) compare field types shallowly (ignore element types, so `number[]` equals `string[]`) KILLED by the repro; (M5) use a traversal counter as the name discriminator KILLED by the order-independence row; (M6) skip `namedRecordOf`'s type comparison KILLED by its audit row; (M7) share the cache entry across a detached mapping (leak) KILLED by `types-detached.test.ts` or the detached-equivalence row.
- [ ] No hand edit of generated artifacts: `git diff --stat` under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` is empty, or every changed file is the output of its generator, run in the D-11 order, with each digest claims-part change justified in the handoff.
- [ ] `node scripts/check-front-hygiene.mjs` exits 0 (no checker call added outside the adapter)
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **The merge can hide in `decls.set` overwriting.** Whether the first or the last registration wins today depends on the path; do not fix one site and leave the others. `rg -n 'synthesizedName\("Record"' packages/front/src` must show every site going through the helper.
- **Recursion.** A record that refers to itself (directly or via an alias) must get its id before its fields are mapped, as the existing recursive-type code does; the key for a recursive reference is the id under definition, not a re-mapped structure, or the key never terminates.
- **Structural key stability.** Do not build the key from `JSON.stringify` of objects whose property order depends on insertion; render a canonical string with fields sorted by name.
- **`exact`.** Records are `exact: true` today; a future non-exact record must not share a declaration with an exact one, so the flag is in the key.
- **Do not "fix" by erasing the second declaration's name clash with a counter.** A counter is order-dependent and breaks the detached/full equivalence; the digest of the key is the only discriminator.
- **Shared file.** `packages/front/src/types.ts` is ordered BUG-05 → CHK-01 → CHK-02 → CHK-03 → CHK-06; this task is after CHK-06 (V8). If a task that also lists `types.ts` is filed later, order the pair with `depends_on` in a plan commit.

## Out of scope
- The checker seam and brands (T-CHK-07), tuples (T-CHK-06), the Lean-name spelling rules (T-NAME-01).
- Structural identity of anything other than anonymous object types and the synthesized record paths listed above (enums, aliases and unions keep their existing keys).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
