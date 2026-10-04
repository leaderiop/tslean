---
id: T-FLOW-04
title: "Exactness checks every flow site; the four hand-kept lists are deleted"
phase: FLOW
lane: front
status: done
owner: claude-impl-flow04
claimed_at: 2026-10-04T08:32Z
size: L
priority: critical-path
depends_on: [T-FLOW-03, T-SRC-02, T-FLOW-12]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/front/test/builtins-parity.test.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-192
decision: [D-02, D-10, D-11]
findings: [C01.1, C01.2, C01.4, C01.9]
fulfils: []
relates: []
---

# T-FLOW-04 — Exactness checks every flow site; the four hand-kept lists are deleted

## Goal
`exact.ts` checks `nonRecordFlow` and a variance-aware `missingOnWidening` at every `programFlows` site. An interim library provider holds today's `libraryFlows` logic verbatim. The field/index place probe (C01.9) goes red then green, `wideningFlows`/`lambdaResults`/`structuralFlows`/`libraryFlows` are deleted, every census change is justified, and spec 007 §6 references the table.

## Why
R-Exact (ADR-EL-012, spec 007 §6) is sound only if both predicates run at every place a value lands in a declared type:
- `missingOnWidening`: a conversion would read a field the value's type lacks, which an excess own key would supply;
- `nonRecordFlow`: a non-record value lands at a declared record.

Today exactness enumerates those places by hand, in three lists inside `packages/front/src/ownership/exact.ts`:
- `wideningFlows` (600–651) with `lambdaResults` (575–588);
- `structuralFlows` (879–949);
- `libraryFlows` (828–870).

Each review round of T-P3-14 and T-P3-15 found a place they missed (C01.1). `lambdaResults` hand-copies the translator's context rules (C01.2). Argument flows are checked in two different places depending on the callee (C01.4). And `structuralFlows` looks only at `assign` to a **whole local** (`statement.target.k === "local"`, l. 897), so `o.f = xs` and `a[i] = xs` into record-typed slots are unchecked (C01.9, found by reading in D-02).

This task makes exactness read the one enumeration T-FLOW-03 built.

## Findings addressed
- **C01.1** (part): the three front lists are deleted; exactness has no position list of its own.
- **C01.2**, front half: `lambdaResults` and `returnValues`-based result sites are deleted. The translator half closes in T-FLOW-05.
- **C01.4** (part): same-program, local-function-value and modelled library arguments are all `parameter` sites of one enumeration. The lowering relation stays only for opaque sites (T-FLOW-08, T-FLOW-11).
- **C01.9**, fully: probed red on `main`, green here.

## Decision
- **D-02 Decision 5:**
  - `exact.ts` deletes `wideningFlows`, `lambdaResults`, `structuralFlows` and the `libraryFlows` hand list.
  - At every site it checks `nonRecordFlow(site.value.type, site.to)` and `missingOnWidening(site.value.type, site.to)`, the latter excused as today by `flowExact` on the value.
  - Both predicates become variance-aware over `fn` targets: parameters contravariant, results covariant.
- **D-02 Decision 4:** until the catalogue rows land (T-FLOW-06), front exactness uses an **interim `LibraryFlowFacts`**: today's `libraryFlows` logic moved verbatim.
- **D-02 "Consequences":** `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` become the interim provider. D-10 §7 then has T-BLT-02 re-key it on catalogue callback facts (C03.4) and T-FLOW-06 replace it.
- **D-10 §7:**
  - `exact.ts` order: BUG-05 → FLOW-01 → SRC-02 → **FLOW-04** → FLOW-10 → BLT-02 → BLT-05 → FLOW-06.
  - spec 007 order: BUG-05 → **FLOW-04** → BLT-05 → FLOW-11 → SRC-04.
  - TSIR goldens: … BUG-06 → **FLOW-04** → BLT-03 ….

## Read first
- `packages/front/src/ownership/exact.ts`:
  - `analyzeExactness` (965–1115), especially `checkBody` and the two loops at ~1030 (`structuralOf` → `nonRecordFlow`) and ~1045 (`widenings` → `missingOnWidening` excused by `flowExact`);
  - `missingOnWidening` (545–573), which handles records, arrays and options only: **no `fn`, no union target**;
  - `nonRecordFlow` (713–778), which already handles `fn` variance and unions;
  - `flowExact` (291–330);
  - `describeValue`, `describeType`, `REALM_SIX`, `realmSixGap`.
- `packages/tsir/src/flows.ts` (T-FLOW-03): `programFlows`, `FlowSite` (`checkOnly`), `LibraryFlowFacts`.
- `packages/tsir/src/decls.ts` and the T-SRC-02 changes in `exact.ts` (`unaliased`/`recordOf`/`fieldValueType` from the lens).
- `packages/front/test/ownership-exact.test.ts` (836 lines) and `packages/front/test/fixtures/ownership-exact/{input.ts,effect/}`: the observable behaviour of T-P3-04/08/11/14/15. Every probe there must keep its outcome.
- `packages/translate/src/expr.ts:338-411` (`coerceTo`/`coerceValue`): the conversions `missingOnWidening` mirrors, and T-FLOW-05's added catalogue (D-02 Decision 6: `fn` eta, variant injection from a separately declared record, non-null unwrap, optional-slot wrap).
- `.plan/phases/P3-ownership/tasks/T-P3-14-widening-flow-guard.md` and `T-P3-15-non-record-structural-flow.md`, handoff logs (the review findings and the census method).

## Deliverables
- **`packages/front/src/ownership/exact.ts`:**
  - **Deleted:** `wideningFlows`, `lambdaResults`, `structuralFlows`, `libraryFlows`, `StructuralFlow`, `returnValues` (if unused after), `ELEMENT_CALLBACKS`, `FOLD_CALLBACKS`.
  - **Added:** `interimLibraryFlowFacts: LibraryFlowFacts`, one clearly delimited function holding `libraryFlows`' rules as parameter types (below). T-BLT-02 re-keys it and T-FLOW-06 deletes it.
  - **Changed:** `analyzeExactness` computes `programFlows(program, interimLibraryFlowFacts)` once, and for every declaration checks both predicates at every site (`checkOnly` sites included).
  - **Changed:** `missingOnWidening` becomes **exported** and gains:
    - (a) `fn` variance: parameters contravariant (`to.params[i]` → `from.params[i]`), result covariant;
    - (b) **union targets**: a record `from` into a union `to` whose variant record (matched by the `_tag`-style discriminant the translator's variant injection uses, `variantOf`/`unionOf` semantics) is a different declaration. Every absent optional field of that variant is a widening path.
  - `nonRecordFlow` stays exported and unchanged except for any `fn` edge case the tests find.
- **`packages/front/test/ownership-exact.test.ts`:**
  - rewritten over synthetic sites: the synthetic tests feed `analyzeExactness` programs built with `packages/tsir/test/support/positions.ts` and assert findings per site;
  - the fixture-driven describes stay;
  - new red-then-green probes (Instructions 5–6).
- **`packages/front/test/fixtures/ownership-exact/input.ts`:** new probe functions for C01.9 and for the positions the old lists skipped.
- **`fixtures/golden/tsir/**`:** regenerated only if a corpus declaration's outcome changes, and each change is listed and justified in the handoff (expected: none).
- **`spec/components/007-ownership-tier1.md` §6:**
  - The enumerations of "widening flows" and "structural flows" are replaced by a reference to spec 005 §6.x ("Flow positions"; T-FLOW-03), and a statement that both predicates run at every flow site, with `missingOnWidening`'s conversion list (records across declarations, variant injection, options, arrays element-wise, functions with variance).
  - The *Non-record values* paragraph is kept for **opaque** sites (the lowering relation).
  - Change History row with the reserved CCR; `spec/README.md` Document History (PROTOCOL §8).

## Interface
```ts
// packages/front/src/ownership/exact.ts (unchanged entry point)
export function analyzeExactness(program: TsirProgram, options?: ExactnessOptions): ExactnessAnalysis
export function nonRecordFlow(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): { readonly path: string; readonly kind: string } | undefined
/** Now exported (T-FLOW-05's convert.test.ts pairs every absent-field fill with it). Variance-aware over `fn`;
 *  handles union targets the translator injects into. `nested`: the missing field is below the value. */
export function missingOnWidening(from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): { readonly path: string; readonly nested: boolean } | undefined
/** Interim (deleted by T-FLOW-06): today's libraryFlows rules as parameter types. */
export const interimLibraryFlowFacts: LibraryFlowFacts
```
**`interimLibraryFlowFacts.parameterTypes(call)`** reproduces `libraryFlows` (828–870) verbatim, as `fn` calling types. With the receiver type `self`, the element `e` and the call's result type `R`:

| Member (receiver kind) | `args[0]` | Other args |
|---|---|---|
| element callbacks: `map`, `filter`, `find`, `findIndex`, `findLast`, `findLastIndex`, `some`, `every`, `forEach`, `flatMap` (array or tuple) | `fn(e, num, self) → ρ`. `ρ` is `R.elem` for `map` when `R` is an array (map's callback result lands in the result element), else the callback argument's own declared result, so that no result site arises. | — |
| `sort`, `toSorted` (array or tuple) | `fn(e, e) → own result` | — |
| `reduce`, `reduceRight` (array or tuple) | `fn(R, e, num, self) → R` | `args[1]` (seed): `R` |
| `concat` (array or tuple) | — | each argument: `R` if the argument's type is an array or tuple, else `{ k: "array", elem: argType, readonly: true }` compared to `R` (today's wrap) |
| `forEach` (`map` receiver) | `fn(value, key, self) → own result` | — |
| `forEach` (`set` receiver) | `fn(elem, elem, self) → own result` | — |

  - A **tuple** receiver whose element types are not all equal (canonical key) returns `undefined` for the callback argument, which makes it an opaque site: the lowering relation checks it against the resolved signature.
  - Every other argument, and every other member, is `undefined` (opaque).
  - The member name is parsed from the id exactly as `libraryFlows` does today (`lastIndexOf("#")`/`"."`). The owner-blindness (C03.4) is preserved **verbatim** and fixed by T-BLT-02, not here.

## Instructions
1. **Check prerequisites and start the probe.** Check that T-FLOW-03 and T-SRC-02 are `done`. Reserve the CCR (spec 007 changes) in the claim commit.
2. **Record the red state on `main` first** (keep the output for the handoff):
   - (a) C01.9, field place: add to `fixtures/ownership-exact/input.ts`:
     ```ts
     export function fieldPlaceNonRecord(xs: readonly number[]): Len {
       const box: { f: Len } = { f: { length: 0 } }
       box.f = xs
       return { ...box.f }
     }
     ```
     `interface Len { readonly length: number }` exists or is added. Also add an `a[i] = xs` variant over a local array of `Len`, and a nested `a[i].f = xs`.
   - (b) the widening variants: `box.n = r` with `n: NotedRule` and `r: Rule` a parameter, then read `box.n.note`, as a field place and as an index place.
   - (c) the positions the old widening list skipped:
     - a logic operand `r || fallback` flowing into `NotedRule`;
     - an array item `[r]` at `NotedRule[]`;
     - an **optional** literal slot `{ inner: r }` with `inner?: NotedRule`;
     - a `spreadMerge` props field `{ ...(c ? {k:1} : {k:2}), m: r }` with `m: NotedRule`;
     - a whole-local `assign` (`let n: NotedRule = seed; n = r`).
   - (d) a variant injection `const u: Tag = r` with `r: RA`, `interface RA { _tag: "A" }`, `type Tag = { _tag: "A"; note?: string } | { _tag: "B" }` (T-P2-57 `qTag`).

   Run the fixture through `analyzeExactness` (the `analyzed()` helper uses `reportOwnershipOnly`) on the unchanged `exact.ts`. Record which probes produce **no** TSL-E305. Expected red: (a), (b), the field and index cases; (c) the optional slot, the logic operand, the array item, `spreadMerge` props and whole-local `assign` for the **widening** predicate; (d).
3. **Switch `analyzeExactness` to sites.** Compute `const flows = programFlows(program, interimLibraryFlowFacts)` once. In `checkBody`, replace `flowsOf`/`structuralOf` by `flows.get(decl)!.sites`. For each site:
   - `nonRecordFlow(site.value.type, site.to, decls)`: a finding with today's message format (`structural flow of ${describeValue(site.value)} into ${describeType(site.to, decls)}${at}: …`), deduplicated as today (`reported`).
   - `missingOnWidening(site.value.type, site.to, decls)`: excused when `flowExact(site.value, undefined, missing.nested ? deepCtx : shallowCtx)`, else a finding with today's message format (`widening of … reads \`<path>\` …`).
   - Keep the reflective-read and spread-site walk (`visit({ expr: … })`) exactly as it is. It is not a flow list.
4. **Extend `missingOnWidening`** with `fn` variance and union targets (Interface). Unit-test both directly with synthetic types. Keep `depth > 16` and `typeKey` equality.
5. **Implement `interimLibraryFlowFacts`** (Interface table). Delete `libraryFlows`, `ELEMENT_CALLBACKS`, `FOLD_CALLBACKS` and `StructuralFlow`, then `wideningFlows`, `lambdaResults` and `structuralFlows`. Run `rg -n "wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS" packages`; only comments pointing to the history (T-P3-14/15) may remain, rewritten to point to `programFlows`.
6. **Green.** Every probe of Instruction 2 yields a located TSL-E305, and no existing fixture outcome changes. Add the probes to `ownership-exact.test.ts` as named tests, and the matching **exact-value** controls that must stay accepted:
   - `box.f = { length: 1 }` (a fresh literal);
   - `const lit: Rule = {…}; n = lit` (an exact local);
   - `const ra: RA = { _tag: "A" }; const u: Tag = ra`.
7. **Rewrite the synthetic describes over sites.** Replace the tests that built flows implicitly through the old lists with a sweep over `fieldPositions` (T-FLOW-02): a non-exact probe at every `flow` field is a TSL-E305 finding when its type widens (`Src` → `Dst`) and when it is non-record into a record, alone and under every block host. Delete assertions that pinned the old lists' internal shape.
8. **Census.**
   - (a) `fixtures/apps`: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` must be byte-identical. If not, run `--report` and list every changed declaration in the handoff with the reason (a real unsound flow now refused, with a Node witness), then regenerate the goldens.
   - (b) qadi: run `node scripts/tsl-census.mjs` into a scratch copy (do not commit `.reports/tsl/census/qadi.json`; D-10 §7 gives the next committed census to T-BLT-05) and record the outcome delta in the handoff.
9. **Spec 007 §6** (Deliverables), CCR rows, then `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
10. **Gate:** `pnpm check`. Also run `pnpm vitest run packages/translate/test/widening-flows.test.ts`, which must stay green: every translator rebuild is still refused.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `analyzeExactness` over synthetic programs: the per-field sweep with `Src`/`Dst` and non-record probes;
  - direct `missingOnWidening` tests for `fn` and union targets;
  - fixture probes for C01.9 (field, index and nested places), the skipped widening positions, and `qTag`, each with its exact-value control.
- **Deleted (waste once the interface tests exist):** tests in `ownership-exact.test.ts` that only pinned which positions `wideningFlows`/`structuralFlows` enumerated (their property is now `packages/tsir/test/flows.test.ts`'s). List each deleted test name in the handoff.
- **Kept unchanged (regression guards):**
  - every fixture-driven test of T-P3-04/08/11/14/15 (`castWidened`, `castWidenedOption`, `castOfLiteral`, `spreadNarrowedWidened*`, `spreadSameType`, the T-P3-15 non-record probes, the realm-6 reliances `simplify`/`withStoredReceipt`);
  - `packages/translate/test/widening-flows.test.ts`, until T-FLOW-07.

## Acceptance criteria
- [ ] Red on main recorded — the handoff lists each Instruction-2 probe with its outcome on `main` (no TSL-E305) and on the branch (TSL-E305, message quoted)
- [ ] Exactness tests pass — `pnpm vitest run packages/front/test/ownership-exact.test.ts` → all pass, including the new probes and controls
- [ ] Lists gone — `rg -n "\b(wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS)\b" packages --glob '!**/*.md'` → no match outside history comments
- [ ] Guard still green — `pnpm vitest run packages/translate/test/widening-flows.test.ts` → all pass
- [ ] Census — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical, or every changed declaration is justified in the handoff with a Node witness; the qadi delta is recorded in the handoff
- [ ] Spec — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; spec 007 §6 cites spec 005 §6.x and no longer lists flow positions
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **`missingOnWidening` must mirror every conversion that fills a field with `none`.** T-FLOW-05 adds variant injection from a separately declared record and `fn` eta. If the predicate misses a conversion kind, that conversion becomes a silent hole: Lean gives `none` where Node reads the excess key (the T-P3-11 witness).
  - That is why the union-target case lands here, before the translator converts at those sites.
  - T-FLOW-05 pins the pairing with a parity test that imports this exported function.
- **Keep messages stable.** `ownership-exact.test.ts` and the goldens match on message text. Keep today's two message templates; adding the site `rule` or `path` to a message is a golden change that needs justification.
- **Deduplication.** Two sites can report the same message; the `reported` set exists for that reason. The per-field sweep may create more duplicates, so keep it.
- **Over-refusal risk** (D-02 Open risks). `missingOnWidening` now runs at sites the old widening list skipped:
  - logic operands;
  - array items;
  - optional slots;
  - `spreadMerge` props;
  - `assign` places;
  - library `parameter` sites.

  Such flows either emit ill-typed Lean today, or the predicate returns nothing. The census gate decides; justify any change per declaration.
- **Owner-blind callbacks (C03.4)** are preserved in the interim provider on purpose, so that no behaviour change sneaks in. Do not fix them here; T-BLT-02 owns that.
- **`checkOnly` sites** (`castTo`) are checked by both predicates, exactly as `wideningFlows` pushed both `type` and `to` for an `assumeCast` (T-P3-14 fix 1).

## Out of scope
- `flowExact`'s pass-through cases through value sources: T-FLOW-10.
- The catalogue-backed provider and translator conversions of library arguments: T-FLOW-06.
- The lowering-time relation at opaque sites and its constructor: T-FLOW-08, T-FLOW-11.
- Committing a regenerated qadi census: T-BLT-05 (D-10 §7).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T15:10Z · claude-impl-flow04 · in-progress → review
- Did: `exact.ts` now computes `programFlows(program, interimLibraryFlowFacts)` once and, for every declaration (functions and constants), runs `nonRecordFlow` and `missingOnWidening` (excused by `flowExact`, deep when `nested`) at EVERY site, `checkOnly` ones included; messages unchanged; both kinds deduplicated by message. Deleted `wideningFlows`, `lambdaResults`, `structuralFlows`, `libraryFlows`, `StructuralFlow`, `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` (as such; the member sets live on as `*_MEMBERS` inside the interim provider). `interimLibraryFlowFacts` (one delimited block) holds the T-P3-15 rules as parameter types per the task table; `concat`'s non-array argument lands at the result's element (equivalent verdict, the old `[]` path prefix is not in the message), a non-uniform tuple receiver gives an opaque callback. `missingOnWidening` is exported and now resolves aliases, handles fn variance, union targets (variant matched by the record's literal discriminant, else by the tag it has as a variant record of some union, else every variant; the target's own variant record is only wrapped) and an option narrowed into its payload. `flows.ts` (outside the original touches, added): a place base is looked through an option; a property of a non-record gets `num` (array/tuple `length`) or the opaque type; an index into a string/lib/opaque is opaque (see Decisions). Spec 007 section 6 (revision 1.9) replaces the widening and non-record position lists by a reference to spec 005 section 6.1; spec 005 revision 1.14 states the place rules; CCR-EL-192 (spec/README 1.194).
- Decisions (reviewer, please check): (1) `o.opt.n = 1` after narrowing: UNWRAP the option for a place base (TypeScript only reaches below an option once narrowed, so the base value is the payload); the assigned place itself keeps its option type. Found real: without it `if (first !== undefined) first.f = xs` threw `record slot f not found in {"k":"option"...}`. (2) Real lowered programs also contain `a.length = 0` (fixture `interiorLength`): `ownership-integration` / `receiver-mutation` tests crashed on it; now `num`. Other non-record properties and string/lib index places are an opaque-typed site (a site exists, nothing converts or checks), not an exception; a record lacking the field, and an unindexable tuple, stay internal errors. (3) `packages/translate/test/widening-flows.test.ts` was NOT unchangeable: its tables build ill-typed bodies, which `programFlows` rightly rejects. Edits: `Box` also declares `a`, `l:f` is bound to the host's `f`, the all-placements test skips (and asserts the set of) placements whose `v[i].n = …` has no slot, and one assertion flips: with a well-typed `Box`, the translator DOES convert a `spreadMerge` props field (the old "not a conversion today" was an artifact of the ill-typed program); the sweep requires the front to refuse it and it passes. Nothing else in that file changed. (4) T-FLOW-04 now `depends_on` T-FLOW-12 (both edit `flows.ts` / `flows.test.ts`): merge T-FLOW-12 first, then rebase; T-OUT-01 got `T-FLOW-04` added to its `depends_on` in a main plan commit (ba68e86b; shared `widening-flows.test.ts`).
- Red on main (recorded with the probes in `fixtures/ownership-exact/input.ts`, `analyzed` + `keepReceiverMutation`, because the production pipeline refuses field/index assignment first with TSL-E314): NO TSL-E305 on main for fpFieldNonRecord, fpIndexNonRecord, fpNestedNonRecord, fpOptionPlaceNonRecord (non-record into a field/index place), fpFieldWiden, fpIndexWiden, fpAssignWiden, fpLogicWiden, fpVariantInject (RA into Tag). Already caught on main only through the enclosing `let`: fpItemWiden, fpOptionalSlotWiden, fpMergePropsWiden (they stay as tests). Synthetic per-field sweep, red on main (widening and/or non-record missed): stmt.assign.value, item.spread.value, item.item.value, expr.logic.l, expr.logic.r, expr.libCall.args, expr.extCall.args, expr.call.args (a local function value). Green on the branch, messages: `structural flow of l:xs into Len: the value there is an array, not an object record, ...`; `widening of l:r to NotedRule reads \`note\`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)`; `widening of l:r to Tag reads \`note\`...`. Controls (`box.f = { length: 1 }`, exact local assigned, `const ra: RA = {_tag:"A"}; const u: Tag = ra`, option-place literal) stay accepted.
- Tests: `ownership-exact.test.ts` 510 pass (T-P0-38 describes rewritten over well-typed programs: `withTypes`/`retyped`/`preludeFor`; new: source probes, the sweep over the 16 flow fields of FIELD_ROLES x every block host x {widening, non-record, exact control}, constant site, castTo, dedupe, `missingOnWidening` unit tests, `interimLibraryFlowFacts` unit tests). Deleted tests: none by name (no test pinned the lists' internal shape; the Map/Set/sort test now expects one finding per callback value at `(param 1)`, `nonRecordFlow` returning the first path). `flows.test.ts` 1089 (option base, `length`, opaque places). Mutation-tested exact.ts (16 mutants: drop checkOnly sites, nonRecord, widening, deep/shallow, union target, fn params/result, option-unwrap, alias resolution, concat/fold-seed/map-result facts, dedupe, facts ignored, non-function decls): all killed after adding the alias and constant-site tests.
- Acceptance: `pnpm vitest run packages/front/test/ownership-exact.test.ts` -> 510 passed; `rg -n -e "\b(wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS)\b" packages --glob '!**/*.md'` -> one match left, a comment in `packages/front/src/lower/call-flows.ts` (owned by unclaimed T-FLOW-08/T-CHK-04; filed T-FLOW-13 to rewrite it; the other four comment pointers in builtins-parity.test.ts, es/array.ts, catalogue.ts were rewritten); `widening-flows.test.ts` -> 16 passed; `gen-tsir-goldens --check` -> 48 byte-identical (no TSIR golden, Lean corpus or digest regenerated); digest claims diff against main -> empty; `pnpm vitest run packages/cli/test/verify.test.ts` passes; verify gate passes inside pnpm check; census: `scripts/tsl-census.mjs` on a clean main worktree vs this branch -> qadi.json byte-identical (31/560 extract, no TSL-E305 either side), `.reports/tsl/census/qadi.json` restored; spec checks (`check-registries`, `check-links`, `check-ccr`) -> OK (190/190); `pnpm check` -> sole failure tests/differential/evaluate-decision.differential.test.ts (3 tests, qadi effect@4.0.0), 200/201 files, 6753 passed; check-steps 49-53, 60, 70-82 run individually through their `run()` -> rc 0; `node .tasks/tracker.mjs` -> valid except "TRACKER.md is stale" (regenerate on main at merge) and the expected T-FLOW-12 overlap warning. A first `pnpm check` under load average 20 showed two 5 s timeouts (exactness determinism, widening-flows all-placements) that passed in the rerun.
- Evidence: branch tsl/T-FLOW-04-exactness-reads-sites; no golden/corpus/digest changes.
- Open: T-FLOW-13 (stale comment, call-flows.ts). The all-placements guard still builds ill-typed placements for `assign.target.*` (T-FLOW-07 replaces it). The interim provider stays owner-blind (C03.4, T-BLT-02).
- Next: reviewer merges T-FLOW-12 first, rebases (flows.ts hunks are disjoint: place typing vs container shape), re-runs the generators (nothing expected to change) and the claims comparison. T-FLOW-05 pairs `missingOnWidening` with `convert.test.ts`; its union-target case assumes the injection matches by discriminant as implemented here.

### 2026-10-04T17:10Z · claude-reviewer-flow04 · review → done
- Verdict: APPROVED (rebased on main after T-FLOW-12 and T-CHK-03; no conflict).
- Red on main, re-run by the reviewer against a clean main worktree with the branch's fixture and `keepReceiverMutation`: zero TSL-E305 for fpFieldNonRecord, fpIndexNonRecord, fpNestedNonRecord, fpOptionPlaceNonRecord, fpFieldWiden, fpIndexWiden, fpAssignWiden, fpLogicWiden, fpVariantInject; one for fpItemWiden, fpOptionalSlotWiden, fpMergePropsWiden (already caught through the enclosing `let`). On the branch every one has exactly one finding and the three controls (fpFieldLiteralControl, fpAssignExactControl, fpVariantControl) have none.
- Mutation testing of `exact.ts` (36 mutants, run on a detached copy): killed skip-`checkOnly`, drop `place`/`parameter`/result rules, drop the first site, no alias resolution, fn params covariant, fn result contravariant, fn ignored, union target ignored, union tag mismatch, option src/dst dropped, array dropped, constants skipped, `nonRecordFlow` skipped, `missingOnWidening` skipped, shallow-only, flowExact always excusing, facts ignored, concat/fold-seed/map-result/sort/Map-forEach/Set-forEach/element-callback facts off, dedupe off, functions skipped, depth cut, record-field recursion dropped, optional-only dropped. Survivors: (a) union same-variant check dropped and option-both dropped are equivalent mutants; (b) "nested always deep" only over-refuses (a precision, not soundness, gap: no test pins a shallow-exact value with a non-nested missing field); (c) fold callback result facts off was a REAL test gap (the unit test used a callback result equal to the accumulator). Fixed by the reviewer: a test with `fn([Len, Len], number[])` into an accumulator `Len`, which kills the mutant (commit "pin the fold callback result"). The kills of the alias, union and `checkOnly` mutants were re-run alone and fail on the intended tests, not on timeouts.
- Library rules (old `libraryFlows` vs `interimLibraryFlowFacts`): ran 30 library probes (every element callback member, sort, fold callback/seed/result, concat of array/item, Map and Set forEach, tuple receivers, function-value callbacks) on clean main and on the branch: the extraction outcomes and the non-record findings are identical; the only differences are new widening findings at library callbacks and arguments (`rs.map((n: NotedRule) => n.note)` over `Rule[]`, `reduce` seed and result, `concat`, Map/Set forEach, a function value into a reduce) which is the stated D-02 intent (missingOnWidening now runs at those sites; census unchanged). Only the message path prefix differs (`(param 1).`, `(result).`, `[]`). The non-uniform tuple receiver gives an opaque callback (task table).
- Decisions judged: (1) unwrapping the option of a place BASE is sound: TypeScript reaches a field below an option only once narrowed, and the assigned place itself keeps its option type (`h.opt = v` lands at `Option`), pinned by `flows.test.ts`. (2) `.length` typed `num` and an opaque target for other non-record properties and string/lib indexes: an opaque site is checked by nothing, but main checked none of these places either, and production refuses every field/element assignment first (TSL-E313/E314, `receiver-mutation.ts`), so nothing accepted by main is newly accepted. NOTE for T-P3-05 (which lifts TSL-E314): an assignment to a library/opaque property or a string index must then be refused or typed, because it is an unchecked opaque site today (spec 005 section 6.1 says so). (3) `widening-flows.test.ts`: the edits fix ill-typed synthetic bodies (Box lacks `a`, `l:f` unbound); the `spreadMerge` props assertion flip only records that the translator DOES convert there once the body is well-typed, and the sweep still requires the front to refuse it, so the guard is stronger, not weaker; the non-record sweep now skips (and asserts the set of) `assign.target.*` placements that have no slot, which the new field/element-place probes and the per-field sweep cover at source level.
- (5) T-FLOW-13 is well-formed (depends_on T-FLOW-04, T-FLOW-08, T-FLOW-11, T-CHK-04; T-FLOW-EXIT depends on it); tracker passes. The one remaining `rg` hit is the T-FLOW-13 comment in `lower/call-flows.ts`, a history pointer. (6) Spec 007 1.9, spec 005 1.14, README 1.194, CCR-EL-192: `check-registries`, `check-links`, `check-ccr` OK (190/190).
- Acceptance re-run after the rebase: `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/tsir/test/flows.test.ts` pass (512 + 1089); `widening-flows.test.ts` 16 passed; `gen-tsir-goldens --check` 48 byte-identical; generators and `pnpm ts-lean verify --gate ...` exit 0, digest claims diff against main empty; `packages/cli/test/verify.test.ts` 16 passed; census `scripts/tsl-census.mjs` on clean main and on the branch: `qadi.json` byte-identical, restored; all `scripts/check-steps/*` run individually: rc 0; `pnpm check`: sole failure `tests/differential/evaluate-decision.differential.test.ts` (3 tests, environment baseline).
- Open: precision gap (b) above; T-BLT-02 re-keys the interim provider; T-FLOW-13 for the comment; T-P3-05 note above.
