---
id: T-P0-27
title: "TSIR type declarations carry a source span (synthesized types included)"
phase: P0
lane: front
status: done
owner: wf43-impl-T-P0-27
claimed_at: "2026-12-11T16:18:01Z"
size: M
priority: normal
depends_on: [T-P2-08]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/**"
  - "packages/front/src/types.ts"
  - "packages/tsir/src/version.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/src/translation.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/translate/test/mutation-names-sourcemap.test.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/support/drt-post-state-program.ts"
  - "packages/front/test/**"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - ".reports/tsl/verify/report.json"
kpis: []
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-293
---

# T-P0-27 — TSIR type declarations carry a source span

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P2-08](../../P2-translator/tasks/T-P2-08-source-maps.md)
> **Unblocks:** full "every Lean declaration maps to a TS span" (T-P2-10 reports)

## Goal

Every `TsirTypeDecl` has a `span`: the top-level statement for a named type, and the use-site type node (first occurrence) for a type the type mapper synthesizes. The T-P2-08 source maps then map all 95 corpus types (today 73 have `ts: null`, `spanSource: null`) and `summarize` reports `typesWithoutSpan: 0`.

## Why

T-P2-08 (CCR-EL-143) found the gap: TSIR type declarations are span-less (EL-COMP-005), and 73 of 95 corpus types are synthesized (inline object types, string-literal unions), so their Lean declarations cannot be traced to TypeScript. PRD §113 wants failures to surface the source-level reason; a proof or type error inside a synthesized shape currently points nowhere. The T-P2-08 spec (EL-COMP-004 ts-lean section) records the gap as a TSIR contract change, out of its scope.

## Read first

- `spec/components/004-source-maps.md` (ts-lean section), `spec/components/005-tsir-v0.md` (§2 spans, the `TsirTypeDecl` union)
- `packages/translate/src/sourcemap.ts` (`typeSpans`, `spanSource`, `summarize`), `scripts/check-corpus-sourcemaps.mjs`
- T-P2-08 handoff log (deviation 2, Open)

## Deliverables

- `TsirTypeDecl` gains `span` (decide required vs optional: a required field changes every golden; prefer required and regenerate; if optional is chosen, justify it in the CCR). The front end fills it (statement span for named types, first use-site type node for synthesized ones).
- `sourcemap.ts` uses the TSIR span for types (`spanSource: "tsir"`), drops the manifest `typeSpans` side channel, and `check-corpus-sourcemaps.mjs` asserts every type entry has a span.
- Goldens, corpus and source maps regenerated; EL-COMP-005 and EL-COMP-004 revised; CCR row (reserve the next free `CCR-EL-NNN` in the claim commit). This changes EL-COMP-005, so tsir schema consumers (front, translate, drt, smt) must all compile: `pnpm check` is the arbiter.

## Instructions

1. Extend the schema and decode/encode; keep canonical JSON key order.
2. Fill spans in the type-mapping path in `packages/front`, one site per declaration.
3. Regenerate: `node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`. Never hand-edit goldens.

## Acceptance criteria

- [x] `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` reports `0 synthesized without one` (all types spanned)
- [x] red gate: dropping a type span from a committed map, or shifting one by 1, exits 1; regeneration restores it
- [x] spec gates and `node spec/scripts/check-dod-table.mjs` exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (reviewer wf43-rev-T-P0-27, §9 step 5 solo full gate: exit 0, baseline-only)
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- A synthesized type can be used at several sites; pick one deterministically (first in source order) and document it.
- Spans are UTF-16 offsets from the front end, never recomputed in the translator.

## Out of scope

- Externals (`External.lean` is corpus-global, signature-keyed, with no TS declaration).
- Report rendering (T-P2-10).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-11T16:18Z · wf43-impl-T-P0-27 · todo → claimed (plan amendment, PROTOCOL §6.3, in the claim commit)
- Reserves CCR-EL-293 (EL-COMP-005 and EL-COMP-004 change).
- Touches amended: `packages/front/src/types.ts` (the type mapper is this file; the listed `packages/front/src/types/**` matches nothing), `packages/tsir/src/version.ts` (a new key on `TsirTypeDecl` is a TSIR spelling change, `tsir/0.10`, like every additive change since `tsir/0.1`; the version module is the only place that spells a version), `packages/cli/test/golden/corpus.report.digest.json` (PROTOCOL §8 R3: the task changes TSIR goldens, an input of the corpus verify report).
- V10: `T-TRK-15` (front/test specs tests), `T-BLT-22` (effect-adapter goldens under `packages/tsir/test/fixtures/effect-adapter/`, which the front regenerates with type spans, and `form-migration.test.ts`) and `T-BLT-EXIT` (`packages/tsir/test/fixtures/mutation-catalogue/**`) now depend on in-flight T-P0-27, as check-plan requires.

### 2026-12-11T16:33Z · wf43-impl-T-P0-27 · in-progress (plan amendment, PROTOCOL §6.3)
- Touches amended (8 paths). The deliverable "sourcemap.ts uses the TSIR span for types and drops the manifest `typeSpans` side channel" reaches past `sourcemap.ts`: the type's TSIR span travels on its translation outcome like a function's (`packages/translate/src/translation.ts`, one key on the type outcome), `FrontFacts` loses `typeSpans`, so its one production caller (`packages/cli/src/corpus.ts`, `leanCorpusTranslation`, which now takes `Pick<GoldenManifest, "refused">`) and the tests that pass `{ refused: [], typeSpans: [] }` literals (`packages/translate/test/{mutation-names-sourcemap,constant-line-sites,program}.test.ts`, `packages/cli/test/{cast-assumption-report,cross-module-ref}.test.ts`, `packages/cli/test/support/drt-post-state-program.ts`) change by that key only (`mutation-names-sourcemap.test.ts` also restates the type rules). The manifest's `typeSpans` stay (TSL-C3 reads them, `tsl-c3.ts`).

### 2026-12-11T17:00Z · wf43-impl-T-P0-27 · in-progress (plan amendment, PROTOCOL §6.3)
- Touches amended (2 paths). `packages/translate/test/constant-initialiser-16.test.ts` decodes a freshly extracted module as a `tsir/0.5` and a `tsir/0.4` document; the module now carries type declaration spans, which those versions refuse, so the test strips them first (its subject, `hoisted`, is unchanged). `.reports/tsl/verify/report.json` is regenerated with the digest, as every TSIR spelling change has done (T-P6-14, T-P6-08): the `tsir/0.10` spelling and the module TSIR hashes change, the claims part is identical.

### 2026-12-11T18:40Z · wf43-impl-T-P0-27 · review
- Branch `tsl/T-P0-27-tsir-type-decl-span` (worktree `../tsl-T-P0-27`, HEAD `ee26eb5f`, rebased on main `d23df885`). CCR-EL-293.
- What changed:
  - `@ts-lean/tsir`: `tsir/0.10` (`SCHEMA_VERSION`; accepted list newest first). Every `TsirTypeDecl` kind gains an optional `span` (`Schema.optionalKey(SourceSpan)`); `validateTypeDeclSpans` (both decoders) refuses a span on a `tsir/0.9`-or-older document, a span outside the module's file, and an empty one (`end <= start`).
  - Front (`types.ts`): the mapper keeps each declaration's site in a journaled `sites` map BESIDE `decls` (never in the decl: identities are compared by content). A named type (interface, enum, class, union alias) is pinned at its top-level statement; a synthesized type takes the earliest site in source order (smaller start, then smaller end) in the module's own file, whatever order the mapper meets its sites in; variant records take their member type nodes. `retractType` and rollback forget the site. `lower/module.ts` attaches it (`declarationSpan`).
  - Translate: the type outcome carries the span (`translation.ts`); `sourcemap.ts` reads it (`spanSource` is `"tsir"` only, `FrontFacts` is `{ refused }`), and `verifySourceMap` exempts a type the source does not declare by name from the identifier check (`declaresType`). `scripts/check-corpus-sourcemaps.mjs` requires every type entry to carry exactly its TSIR span.
  - Regenerated: TSIR goldens (all 155 types spanned; the 69 named spans equal the former manifest `typeSpans` exactly; nothing else changed but `schemaVersion`), the corpus source maps (no `.lean` changed), the effect-adapter TSIR fixtures, the sample, the digest, the verify report, the DRT pin.
  - Specs: EL-COMP-005 1.28 (§2, §3, §8.1, §8.2), EL-COMP-004 1.4, README 1.293.
- Commands and results:
  - Cheap gates: `pnpm -s typecheck:packages` → 0. `node scripts/check-front-hygiene.mjs` → ok. Spec gates: `check-registries` (5 OK), `check-links` (261 OK), `check-ccr` (289 registered, 289 cited), `check-dod-table` (46 rows agree) → all 0.
  - Pre-review gate, whole suites one at a time:
    - `npx vitest run packages/tsir` → 31 files, 1952 passed.
    - `packages/front` → 125 files. The first run had 25 failures; the 5 files were fixed (4 exact-equality expectations now expect `span`; `lower-panic` compares a type's content without its span, below). Each was re-run green: adapter-effect 62/62, the three union/generic files 30/30, lower-panic 292/292. The new `type-decl-spans.test.ts` is 8/8 (in-process, no spawn: unit).
    - `packages/translate` → 3131/3132. The one failure, `constant-initialiser-16`, decoded a fresh module as `tsir/0.5`/`0.4`; it now strips type spans first, 25/25.
    - `packages/cli` → 876/878. The 2 failures were the stale digest and DRT pin; after regenerating, `drt-gate.test.ts` + `verify.test.ts` → 81/81.
  - Check-steps, each run alone, each exit 0:
    - 71-tsir-determinism: 2 files byte-identical across two processes.
    - 72-tsir-goldens: 51 byte-identical.
    - 73-assumptions: 0 undeclared.
    - 71-census-freshness: fresh.
    - 79-source-maps: "117 functions + 6 constants spanned from TSIR; 155 types (155 spanned from TSIR, 0 synthesized without one); 75 front-end refusals and 0 translator refusals".
    - 74-corpus-lean: 138 byte-identical.
    - 77-regeneration: 138 byte-identical.
    - 88-census-generality-fresh: fresh.
    - 80-drt-pr: "107 declaration(s) held to their pinned outside counts, 0 rise(s), 0 stale module(s), 0 unpinned".
  - Red gate on `InlineObjectParam.sourcemap.json`: shifting a type span by 1 → exit 1 ("span differs from its TSIR span"); dropping one (`ts: null`) → exit 1 ("has no span"); after `git checkout` of the map → exit 0.
  - Digest: `pnpm ts-lean verify --gate ...` → verdict pass. Only `report.bytes` and `report.sha256` changed (+3 bytes: three `tsir/0.10` spellings). `jq -S '{verdict, steps, summary, register, theorems}'` hashes identically to main (`559aee35...`).
  - DRT re-pin: `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` → PASS, 20803 cases; `pr.json` copied. The diff is 37 `tsirHash` lines only (the modules that declare types): no rise, no per-declaration count changed.
  - Full `pnpm check` (§7(a): the diff touches `packages/tsir/src/schema.ts` and `scripts/**`), detached, load 6.65 at start → exit 0, "run-check: all steps passed". Vitest: 15438 passed, 3 failed; the 3 failures are exactly the baseline KNOWN-FAILURE `evaluate-decision.differential` tests.
- Implementer mutations, each `mutation → killing test`; runner `mutants-T-P0-27.py`; each reverted:
  - M1 version gate removed → version.test "a tsir/0.9 document that carries one is refused ..." (+3 more).
  - M2 file check removed → version.test "in every version, a span lies in the declaration's own module file and is not empty".
  - M3 `<=` → `<` (empty allowed) → same test.
  - M5 first site wins → type-decl-spans "a synthesized type is spanned at its earliest site in source order ..." (+2).
  - M5b later start wins → same (+1).
  - M5c longer wins at a tie → type-decl-spans "at one start, the shorter site wins, in either order".
  - M6 other-file check removed → type-decl-spans "a rollback forgets a site ...; a site in another file is no site of this module".
  - M8 module.ts does not attach → type-decl-spans "every declaration has a span ..." (+3).
  - M9 translation drops the span → sourcemap.test "every declaration takes its TSIR span, a type's included" (+4).
  - M10 a span-less type is an internal error → mutation-names-sourcemap "a type takes its outcome's TSIR span (T-P0-27), or null ..." (+2).
  - M11 `declaresType` always true → mutation-names-sourcemap "a type the source declares by name ...; a synthesized type is exempt".
  - M12 always false → same test.
  - M14 variant record at the union site → type-decl-spans "a named union's variant records are spanned at their member type nodes".
  - M15 aligned member node dropped → same test.
  - Equivalent under today's call paths (argued, not killed):
    - M4 (statement pin removed) and M13 (mapAlias statement note removed): a named type's first registration already passes its statement as the site (`collectTypeDecls` maps the alias target with `at = entry.declaration`, also when T-P2-77 maps it on demand), and no non-statement note ever reaches a named id (re-mapped unions resolve through `namedUnionOf` without noting). This was probed with an inline union before its alias, and with a variant alias before its union: the spans are identical with and without each mutant. The pin keeps the rule stated in EL-COMP-005 §2 independent of future call paths.
    - M7 (`retractType` keeps the site): `declarationSpan` answers only for an id in `decls`. A retracted id is either refused for good (refusal publish: its name resolves to the refusal) or re-registered as the same TSL-E109 instance that is retracted again.
- Deviations:
  - `span` is OPTIONAL in the schema, not required. A span is a location, not meaning; older documents and ~60 hand-built `TsirTypeDecl` test files (translate/drt/smt, outside touches) have none. The front writes it on every declaration, the decoder enforces version, file and non-emptiness, and check-step 79 requires it on every corpus type.
  - The spelling moved to `tsir/0.10` (strict decode: a 0.9 consumer refuses the key).
  - Spans are kept beside the mapper's decls, not in them.
  - `verifySourceMap` exempts synthesized types from the identifier check.
  - The manifest `typeSpans` stay (TSL-C3 reads them); only the source maps stopped using them.
  - `lower-panic.test.ts` compares type declarations without their span. A panic that refuses an earlier declaration legitimately moves a synthesized type's earliest site; its content is still compared byte for byte.
  - Touches amended twice on main (32813c57, d23df885). V10 edges added at claim (e348671b).


### 2026-12-11T17:39Z · wf43-rev-T-P0-27 · review → in-progress (changes requested)
- Reviewed branch HEAD `526a8059` (based on main `d23df885`, no rebase needed). §9 steps 1 to 4 done. Step 5 was not run: it is a solo exception (§7(a): `schema.ts`, `scripts/**`), but the outcome is not approve.
- Step 1:
  - The diff stays inside `touches` (as amended in 32813c57 and d23df885). The tracker diff is empty.
  - Deviations 1 to 8 are accepted: optional `span` is justified in CCR-EL-293 and EL-COMP-005 1.28; the `tsir/0.10` bump is version-gated by list order, not string order.
  - Deviation 9 is accepted only for M4/M13 (my R10 agrees: the statement pin survives every test).
- Acceptance re-run (clean branch):
  - `check-corpus-sourcemaps` → exit 0, "155 types (155 spanned from TSIR, 0 synthesized without one)".
  - Red gate on `TaggedDataUnion.sourcemap.json`: shifting a type span's end by 1 → "span differs from its TSIR span"; dropping one → exit 1 "has no span"; after `git checkout` → exit 0.
  - Spec gates `check-registries`, `check-links`, `check-ccr`, `check-dod-table` → all 0.
- Cheap gates: `pnpm -s typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan` → 0 (stale-tracker warnings only, expected on a branch).
- Targeted suites (type-decl-spans, version, sourcemap, mutation-names-sourcemap) → 212/212.
- Reviewer mutations (independent; runner `rev-mutants.py` in the reviewer's private scratch dir; each reverted, tree clean):
  - Killed:
    - R1 module.ts drops the span on records → type-decl-spans ×3.
    - R2 / R3 `validateTypeDeclSpans` removed from `decodeTsirModule` / `decodeTsirProgram` → version.test "a tsir/0.9 … document that carries one is refused".
    - R4 / R5 `declaresType` without `class` / `enum` → mutation-names-sourcemap "a type the source declares by name …".
    - R7 `sites` as a plain Map (not journaled) → type-decl-spans "a rollback forgets a site …".
    - R8 literal-union enum notes no site → type-decl-spans ×2.
    - R9 anonymous record notes no site → type-decl-spans ×3.
    - R11 translation drops the type span → sourcemap.test ×3.
    - R13 version floor `TSIR_0_9` → version.test.
    - R14 typeofUnion notes no site → primitive-unions.test (whole front suite).
  - Survived:
    - R10 (the statement pin): equivalent, the same as the implementer's M4.
    - R6 (`genericInstanceDeclaration`'s existing-declaration branch notes no site): survives type-decl-spans, the TSIR golden `--check` and check-step 79. See finding 2.
    - R12 (`check-corpus-sourcemaps.mjs` loop without `...mod.types`): no test covers it; step 74 byte-identity still catches a corrupted committed map. See finding 3.
- baseline-only: n/a (no full gate run).
- Findings:
  - [ ] **1 (blocking): the "earliest site in source order, whatever order the mapper meets it" rule is false for two synthesized kinds.**
    - This contradicts:
      - EL-COMP-005 §2 as revised ("so the order the mapper meets the sites in never decides it")
      - the `types.ts`/`schema.ts` docs
      - the task Pitfall ("first in source order")
    - Reproduction: probe tests in the reviewer's private scratch dir, `zz-rev-probe.test.ts`, which extract one `input.ts` each.
    - (a) Recursive generic instance:
      ```ts
      export function early(r: Role<"a">): number { return r.inherits.length }
      export interface Holder { readonly r: Role<"a"> }
      export interface Role<T extends string> { readonly name: T; readonly inherits: ReadonlyArray<Role<T>> }
      export function late(h: Holder): number { return h.r.inherits.length }
      ```
      `Role__lit("a")` is spanned at line 2 (the `Holder` statement), not at `early`'s parameter on line 1. The order of the first two lines changes the answer, so the mapper's visit order decides it.
      Cause: `types.ts` ~2413-2414. A hit in the `instances` cache, `if (registered !== undefined) return { k: "ref", decl: registered }`, returns before any `noteDeclSite`. A trace shows the line-1 site is never noted.
    - (b) Unnamed discriminated union:
      ```ts
      export function early(s: { readonly tag: "a"; readonly x: number } | { readonly tag: "b" }): number { return 0 }
      export interface H { readonly s: { readonly tag: "a"; readonly x: number } | { readonly tag: "b" } }
      export function late(h: H): number { return 1 }
      ```
      `UnionAB-…`, `RecordA-…` and `RecordB-…` are all spanned at line 2 (`H`). A trace shows `noteDeclSite` is called only from `H` (offset 113), never for `early`'s parameter: that path re-uses the registered union without noting.
    - Controls that behave correctly: an inline record, a literal enum, and `string | number` (typeofUnion) used at a function parameter first and an interface later all take line 1.
    - Fix: note the site on every path that returns a ref to an already-registered synthesized declaration. That includes the `instances` cache hit and the unnamed-union re-use path; audit the other early returns of `mapType`, `mapUnion` and `mapDiscriminatedUnion` likewise. Alternatively, if a visit-order rule is intended, revise EL-COMP-005 §2, the code docs and the Pitfall answer explicitly. The order-free rule is the one the CCR states, so fixing the code is preferred.
    - Add both reproductions to `type-decl-spans.test.ts`, each in both source orders, asserting the line-1 site.
    - Re-run the generators: TSIR goldens → Lean corpus → digest, then the DRT pin. Justify any corpus span that moves (e.g. check `Role__str` of `apps/iterative-role-names.ts`, today spanned at line 88 `flattenPermissions`).
  - [ ] **2: the R6 survivor.** After fix 1, add a test that kills removing `noteDeclSite(ctx, id, at)` from `genericInstanceDeclaration`'s existing-declaration branch. If that branch is unreachable, delete it, or argue its equivalence in the handoff.
  - [ ] **3 (nit, optional):** check-step 79's new "every type entry carries exactly its TSIR span" loop (`scripts/check-corpus-sourcemaps.mjs`) has no automated test (R12 survives). A small fixture-level test of `checkCorpusSourceMaps` would pin it; step 74 covers committed maps meanwhile.
  - [ ] **4 (nit, wording):** many synthesized spans are not type nodes. The Goal says "use-site type node". Instead they are a parameter name (`b`, `checkout`, `self`), an expression (`Effect.gen(…)`, `c.op`), or the whole enclosing statement. EL-COMP-005 §2 says "the node it was mapping there", which matches the code. Either keep it and say in the CCR that it deviates from the Goal's "type node", or pass the type node where one exists.

### 2026-12-11T20:05Z · wf43-impl-T-P0-27 · in-progress → review (changes requested by wf43-rev-T-P0-27, all four findings addressed)
- Branch `tsl/T-P0-27-tsir-type-decl-span`, HEAD after this entry. Based on main `d23df885`; no rebase was needed.
- Fixes, one per finding:
  - [x] **1 (blocking).** New `noteReusedSites(ctx, type, at)` in `packages/front/src/types.ts`. It notes `at` on the ref it is given and on every synthesized declaration that ref reaches, the same set a fresh mapping at `at` would note. The walk stops at a named declaration, defined by `isNamedDeclaration`: a name the source declares at top level, or a variant record of a union so named.
    - It is called on the three paths that answer with an already-registered declaration and noted nothing before:
      - the `instances` cache hit (finding 1a);
      - the `namedUnionOf` re-use in `mapDiscriminatedUnion`, after its rollback, which had also undone the variant records' notes (finding 1b; the unnamed union is in `ids` under its structural name, so it counts as "named" there);
      - the alias-expansion cache hit in `mapType` (a type reference to an alias, e.g. `Verdict` in a return type: 38 hits in the corpus).
    - Audit of the other early returns:
      - `ids` lookups (`mapType` symbol and alias name) answer named declarations only; a structural union name never spells a TS symbol.
      - `recursiveInstances` re-entry happens inside the expansion, which `genericInstanceDeclaration` notes at the same `at`.
      - `variantRecordOf` and `namedRecordOf` answer named-union variants and named interfaces, which a fresh mapping does not note either.
      - typeofUnion, literal enum and anonymous record already noted on re-use.
    - EL-COMP-005 §2, the CCR-EL-293 README entry, the `schema.ts` and `types.ts` docs now say "maps a type to it, registering it or re-using it".
  - [x] **2 (R6).** The existing-declaration branch of `genericInstanceDeclaration` is reachable. `Tree<{ x: number }>` and `Tree<{ readonly x: number }>` are two checker types that map to one declaration (TSIR carries no `readonly`), so the second re-expands and finds the first's declaration. It is now tested (TWINS, both orders).
  - [x] **3 (nit).** The span loop of `scripts/check-corpus-sourcemaps.mjs` is now the exported `tsirSpanProblems(mod, map)`, which `checkCorpusSourceMaps` calls. Three unit tests in `packages/translate/test/sourcemap.test.ts`:
    - accepted in any key order;
    - a type entry without a span is rejected, and so is one with a different span;
    - a missing entry is left to the oracle.
  - [x] **4 (nit, wording).** I kept the code and stated the deviation instead of passing type nodes: a site is "the node the mapper was mapping there: the type node where it maps a written type, otherwise the node whose type it maps (a parameter or variable name, an expression, an enclosing statement)". This is in EL-COMP-005 §2 and the CCR-EL-293 README entry, which says this is how the Goal's "use-site type node" is read.
- New tests in `packages/front/test/type-decl-spans.test.ts` (12 → 19). Each of the first five runs in both source orders and asserts the line-1 site:
  - (a) `Role<"a">` (the reviewer's reproduction);
  - (b) the unnamed union with its two variant records (the reviewer's reproduction);
  - NESTED: an instance's inline record `meta` reached through the cache, plus an alias expansion;
  - TWINS: the R6 branch;
  - NAMED: through a re-used instance, `Box`'s inline record and `Shape`'s variant record keep their own sites;
  - unit test: a type reference to an alias notes the alias expansion's record at that reference.
- Corpus effect: none. `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` rewrote nothing (51 byte-identical). So the Lean corpus and source maps (74/77: 138 byte-identical), the digest, the verify report and the DRT pin (80: 0 stale modules) are unchanged.
  - `Role__str` of `apps/iterative-role-names.ts` stays at line 88 (`flattenPermissions`), which is its earliest site: the only earlier mention is inside the generic interface itself (line 63), which is never mapped as a site.
  - Every corpus re-use site met is later than the site already recorded.
- Implementer mutations (runner `mut-fix.py` in my private scratch dir; each reverted, tree verified by `cmp`), `mutation → killing test`:
  - MA instance-cache hit notes nothing → type-decl-spans "a recursive generic instance … (early first: true)" (+2).
  - MB alias hit notes nothing → "a type reference to an alias notes the synthesized declarations of the alias's expansion …".
  - MC union re-use notes nothing → "an unnamed discriminated union and its variant records … (early first: true)".
  - MD walk not transitive → "a synthesized type reached through a re-used one … (early first: true)".
  - MK the walk skips a union's variant records → the unnamed-union test.
  - ML `seen` dropped (the walk loops on a recursive instance) → 2 tests.
  - ME `isNamedDeclaration` always false → "a named type reached through a re-used one keeps its own sites" ×2.
  - MH the declared-name stop dropped → same ×2.
  - MI the named-union-variant stop dropped → same ×2.
  - R6 existing-instance branch notes nothing → TWINS "(early first: true)".
  - R6b the same branch throws → TWINS (reachability).
  - R12 `...mod.types` dropped from the script loop → sourcemap.test "rejects a type entry without a span …".
  - `entry.ts === null` branch dropped → same.
  - `canonical` replaced by `JSON.stringify` → "accepts … in any key order" (+1).
- Removed as redundant rather than left as equivalent survivors:
  - A statement-pin check in `isNamedDeclaration`: every pinned declaration is a top-level declared name, which the declared-name check covers.
  - An own-file id prefix check in the walk: the mapper collects only its own file, so every declaration in `decls` is that module's, and `lib:` refs have no declaration.
  - A per-record member-node map on the union re-use: only alias targets pass member nodes, always under the alias name, so the unnamed re-use path never has them.
- Commands and results:
  - Cheap gates: `pnpm -s typecheck:packages` → 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 647 tasks valid (stale-tracker warnings only, expected on a branch). Spec gates `check-registries`, `check-links`, `check-ccr`, `check-dod-table` → all 0.
  - `npx vitest run packages/front` (fix before the doc and redundancy cleanup) → 126 files, 7822 passed.
  - Targeted after the cleanup: `npx vitest run packages/front/test/type-decl-spans.test.ts packages/translate/test/sourcemap.test.ts packages/tsir/test/version.test.ts` → 189/189.
  - Check-steps run alone: 71-tsir-determinism, 72-tsir-goldens (51 byte-identical), 73-assumptions (0 undeclared), 74-corpus-lean (138 byte-identical), 79-source-maps → each exit 0.
  - Full `pnpm check`: §7(a) applies (the diff touches `scripts/**` and `schema.ts`), so this is my second and last allowed run. It ran detached at load 2.64 on the final tree (HEAD `27889b98` + this entry). Result: exit 0, "run-check: all steps passed".
    - Vitest: 464 files, 15452 passed, 3 failed. The 3 failures are exactly the KNOWN-FAILURE `evaluate-decision.differential` tests: baseline-only, yes.
    - Step 79: "155 types (155 spanned from TSIR, 0 synthesized without one)".
    - Step 80: "107 declaration(s) held …, 0 rise(s), 0 stale module(s), 0 unpinned".
    - Steps 72, 74, 77, 88 and 71-census-freshness all ok.
  - `pnpm check exits 0`: the acceptance line stays the reviewer's (deferred to §9 step 5).
  - `git diff --name-only main...HEAD`: 113 files, all inside `touches`. Tracker diff empty.

### 2026-12-11T18:55Z · wf43-rev-T-P0-27 · review → done (approved, train: solo)
- Re-review of branch HEAD `72a0fd13` (base main `d23df885`; main had not moved, so no rebase was needed). §9 steps 1 to 5 done. **Solo** exception: the diff matches §7(a) (`packages/tsir/src/schema.ts`, `scripts/**`), so this reviewer ran the full gate once and merges alone (`train: solo`).
- Step 1: the fix commits (`5b6eb7df`, `27889b98`, `72a0fd13`) stay inside `touches`; tracker diff vs main is empty. Deviations judged:
  - Finding 1 fixed in code (`noteReusedSites` on the instance-cache hit, the unnamed-union re-use and the alias-expansion hit). Accepted; the third path (alias hit) is a correct extension of the same rule and has its own test.
  - Finding 2: the R6 branch is reachable (TWINS); my old R6 mutant is now killed by type-decl-spans "one declaration of two instantiations apart in the checker … (early first: true)".
  - Finding 3: `tsirSpanProblems` exported and unit-tested; the `@ts-expect-error` import of the `.mjs` follows the `front-hygiene.test.ts` precedent. Accepted.
  - Finding 4: documented deviation (a site is the node being mapped) in EL-COMP-005 §2 and CCR-EL-293. Accepted: it is stated normatively, and the spans are deterministic and in-file.
  - The three deleted redundant checks: accepted (each argued; no test or mutant depends on them).
- Step 2, acceptance re-run on the clean branch:
  - My round-1 reproductions plus 4 new probes (private scratch `zz-rev-probe2.test.ts`, removed after): the unnamed union `early`/`H`, `Role<"a">`, an array of an unnamed union then an alias of it, an alias reference before its statement, and a recursive generic instance with an inline record argument in both orders. Every synthesized declaration is now spanned at its line-1 (earliest) site, in either order.
  - `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` → exit 0, "155 types (155 spanned from TSIR, 0 synthesized without one)".
  - Red gate on `TaggedDataUnion.sourcemap.json`: a type span's start shifted by 1 → exit 1; a type span dropped (`ts: null`) → exit 1 "has no span"; `gen-corpus-lean.mjs` after `git checkout` → tree clean, exit 0.
  - Spec gates: `check-registries` (5 OK), `check-links` (261 OK), `check-ccr` (289/289), `check-dod-table` (46 rows) → all 0.
- Step 3, independent reviewer mutations (runner `rev2-mutants.py` in my private scratch dir; each reverted, tree clean). All killed:
  - N1 alias-hit `isDiagnostic` guard inverted → type-decl-spans "a type reference to an alias notes …".
  - N2 `isNamedDeclaration` answers true for every non-record → "an unnamed discriminated union … (early first: true)".
  - N3 the walk skips arrays → "a synthesized type reached through a re-used one … (early first: true)".
  - N4 the walk does not recurse into object values → same, plus the alias test.
  - N5 union re-use walks no variant records → the unnamed-union test.
  - N6 instance hit notes only the instance id (`noteDeclSite`) → the NESTED test.
  - N7 a variant record of a named union is not named → "a named type reached through a re-used one keeps its own sites" ×2.
  - N8 `tsirSpanProblems` reports a missing entry → sourcemap.test "leaves a declaration without an entry to the oracle".
  - N9 raw `JSON.stringify` instead of `canonical` → sourcemap.test "accepts … in any key order" (+1).
  - N10 a `null` type span passes → sourcemap.test "rejects a type entry without a span …".
  - Round-1 R6 re-run → now killed (see above).
  - Test-side probe: the pre-fix `types.ts` (from `7f2e15fd`) against the new tests → 5 failed / 14 passed (the new tests are not vacuous).
- Step 4, cheap gates: `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (stale-tracker warnings only, expected on a branch).
- Step 5: no rebase (main still `d23df885`). R4: `gen-tsir-goldens.mjs` and `gen-corpus-lean.mjs` re-run → no change; the digest is unchanged by the fix commits (the implementer's claims-part comparison stands; `verify.test.ts` green in the full run).
  - Full `pnpm check` once, detached, load 5.80 at start → exit 0, "run-check: all steps passed". Vitest: 464 files, 15452 passed, 3 failed: exactly the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. Step 79: "155 types (155 spanned from TSIR, 0 synthesized without one)". Step 80: "107 declaration(s) held …, 0 rise(s), 0 stale module(s), 0 unpinned". Steps 10, 72, 74, 77 ok.
  - baseline-only: yes.
- Verdict: approved. Status `done`; merge by `--ff-only` from the primary checkout, trackers regenerated on main.
