---
id: T-VAL-04
title: "Every consumer encodes and decodes through ValueCodec; ValueTypeContext and the alias walks are deleted"
phase: VAL
lane: drt
status: done
owner: claude-impl-val04
claimed_at: 2026-10-04T07:54Z
size: L
priority: normal
depends_on: [T-VAL-03, T-BUG-01, T-PIPE-01, T-P4-07, T-PS-17]
human_gate: null
touches:
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/encode.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/translate/src/oracle.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-004]
evidence: []
ccr: null
decision: [D-04, D-09, D-10]
findings: [C04.2, C04.3]
fulfils: []
relates: []
---

# T-VAL-04 — Every consumer encodes and decodes through ValueCodec; ValueTypeContext and the alias walks are deleted

## Goal

Every value consumer resolves types through the declaration lens (`@ts-lean/tsir` `decls.ts`) and encodes and decodes through `ValueCodec`:

- drt: `run`, `tsrunner`, `compare`, `arbitrary`;
- cli: `analyze`, `drt`;
- smt: `reify`'s `recordOf`/`typeContextOf`, and `encode`'s `sortFor`/`aliasesOf`.

The following are deleted in the same change, with no layering:
- `ValueTypeContext`, `encodeValue`, `decodeValue`, `encodeShared`, `encodeKey`, `encodeString`;
- drt's `inhabits`/`inhabitsVia`/`encodingInhabits`/`encodingInhabitsVia`/`stringMember`/`distinctKeys`;
- `compare.ts#resolveType`;
- smt's two private alias walks.

**Ill-typed samples.** DRT's ill-typed-sample check becomes "`codec.encodeAt` fails or `codec.inhabits` disagrees". The drt copies of the `inhabits` cases are gone: T-VAL-03 ported them into `packages/tsir/test/value.codec.test.ts`.

**No regressions.** DRT reports stay byte-identical, and the analyze report stays byte-identical.

## Why

- **C04.2.** Encodability has several owners:
  - drt decides it three times (`arbitrary.ts:492` over JS values, `:613` over encodings, `run.ts:541–552`, which combines both);
  - `tsir/value.ts:168` decides it a fourth time for encoding;
  - cli's `showValue` (`analyze.ts:221`) retries structurally when the typed encoding fails.

  After T-VAL-03 there is one owner, and this task moves every non-translator consumer onto it.
- **C04.3.** The five alias resolvers that are not the lens:
  - `compare.ts:256` `resolveType`;
  - `arbitrary.ts:504/617` `inhabitsVia`/`encodingInhabitsVia` alias sets;
  - `reify.ts:109–126` `typeContextOf`/`recordOf`;
  - `encode.ts:153–190` `sortFor`/`aliasesOf`;
  - `tsir/value.ts:120` `resolveDecl`, which does not follow aliases at all.

  `oracle.ts#resolveAlias` is the translator's and goes in T-VAL-05.

## Findings addressed

- **C04.2**, the drt, cli and smt consumer half. The translator half goes in T-VAL-05, the generator in T-VAL-06.
- **C04.3**, closed for every package except the translator: one alias resolver, `decls.ts`.

## Decision

- **D-04 Decision 4 (consumers list), Decision 6 (what each consumer deletes) and Migration path 3.** Add, migrate every consumer, and delete `ValueTypeContext` and the old functions in the same task.
- **D-10 §1.** `decls.ts` is the one resolver. `ValueCodec` is built from `programTypeTable(modules)`.
- **D-09.** The front's own alias walks move in T-SRC-02. The lens's function names (`recordOf`, `unaliased`, `resolveDecl`) are the ones smt uses here.
- **D-10 §8.** The order on shared files: `drt/src/run.ts` is T-VAL-02 → **T-VAL-04** → T-RUN-01; `drt/src/tsrunner.ts` is T-BUG-01 → **T-VAL-04** → T-RUN-01; `cli/src/commands/analyze.ts` is … → T-VAL-02 → **T-VAL-04** → T-PIPE-04; `smt/src/reify.ts` is T-VAL-02 → **T-VAL-04** → T-RUN-01; `smt/src/encode.ts` is T-PS-17 → **T-VAL-04** → T-FLOW-09.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`, Decision 4 and 6, Migration path 3, and the Open risk "typed encode finds latent disagreements".
- `packages/tsir/src/value.ts` and `value.codec.test.ts`, as T-VAL-03 left them. `packages/tsir/src/decls.ts`.
- **`packages/drt/src/run.ts`:**
  - `:72–97` (`DrtOptions.ctx`);
  - `:139` `caseArbitrary`;
  - `:541–617` (`makeCase`, `nodeCall`, `argsFromJson`, `captureNode`);
  - `:737` `generateCases`;
  - `:846` `runSingle`.
- **`packages/drt/src/compare.ts`:** `:190` Guide, `:256–269` `resolveType`/`structural`, `compareValues`, `classify`, `:505` `undeclaredFields`.
- **`packages/drt/src/arbitrary.ts`:** `:85–125` `collectDecls`, `:416` `arbitraryFor`, `:451` `heapShapedFor`, `:492–664`.
- **`packages/drt/src/tsrunner.ts`:** `:15–41` (`TsRunRequest.ctx`), `:103–110` `encodeThrown`, `:141–166` (as T-BUG-01 left it), `:182` `decodeArgs`.
- **`packages/cli/src/commands/drt.ts`:** `:149–175` `corpusFunctions`, which builds `ctx`.
- **`packages/cli/src/commands/analyze.ts`:** `:221–236` `showValue`, `:320–349` `replayedVerdict` (its `ctx`).
- **`packages/smt/src/reify.ts`:** `:100–131` (`TypeContext`, `typeContextOf`, `recordOf`), `:264–283` `defaultOf`, `:603` `inputClass`.
- **`packages/smt/src/encode.ts`:** `:150–215` (`sortFor`, `aliasesOf`, `recordDeclsOf`), `:318–328`, `:377`.
- **Tests:**
  - `packages/drt/test/{arbitrary,compare,run,tsrunner}.test.ts`: their `ValueTypeContext` fixtures at `arbitrary.test.ts:70,226–260`, `compare.test.ts:28`, `run.test.ts:367`, `tsrunner.test.ts:26`;
  - `packages/cli/test/analyze.test.ts:540–545` (`showValue`);
  - `packages/cli/test/drt.test.ts:34–45`.

## Deliverables

- **`packages/tsir/src/value.ts`:**
  - Delete `ValueTypeContext`, `encodeValue`, `decodeValue`, `encodeShared`, `encodeKey`, `encodeString`, and the private `resolveDecl`/`encodeFromArray`/`encodeFromObject`.
  - Keep the wire (`toJson`, `fromJson`, `isCanonical`, `resolveShared`, `TslValue`, `TslValueError`, `TSL_VALUE_FORMAT`), the number helpers `encodeNumber`/`decodeNumber`, `hasLoneSurrogate`, and the codec.
- **`packages/tsir/test/value.test.ts`:** the `encodeKey`/`encodeString` rows are rewritten against `codec.encode`/`toJson`. Their meaning (−0 key, lone surrogates) is kept.
- **`packages/tsir/test/value.codec.test.ts`:** gains the **JS-value** rows of `drt/test/arbitrary.test.ts` (`inhabits(x, ty)` over JS values, `:420–432`) as `encodeAt(x, ty).ok` expectations.
- **`packages/drt/src/arbitrary.ts`:**
  - `arbitraryFor(ty, types: TypeTable, options)` and `heapShapedFor(elemTy, types, options)` take the lens instead of `ctx`.
  - `collectDecls` reads `types.decl(id)`.
  - Delete `inhabits`, `inhabitsVia`, `NO_ALIASES`, `NUMBER_KINDS`, `stringMember`, `distinctKeys`, `encodingInhabits` and `encodingInhabitsVia`.
- **`packages/drt/src/run.ts`:**
  - `DrtOptions.ctx` becomes `codec: ValueCodec`. `caseArbitrary`, `generateCases`, `makeCase`, `nodeCall`, `captureNode`, `classifyCase` and `runSingle` take the codec.
  - `makeCase`: `illTyped` is true when any `codec.encodeAt(raw[i], p)` fails or any `codec.inhabits(args[i], p) !== null`. Record the reason in the harness detail.
  - `nodeCall` uses `codec.decode`.
  - `captureNode` uses `codec.encodeAt` at the declared type, `encodeUntyped` at raw or opaque positions (`fn.throws === "opaque" | null`), and `encodeAt` for post-state. An encode failure is `unencodable`, exactly as today.
- **`packages/drt/src/compare.ts`:**
  - `resolveType` is deleted. `cmp`, `undeclaredFields`, `compareValues` and `classify` take `types: TypeTable` and use `types.resolve`.
  - `structural` stays: `lib`, `opaque` and `fn` are compared structurally.
- **`packages/drt/src/tsrunner.ts`:** `TsRunRequest.ctx` becomes `codec`.
  - `encodeThrown`, the result and the post-args go through `codec.encodeAt`, or `encodeUntyped` when untyped. A failure is an outcome, keeping T-BUG-01's totality.
  - `decodeArgs(args, types, codec)` uses `codec.decode`.
  - T-RUN-01 deletes the file's `runTs` later; keep the change minimal.
- **`packages/cli/src/commands/drt.ts`:** `corpusFunctions` returns `{ functions, codec, literals }`, with `codec = valueCodec(programTypeTable(modules))`.
- **`packages/cli/src/commands/analyze.ts`:**
  - `showValue(value, type, codec)` uses `encodeAt` at the type, then `encodeUntyped` when the type does not guide, then `unencodable` (same three outcomes as today).
  - `replayedVerdict` builds `valueCodec(programTypeTable([mod]))` once per module.
- **`packages/smt/src/reify.ts`:**
  - `TypeContext`, `typeContextOf` and the private `recordOf` are deleted.
  - `defaultOf`, `decodeValue` (the model decoder), `recordItems` and `inputClass` use `programTypeTable([tsir])` with the lens's `recordOf`.
- **`packages/smt/src/encode.ts`:**
  - `sortFor(type, records, types)` resolves aliases with `types.resolve` (an alias cycle gives `undefined`, as today).
  - `aliasesOf` is deleted. `recordDeclsOf` and the encoder class use the lens.
- **drt tests:**
  - The `ValueTypeContext` fixtures become `programTypeTable(...)`/`valueCodec(...)`.
  - `arbitrary.test.ts`'s `encodingInhabits`/`inhabits` cases (`:390–432`) are deleted; T-VAL-03 ported them. The `illTyped` helper (`:226`) uses `codec.encodeAt` and `codec.inhabits`.
  - `run.test.ts` uses `corpus.codec`, and `tsrunner.test.ts` passes `codec`.
- **cli tests:** `analyze.test.ts` `showValue` rows take a codec; `drt.test.ts` reads `corpusFunctions(...).codec`.
- **Translator tests** (ordered before T-NAME-01 and T-OUT-01 by the edge `T-NAME-01 depends_on T-VAL-04`; see Pitfalls):
  - `packages/translate/test/oracle.test.ts`: `contextOf` gives a codec; `decodeValue(v, ty, ctx)` becomes `codec.decode(v, ty)`; the deep import of `encodingInhabits, inhabits` from `drt/src/arbitrary.ts` becomes `codec.inhabits` and `codec.encodeAt`.
  - `packages/translate/test/throw-values.test.ts:68` and `lone-surrogate-literals.test.ts:99`: `toJson(encodeValue(e, null))` becomes `toJson(codec.encodeUntyped(e))`.

## Interface

```ts
// packages/drt/src/run.ts
export interface DrtOptions { /* … */ readonly codec: ValueCodec /* was ctx: ValueTypeContext */ }
export function makeCase(fn: DrtFunction, raw: readonly unknown[], index: number, codec: ValueCodec): DrtCase
export function captureNode(fn: DrtFunction, c: DrtCase, raw: RawNodeResult, codec: ValueCodec): NodeCapture
// packages/drt/src/compare.ts
export function compareValues(node: TslValue, lean: TslValue, ty: TsirType | null, types: TypeTable): ValueMismatch
export function classify(node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, types: TypeTable): Verdict
export function undeclaredFields(x: unknown, ty: TsirType | null, types: TypeTable, path?: string): string[]
// packages/drt/src/arbitrary.ts
export function arbitraryFor(ty: TsirType, types: TypeTable, options?: ArbitraryOptions): fc.Arbitrary<unknown>
// packages/cli/src/commands/drt.ts
export function corpusFunctions(modules: readonly TsirModule[], sourceRoot: string): { functions: DrtFunction[]; codec: ValueCodec; literals: ReadonlyMap<string, LiteralPools> }
// packages/cli/src/commands/analyze.ts
export function showValue(value: unknown, type: TsirType | null, codec: ValueCodec): ShownValue
// removed from @ts-lean/tsir: ValueTypeContext, encodeValue, decodeValue, encodeShared, encodeKey, encodeString
// removed from @ts-lean/drt: inhabits, encodingInhabits
```

## Instructions

1. Claim this task when T-VAL-03, T-BUG-01, T-PIPE-01, T-P4-07 and T-PS-17 are `done` (the tracker's "Eligible now" shows it).
2. Delete `ValueTypeContext` and the old functions from `value.ts` **first**. Then run `pnpm typecheck:packages` and use the error list as the migration checklist. Every error site is in a touched file.
3. Migrate, in dependency order: tsir tests; drt `compare` → `arbitrary` → `tsrunner` → `run`; cli `drt` → `analyze`; smt `encode` → `reify`; then the tests.
4. **Behaviour check while migrating.** Compare the old `encodeValue` result with `codec.encode` on every DRT case of the `pr` profile. Do this in a scratch script, not committed.
   - Any difference is a latent C04.7 defect and must be triaged in the handoff: it is either a real divergence or an input the old encoder mis-encoded.
   - Never fall back to structural encoding to hide it (D-04 Open risks).
5. **DRT:** `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures. `cmp` its `pr.json` with the committed one → identical.
6. **Analyze:** `pnpm ts-lean analyze --bench --out /tmp/a1.json` twice → byte-identical to each other and to `main`'s output from the same command. Verdicts and counterexample inputs are unchanged.
7. **smt:** `pnpm vitest run packages/smt` → green. `encode.test.ts` must show the same scripts (sort texts unchanged).
8. Run the deletion `rg`s, `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:** the JS-value `encodeAt` rows in `packages/tsir/test/value.codec.test.ts`, moved from `drt/test/arbitrary.test.ts`.
- **Deleted as waste:**
  - `drt/test/arbitrary.test.ts`'s `encodingInhabits`/`inhabits` case table (`:390–432`), ported by T-VAL-03 and T-VAL-04;
  - `tsir/test/value.test.ts`'s `encodeKey`/`encodeString` unit rows, now covered by the codec tables and P1/P3.
- **Kept unchanged (regression guards):**
  - the DRT `pr` gate and the committed reports (byte-identical);
  - T-BUG-01's `packages/cli/test/analyze-bigint.test.ts`;
  - the analyze report determinism test (`analyze.test.ts`);
  - `packages/cli/test/smt-differential.test.ts`;
  - `drt/test/arbitrary.test.ts`'s generator-power and ill-typed-sample tests, rewired to the codec.

## Acceptance criteria

- [ ] `rg -n 'ValueTypeContext|encodeValue|decodeValue|encodeShared|encodeKey|encodeString|encodingInhabits|inhabitsVia|function inhabits|resolveType|typeContextOf|aliasesOf' packages/*/src` → no match
- [ ] `rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src` → no match (the lens is the only alias walker outside the translator)
- [ ] `pnpm vitest run packages/tsir packages/drt packages/smt packages/cli/test/analyze.test.ts packages/cli/test/drt.test.ts packages/cli/test/analyze-bigint.test.ts` → green
- [ ] `pnpm ts-lean drt --profile pr --jobs 4 --out "$D" && cmp "$D/pr.json" .reports/tsl/drt/pr.json` → 0 divergences, 0 harness failures, identical
- [ ] `pnpm ts-lean analyze --bench --out /tmp/a1.json && pnpm ts-lean analyze --bench --out /tmp/a2.json && cmp /tmp/a1.json /tmp/a2.json` → identical, and identical to `main`'s report for the same command
- [ ] The handoff lists every `encodeValue` vs `codec.encode` difference found in step 4 with its triage (or "none")
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Opaque thrown values and `lib` values stay structural.** `captureNode` uses `encodeUntyped` exactly where `fn.throws` is `"opaque"` or `null` (today it is `encodeValue(r.value, null, ctx)`). Forcing a type there would reject a correct translation.
- **Post-state compares encodings.** `captureNode`'s "argument mutated" check compares `canonical(encode(after))` with the request's encoding. Both must use the same `encodeAt` at the parameter type, or every record argument looks mutated.
- **`showValue` has three outcomes** (typed, structural, `unencodable`). Keep all three, and keep the report bytes identical, so T-PS-20 determinism holds.
- **smt `sortFor` and alias cycles.** Today a cycle returns `undefined` (unsupported). The lens returns `{k:"unresolved", reason:"alias-cycle"}`; map it to `undefined`, not to an error.
- **Shared translator tests.** This task edits `packages/translate/test/{oracle,throw-values,lone-surrogate-literals}.test.ts` (in `touches`): they import `ValueTypeContext`, `encodeValue`, `decodeValue` and drt's `encodingInhabits`/`inhabits`, which this task deletes. T-NAME-01 and T-OUT-01 edit the same files later; the edge `T-NAME-01 depends_on T-VAL-04` orders them (T-OUT-01 through T-NAME-01). It was the cheapest order, adding 3 agent-days to the critical path.

## Out of scope

- The translator's `oracle.ts` codec generation and `stmt.ts#tslValueEncoder`: T-VAL-05.
- The generator deriving through `codec.form`: T-VAL-06.
- The front end's alias walks: T-SRC-02.
- `runTs`'s deletion: T-RUN-01.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T10:40Z · claude-impl-val04 · in-progress → review
- Did: `tsir/value.ts` loses `ValueTypeContext`, `encodeValue`, `decodeValue`, `encodeShared`, `encodeKey`, `encodeString` and the private `resolveDecl`/`encodeFromArray`/`encodeFromObject` (wire, number helpers, `hasLoneSurrogate`, the codec stay). drt: `compare` takes `types: TypeTable` (private `resolveGuide` projects `types.resolve`; `resolveType` gone); `arbitrary` takes the lens (`arbitraryFor(ty, types, ...)`, `heapShapedFor`, `argumentsArbitrary`, `correlate`, `slotsOf` resolves refs through `types.resolve`), and `inhabits`/`inhabitsVia`/`NO_ALIASES`/`NUMBER_KINDS`/`stringMember`/`distinctKeys`/`encodingInhabits(Via)` are deleted; `tsrunner` takes `codec?` (typed positions `codec.encode`, `null` positions `encodeUntyped`; failures stay outcomes) and `decodeArgs(args, types, codec)`; `run` takes `codec` everywhere. `makeCase` sets `illTyped` from `codec.encodeAt` failing or `codec.inhabits !== null` and keeps the reason (`DrtCase.illTypedReason`, shown in the harness detail); `DrtCase.outside` carries `codec.outside` and `classifyCase` cross-checks it against the oracle (`fail input:nonIntegral` iff the codec says outside; either disagreement is a harness verdict); `captureNode` uses `encodeAt` at the declared type, `encodeUntyped` where `fn.throws` is `"opaque"`/`null`, `encodeAt` for post-state (same encoder both sides). cli: `corpusFunctions` returns `{ functions, codec, literals }` from `valueCodec(programTypeTable(modules))`; `showValue(value, type, codec)` keeps the three outcomes; `replayedVerdict` builds one codec per module (WeakMap). smt: `reify` drops `TypeContext`/`typeContextOf`/private `recordOf` for `programTypeTable([tsir])` behind the lens's `recordOf`; `encode.sortFor(type, records, types)` resolves with `types.resolve` (cycle and unknown id stay `undefined`), `aliasesOf` deleted. Tests: tsir `value.test.ts` rows rewritten on `codec.encode`/`toJson`; the drt `encodingInhabits`/`inhabits` case table deleted (T-VAL-03 ported it; JS-value rows already in `value.codec.test.ts`); drt/cli/translate fixtures moved to `typeTable`/`valueCodec`; new `run.test.ts` rows for `makeCase` reason/`outside` and the `classifyCase` oracle cross-check.
- Acceptance: deletion `rg -n 'ValueTypeContext|encodeValue|decodeValue|encodeShared|encodeKey|encodeString|encodingInhabits|inhabitsVia|function inhabits|resolveType|typeContextOf|aliasesOf' packages/*/src` → no match; `rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src` → no match; `pnpm vitest run packages/tsir packages/drt packages/smt packages/cli/test/analyze.test.ts packages/cli/test/drt.test.ts packages/cli/test/analyze-bigint.test.ts` (+ translate oracle/throw-values/lone-surrogate-literals) → 40 files / 782 passed, then run.test.ts 26 passed after the two new rows; `pnpm ts-lean drt --profile pr --jobs 4 --out $D` → PASS, 16603 cases, 0 divergences, 0 harness; `cmp $D/pr.json .reports/tsl/drt/pr.json` → identical (DRT reports are byte-identical; no nightly regeneration needed: no report content changed); `pnpm ts-lean analyze --bench --out a1.json` twice → a1 = a2, and identical to the report main's checkout writes for the same command; `pnpm check` (worktree, log val04-check.log) → only the known baseline failure (tests/differential/evaluate-decision.differential.test.ts, 3 tests, qadi effect@4.0.0), 196 files passed, 5334 tests passed; every `scripts/check-steps/*.mjs` module run individually → 25/25 status 0 (incl. 60-typecheck-packages, 72-tsir-goldens, 74-corpus-lean, 80-drt-pr, 80-lake-oracle); `node .tasks/tracker.mjs` → valid, reports TRACKER.md stale only because this branch flips the status (TRACKER is regenerated on main at merge).
- Step 4 behaviour check (scratch script, not committed): old `encodeValue`/`decodeValue` (from main) vs `codec.encodeAt`/`codec.decode` on every argument of every exported, non-refused corpus function at the `pr` profile (seed 0x5eed4050, 200 cases each, 16600 cases): 0 encoding differences, 0 decode differences, 0 typed-encode failures, 0 `outside`, 0 `inhabits` rejections. Differences found: none (no latent C04.7 defect).
- Evidence: branch tsl/T-VAL-04-consumers-through-codec, code commit 72b1bb6b (on claim commit 426043d8).
- Deviations: (1) Acceptance `rg` forced three renames of unrelated private names: reify's model decoder `decodeValue` → `decodeModelValue` (the task keeps the function but the rg forbids the name), `value.ts` local `encodeKeyAt` → `keyAt`, `decls.ts` private `resolveType` → `followAliases`; plus a one-word comment fix in `translate/src/oracle.ts:468` (mentioned `encodingInhabits`). `decls.ts` and `translate/src/oracle.ts` are added to `touches` for that. (2) The `k === "alias"` rg: `slotsOf` now resolves through the lens; the two remaining declaration-graph walks in drt (`collectDecls`, `buildDeclAt`, aliases are letrec nodes there) became exhaustive `switch (decl.k)` kind dispatches instead of alias-chain resolution, keeping the generator's output byte-for-byte (the PR report is identical). (3) `reify` uses a 3-line `declsOf` adapter (`{ resolve: id => types.decl(id) }`) because the lens's `recordOf` takes a `DeclTable`, not a `TypeTable`; `decls.ts` is not widened. (4) `decodeArgs` for a `null` type now throws (no untyped decode exists in the codec); it has no production caller (tests only). (5) `outside` is used in DRT as a cross-check against the oracle's `fail input:nonIntegral` rather than a short-circuit: the oracle is still asked, so a drift between Lean's `checkDistinct` and the codec shows as a harness verdict instead of being assumed. No such case occurs in the pr corpus.
- Open: none. T-VAL-05: the oracle conformance test can reuse `codec.outside`; `translate/test/oracle.test.ts` (key decoder test) still compares only `ok` vs `inhabits === null` and could additionally assert `outside` (that file is T-VAL-05/T-NAME-01's next).
- Next: reviewer: rebase on main, regenerate `.tasks/TRACKER.md` on main, re-run the acceptance commands; goldens, Lean corpus and digest are untouched by this task.

### 2026-10-04T15:00Z · claude-reviewer (T-VAL-04) · review → done
- Verdict: approved. Re-ran every acceptance command in the worktree: both deletion `rg`s no match; `pnpm vitest run packages/tsir packages/drt packages/smt` + the cli analyze/drt/analyze-bigint + translate oracle/throw-values/lone-surrogate tests → 40 files, 784 passed; `pnpm ts-lean drt --profile pr --jobs 4` → PASS 16603 cases, `cmp` with `.reports/tsl/drt/pr.json` identical (before and after rebase); nightly (run last, tmp out) → 1000070 cases, 0 divergences, 0 flaky, 0 harness; `analyze --bench` twice → identical to each other and to main's; `pnpm check` after the final rebase → only the known evaluate-decision.differential baseline failure (3 tests, qadi effect@4.0.0), 200 files passed, 6446 tests passed; every scripts/check-steps module run individually → 25/25 status 0.
- Independent old-vs-new comparison (old `encodeValue`/`decodeValue` from 426043d8 vs `codec.encodeAt`/`decode`): 30600 pr-corpus values and 92250 wider generated values → 0 encoding and 0 decode differences. 119350 adversarial values (sentinel strings, lone surrogates, -0, bigints, shared refs, cycles, duplicate-key maps/sets, union variants, optional fields, extra fields) at every corpus type: decode differences 0; new rejects 36093 ill-typed inputs the old encoder accepted structurally (by design); the only encoding differences (1484) are all `option<ref record>` with undeclared fields, where the old encoder fell back to structural encoding and kept them while plain `ref` dropped them; the codec drops consistently and `undeclaredFields` still flags them. No corpus-reachable difference.
- Deviations judged: renames (reify `decodeModelValue`, `keyAt`, decls `followAliases`, an oracle.ts comment) honest: the task text keeps reify's model decoder yet its own rg forbids the name; `collectDecls`/`buildDeclAt` are exhaustive kind switches over declaration-graph nodes (aliases are letrec nodes), not alias-chain resolvers; the rg is satisfied and the lens is the only chain walker. `decodeArgs` null-type throw: test-only caller. Deleted exports: no dangling users in packages, scripts, tests, docs. `inhabits` rows: all ported rows present in tsir `value.codec.test.ts`.
- `outside` cross-check: sound (the real oracle's decline string is `input:nonIntegral`, `Oracle.lean` line 296). Observation: no corpus function takes a map/set parameter, so at pr and nightly it is never exercised on the real oracle (the report's `fail:nonIntegral` are in-body failures); seeding `outside` to always-null does not move DRT, but run.test.ts fails on both seeded rows, and always-outside makes DRT report harness verdicts. Coverage there is the unit rows only; revisit when a map/set-parameter fixture lands (T-VAL-05 conformance).
