---
id: T-CHK-11
title: "Key anonymous record identity by the full structural type, so same-named fields with different types are never merged"
phase: CHK
lane: front
status: review
owner: impl-T-CHK-11
claimed_at: 2026-10-05T12:17Z
size: M
priority: critical-path
depends_on: [T-CHK-06, T-CHK-19, T-FLOW-11]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/services-record-identity.test.ts"
  - "packages/front/test/fixtures/services-identity/**"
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
  - "packages/tsir/test/fixtures/effect-adapter/**"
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
- [x] Two same-named, different-typed anonymous records are two declarations: `pnpm exec vitest run packages/front/test/record-identity.test.ts` → passes; on the pre-fix `types.ts` it fails (ids equal), recorded in the handoff.
- [x] Lean agrees with Node on both shapes in one module: `pnpm exec vitest run packages/translate/test/record-identity.test.ts` → passes; on the pre-fix `types.ts` it fails with a Lean type mismatch (control row recorded).
- [x] Order independence and detached equivalence are asserted in the front test (names are equal when source order is swapped and when mapped detached).
- [x] The audit table (Deliverable 3) is in the handoff, one test row per site.
- [x] Mutation expectations hold, each run against the two new test files and recorded in the handoff with KILLED or SURVIVED and a reason for any survivor: (M1) key on names only (restore the old behaviour) KILLED by both; (M2) drop `readonly` from the key KILLED by the readonly row; (M3) drop optionality from the key KILLED by the optional row; (M4) compare field types shallowly (ignore element types, so `number[]` equals `string[]`) KILLED by the repro; (M5) use a traversal counter as the name discriminator KILLED by the order-independence row; (M6) skip `namedRecordOf`'s type comparison KILLED by its audit row; (M7) share the cache entry across a detached mapping (leak) KILLED by `types-detached.test.ts` or the detached-equivalence row.
- [x] No hand edit of generated artifacts: `git diff --stat` under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` is empty, or every changed file is the output of its generator, run in the D-11 order, with each digest claims-part change justified in the handoff.
- [x] `node scripts/check-front-hygiene.mjs` exits 0 (no checker call added outside the adapter)
- [ ] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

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

### 2026-10-05T15:05Z · impl-T-CHK-11 · claimed → review
- Did:
  - `packages/front/src/types.ts`: one helper owns anonymous-record identity. `recordKey` is a canonical string (object keys sorted, fields sorted by name) of `(name, mapped type, optional)` plus `exact`; a `ref` compares by declaration id, `readonly` is part of an array's or tuple's mapped type, a property-level `readonly` modifier is not in the TSIR model and so not in the key. `structuralName(base, key)` = `<field-name spelling>-<first 12 hex of sha256(key)>`; `anonymousRecordIdentity` / `registerAnonymousRecord` are the only ways an id is obtained (type-literal alias target, `mapObject` tail, `Merged` intersections, both `Schema.TaggedStruct`/`Schema.Struct` text paths, the variant records of unnamed unions in `mapDiscriminatedUnion` and `mapSchemaUnionMembers`). An existing declaration at the id with a different key is a refusal (TSL-E108), never a merge. `rg 'synthesizedName\("Record"' packages/front/src` now shows only the helper call sites' parts (no direct `declIdFor(ctx, sourceFile, synthesizedName(...))` for a record).
  - Unnamed unions are keyed too (not listed in the task, needed for the invariant): `{kind:"x"; v:number[]} | {kind:"y"}` and the `string[]` twin shared `UnionXY` and `RecordX`, so fixing the records alone would still let the second union overwrite the first. `unionIdentity` keys an unnamed union by its tag field and variant record ids (which are structural). Named unions (alias names) keep their name.
  - C09.18: `declIdFor` throws (internal error) instead of returning an absolute path; the mapper's own paths use `declIdOrRefusal`, a located TSL-E116 (`collectTypeDecls` pushes it to the declaration diagnostics and skips the file's declarations; the synthesized-record path and enum path return it). A relative id cannot be produced for a file outside the root (`RelPath` forbids `..`), so refusal, not relativisation. `effect.ts#servicesRecord` still calls `declIdFor` (not in touches, unreachable through `extractProgram`): it would throw for a ctx whose source file is outside the root.
  - `isDiagnostic` made generic so it narrows `TypeId | Diagnostic`.
  - Tests: new `packages/front/test/record-identity.test.ts` (14 rows) and `packages/translate/test/record-identity.test.ts` (Node-vs-Lean rows through `lean()`, plus the swapped-types control), fixtures under each `test/fixtures/record-identity/`; the translate test is in SPAWNING_TESTS (`vitest.config.ts`). Rewritten name-pinning tests (pin the structural identity with the digest pattern, no assertion loosened): `adapter-effect.test.ts` (APP_ERROR), `call-flows.test.ts` (one row), `externals-params.test.ts` (3 asserts, now also `-[0-9a-f]{12}$`), `optional-length.test.ts` (aliases read off the module instead of the pinned `Record_RecordA` etc.), `sourcemap.test.ts` (146 -> 150 types, 78 -> 82 unspanned). Hand-written proofs that named a renamed record updated: `proof/TsLeanProofs/{InlineObjectParam,PolicyRelationshipSignature,VoidAndReturnRecord}.lean` (name spelling only; 586 theorems still PROVEN).
- Naming decision (Deliverable 2): ALWAYS PRESENT. "Only on collision" cannot meet the Interface invariant (the name is independent of the other declarations in the module and of detached vs full mapping): a lone detached mapping cannot know a collision exists, and a first-seen bare name is order dependent. Cost: every anonymous record/merged/unnamed-union name in the corpus changes (goldens, corpus, digest regenerated). The separator is `-` (no TypeScript identifier contains it, so no user declaration can spell the name; `declName` escapes it injectively as `ᵤ002D`).
- Corpus probe (instruction 3): before the change the committed corpus held two merged pairs. `gen-tsir-goldens` shows +4 type declarations: matcher-union 2 -> 3 (`Record_tagValue`, two variants with different `_tag` literals shared one record), schema-union-widening 2 -> 4 (`Record_tagPath`, `Record_tag`), void-and-return-record 2 -> 3 (`RecordFields`, two different field types). So the bug was live in the committed corpus, not only in the repro.
- Audit table (Deliverable 3). Site | keyed on before | keys on now | test row (front `record-identity.test.ts` unless noted):
  | type-literal alias target (`mapAliasTargetNode`) | sorted field names | `recordKey` | "same field names, different element types"; "type-level readonly, optional, number/bigint/string, nested" |
  | `mapObject` anonymous tail | sorted field names | `recordKey` | same rows (parameters are `mapObject` types); order independence rows |
  | `Merged` intersection | field names | `recordKey` (kind `Merged`) | "intersections merging the same names with different types" |
  | `Schema.TaggedStruct` / `Schema.Struct` text paths | field names | `recordKey` | "Schema.Struct text path" (the TaggedStruct path shares the helper; its data is the matcher-union/schema-union-widening golden delta) |
  | unnamed-union variant records (checker path and `Schema.Union` path) | `Record<Tag>` | `recordKey` of the variant's fields | "two unnamed unions over the same tags with different payloads" ; translate test `countNums`/`countStrs` |
  | unnamed union itself | `Union<Tags>` | tag field + variant record ids | same row, translate rows |
  | `namedRecordOf` | field names, optionality and `sameType` (already) | unchanged: compares name, optional, type; `readonly` deliberately ignored (see deviations) | "audit: an anonymous record with the field NAMES of a collected interface but other types is not that interface" |
  | `variantRecordOf` | tag + remaining names, optionality, `sameType` (already) | unchanged | "audit: an anonymous record carrying a variant's tag but other field types is not that variant" |
  | `namedUnionOf` | tag field, tags, variant fields (already) | unchanged | goldens (matcher-union) |
  | Enum / named alias unions / `Services*` records | member set / alias name / port keys | unchanged (out of scope; `servicesRecord` keys a port by key with its shape identity checked per key) | n/a |
  Non-discriminated `{a:number[]} | {a:string[]}` stays refused (TSL-E103), asserted ("stays refused, never merged").
- Reproduction on main (instruction 1): with `packages/front/src/types.ts` stashed to pre-fix, `pnpm exec vitest run packages/front/test/record-identity.test.ts packages/translate/test/record-identity.test.ts` exit 1: 10 failed; `sumNums` and `joinStrs` both `Record_RecordA` ("expected 'Record_RecordA' not to be 'Record_RecordA'"), ids equal, one `a : List JsString` declaration serving both. The Lean control row also fails pre-fix (the swapped literal elaborates, because there is only one record), which is exactly the bug; with the fix it is rejected with a type mismatch.
- Acceptance:
  - `pnpm exec vitest run packages/front/test/record-identity.test.ts` -> exit 0, 14 passed (pre-fix: failed)
  - `pnpm exec vitest run packages/translate/test/record-identity.test.ts` -> exit 0, 2 passed (pre-fix: failed)
  - `pnpm exec vitest run packages/front packages/translate` (before test rewrites) -> 7 failed, all name pins listed above; after rewrite those files pass; sourcemap totals fixed afterwards (`sourcemap.test.ts` 20 passed)
  - generators in D-11 order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (wrote 48), `scripts/gen-corpus-lean.mjs` (wrote 129 files), `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (first attempt exit 1: three hand-written proofs named renamed records; fixed, rerun exit 0: build pass, audit clean, 586 PROVEN)
  - `--check` of gen-tsir-goldens, gen-corpus-lean, gen-loop-examples, gen-lean-grids, gen-lean-tokens: all exit 0
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0
  - `node scripts/check-plan.mjs`: exit 1 on this branch only from three V8 overlaps that need a plan commit on main (see Open). With the three `depends_on` edges applied locally (not committed) it is exit 0 with one V9 warning (T-CHK-11 / T-CHK-19, externals-params).
  - full `pnpm check`, run 1 (tree 9f21a21b + the three local plan edges): all non-vitest steps ok; vitest phase: 4 failures = the 3 known evaluate-decision KNOWN-FAILUREs plus `sourcemap.test.ts` totals (146 -> 150), fixed in be191cad. Run 2 on the final tree could not start the heavy phase: `run-check: refusing to start the heavy phase: 3.7 GiB free ... need TSL_MIN_FREE_GB=5` (exit 5; the volume was at 3.2 GiB, consumed outside this worktree, which is 531 MB). PROTOCOL §14 says stop below 5 GiB, so I did not lower the guard. Unrun on the final tree: the vitest phase of `pnpm check`; the sourcemap fix was run alone (20 passed).
- Tree: 2ca76cef6fbfb51759c21bdcc24a2c64f6c81ae5 (code HEAD be191cad before this entry); base 664baea1 (main at claim)
- Baseline-only: no for run 2 (not completed); run 1 was baseline-only except the sourcemap pin, now fixed.
- Probes: mutations against both new test files (+ types-detached.test.ts): M1 names-only key KILLED (8 rows, both files); M2 drop readonly KILLED (readonly row); M3 drop optional KILLED (optional row); M4 shallow field types KILLED (5; repro, Lean rows); M5 per-context ordinal discriminator instead of the digest KILLED (both order-independence rows; a first, global-counter variant survived the order rows because the map persisted across extractions, so the mutant was made per-context); M6 skip `namedRecordOf` type compare KILLED (audit row); M7 no rollback of a detached session KILLED (types-detached x3 and the detached-equivalence row); extra: M8 absolute-path fallback restored KILLED; M9 unnamed-union key ignores variants KILLED; M10 variant record unkeyed KILLED; M11 merged unkeyed KILLED. No survivor among those. Not mutation-tested: the digest-collision refusal (TSL-E108 in `anonymousRecordIdentity` / `unionIdentity`): a 48-bit collision cannot be constructed, so it has no test row (fail-closed guard).
- Regenerated artifacts: changed. 11 goldens, 22 corpus `.lean`/`.sourcemap.json` + 3 `Oracle.lean`, digest. Digest claims part: `declarations` 323 -> 327, `built`/`extracted`/`translated` 248 -> 252; `verdict`, `steps`, `theorems` (586 PROVEN, 0 UNPROVEN, 20 under external hypotheses, 116 lemmas) and `register` unchanged. The +4 are exactly the four records that were wrongly merged (matcher-union +1, schema-union-widening +2, void-and-return-record +1); `corpus.sha256` and byte count change because names changed. Census `cmp` not required by this task and not run (nothing written under ../qadi). DRT pr/nightly not run: no DRT report is committed and the gate-run vitest phase includes the DRT suites; names only.
- Flakes: none observed.
- Evidence: commits 9b941652 (code), 9f21a21b (regenerated), be191cad (sourcemap pin, touches).
- Deviations:
  1. Unnamed unions are also keyed structurally (not in the task's site list): required by the invariant, see Did. Accepted.
  2. `readonly` is not compared by `namedRecordOf`/`variantRecordOf` (`sameType` ignores it, with its documented reason: `readonly T[]` and `T[]` are one Lean `List`, and an anonymous literal must still resolve to a recursive or union-carrying interface, a distinct nominal Lean type). It IS in the anonymous-record key; both declarations then abbreviate one canonical shape in Lean (`shapes.ts` ignores `readonly`), so a `readonly` difference costs no Lean assignability. Accepted; flag for the reviewer.
  3. The property-level `readonly` modifier is not part of the key (`TsirField` has no such flag; adding one is a `schema.ts` change, out of scope); the task's "readonly vs mutable" row is the type-level `readonly` of the field type (`roNums`).
  4. `touches` amended (PROTOCOL 6.3): vitest.config.ts, four pinned test files, three hand-written proofs, sourcemap.test.ts, goldens, corpus, digest.
  5. Full `pnpm check` not completed on the final tree (disk guard), see Acceptance.
  6. `declIdFor` throws rather than refusing; the refusal lives in `declIdOrRefusal`. `effect.ts` untouched.
- Open: BLOCKING for merge, needs a plan commit on main (V8): `T-FLOW-11` and `T-BLT-12` must `depends_on` T-CHK-11 (their `touches` overlap `call-flows.test.ts` / `optional-length.test.ts`), and T-CHK-19 (in flight, claimed) must be ordered with T-CHK-11 on `packages/front/test/externals-params.test.ts` (three asserts changed here; T-CHK-19 should rebase on this branch or this one after it). Until then `check-plan` step 10 fails on this branch. `servicesRecord` in `adapters/effect.ts` keeps a throwing `declIdFor` for a ctx outside the root (unreachable through `extractProgram`; candidate follow-up). The `-` discriminator makes Lean names longer (`Record_RecordAᵤ002D<12 hex>`); hand-written proofs must use the spelling the generator writes.
- Next: reviewer: rerun `pnpm check` on the rebased tree (R4: goldens -> corpus -> digest), confirm the digest claims part against rebased main, and run the plan commit for the V8 edges first. T-CHK-19 and any task touching a name-pinning test should read anonymous record names as `<Name>-<12 hex>`.

### 2026-10-05T15:40Z · reviewer-T-CHK-11 · review (steps 1-4 PASS; not merged: waits on T-CHK-19, T-FLOW-11 and the 5 GiB disk guard)
- Verdict: APPROVE-PENDING (no change requested). Blockers to merge, none a defect of this diff: (1) V8 order: this task now `depends_on` T-CHK-19 and T-FLOW-11 (shared `externals-params.test.ts` / `call-flows.test.ts`); it rebases after them. T-BLT-12 `depends_on` T-CHK-11 (plan commit 4264978d on main). (2) full `pnpm check` (vitest.config.ts is in the diff) not run: volume 4.0 GiB free < TSL_MIN_FREE_GB=5; guard not lowered.
- Re-run on 38d247cc (rebased on 4264978d): both record-identity test files 16 passed; five `gen-*.mjs --check` exit 0; goldens -> corpus -> `verify --gate` regenerated: git diff empty (byte-identical), 586 PROVEN, axioms clean; `check-plan` exit 0; hygiene 0; typecheck:packages 0; vitest packages/front packages/translate + verify.test + vitest-projects: 122 files / 4789 tests passed.
- Digest claims part vs main: only declarations 323->327 and built/extracted/translated 248->252; the +4 are exactly the wrongly merged records (matcher-union Gte/Lt, schema-union-widening SubjectRef/SubjectIdRef vs ResourceRef/ActionRef, void-and-return-record optional vs required `fields`).
- Mutations (mine): digest length 0, key drops field type, union key drops variants, digest of base only, absolute-path fallback: KILLED. Survivors: canonicalJson unsorted keys (equivalent: mapper emits stable key order), tagField dropped from union key (equivalent: the tag is a field of every variant record), E108 collision guard removed (48-bit collision cannot be built), recordKey field sort removed (TEST GAP: no row swaps field order inside one record), key without field names (TEST GAP: names are only in the base name; `{a, bc}` vs `{a, Bc}` share base `RecordABc`, so only the key keeps them apart).
- Gaps to file: (a) test rows for within-record field order and for case-different field names; (b) `adapters/effect.ts#servicesRecord` is name-keyed (`Services<keys>`), shape checked per call only, and still calls the throwing `declIdFor`; (c) the digest appears in user-facing diagnostic text (`RecordField-<digest>`).

### 2026-10-06T00:50Z · closer-T-CHK-11 · review (STOPPED before merge: servicesRecord merge reproduced)
- Did: rebased onto main de73b8ce (conflicts: `call-flows.test.ts` row for `Object.values` kept main's `[string, Len]` text and this task's `RecordField-<digest>`; the regenerate commit's digest conflicted and was taken from main, to be regenerated, not hand-merged). Added three rows to `packages/front/test/record-identity.test.ts` (fixtures `input.ts` and `reversed/input.ts`): the T-FLOW-11 repro (`{a: number[]}`, `{a: Len | undefined}`, `{a: Len}` are three declarations with three names), field order inside one record (same types in two orders share a declaration; one differing type separates), case-different names (`{bc}` vs `{Bc}`, one base name `RecordBc`, two declarations). 17 passed. Mutations: key without field names KILLED (case row; a first two-field version `{a,bc}`/`{a,Bc}` did NOT die because the base names differ, so the row was changed to the single-field pair); `recordKey` without field sorting KILLED (order row).
- BLOCKER finding (not merged): `adapters/effect.ts#servicesRecord` merges two ports that share a key but differ in shape when they occur in DIFFERENT requirement sets. Repro (evidence in the closer scratchpad `chk11-probe/`): one module, `Context.Service<ShapeA>("app/Same")` and `Context.Service<ShapeB>("app/Same")`, `useA(): Effect<number, never, ShapeA>` and `useB(): Effect<string, never, ShapeB>` each doing `yield* Tag`. With `keepEffectComputations: true` both extract and `module.types` holds ONE `ServicesApp_Same` with field `app/Same : ShapeB`, so useA's requirement type refs a record that says ShapeB (`registerDeclaration` overwrites by id; the per-call E403 check only compares ports within one call). On the default path the functions are withheld with TSL-E400 but the stray wrong `ServicesApp_Same` declaration is still registered. Fix belongs in `servicesRecord` (key the name by the port shapes' identity digest and use `declIdOrRefusal`, or refuse E403 across the module) and touches `packages/front/src/adapters/effect.ts`, not in this task's `touches`; needs a decision (amend touches or file a task) before merge.
- Not run (stopped): regeneration, proofs, gen checks, census, DRT, full `pnpm check`. Not merged; worktree and branch kept.
