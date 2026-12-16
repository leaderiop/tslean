---
id: T-P0-46
title: "`unknown`-typed parameter/field that is only passed through (hasCustom) is refused (TSL-E101): carry it as a `TsLean.Unknown` value (T-P0-45's carrier, option (a)) or keep the refusal with a documented reason"
phase: P0
lane: front
status: done
owner: wf77-impl-T-P0-46
claimed_at: 2026-12-15T18:16Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/unknown-passthrough*.test.ts"
  - "packages/front/test/fixtures/unknown-passthrough*/**"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/translate/test/fixtures/unknown-passthrough-params/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "proof/TsLeanProofs/PolicyRelationshipSignature.lean"
  - ".plan/reports/P2-proof-port/T-P2-11d.md"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/fixtures/record-refusal/input.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/unknown-holder-records.test.ts"
  - "packages/front/test/fixtures/unknown-holder-records/refused.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/fixtures/unknown-inspection/input.ts"
  - "packages/front/test/fixtures/unknown-inspection/refused.ts"
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S2]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-315
---

# T-P0-46 — `unknown`-typed passthrough parameter (`hasCustom`) is refused

## Goal

`fixtures/apps/policy-relationship-signature.ts#hasCustom(name, params?: unknown, options?)` (declaration `v:apps/policy-relationship-signature.ts#hasCustom`, `manifest.json` `refused`, code `TSL-E101`) either extracts, so its three legacy theorems (`hasCustom_params_preserved`, `hasCustom_omitted_params_is_none`, `hasCustom_fields_preserved`, INV-PILOT-012, `proof/Proof/PolicyRelationshipSignature.lean`) can be ported, or the refusal is kept and the reason recorded here as the decision.

## Why

Found by T-P2-11d: the three theorems are the only ones of 21 in that task that cannot be claimed. `unknown` is refused wholesale (`types.ts`: `TypeFlags.Unknown` -> `TSL-E101`), even where the value is never inspected. The legacy proof made the same point with an uninterpreted `Unknown` type: passthrough needs no structure on the payload.

## Read first

- `packages/front/src/types.ts` (the `TSL-E101` site), `lean/TsLean/Value.lean` (`TslValue`, `TslValue.undef`), `fixtures/apps/policy-relationship-signature.ts` lines 96-115.
- `.plan/reports/P2-proof-port/T-P2-11d.md` (Refused section).

## Instructions

1. Decide: (a) map `unknown` to `TslValue` (the value model already has `undef`, so `params === undefined` is decidable and `null`/`undefined` conflation must be checked against T-P0-37) with every use other than passthrough/`=== undefined` still refused; or (b) keep the refusal (record why in spec 008/016).
2. If (a): tests for parameter, field, optional-field positions (extract + real Lean), census before/after, then a proof-port follow-up restating the three theorems over the emitted `hasCustom` (`params` field value, never the record's Lean type).

## Acceptance criteria

- [x] `hasCustom` extracts and builds in `TsLeanCorpus.Apps.PolicyRelationshipSignature` (or the refusal is documented as final and the three theorems are recorded obsolete)
- [x] the three legacy theorems (`hasCustom_params_preserved`, `hasCustom_omitted_params_is_none`, `hasCustom_fields_preserved`) are restated and proved over the emitted `hasCustom` in `proof/TsLeanProofs/PolicyRelationshipSignature.lean` (or recorded obsolete with the final-refusal reason in `.plan/reports/P2-proof-port/T-P2-11d.md`); this task gates T-P2-EXIT (reviewer amendment: it is the counterpart obligation T-P2-11d could not meet)
- [x] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [x] `pnpm check` exits 0: train wf86-train-1
- [x] (§6.3 amendment, R2) the regenerated artifacts this task lists are reproduced by their generators: TSIR goldens `gen-tsir-goldens.mjs` (check-step 72), Lean corpus `gen-corpus-lean.mjs` (check-steps 74, 77), verify digest `ts-lean verify --gate --report … --digest …` (`packages/cli/test/verify.test.ts`), qadi census `tsl-census.mjs` (check-step 71-census-freshness), generality census `tsl-census.mjs --corpus generality` (check-step 88), DRT pin `ts-lean drt --profile pr` (check-step 80)

## Out of scope

- Inspecting/narrowing `unknown` (`typeof`, `instanceof`): still refused.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo (plan amendment, PROTOCOL §6.3: re-scoped as a dependent slice of the one `unknown` construct)
- H-14 (owner, 2026-12-01): `unknown` is one ADR-EL-001 construct with one carrier, `TsLean.Unknown`, owned by T-P0-45. This task becomes the **passthrough slice on that carrier** (its option (a), on `TsLean.Unknown` instead of `TslValue`); the `TslValue` / opaque-payload option is **withdrawn** (`TslValue` is the DRT wire view: no `null`, no `other` case). Option (b), keeping the refusal with a recorded reason, stays available if the carrier cannot express `params === undefined` faithfully.
- `depends_on` += T-P0-45 (the carrier); title amended accordingly; `adrs` += ADR-EL-001. Instruction 1's choice (a) now reads "map `unknown` to `TsLean.Unknown`, with every use other than passthrough and `=== undefined` refused unless T-P0-45 admits it". The "Out of scope: inspecting/narrowing `unknown`" line now means: narrowing is T-P0-45's, not this task's.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/unknown-passthrough-params.test.ts`, `packages/translate/test/fixtures/unknown-passthrough-params/**`

### 2026-12-15T21:30Z · wf77-impl-T-P0-46 · todo → claimed → in-progress → review
- Context: the orchestrator's "changes requested" findings (scope, a NEW CLAIM from current main, the §14 Stryker cap of 2) met a task that was still `todo` on `main` with no branch or worktree. Claimed from `main` 20094082e (plan commit 2620b12f6, CCR-EL-315 reserved). The claim narrowed `packages/front/test/**` to `unknown-passthrough*` files: the glob made `check-plan --write` fail V10 against T-TRK-15 and T-BLT-22. No Stryker run started (none needed).
- Decision (Instruction 1): **option (a)**, on T-P0-45's carrier `TsLean.Unknown` (H-14). The carrier expresses `params === undefined` faithfully (`Unknown.isUndef`), and an optional field keeps an absent key (`none`) apart from a key present with `undefined` (`some Unknown.undef`), so option (b) was not needed.
- Did (commits 9dc0f24f5, 3f796c2ae, 9cee4897a, 288b69792 and this one):
  - `types.ts#mapPropertyField`: a field typed `unknown` of a plain record of the program (an interface, an alias, an object type), required or optional, maps to the carrier (optional: `Option TsLean.Unknown` under the field flag). Still TSL-E101 at the type: a field the ES library declares (`Error`'s `cause`, so an error class keeps its T-P6-06 refusal), a property no declaration spells (a mapped type's: `Pick<I, 1e999>`, `Record<"a", unknown>`), a generic instance, a data class, a record class (`passthroughField`, `unknownField`).
  - `lower/unknown-uses.ts`: the PASSTHROUGH shapes (`admittedShape`): the carrier, a list, option, tuple, callback, plain record, union of records, string-keyed map of passthrough shapes. They may be bindings, arguments and results, are built by a record literal, a conditional or plain spread merge, or a spread copy (only when the literal's record resolves: `storesPassthrough`), and are read field by field (unions included) and element by element (tuples included). The read of an OPTIONAL `unknown` field is refused (an absent key and a present `undefined` read alike). Still refused: sets, library types, module constants, map reads/updates, array literals of bare `unknown` values, identity, truthiness.
  - Proofs: `proof/TsLeanProofs/PolicyRelationshipSignature.lean` restates `hasCustom_params_preserved` (premise `params.isUndef = false`), `hasCustom_omitted_params_is_none` (at `Unknown.undef`) and `hasCustom_fields_preserved` over the emitted `hasCustom`. It adds `hasCustom_eq`, `hasCustom_params_eq` and `hasCustom_null_params_stored`. Divergence D3 (D4 in the T-P2-11d report): the legacy parameter was an `Option Unknown`, but JavaScript passes `undefined`. The T-P2-11d report is amended to 21/21. The `RecordUnknownWidening.lean` docstring records that `stamp` and `resourceIdentity` are now emitted (T-P2-142 ports them).
  - Spec: CCR-EL-315 in 008 rev 1.80 (E101 row and history), 016 rev 1.14 (`UnknownKeyword` row) and README rev 1.312.
- Acceptance:
  1. ticked: `fixtures/golden/tsir/manifest.json` no longer lists `hasCustom`. It is emitted in `lean/TsLeanCorpus/Apps/PolicyRelationshipSignature.lean` (`params : TsLean.Unknown`, field `Option TsLean.Unknown`), and `lake build TsLeanCorpus` and check-step 75 exit 0.
  2. ticked: the three theorems and three new ones are `PROVEN` in the verify digest (`theorems` 775 → 781).
  3. ticked: `lake build TsLeanCorpus TsLeanProofs` ok (112 jobs). `node scripts/check-lean-axioms.mjs TsLeanProofs` is clean (8218 declarations), and so is `TsLeanCorpus`.
  4. `pnpm check` exits 0: deferred to §9 step 5.
  5. (R2) ticked: every generator `--check` and its step is green (below).
- Tests (new):
  - `packages/front/test/unknown-passthrough-params.test.ts`: 38 rows covering the parameter, required, optional and nested field, map, spread copy and spread merge positives, plus 16 refused rows.
  - `packages/translate/test/unknown-passthrough-params.test.ts`: 5 tests, with Node-vs-Lean `#guard`s over 12 values and 3 option sets. They check key presence via `"params" in r`, a present `undefined`, and two controls that must fail with "did not evaluate to `true`". It is added to `SPAWNING_TESTS` (a membership-only change, §8).
- Tests (amended, the rows that pinned the old refusal):
  - `unknown-holder-records` (11 holder rows that leave the function are now extracted; the rest keep their refusal, with two messages updated) and `unknown-inspection` (`Tagged`, `Holder` and `withParams`).
  - `record-unknown-widening-model` (`Stamped`, `stamp` and `resourceIdentity` are extracted) and `types.test` (`TakesUnknown` is the carrier).
  - `record-field-accounting` and `destructuring-declarations`: these used `unknown` as an "unmappable type" and now use `symbol` (TSL-E102), which keeps what they test.
  - `adapter-effect` (documented refusals), translate `oracle.test` (codec-chain refusal reasons) and `sourcemap.test` (totals 165 functions, 194 types, 27 front refusals).
- Pre-review gate (TMPDIR=$PWD/.tmp, load 9–46):
  - `npx vitest run packages/front` → 155 files, 8571 passed. `npx vitest run packages/translate` → 183 files, 3217 passed. `npx vitest run packages/cli` → 35 files, 885 passed.
  - After that run, I added rows to my own new test files and fixtures only: the two files re-run → 40 passed, then 38 passed after the last rows. `npx vitest run tests/vitest-projects.test.ts` passed.
  - Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`), all exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh, 89-generality-proofs, 90-report-claims.
- Cheap gates:
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok.
  - `node scripts/check-plan.mjs` 0 (only warning: stale tracker on the branch).
  - `gen-tsir-goldens --check`: 52 byte-identical. `gen-corpus-lean --check`: 152 byte-identical.
  - spec `check-registries`, `check-links` and `check-ccr` OK (308/308).
  - `git diff --name-only 2620b12f6..HEAD` is inside touches, plus `vitest.config.ts` (`SPAWNING_TESTS` membership only).
- Implementer mutations (29; script in the private scratch dir; each run against the targeted front files; killing test named):
  - Types:
    - M1 carrier field never mapped → unknown-passthrough-params, unknown-holder-records, unknown-inspection.
    - M2 no-declaration guard → keyedA row, numeric-literal-range OlderPick.
    - M3 ES-lib guard → Failure row, class-heritage messageOf.
    - M4 generic instance → unbox and unboxEnvelope. M5 record class → Slot rows. M6a nested check removed → unboxEnvelope. M6b nested check always → batchOf.
    - M7 union-member lib guard → failTag. M8 intersection lib guard → bothCode (both rows were added after these mutations first survived).
  - Uses pass:
    - Shapes: U1 array → batchOf. U2 option → holder exceedsDepth. U3 tuple → tupleParam. U4 fn → fnParam/fnResult. U5 map → stamp. U7 record → envelope. U9 union → adapter-effect. U10 recursion → adapter-effect (Matcher).
    - Reads: U11 optional-field read refusal removed → paramsOf, holderOptional. U12 union field read → adapter-effect (matcherKind). U13 tuple index → tupleParam. U20 passthrough `.length` → holder rows.
    - Literals: U14 literal record must resolve → Slot.constructor. U15 object literal never stores → envelope. U16 spreadUpdate → relabel. U17 spreadMerge → hasCustom. U18 spread source → merged (row added). U19 merge props → hasCustom.
  - Two survivors, each equivalent on every reachable input:
    - U6 (map-key guard dropped): a map whose key holds `unknown` is refused TSL-E113 by the type mapper before the uses pass (`ReadonlyMap<unknown, number>` → E113).
    - U8 (alias case → false): the front end constructs no `alias` declaration (`k: "alias"` built nowhere in `packages/front/src`, none in the goldens). It is kept for parity with `holdsUnknown`.
- Claims diff (digest vs `main`):
  - summary: extracted/translated/built 319→366, declarations 373→393, extractionRefused 54→27, theorems 775→781 (all PROVEN), declarationsWithProvenTheorems 174→176.
  - register: +`a:trust-50`, `a:trust-51` (numberInput of the newly extracted `gte`/`lt`); the other a:trust ids are renumbered, none removed. Verdict pass.
  - TSL-C3: corpus 76.25 %, generality 12.57 % → 12.76 % (zod 20→21).
  - Newly extracted value declarations (23): `hasCustom`; twelve of matcher-union.ts (`valueRefKind` moves to its next refusal, TSL-E203 `void`); seven of schema-union-widening.ts; `describeObligation`, `stamp` and `resourceIdentity`.
  - qadi census: extracted 71→91, typeOnly 306→330, refused 609→565.
  - DRT pin: tsirHash changes, `notRun` entries for the new functions (no oracle: a record holding the carrier has no codec), and distinctInputs of hasRelationship/hasSignature 191→193/188→187. Check-step 80: 120 held, 0 rises, 0 stale. `.reports/tsl/drt/divergences.json` is left as on main (the PR run rewrites its `profile`).
- Regenerated artifacts:
  - fixtures/golden/tsir: 11 goldens and the manifest.
  - lean/TsLeanCorpus: MatcherUnion, PolicyRelationshipSignature, RecordUnknownWidening, SchemaStructWidening, SchemaUnionWidening (and their new Oracle modules), Oracle.lean, Shapes.lean.
  - The verify digest and report, `.reports/tsl/census/{qadi.json,generality/*}` and `.reports/tsl/drt/pr.json`.
- Flakes: none. Baseline-only: none seen.
- Deviations:
  1. Scope is broader than `hasCustom`. The passthrough is one rule over shapes, so every corpus declaration that only carries an `unknown` value through extracts with it, as do the holder rows T-P0-79 kept refused "until T-P0-46". This includes the string-keyed map, which T-P2-142 and T-P2-28 wait on.
  2. Touches amended (§6.3). The tests that pinned the old refusals, `unknown-uses.ts`, the regenerated artifacts and `RecordUnknownWidening.lean` are added (T-P2-142 is `todo`). None overlaps an active task.
  3. A latent quirk seen, not changed: on `main` a record class with a field typed `unknown` is refused at its type, yet its outcome is `extracted` with a refused constructor. Admitting its literal crashed `flows.ts` ("record slot value not found"); `storesPassthrough` keeps the literal refused as before (Slot rows).
- Next: T-P2-142 can port the four RecordUnknownWidening theorems (`stamp`/`resourceIdentity` are emitted). For T-P2-28, the `Record<string, unknown>` passthrough is admitted.

### 2026-12-15T20:50Z · wf77-rev-T-P0-46 · review → in-progress (changes requested)
- Step 1 (diff): Deliverables met (option (a) on `TsLean.Unknown`, hasCustom emitted, three legacy theorems restated plus three new, T-P2-11d report 21/21, CCR-EL-315). Tracker diff vs `main` empty. Diff inside touches plus the `vitest.config.ts` `SPAWNING_TESTS` membership-only hunk (§8). Deviations 1 to 6 accepted: the wider scope is one shape rule, and the §6.3 amendments and the R2 line are in order. Not a solo exception: the diff has no `scripts/**` or `package.json`, and the vitest.config hunk is membership-only.
- Step 2 (acceptance, re-run from the branch, TMPDIR=$PWD/.tmp, load 9-15):
  - `lake build TsLeanCorpus TsLeanProofs` → Build completed successfully (112 jobs).
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean (8218 declarations). The `TsLeanCorpus` run is also clean (6307).
  - `gen-tsir-goldens --check` → 52 byte-identical. `gen-corpus-lean --check` → 152 byte-identical.
  - `npx vitest run packages/front` → 155 files, 8575 passed. `npx vitest run packages/translate` → 183 files, 3217 passed.
- Step 3 (independent probes):
  - Node-vs-Lean probe at the translate interface (throwaway, since deleted). `{ ...a }` and `{ ...a, params: p }` over a `CustomPolicy` with `params` absent, `undefined`, `null` or `1`: every `#guard` agrees with Node, including a present `undefined`. `{ ...a, ...b }` and `{ ...a, ...(c ? b : {}) }` are refused TSL-E216 (conservative).
  - Reviewer mutations (script `rev-mutate.sh` in the private scratch dir). Targeted files: unknown-passthrough-params, unknown-holder-records, unknown-inspection, record-unknown-widening-model, adapter-effect, types, class-heritage.
    - Killed:
      - R1 `f.optional` dropped in `optionalUnknownField` → holder exceedsDepth/countStrings.
      - R3 the `tuple` case dropped in the index read → tupleParam.
      - R6 the record-class guard dropped in `collectTypeDeclsOnce` → Slot rows.
      - R7 `mapDiscriminatedUnion` passes `true` → failTag.
      - R8 `mapIntersection` passes `true` → bothCode.
    - SURVIVED:
      - R2 (unknown-uses.ts:307, `unaliased(obj).k === "ref"` dropped).
      - R4 (:381, spread base always ADMITTED).
      - R5 (types.ts:2600, `dataClass === undefined` dropped).
      - R9 (:198, the `let` shape check removed).
      - R10 (:128, union `variants.every` → `some`).
      - R11 (:107, `option` → `true`).
    - Throwaway fixture run against the survivors:
      - R10 turns `suTag = (x: HasSet | HasU) => x._tag` into `extracted`. Here `HasSet` holds `ReadonlySet<unknown>` and `HasU` holds `u: unknown`; on the branch it is refused TSL-E101.
      - R2 turns `(e: Envelope | undefined) => e?.id ?? 0` and `=> e?.payload` into `extracted`; on the branch they are refused TSL-E101.
      - R9 and R11 are masked on those probes by TSL-E304.
- Findings (changes requested; §7: a new or changed guard needs a killing test or an equivalence justification):
  - [ ] F1 (R10): add a refused row for a union whose one variant holds `unknown` in a non-passthrough shape (for example a `ReadonlySet<unknown>` field) and whose other variant is a passthrough record. It must fail when `admittedShape`'s union case uses `some` in place of `every`.
  - [ ] F2 (R2): add a row pinning the field read of an OPTION of a passthrough record (`e?.id` and `e?.payload` with `e: Envelope | undefined`). It must fail when the `unaliased(obj).k === "ref"` conjunct is dropped. If that read is meant to be admitted, admit it deliberately and test it Node-vs-Lean instead.
  - [ ] F3 (R11, R9): give a killing row, or an equivalence justification on every reachable input, for the `option` case of `admittedShape` (an option of a non-passthrough shape) and for the `let` shape check.
  - [ ] F4 (R4, R5): the same for the spread-update base under a non-passthrough literal type, and for `mapObject`'s `dataClass === undefined` (a data class type reached through `mapObject`, not through `collectTypeDeclsOnce`).
  - Then re-run the two new test files and the front suite, and record each mutation → killing test.
- Step 4 (cheap gates, green):
  - `pnpm typecheck:packages` 0. `check-front-hygiene` ok.
  - `check-plan` 0: 719 tasks valid, 1 warning (the branch's stale tracker).
  - spec `check-registries`, `check-links` and `check-ccr` OK (308/308).
- Step 5 not run (no approval).

### 2026-12-15T21:20Z · wf77-impl-T-P0-46 · in-progress → review (reviewer findings F1-F4 fixed)
- Fixes, all inside touches (`packages/front/test/fixtures/unknown-passthrough*/**`, `packages/front/test/unknown-passthrough*.test.ts`). No source change: every survivor was reachable, and each now has a killing row. No equivalence justification was needed.
  - [x] F1 (R10, `admittedShape` union `every` → `some`): `refused.ts` adds `HasSet` (a `ReadonlySet<unknown>` field), `HasU` (an `unknown` field) and `suTag = (x: HasSet | HasU) => x._tag`, refused TSL-E101 "the parameter `x` holds an `unknown` value inside a ref type".
  - [x] F2 (R2, the `unaliased(obj).k === "ref"` conjunct): `envelopeId = (e: Envelope | undefined) => e?.id ?? 0` and `envelopePayload = (e: Envelope | undefined): unknown => e?.payload` are pinned as refused TSL-E101 at the property read. This is deliberately conservative: a field read is admitted on the passthrough record, not through an optional chain on an option of one.
  - [x] F3 (R11, R9): `optionalHasSet = (h: HasSet | undefined) => …` (an option of a non-passthrough record, as a parameter) and `localHasSet` (`const h: HasSet | undefined = undefined`, as a `let`). Both are refused TSL-E101 "… inside a option type". The set-based probes were masked by TSL-E304; a record holding a set is not.
  - [x] F4 (R4): `makeHasSet` (refused: result) and `spreadHasSet = (): { readonly _tag: string } => ({ ...makeHasSet(), _tag: "S" })`. The result type holds no `unknown`, but the literal (and its base, a call result) holds a set, so `storesPassthrough` is false. The branch refuses it TSL-E101 "an `unknown` value used as a spread base". Under R4 it falls through to TSL-E217 (it depends on the refused `makeHasSet`), so the TSL-E101 code pin kills it.
  - [x] F4 (R5, `mapObject`'s `dataClass === undefined`): new fixture files `data-class.ts` (`class Held extends Data.TaggedClass("Held")<{ readonly value: unknown; readonly n: number }>`, `heldN`) and `data-class-use.ts` (`importedHeldN = (h: Held) => h.n`, the data class imported from another module, so it maps in place through `mapObject`), both listed in the fixture tsconfig. The new test pins `Held` refused at its declaration, `heldN` refused, and `importedHeldN` refused TSL-E101 "`unknown` in field `value` of a generic instance, a class…". Under R5, `importedHeldN` is `extracted`.
- Mutations (script `mutate.sh` in the private scratch dir; each applied to the source line, run against `packages/front/test/unknown-passthrough-params.test.ts`, then restored; `git status packages/front/src` clean afterwards):
  - R10 unknown-uses.ts:128 `every` → `some` → `suTag is refused TSL-E101 at line 85`.
  - R2 unknown-uses.ts:307 `unaliased(obj).k === "ref" &&` dropped → `envelopeId … line 89`, `envelopePayload … line 91`.
  - R11 unknown-uses.ts:107 `option` → `true` → `optionalHasSet … line 94`, `localHasSet … line 97`.
  - R9 unknown-uses.ts:198 `let` check → `if (false)` → `localHasSet … line 97`.
  - R4 unknown-uses.ts:381 spread base always ADMITTED → `spreadHasSet is refused TSL-E101 at line 105`.
  - R5 types.ts:2600 `&& dataClass === undefined` dropped → "a tagged data class's field typed `unknown` refuses the class's type, in its own module and where it is imported (`mapObject`)".
- Tests (TMPDIR=$PWD/.tmp, load 8.9-12):
  - `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/translate/test/unknown-passthrough-params.test.ts tests/vitest-projects.test.ts` → 3 files, 58 passed. The front file has 46 tests (38 + 7 refused rows + 1 data-class test).
  - `npx vitest run packages/front` → 155 files, 8583 passed.
- Cheap gates:
  - `pnpm typecheck:packages` 0. `node scripts/check-front-hygiene.mjs` → front hygiene: ok.
  - `node scripts/check-plan.mjs` 0: 719 tasks valid, 1 warning (stale tracker on the branch).
  - `gen-tsir-goldens --check` → 52 byte-identical. Only front test fixtures changed, so no other generator input changed.
- Acceptance unchanged from the previous entry. `pnpm check` exits 0: deferred to §9 step 5.


### 2026-12-15T22:05Z · wf77-rev-T-P0-46 · review → in-progress (changes requested, round 2)
- Step 1 (diff of 88cd268e1): test fixtures and the front test file only, inside touches (`packages/front/test/fixtures/unknown-passthrough*/**`, `packages/front/test/unknown-passthrough*.test.ts`). Tracker diff vs `main` empty. `main` has not moved since the claim (`git log HEAD..main` empty). Not a solo exception.
- Step 2: `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/translate/test/unknown-passthrough-params.test.ts tests/vitest-projects.test.ts` → 3 files, 58 passed (TMPDIR=$PWD/.tmp, load 10.5).
- Step 3, round-1 findings re-checked with my own script (`rev2-mutate.sh`, private scratch dir), each run against `unknown-passthrough-params.test.ts`, tree restored:
  - R10 (union `every` → `some`) killed by `suTag`. R2 (`unaliased(obj).k === "ref"` dropped) killed by `envelopeId`, `envelopePayload`. R11 (`option` → `true`) killed by `optionalHasSet`, `localHasSet`. R9 (`let` check → `if (false)`) killed by `localHasSet`. R4 (spread base always ADMITTED) killed by `spreadHasSet`. R5 (`dataClass === undefined` dropped) killed by the data-class test. F1 to F4 are resolved.
- Step 3, new independent probes on `admittedShape` (unknown-uses.ts:100-135), the same class of guard as R10/R11:
  - Mutations run against the whole front suite plus the translate passthrough test (`rev2-front-suite.sh`, `npx vitest run packages/front packages/translate/test/unknown-passthrough-params.test.ts`). Each one passes all 8588 tests, so each SURVIVES:
    - X1: the `tuple` case uses `elems.some(shape)` in place of `every`.
    - X3: the `fn` case uses `params.some(shape)` in place of `every`.
    - X6: the `array` case returns `true` in place of `shape(type.elem)`.
    - X7: the `fn` case drops `&& shape(type.result)`.
    - X8: the `map` case drops `&& shape(type.value)`.
  - Each is reachable. I appended a throwaway fixture to `refused.ts` (since restored) that uses `HasSet` (a record with a `ReadonlySet<unknown>` field). Every row below is refused TSL-E101 on the branch, and its mutation turns it into `extracted`:
    - X1: `(t: readonly [HasSet, unknown]) => 1`.
    - X3: `(f: (h: HasSet, u: unknown) => number) => 1`.
    - X7: `(f: (u: unknown) => HasSet) => 1`.
    - X6: `(xs: readonly HasSet[]) => xs.length`, and a local `const xs: readonly HasSet[] = []`.
    - X8: `(m: Readonly<Record<string, HasSet>>) => 1`.
  - X2 (the `spreadUpdate` field refusal → always ADMITTED) also survives the whole front suite. On my probes it is masked: the result check ("the result holds … inside a ref type") or the parameter check refuses first. Not counted as a finding. A row or a one-line equivalence note would still be welcome.
- Findings (§7: a guard this task adds needs a killing test or an equivalence justification on every reachable input):
  - [ ] F5 (X1): add a refused row for a tuple with one passthrough element and one non-passthrough element (for example `readonly [HasSet, unknown]`). It must fail under `elems.some`.
  - [ ] F6 (X3, X7): add refused rows for a callback parameter whose parameter (X3) or result (X7) holds `unknown` in a non-passthrough shape (`(h: HasSet, u: unknown) => number`, `(u: unknown) => HasSet`).
  - [ ] F7 (X6): add a refused row for a list of a non-passthrough shape (`readonly HasSet[]`), as a parameter or as a local.
  - [ ] F8 (X8): add a refused row for a string-keyed map whose value is a non-passthrough shape (`Readonly<Record<string, HasSet>>`).
  - Then re-run the front test file and record each mutation → killing test.
- Step 4 (cheap gates, green): `pnpm typecheck:packages` 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` 0: 719 tasks valid, 1 warning (the branch's stale tracker).
- Step 5 not run (no approval). Baseline-only: n/a.

### 2026-12-15T21:55Z · wf77-impl-T-P0-46 · in-progress → review (reviewer findings F5-F8 and the optional X2 fixed)
- Fixes, all inside touches (`packages/front/test/fixtures/unknown-passthrough*/**`, `packages/front/test/unknown-passthrough*.test.ts`). No source change: each survivor is reachable and now has a killing row in `refused.ts` (lines 107-130) and in the refused table of `unknown-passthrough-params.test.ts`.
  - [x] F5 (X1, tuple `every` → `some`): `tupleHasSet = (_t: readonly [HasSet, unknown]) => 1`, refused TSL-E101 "the parameter `_t` holds an `unknown` value inside a tuple type" (line 109).
  - [x] F6 (X3, fn `params.every` → `some`): `callbackParamHasSet = (_f: (h: HasSet, u: unknown) => number) => 1`, refused TSL-E101 "… inside a fn type" (line 111).
  - [x] F6 (X7, fn `&& shape(type.result)` dropped): `callbackResultHasSet = (_f: (u: unknown) => HasSet) => 1`, refused TSL-E101 "… inside a fn type" (line 113).
  - [x] F7 (X6, array → `true`): `listHasSet = (xs: readonly HasSet[]) => xs.length` (parameter, line 115) and `localListHasSet` (`const xs: readonly HasSet[] = []`, local, line 118), both refused TSL-E101 "… inside a array type".
  - [x] F8 (X8, map `&& shape(type.value)` dropped): `mapHasSet = (_m: Readonly<Record<string, HasSet>>) => 1`, refused TSL-E101 "… inside a map type" (line 122).
  - [x] Optional X2 (spreadUpdate field refusal → always ADMITTED): a row, not an equivalence note. The masking the reviewer saw comes from the result, local, argument or base checks. An inspection position (`typeof`) admits the literal without a shape check, and a base that holds no `unknown` avoids the base refusal: `spreadFieldHasSet = (p: Plain, u: unknown): boolean => typeof { ...p, payload: u, s: new Set<unknown>() } === "object"` (`Plain` = `{ readonly id: number }`), refused TSL-E101 "an `unknown` value used as the field `payload` of an object literal (a stored `unknown` value)" (line 130). Probes that did not reach the field refusal: a return or a local of such a literal (result/local check first), `.id` of it (property-read check first), and literals over an `Envelope` base with an `unknown` field (an anonymous record that is a passthrough, so `stored` is true and the row is extracted).
- Mutations (script `mutate-r3.sh` in the private scratch dir; each applied as an exact single-occurrence replacement in `packages/front/src/lower/unknown-uses.ts`, run against `packages/front/test/unknown-passthrough-params.test.ts`, then the file restored; `git status packages/front/src` clean afterwards):
  - X1 `type.elems.every(shape)` → `some` → `tupleHasSet is refused TSL-E101 at line 109`.
  - X3 `type.params.every(shape)` → `some` → `callbackParamHasSet … line 111`.
  - X7 `&& shape(type.result)` dropped → `callbackResultHasSet … line 113`.
  - X6 array case `return shape(type.elem)` → `return true` → `listHasSet … line 115`, `localListHasSet … line 118`.
  - X8 `&& shape(type.value)` dropped → `mapHasSet … line 122`.
  - X2 spreadUpdate field `stored ? ADMITTED : refused(…)` → `ADMITTED` → `spreadFieldHasSet … line 130`.
- Tests (TMPDIR=$PWD/.tmp, load 11.2):
  - `npx vitest run packages/front/test/unknown-passthrough-params.test.ts` → 53 passed (46 + 7 new rows).
  - `npx vitest run packages/front packages/translate/test/unknown-passthrough-params.test.ts tests/vitest-projects.test.ts` → 157 files, 8602 passed.
- Cheap gates:
  - `pnpm typecheck:packages` 0. `node scripts/check-front-hygiene.mjs` → front hygiene: ok.
  - `node scripts/check-plan.mjs` 0: 719 tasks valid, 1 warning (the branch's stale tracker).
  - `gen-tsir-goldens --check` → 52 byte-identical. Only front test fixtures changed, so no other generator or check-step input changed.
- Acceptance unchanged from the previous entries. `pnpm check` exits 0: deferred to §9 step 5.

### 2026-12-15T22:35Z · wf77-rev-T-P0-46 · review → in-progress (changes requested, round 3)
- Step 1 (diff of 699981f1d): `refused.ts` (+25 lines) and the refused table of `unknown-passthrough-params.test.ts` (+10 lines) only, inside touches. Tracker diff vs `main` empty. `main` has not moved (`git log HEAD..main` empty). Not a solo exception.
- Step 2: `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/translate/test/unknown-passthrough-params.test.ts tests/vitest-projects.test.ts` → 3 files, 65 passed (TMPDIR=$PWD/.tmp, load 11.4).
- Step 3, round-2 findings re-checked with my own script (`rev3-mutate.mjs` + `rev3-run.sh`, private scratch dir; exact single-occurrence replacements in `unknown-uses.ts`, run against `unknown-passthrough-params.test.ts`, file restored, `git status packages/front/src` clean):
  - X1 tuple `every` → `some` → `tupleHasSet`. X3 fn `params.every` → `some` → `callbackParamHasSet`. X7 `&& shape(type.result)` dropped → `callbackResultHasSet`. X6 array → `true` → `listHasSet`, `localListHasSet`. X8 `&& shape(type.value)` dropped → `mapHasSet`. X2 spreadUpdate field → `ADMITTED` → `spreadFieldHasSet`. F5 to F8 and X2 are resolved.
- Step 3, new independent probes (Y1 to Y8). Killed on the targeted file: Y3 (record `fields.every` → `some`) by `optionalHasSet` and three more; Y5 (outer `default: return false` → `true`) by `setSize`, `suTag`; Y8 (`isUnknownType` → `false`) by `hasCustom`, `envelope`. Survivors of the whole front suite plus the translate passthrough test (8595 passed under each):
  - Y1 (`&& type.throws === null` dropped): equivalent. Every front `fn` type is built with `throws: null` (`types.ts:3106`, `lower/gen.ts:79`, `lower/expr.ts:2973`).
  - Y2 (`decl === undefined` → `return true`) and Y4 (the inner `default: return false` → `true`): equivalent. `admittedShape` first returns `true` when `!holds(type)`. `holdsUnknown` (`unknown-holders.ts`) resolves with the same resolver and returns `false` for an unresolved ref and for any decl kind other than record, alias or union. Neither branch is reachable.
  - Y7 (alias → `false`): the implementer's U8, equivalent (no `alias` decl is built).
  - **Y6** (`objectSource` `spread` case: `stored ? ADMITTED : refused("a spread source")` → `ADMITTED`, `unknown-uses.ts:428`): REACHABLE, no killing test. Throwaway probe, appended to `refused.ts` and since restored: `probeA = (e: Envelope, c: boolean): boolean => typeof { ...e, ...(c ? { s: new Set<unknown>() } : {}) } === "object"`. On the branch it is refused TSL-E101 "an `unknown` value used as a spread source". Under Y6 it is still refused TSL-E101, but the message becomes "an `unknown` value used as the field `s` of an object literal". The guard decides which refusal is reported, which is user-visible diagnostic behaviour, so it needs a pinned row. The implementer's U18 mutated the other polarity (always refused), which the `merged` row kills.
- Finding (§7: a guard this task adds needs a killing test or an equivalence justification on every reachable input):
  - [ ] F9 (Y6): add a refused row for a merged literal (`spreadMerge`) that is no passthrough record, whose spread source holds `unknown` (for example `probeA` above), pinned with the message "an `unknown` value used as a spread source". It must fail when line 428 always passes `ADMITTED`. Then re-run the front test file and record the mutation → killing test.
  - Optional: record Y1, Y2 and Y4 as equivalent in your mutation list (reasons above), so the §7 list is complete.
- Step 4 (cheap gates, green): `pnpm typecheck:packages` 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` 0: 719 tasks valid, 1 warning (the branch's stale tracker). `gen-tsir-goldens --check` → 52 byte-identical.
- Step 5 not run (no approval). Baseline-only: n/a.

### 2026-12-16T01:45Z · wf77-impl-T-P0-46 (continued by wf86-impl-T-P0-46) · in-progress → review (reviewer finding F9 fixed, rebased onto main)
- Fix, inside touches (`packages/front/test/fixtures/unknown-passthrough*/**`, `packages/front/test/unknown-passthrough*.test.ts`), no source change:
  - [x] F9 (Y6, `objectSource` `spread` case `stored ? ADMITTED : refused("a spread source")` → `ADMITTED`, `unknown-uses.ts`): `mergeSpreadHasSet = (e: Envelope, c: boolean): boolean => typeof { ...e, ...(c ? { s: new Set<unknown>() } : {}) } === "object"` (`refused.ts` line 134, the reviewer's `probeA`), pinned in the refused table as TSL-E101 "an `unknown` value used as a spread source".
- Mutations (script `mutate-y6.mjs` in the private scratch dir `wf86-impl-T-P0-46-fix`; exact single-occurrence replacement, run against `packages/front/test/unknown-passthrough-params.test.ts`, then restored; `git status packages/front/src` clean afterwards):
  - Y6 spread source → `ADMITTED` → `mergeSpreadHasSet is refused TSL-E101 at line 134` (1 failed, 53 passed; the message becomes "the field `s` of an object literal").
  - Equivalent, recorded from the reviewer's round-3 analysis so the §7 list is complete: Y1 (`&& type.throws === null` dropped: every front `fn` type is built with `throws: null`), Y2 (`decl === undefined` → `true`) and Y4 (inner `default: return false` → `true`): unreachable, `admittedShape` returns `true` first when `!holds(type)`, and `holdsUnknown` returns `false` for an unresolved ref and for every decl kind other than record, alias or union. Y7 (alias → `false`) is U8, equivalent (no `alias` decl is built).
- Rebase onto `main` (`git rebase main`, T-P0-76 and plan commits; now on top of 92cd21ef2):
  - Conflicts: `vitest.config.ts` (`SPAWNING_TESTS`, both entries kept: T-P0-76's `unknown-constructor-match.test.ts` and this task's `unknown-passthrough-params.test.ts`); `.reports/tsl/verify/report.json` and `packages/cli/test/golden/corpus.report.digest.json` (regenerated artifacts: took `main`'s, then regenerated). The task file's `touches` equals `main`'s block.
  - Regeneration, in order: `gen-tsir-goldens.mjs` (52, no change), `gen-corpus-lean.mjs` (152, no change), then `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 781/781 PROVEN, TSL-C3 244/320 (76.25 %). Committed as "regenerate verify digest and report after rebase".
  - R3 claims part (`jq '{verdict, steps, summary, register, theorems}'`) vs `main`: the same delta as before the rebase (byte-identical claims to the pre-rebase head a3c1c6563): register +`a:trust-50`, `a:trust-51`; summary extracted/translated/built 319 → 366, refused 54 → 27, theorems 775 → 781 (+the six `hasCustom` theorems, PROVEN); verdict pass.
  - Census qadi and generality and the DRT pin: their freshness steps (71-census-freshness, 88, 80-drt-pr) pass on the rebased tree with no regeneration needed.
  - hub `packages/front/src/types.ts`: clean with T-P6-15 (`git merge-tree --write-tree --name-only tsl/T-P6-15-conditional-types HEAD` at 16818a800: `types.ts` auto-merges; the only conflicts are the regenerated `.reports/tsl/census/generality/{census.json,report.md}`, resolved by regeneration by whoever lands second).
- Pre-review gate on the rebased tree (TMPDIR=$PWD/.tmp, load 14-26):
  - `npx vitest run packages/front` → 155 files, 8591 passed. `npx vitest run packages/translate` → 184 files, 3221 passed. `npx vitest run packages/cli` → 35 files, 885 passed. `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
  - Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`), each "all steps passed", exit 0: 71-census-freshness, 88-census-generality-fresh, 80-drt-pr, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 89-generality-proofs, 90-report-claims.
- Cheap gates: `pnpm typecheck:packages` 0. `node scripts/check-front-hygiene.mjs` → front hygiene: ok. `node scripts/check-plan.mjs` 0: 728 tasks valid, 5 warnings (stale tracker on the branch; active-overlap warnings of other tasks). `gen-tsir-goldens --check` → 52 byte-identical; `gen-corpus-lean --check` → 152 byte-identical. spec `check-registries` (5 OK), `check-links` (261 OK), `check-ccr` (308/308) exit 0.
- Touches: `git diff --name-only main...HEAD` is inside the `touches` on `main`, plus `vitest.config.ts` (one `SPAWNING_TESTS` line, §8). `--touches-diff` has not landed (unknown argument). No tracker diff.
- Acceptance unchanged from the previous entries. `pnpm check` exits 0: deferred to §9 step 5. Baseline-only: n/a (no full check run by the implementer, §7).

### 2026-12-16T03:10Z · wf86-rev-T-P0-46 · review → in-progress (changes requested, round 4)
- Rebase: the branch was rebased onto `main` 9cbaae9de (T-TRK-42 and plan commits only: `scripts/check-plan.mjs`, `tests/check-plan.test.ts`, PROTOCOL, `vitest.config.ts`). No conflict. No generator input changed, so R4 was not needed. `gen-corpus-lean --check` reports 152 files byte-identical, and `gen-tsir-goldens --check` reports 52.
- Step 1 (diff):
  - Deliverables met: option (a) on `TsLean.Unknown`, `hasCustom` emitted, the three legacy theorems restated plus three new ones, CCR-EL-315.
  - The tracker diff against `main` is empty.
  - `node scripts/check-plan.mjs --touches-diff T-P0-46` (now on `main`): 67 changed paths, all inside its touches, exit 0.
  - hub `packages/front/src/types.ts`: clean with T-P6-15. `git merge-tree --write-tree --name-only tsl/T-P6-15-conditional-types HEAD` auto-merges `types.ts`; the only conflicts are the regenerated generality census files.
  - Append-only spec conflicts (`spec/README.md`, `008`) exist with T-P2-139 and T-P6-50. These are for the train to resolve.
  - Not a solo exception: the only `vitest.config.ts` change is a one-line `SPAWNING_TESTS` membership hunk.
- Step 2 (acceptance, TMPDIR=$PWD/.tmp, load 19-23):
  - `lake build TsLeanCorpus TsLeanProofs` → Build completed successfully (112 jobs).
  - `check-lean-axioms TsLeanProofs` → clean (8239 decls). `TsLeanCorpus` → clean (6321).
  - The `hasCustom_*` theorems are read and match the restatement.
  - `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/translate/test/unknown-passthrough-params.test.ts tests/vitest-projects.test.ts` → 3 files, 66 passed.
- Step 3, throwaway probes at `extractProgram`, appended to `refused.ts` and since restored:
  - Refused as expected:
    - destructuring of the optional `params` (E101 optional read), `c.params ?? null` (E101), `JSON.stringify(e)` (E101), template / `String(e.payload)` (E101)
    - `"params" in c` (E201), `Object.keys/entries/hasOwn(c)` (E305), `e.payload === e.payload` (E303), `Object.assign` (E214), array literal `[e.payload]` (E101), `es.map((e) => e.payload)` (E101), `for…in` (E233), destructuring default (E230)
  - Extracted:
    - `({ ...c, params: undefined })`: its Node-vs-Lean meaning was probed in round 1.
    - `({ ...c })` to `{ readonly params?: unknown }`.
- Step 3, reviewer mutations. Script `rev-mut.mjs` + `rev-run.sh` in the private scratch dir `wf86-rev-T-P0-46`; each is an exact single-occurrence replacement, and `packages/front/src` was restored clean after each.
  - Killed:
    - Mc (`collectTypeDeclsOnce` drops `data === undefined`) → the data-class test.
    - Md (`visiting.has` → `return false`) → the two adapter-effect fixture tests.
    - Me (`passthroughField` drops `declarationPaths(prop).length > 0`) → `keyedA`.
  - SURVIVED all of these:
    - the whole front suite plus `packages/translate/test/unknown-passthrough-params.test.ts` (8596 passed under each)
    - `gen-tsir-goldens --check` (52 identical)
    - `run-check --step 71-census-freshness` and `--step 88-census-generality-fresh` (Ma and Mf; both ok)
  - The survivors, with the probe that shows each is reachable:
    - **Ma** (`optionalUnknownField`: `f.optional && isUnknownType(f.type)` → `f.optional`, unknown-uses.ts:158).
      - Probe: `probeFieldsLen = (c: CustomPolicy): number => (c.fields === undefined ? 0 : c.fields.length)`.
      - On the branch it is `extracted`. Under Ma it is refused TSL-E101 "a read of the optional `unknown` field `.fields`".
      - So no test pins that an optional field which is NOT `unknown`, on a passthrough record, may still be read.
    - **Mf** (`spreadUpdate`: fields `stored ? ADMITTED : refused(…)` → always refused, unknown-uses.ts:384).
      - Probe: `probeSetPayload = (e: Envelope, p: unknown): Envelope => ({ ...e, payload: p })`.
      - On the branch it is `extracted`. Under Mf it is refused TSL-E101 "an `unknown` value used as the field `payload` of an object literal".
      - So the admitted half of the spread update (overwriting a passthrough field with an `unknown` value) is untested. `relabel` overwrites only `id: number`.
    - **Mb** (`field` case: `.length` drops `&& admittedShape(obj, w)`, unknown-uses.ts:306).
      - Probe: `probeMakeList = (): readonly HasSet[] => []` and `probeListLen = (): number => probeMakeList().length`.
      - On the branch `probeListLen` is refused TSL-E101 (`.length` of a non-passthrough list). Under Mb it is refused only TSL-E217, the dependency refusal.
      - The guard decides the reported refusal: the same class as R4/`spreadHasSet`, which was pinned by its code.
- Findings (§7: a guard this task adds needs a killing test or an equivalence justification on every reachable input):
  - [ ] F10 (Ma): add an extracted row that reads an optional field which is NOT `unknown` on a passthrough record, for example `probeFieldsLen` above over `CustomPolicy.fields`. It must fail under Ma.
  - [ ] F11 (Mf): add an extracted row for a spread update that overwrites a passthrough field with an `unknown` value, for example `probeSetPayload` above. It must fail under Mf.
    - Preferably also add a Node-vs-Lean `#guard` row for it in `packages/translate/test/unknown-passthrough-params.test.ts`: payload `undefined`, `null` and a number.
  - [ ] F12 (Mb): add a refused row pinned to TSL-E101 at the `.length` read of a list of a non-passthrough shape that is reached through a call result, for example `probeListLen` above. It must fail under Mb.
  - Then re-run the front test file (and the translate one, if it changed) and record each mutation → killing test.
- Step 4 (cheap gates, green):
  - `pnpm typecheck:packages` → 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → 0: 728 tasks valid, warnings only (the stale tracker on the branch, active overlaps).
  - spec `check-registries`, `check-links` and `check-ccr` (308/308) → OK.
- Step 5 not run (no approval). Baseline-only: n/a.

### 2026-12-16T01:30Z · wf86-impl-T-P0-46 · in-progress → review (reviewer findings F10-F12 fixed)
- Fix, inside touches (`packages/front/test/fixtures/unknown-passthrough*/**`, `packages/front/test/unknown-passthrough*.test.ts`, `packages/translate/test/unknown-passthrough-params.test.ts`, `packages/translate/test/fixtures/unknown-passthrough-params/**`), no source change:
  - [x] F10 (Ma): `fieldsLen = (c: CustomPolicy): number => (c.fields === undefined ? 0 : c.fields.length)` (front `input.ts`, the reviewer's `probeFieldsLen`: an optional field NOT typed `unknown` read on a passthrough record), in the extracted table.
  - [x] F11 (Mf): `setPayload = (e: Envelope, p: unknown): Envelope => ({ ...e, payload: p })` (front `input.ts`, the reviewer's `probeSetPayload`), in the extracted table. Also added to the translate fixture with a Node-vs-Lean `#guard` row per value of `VALUES` (`undefined`, `null`, `0`, `-3`, strings, booleans, arrays, objects) over `envelope 1 (num 0) >>= fun e => setPayload e <v>`, checking `r.id` and `r.payload` against Node's `setPayload(envelope(1, 0), v)`; the guard count becomes `VALUES.length * (OPTIONS.length + 8)` and `setPayload` joins the "every declaration extracts" list.
  - [x] F12 (Mb): `makeList = (): readonly HasSet[] => []` and `listLen = (): number => makeList().length` (front `refused.ts` lines 138-140), pinned in the refused table as TSL-E101 at line 140, "an `unknown` value used as the object of the property read `.length`".
- Mutations (script `mutate-r4.mjs` + `run-r4.sh` in the private scratch dir `wf86-impl-T-P0-46-fix`; exact single-occurrence replacement in `packages/front/src/lower/unknown-uses.ts`, run against the front passthrough test (and the translate one for Mf), file restored; `git status packages/front/src` clean afterwards):
  - Ma (`optionalUnknownField`: `f.optional && isUnknownType(f.type)` → `f.optional`) → `fieldsLen is extracted` (1 failed, 56 passed).
  - Mf (`spreadUpdate` fields `stored ? ADMITTED : refused(…)` → always refused) → `setPayload is extracted` (front, 1 failed, 56 passed); translate: `every declaration of the fixture extracts` and `type-checks with the real compiler and evaluates to the Node results` (2 failed, 3 passed).
  - Mb (`.length` read drops `&& admittedShape(obj, w)`) → `listLen is refused TSL-E101 at line 140` (1 failed, 56 passed).
- Targeted (TMPDIR=$PWD/.tmp, load 19-21): `npx vitest run packages/front/test/unknown-passthrough-params.test.ts` → 57 passed. `npx vitest run packages/translate/test/unknown-passthrough-params.test.ts` → 5 passed.
- Pre-review gate (load 19-56, the peak from other agents): `npx vitest run packages/front` → 155 files, 8594 passed. `npx vitest run packages/translate` → 184 files, 3221 passed. `npx vitest run packages/cli` → 35 files, 885 passed. `npx vitest run tests/vitest-projects.test.ts` → 7 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → all steps passed. This round changes only test fixtures under `packages/{front,translate}/test/`, the input of no other check-step or generator.
- Cheap gates: `pnpm typecheck:packages` 0. `node scripts/check-front-hygiene.mjs` → front hygiene: ok. `node scripts/check-plan.mjs` 0 (warnings only: the branch's stale tracker, V11 globs and active overlaps of other tasks). `gen-tsir-goldens --check` → 52 byte-identical. `node scripts/check-plan.mjs --touches-diff T-P0-46` → 67 changed paths, all inside its touches on main, exit 0. No tracker diff. `main` has not moved since the reviewer's rebase (9cbaae9de).
- Acceptance unchanged from the previous entries. `pnpm check` exits 0: deferred to §9 step 5. Baseline-only: n/a (no full check run by the implementer, §7).

### 2026-12-16T03:45Z · wf86-rev-T-P0-46 · review (approved (train), round 5)
- Rebase: none needed. The branch is on `main` 9cbaae9de, and `main` has not moved (`git merge-base --is-ancestor main HEAD`). R4: no generator input changed since `main`. `gen-tsir-goldens --check` reports 52 byte-identical and `gen-corpus-lean --check` 152. Check-steps 72, 74, 77 and 90 are green (below), and `packages/cli` (`verify.test.ts`, the digest gate) passes.
- Step 1 (diff of round 5, 9ecd69d7d..c0233b037): only test fixtures and tests changed (`packages/{front,translate}/test/…unknown-passthrough-params…`), plus the task file. No source change. The rows match F10 (`fieldsLen`), F11 (`setPayload`, with the Node-vs-Lean `#guard` row per value of `VALUES`) and F12 (`makeList`/`listLen`, TSL-E101 at line 140).
  - The tracker diff against `main` is empty.
  - `node scripts/check-plan.mjs --touches-diff T-P0-46` → 67 paths, all inside its touches on main, exit 0.
  - hub `packages/front/src/types.ts`: clean with T-P6-15, the only other active holder. `git merge-tree --write-tree --name-only tsl/T-P6-15-conditional-types HEAD` auto-merges `types.ts`; the only conflicts are the regenerated generality census files.
  - Not a solo exception: the one `vitest.config.ts` hunk is a `SPAWNING_TESTS` line, the task is not an exit task, and its priority is normal.
- Step 2 (acceptance, TMPDIR=$PWD/.tmp, load 12-19):
  - `lake build TsLeanCorpus TsLeanProofs` → Build completed successfully (112 jobs).
  - `check-lean-axioms TsLeanProofs` → clean (8239 decls). `TsLeanCorpus` → clean (6321).
  - `npx vitest run packages/front/test/unknown-passthrough-params.test.ts packages/translate/test/unknown-passthrough-params.test.ts tests/vitest-projects.test.ts` → 3 files, 69 passed.
  - `hasCustom` is absent from `manifest.json`. The `hasCustom_*` theorems are present.
- Step 3, reviewer mutations. Script `r5-mut.sh` in the private scratch dir `wf86-rev-T-P0-46`; each is an exact single-occurrence, line-addressed replacement in `unknown-uses.ts`, restored by a trap (`git status packages/` clean afterwards):
  - Ma (line 158, `f.optional && isUnknownType(f.type)` → `f.optional`) → killed by `fieldsLen is extracted`.
  - Mb (line 306, `.length` drops `&& admittedShape(obj, w)`) → killed by `listLen is refused TSL-E101 at line 140`.
  - Mf (line 382, `spreadUpdate` fields always refused) → killed by `setPayload is extracted` (front), and in translate by `every declaration of the fixture extracts` and `type-checks … Node results`.
  - Mg (new; line 381, `spreadUpdate` base always refused) → killed by `relabel is extracted` and `setPayload is extracted`.
  - Test-side Mt (new; the `setPayload` guard expects the base payload `unknownTerm(0)` in place of Node's result) → killed: `type-checks with the real compiler and evaluates to the Node results` fails. So the new `#guard` row tells the overwritten payload apart from the old one.
  - Survivors: none.
- Step 4 (cheap gates, green):
  - `pnpm typecheck:packages` → 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → 0.
  - `gen-tsir-goldens --check` → 52 identical. `gen-corpus-lean --check` → 152 identical.
  - spec `check-registries` (5 OK), `check-links` (261 OK) and `check-ccr` (308/308) → OK.
- Step 5, pre-merge gate on the final tree (c0233b037 on `main` 9cbaae9de, load 10-22):
  - `npx vitest run packages/front` → 155 files, 8594 passed.
  - `npx vitest run packages/translate` → 184 files, 3221 passed.
  - `npx vitest run packages/cli` → 35 files, 885 passed.
  - `tests/vitest-projects.test.ts` → 7 passed.
  - Each check-step run alone with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` printed "all steps passed" and exited 0: 71-census-freshness, 88-census-generality-fresh, 80-drt-pr, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 89-generality-proofs, 90-report-claims.
- The full `pnpm check` is left to the merge train (§9.1), which ticks the "`pnpm check` exits 0" line. Append-only spec conflicts (`spec/README.md`, `008`) with T-P2-139 and T-P6-50 are for the train to resolve. Baseline-only: n/a (no full check run by the reviewer).
- Verdict: approved (train). Status stays `review`.

train: ready

### 2026-12-16T02:35Z · wf86-train-1 · review → done
- full gate: train wf86-train-1, exit 0 on the stack top 636a583bb (T-P6-50 617864a21 + T-P0-46 rebased; base main 9cbaae9de), load 15-20: `run-check: all steps passed`; vitest 16747 passed, 3 failed = the 3 KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` baseline tests (baseline-only).
- Stack order: T-P6-50, T-P0-46 (this task last). The rebase onto T-P6-50 stopped twice; the train resolved:
  - in 38ac0f64e on the regenerated generality census (`.reports/tsl/census/generality/{census.json,report.md}`): taken from this branch, then regenerated on the top of the stack (R4, R5) in `T-P0-46: regenerate generality census after train wf86-train-1 rebase onto T-P6-50` (TSL-C3 68/525 = 12.95 %: std-semver 29/89 from T-P6-50, zod 21/288 from this task);
  - in 4cd212773 on the append-only Change History cells of `spec/README.md` and `spec/components/008-tsl-diagnostics.md` (T-P6-50's CCR-EL-318 entries): both entries kept in stack order, this task's entries renumbered (README revision 1.312 -> 1.319, EL-COMP-008 revision 1.80 -> 1.81, also in the README entry), and `T-P0-46: train wf86-train-1 resolves append-only conflict (spec/README.md, spec/components/008-tsl-diagnostics.md, spec/components/016-construct-coverage.md)` updates the EL-COMP-016 entry's cross-reference to EL-COMP-008 revision 1.81. The earlier handoff line "008 rev 1.80 … README rev 1.312" now reads 1.81 / 1.319. `check-registries` (5 OK), `check-links` (261 OK), `check-ccr` (309/309) exit 0.
- R4 on the top: `gen-tsir-goldens` (52) and `gen-corpus-lean` (152) byte-identical; `ts-lean verify --gate --digest` → verdict pass, digest unchanged (claims part unchanged).
- Acceptance "`pnpm check` exits 0" ticked from that run. Status done; merged `--ff-only` into main by the train.
