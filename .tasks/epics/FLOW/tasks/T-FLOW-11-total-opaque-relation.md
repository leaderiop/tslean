---
id: T-FLOW-11
title: "The opaque-site relation is total: every residual parameter is related, refused, or a located ASSUMED reliance"
phase: FLOW
lane: front
status: review
owner: impl-T-FLOW-11
claimed_at: 2026-10-05T12:17Z
size: M
priority: critical-path
depends_on: [T-FLOW-08, T-CHK-06, T-BLT-05, T-BLT-01, T-FLOW-06]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-208
decision: [D-02, D-09, D-10, D-11]
findings: [C01.7, C03.1]
fulfils: []
relates: []
---

# T-FLOW-11 — The opaque-site relation is total: every residual parameter is related, refused, or a located ASSUMED reliance

## Goal
The relation behind `lowerOpaqueCall` uses the adapter's `isAssignable` and decoded type kinds instead of rebuilding assignability one constructor at a time. Iterable-like parameter facts come from the catalogue (`ELEMENT_CONTAINERS` is deleted), and no parameter is ever silently "unrelated": each residual is refused, or recorded as a located ASSUMED reliance in TSIR. The spec 007 §6 residual paragraph is closed.

## Why
At an opaque site, TSIR has the argument but not the callee's parameter type. `lower/call-flows.ts` relates each argument to the checker-resolved parameter type by taking TypeScript assignability apart one type constructor at a time (C01.7). The functions are `flowInto`, `signatureFlow`, `indexFlow`, `elementFlow` and `suppliedElements` (lines 76–259 on `main`). Each review round of T-P3-15 added a constructor:
- unions;
- iterable-likes via the `ELEMENT_CONTAINERS` name table (l. 37, one of the built-in fact tables of C03.1);
- strings and Maps;
- array-likes;
- call signatures;
- index signatures.

Any parameter type none of these recognise falls through to `return undefined`, i.e. **silently unrelated**. Spec 007 §6's residual paragraph admits that the list is open-ended. D-10 §7 closes it:
- this task uses the adapter's `isAssignable` and decoded kinds (D-09);
- it deletes `ELEMENT_CONTAINERS` in favour of the catalogue's `libTypeFacts` (T-BLT-01);
- it gives every residual a named outcome.

## Findings addressed
- **C01.7**, fully. The relation is total over parameter types: every kind is related by a named rule, refused, or recorded as ASSUMED, and spec 007 §6 has no open residual.
- **C03.1** (part): `ELEMENT_CONTAINERS` (`call-flows.ts:37`) is deleted; the catalogue's `libTypeFacts` is the only source of lib container facts.

## Decision
- **D-10 §7:**
  - C01.7 (hand-built assignability) is closed by T-FLOW-11, using the adapter's `isAssignable` (D-09 interface) and decoded type kinds;
  - a parameter is never silently "unrelated": each residual site is refused, or recorded as a located ASSUMED reliance;
  - T-FLOW-11 also deletes `ELEMENT_CONTAINERS`, using catalogue facts;
  - this supersedes D-02's "Opaque residual … This decision does not widen it".
- **D-10 §5:** no TSIR schema change. Reliances use existing mechanisms: the realm-6 reliance records T-P3-11 introduced (`a:realm.6.<name>.<n>`, created in `extract.ts` from ownership reliances).
- **D-09 interface:**
  - `CheckerAdapter.isAssignable(source, target): boolean | undefined` (undefined = checker panicked);
  - `typeFacts`, `unionParts`, `typeArguments`, `tupleElements` (with `TupleElementKind`), `indexInfos`, `callSignatures`/`signatureShape`/`parameterType`, `referenceName`;
  - `mapTypeDetached` (types.ts, T-CHK-02).
- **T-BLT-01 interface:** `libTypeFacts(name): { readonly elementArg: number } | undefined` (covers every name of `ELEMENT_CONTAINERS`).
- **D-10 §7 orders:**
  - `lower/call-flows.ts`: … FLOW-08 → **FLOW-11**;
  - TSIR goldens: … FLOW-11 → SRC-04;
  - spec 007: … BLT-05 → **FLOW-11** → SRC-04;
  - `.reports/tsl/census/qadi.json`: … CHK-06 → **FLOW-11** → SRC-04.

## Read first
- `packages/front/src/lower/call-flows.ts`, as left by T-CHK-04 and T-FLOW-08: `lowerOpaqueCall`, the relation helpers `flowInto`, `signatureFlow`, `indexFlow`, `elementFlow`, `suppliedElements`, `indexedValues`, `recordsOf`, and `ELEMENT_CONTAINERS`.
- `packages/front/src/tsapi.ts` (T-CHK-01): the query surface listed above.
- `packages/tsir/src/builtins/catalogue.ts` (T-BLT-01): `libTypeFacts`.
- `spec/components/007-ownership-tier1.md` §6, the *Non-record values (T-P3-15)* paragraph (from l. ~319) and its residual sentence.
- `.plan/phases/P3-ownership/tasks/T-P3-15-non-record-structural-flow.md`, handoff (the review probes, among them `Array.from<Len>(s)`, `Array.from(m, (l: Len) => l)`, `new Map<string, Len>(m)`, `Object.values<Len>({ a: xs })` and `s.replace("a", (m: Len) => …)`).
- `packages/front/src/extract.ts` (~128–165): how realm-6 reliances become located `realm` assumptions.
- `packages/front/test/call-flows.test.ts` (T-CHK-04): the relation tested through its own interface.

## Deliverables
- **`packages/front/src/lower/call-flows.ts`:**
  - **Deleted:** `ELEMENT_CONTAINERS`, and every checker-shape special case the rule table below subsumes.
  - **Changed:** the relation is one function `relateArgument(adapter, arg, argMapped, param, at)`, which returns `related`, `{ flow: … }` (a TSL-E305 finding, message as today), `{ residual: kind }` or `{ assumed: note }`. It implements the rule table in order. Each rule is a named function with a doc line.
- **The rule table** (normative; spec 007 §6 carries it):

  | # | Parameter type (decoded) | Rule |
  |---|---|---|
  | R1 | mappable by `mapTypeDetached` | `nonRecordFlow(argMapped, mapped)`; for an index-signature Map mapping, the record-argument field check (today's `indexFlow`) |
  | R2 | union | the constituents the argument `isAssignable` to (a panic makes a constituent a candidate). A flow only when **every** candidate has one (today's semantics). |
  | R3 | intersection | a flow when **any** constituent has one |
  | R4 | reference whose target name has `libTypeFacts` | its type argument `elementArg` against every element the argument supplies (`suppliedElements`: array or tuple elements, a string's characters, a Map's entries, a Set's elements, an array-like record's index fields) |
  | R5 | tuple (`tupleElements`) | element-wise by kind: required and optional positions against the supplied elements; rest and variadic against the remaining ones |
  | R6 | has call signatures | the signature's parameters contravariantly and its result covariantly against a function argument (today's `signatureFlow`) |
  | R7 | has index infos | the value type against the argument's fields or elements (today's `indexFlow`) |
  | R8 | `typeFacts` ⊆ {`any`, `unknown`, `never`, `number`, `string`, `boolean`, `bigint`, `literal`, `undefined`, `null`, `void`, `esSymbol`} | related vacuously: no declared record is reachable in the parameter, so no non-record value can land at one |
  | R9 | anything else (an unresolved type parameter, a mapped or conditional type, an object type the mapper refuses) | **residual** |

  A residual is handled as follows:
  - **(a)** if the argument's mapped type has no non-record kind at any depth (`nonRecordKind` finds nothing along records, options, unions of records, arrays of records), it is **related vacuously**: nothing non-record can land anywhere;
  - **(b)** otherwise it is **refused**: TSL-E305 at the argument, with the message ``the parameter type `<typeText>` of <callee> (a <kind>) cannot be related to argument <n>: a non-record value could land at a declared record there (spec 007 §6)``;
  - **(c)** only when the census (Instruction 4) shows a declaration refused by (b) whose residual kind is justified by a Node probe as unable to produce the flow, **ASSUMED**: a located realm-6 reliance (`a:realm.6.<name>.<n>`, note naming the parameter type and callee).
- **`packages/front/test/call-flows.test.ts`:** one test per rule R1–R9 and per residual outcome (a)/(b)/(c), plus the T-P3-15 probes as regression tests.
- **`packages/front/test/fixtures/call-flows/**`:** a TS project with one probe per rule and residual kind: an intersection parameter, a mapped-type parameter, a conditional-type parameter, a generic `T` without inference, a primitive-only parameter, an `any` parameter, a tuple parameter with optional and rest elements.
- **`fixtures/golden/tsir/**`:** regenerated only for justified changes.
- **`.reports/tsl/census/qadi.json`:** regenerated and committed (D-10 §7 order); the delta is listed in the handoff.
- **`spec/components/007-ownership-tier1.md` §6:** the residual paragraph is replaced by the rule table R1–R9 and the residual outcomes. Change History row with the reserved CCR; `spec/README.md` Document History.

## Interface
```ts
// packages/front/src/lower/call-flows.ts (internal to lowerOpaqueCall; exported for call-flows.test.ts)
export type Relation =
  | { readonly k: "related"; readonly rule: "R1" | "R2" | "R3" | "R4" | "R5" | "R6" | "R7" | "R8" | "R9a" }
  | { readonly k: "flow"; readonly to: TsirType; readonly path: string; readonly kind: string }     // → TSL-E305
  | { readonly k: "residual"; readonly kind: string; readonly typeText: string }                    // → TSL-E305 (R9b)
  | { readonly k: "assumed"; readonly kind: string; readonly note: string }                         // → realm-6 reliance (R9c)
export function relateArgument(adapter: CheckerAdapter, types: TypeMapContext, arg: TypeRef, argMapped: TsirType, param: TypeRef, at: Node): Relation
```
**Invariant:** there is no code path that returns "nothing" for a parameter. The type of `Relation` makes silence unrepresentable.

## Instructions
1. **Check prerequisites.** Check that T-FLOW-08, T-CHK-06, T-BLT-05 and T-BLT-01 are `done`, then reserve the CCR.
2. **Probe the residuals on the current code.** Write the fixture probes first and run them through `extractProgram`. Record, per probe, whether today's relation finds the flow, finds nothing silently, or refuses; a silent miss is the finding. Use Node to witness the flow for each silent miss: after the call, spreading the value that landed at `Len` loses `length`.
3. **Implement `relateArgument`** with R1–R9. Replace `ELEMENT_CONTAINERS` with `libTypeFacts(referenceName(param))`. Keep today's message text for the R1–R7 flows (goldens and tests match it).
4. **Census.**
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` (fixtures/apps): list every newly refused declaration, with the residual kind and a Node witness or a justification.
   - `node scripts/tsl-census.mjs`: regenerate `.reports/tsl/census/qadi.json` and list the delta.
   - For each newly refused declaration, decide:
     - (b) refusal stays, which is the default and sound;
     - or (c) ASSUMED, only with a Node probe showing that the residual kind cannot deliver a non-record into a declared record, and the note naming why.
5. **If any (c) is chosen**, the reliance must reach `extract.ts`'s realm-6 reliance records. That needs a channel from lowering, through `lower/context.ts` (a reliance sink on `LowerContext`) and `lower/module.ts` (returned with the lowered module), to `extract.ts` (merged with `ownershipFindings(...).reliances`).
   - Amend this task's `touches` under PROTOCOL §6.3 with those three files. By then their earlier writers (T-P2-56, T-CHK-01, T-BLT-03) are done, and no later task touches them (checked by `node .tasks/tracker.mjs`).
   - If no (c) is needed, record "no ASSUMED residual needed" in the handoff and leave those files untouched.
6. **Spec 007 §6** (Deliverables), CCR rows, then `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
7. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `call-flows.test.ts` rule and residual tests; the `fixtures/call-flows` probes.
- **Deleted (waste):** tests that pinned `ELEMENT_CONTAINERS` membership by name (they are now `libTypeFacts` tests in tsir, T-BLT-01's), if any exist in `call-flows.test.ts` (T-CHK-04).
- **Kept unchanged (regression guards):**
  - the T-P3-15 probes in `packages/front/test/ownership-exact.test.ts` and `fixtures/ownership-exact/**` (`Array.from<Len>(s)`, `Array.from(m, (l: Len) => l)`, `new Map<string, Len>(m)`, `Object.values<Len>({ a: xs })`, `s.replace("a", (m: Len) => …)`, `Array.of<Len>(xs)`, `[{ length: 1 }].fill(xs)`, `new Map<string, Len>().set("a", xs)`);
  - `opaque-call-guard.test.ts` (T-FLOW-08).

## Acceptance criteria
- [x] Silent misses recorded — the handoff lists each probe's outcome before (found / silent / refused) and after (rule or residual outcome)
- [x] Total relation — `pnpm vitest run packages/front/test/call-flows.test.ts` → all pass; every rule R1–R9 and residual outcome (a)/(b) has a test; (c) has one if used
- [x] Table gone (reviewer commit: the catalogue constant is renamed `ELEMENT_ARGUMENT_OWNERS` and the test title reworded; touches amended; check-plan shows only a warning against T-FLOW-06, which does not edit `catalogue.ts`) — `rg -n "ELEMENT_CONTAINERS" packages` → no match
- [x] No silent path — `rg -n "return undefined" packages/front/src/lower/call-flows.ts` → none inside the relation functions (the reviewer checks each remaining occurrence)
- [x] Census — the goldens check passes after justified regeneration, and `.reports/tsl/census/qadi.json` is regenerated with the delta listed in the handoff
- [x] Spec — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; spec 007 §6 has the rule table and no open residual sentence
- [x] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0 (not run: the diff touches no scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain or schema.ts; the cheap gate set is in the handoff)
- [ ] `node .tasks/tracker.mjs` exits 0 (reviewer: V8 fixed on main by a70967ae `T-BLT-08.depends_on += T-FLOW-11`; V10 is gone from main; `node scripts/check-plan.mjs` exits 0 on this branch; the branch's `.tasks/TRACKER.md` is stale by design and the merge regenerates it)

## Pitfalls
- **Soundness direction.** A residual defaults to refusal. ASSUMED needs evidence (a Node probe) and makes the declaration's claims depend on realm assumption 6, so it is reported by T-CLAIM-02's ASSUMED producer. Never "related" without a named rule.
- **Assignability panics.** `isAssignable` returns `undefined` on a checker panic. R2 treats such a constituent as a candidate (today's `catch { return true }`), which can only add flows. Never treat a panic as "not assignable".
- **Message stability.** The R1–R7 flow messages appear in goldens and tests; keep them. The R9b message is new and its text is pinned in tests.
- **Census churn.** The qadi census is committed here (D-10 §7). Regenerate it in the worktree only, and never with a stale `qadi-src`: record the qadi commit used.

## Out of scope
- Library argument sites in TSIR (exactness and translator): T-FLOW-04, T-FLOW-06.
- The adapter's query surface: T-CHK-01. A missing query is a touches amendment of this task only if it is a pure read (PROTOCOL §6.3), otherwise stop under §10.
- Reporting ASSUMED reliances in the combined report: T-CLAIM-02, T-CLAIM-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T16:05Z · impl-T-FLOW-11 · claimed → review
- Did: `packages/front/src/lower/call-flows.ts`: `ELEMENT_CONTAINERS`, `flowInto`, `signatureFlow`, `indexFlow`, `elementFlow` deleted; one total function `relateArgument(adapter, types, scratch, arg, argMapped, param, at): Relation` (`related(rule) | flow | residual`), eight named rule functions (`mappedRule` R1, `unionRule` R2, `intersectionRule` R3, `libContainerRule` R4 via `libTypeFacts`, `tupleRule` R5, `signatureRule` R6, `indexRule` R7, `inertRule` R8) asked in order, then R9: (a) `related("R9a")` when `nonRecordWithin(argMapped)` finds nothing, (b) `residual` refused `TSL-E305` at the argument with the pinned message. Nested types are related by the same walk (`relate`, depth 8, over the supplied element / callback result / index value), a walk beyond depth 8 is a residual. Tests: `packages/front/test/call-flows.test.ts` (+104 tests: one per rule related and flow, every residual kind, R9a/R9b through `lowerOpaqueCall`, synthetic argument types, totality list); fixture `fixtures/call-flows/input.ts` (+ ~60 probes); `lower-panic.test.ts` (3 UNREACHED entries for the relation's intersection and tuple reads, 1 for the residual type text; the stale `elementFlow` entry deleted); spec 007 §6 (rule table R1-R9, residual outcomes (a)(b)(c)) rev 1.12 and `spec/README.md` rev 1.206 with CCR-EL-208.
- Acceptance:
  - `pnpm vitest run packages/front/test/call-flows.test.ts` exit 0 (105 tests)
  - `pnpm vitest run packages/front` exit 0 on the final tree (61 files, 4276 tests, includes `lower-panic.test.ts` and `library-callback-facts.test.ts`)
  - `rg -n "ELEMENT_CONTAINERS" packages`: 4 matches, ALL in `packages/tsir/src/builtins/catalogue.ts` (355, 356, 359) and `packages/tsir/test/builtins-catalogue.test.ts` (99); none in `packages/front` (NOT MET, Open 1)
  - `rg -n "return undefined" packages/front/src/lower/call-flows.ts` : 2 lines (448, 467), both in `libraryCallFlowRefusal` ("no refusal"), none in the relation functions
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 goldens byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129 files); `gen-loop-examples.mjs --check` exit 0; `gen-lean-grids.mjs --check` exit 0; `gen-lean-tokens.mjs --check` exit 0
  - `node scripts/tsl-census.mjs` exit 0 on this tree and on a clean worktree of the base commit 6f33e81e (`../tsl-base-T-FLOW-11`); `cmp` of the two `.reports/tsl/census/qadi.json` exit 0, and both equal the committed file (qadi @ c75220e86f3a): the delta is EMPTY, so `qadi.json` is not in the diff
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (verdict pass, 586 theorems PROVEN); the digest file is unchanged by git, so the claims-part diff against main is empty; `pnpm vitest run packages/cli/test/verify.test.ts` exit 0 (19 tests)
  - `node spec/scripts/check-registries.mjs` exit 0; `check-links.mjs` exit 0; `check-ccr.mjs` exit 0
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0
  - `pnpm vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` exit 0 (39 tests)
  - `node scripts/check-plan.mjs` exit 1 and `node .tasks/tracker.mjs` exit 1: both errors are plan lint, not this diff: (1) V8 `T-FLOW-11` vs `T-BLT-08` on `lower-panic.test.ts` (caused by the §6.3 touches amendment below; one `depends_on` edge on a plan commit clears it, verified locally by adding `T-FLOW-11` to T-BLT-08 and reverting), (2) V10 `T-OUT-06` vs in-flight `T-P2-57`, present on main at the base commit (base `node .tasks/tracker.mjs` exit 1)
  - `pnpm vitest run tests/check-plan.test.ts`: 1 failure ("loads both roots into one valid graph"), the same two plan errors
- Silent misses (outcome before -> after, per probe; Node witness: a value that lands where the callee spreads or reads it as `Len` loses `length`: `({ ...[1, 2] }).length` is `undefined`, `[[1, 2]].map((l) => ({ ...l }).length)` is `[undefined]`):
  - `intersectionIterable` (`Iterable<Len> & { extra?: number }` <- `number[][]`): SILENT -> flow at `[]` (R3 then R4)
  - `genericParam` (`T` unresolved <- `number[]`): SILENT -> residual (b), `type parameter`, refused
  - `mappedParam` (`{ [K in keyof T]: Len }`): SILENT -> residual (b), `mapped type`
  - `conditionalParam` (`T extends string ? Len : number`): SILENT -> residual (b), `conditional type`
  - `genericWrappedArg` (mapped type, record arg holding a number): SILENT -> residual (b)
  - `genericRecordArg` (mapped type, arg `Chain`, records only): silent -> `related(R9a)` (vacuous, correctly)
  - new, found by the totality: `String.raw(t, 1, 2)` object parameter, `flatMap`'s `U | ReadonlyArray<U>` result, a string enum into `Iterable<Len>`, a callback passed an `any` parameter that takes a `Len`: all silent before; related (R8, R6 via union, R4 flow, residual).
  - unchanged (found before and after): the nine T-P3-15 probes of `ownership-exact.test.ts` and `call-flows.test.ts` (`fromCallback`, `arrayOf`, `fill`, `mapSet`, `fromString`, `fromMapCallback`, `mapFromMap`, `values`, `replaceCallback`), `unionParam`, `intersectionParam` (the mapper merges it, R1), `tupleParam`, `tupleRest` (the mapper takes the tuple as an array, R1); messages unchanged byte for byte.
- Tree: see the commit (`git rev-parse HEAD^{tree}` after this entry); base 6f33e81e (claim commit d81b7370 below it)
- Baseline-only: no (not a reviewer run); the full `pnpm check` was not run (not gate-triggering)
- Probes: mutations of `call-flows.ts` run against `call-flows.test.ts`, each restored. 38 + 17 + 6 + 5 mutants; all KILLED except: (M5) `unionRule` returns `flow ?? residual` instead of `residual ?? flow` when one union holds both: both refuse, only the message differs, and no reachable probe has an assignable residual candidate beside a flow candidate (the single-candidate messages are pinned); (H7b) `isInert` without `facts.length > 0`: no type with an empty fact set reaches a rule that decides on it (the `object` keyword is mapped by R1); (H14) `reachesRecord` of `lib`/`opaque` returning false: the mapper does not yield either for an element type any probe names (defensive: unknown is conservative). Killed set covers: R1 flow and index fallback, R2 related/flow/assignable filter, R3 flow and residual, R4 skipped/unknown-elements/checker-element fallback, string/Map/index-field/enum supply, R5 rest/variadic/unknown supply, R6 params/result/passed-any, R7 string flag/skipped/residual, R8 never/`any`, R9a both directions, nonRecordWithin fields and variants, residual refusal, depth guard and its boundary, `holdsNoRecord` union/intersection/mapped/properties/index/signatures/depth, `reachesRecord` array/tuple/map/fn/option/union.
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, loop examples, grids, tokens, digest, `qadi.json` all byte-identical); claims-part diff of the digest: empty
- Flakes: none (`tests/test-tree-purity.test.ts` passed alone with the other file; load average 7 to 10 during the runs)
- Evidence: census run on this tree wrote, outside the repo, `../qadi/node_modules/.cache/tsl-census/*` (per-file tsconfigs; T-TRK-16); nothing else under `../qadi`. Verify report `.reports/tsl/verify/report.json` is untracked and not committed.
- Deviations:
  1. `relateArgument` takes the open `DetachedMapper` session as an extra parameter (`scratch`) next to `types`: the mapped types it relates (and the declarations they register) live only inside that session, so a per-call `mapTypeDetached` would roll the declarations back before `nonRecordFlow` reads them. Accepted by me; reviewer to confirm.
  2. `Relation` has no `assumed` arm: Instruction 5 and the Interface make it conditional on census evidence, the census (qadi core, `fixtures/apps`) refuses nothing by R9b, and an arm without a producer would let a caller drop it silently. R9c is documented in spec 007 §6 as having no producer. No `lower/context.ts`, `lower/module.ts` or `extract.ts` change ("no ASSUMED residual needed").
  3. R2 keeps today's loud panic behaviour (`certain`: a panic on a constituent's assignability throws and the declaration is refused `TSL-E241`; pinned by the T-CHK-04 tests "a panic on the assignability of a constituent fails loudly") instead of the Pitfall's "a panic makes a constituent a candidate": a wrongly kept candidate would end the walk without the flow, so a candidate on panic can LOSE a refusal, contrary to the task text.
  4. R9(a) "arrays of records" in the task text: an array is a non-record value (structurally a `Len`), so `nonRecordWithin` does not look through it; only record fields, a union's variants and options are walked. Consequently R9a is narrow (a record holding a scalar field is residual (b)). The census shows this refuses nothing in qadi or `fixtures/apps`.
  5. R8 is wider than the table's `typeFacts` subset: the `*Like` facts of the same kinds count (a `string` has `stringLike`), and an object type (not mapped) whose properties, index signatures and call signatures are all inert or hold no record is vacuous (`String.raw`'s `{ raw: readonly string[] | ArrayLike<string> }`, which the new relation otherwise refused: `externals-params` and `panic` fixtures went red/unreached). A record-free mapped type, or a union/intersection of such, is vacuous too. Spec 007 §6 states this.
  6. Beyond the table, the relation also carries: a string enum supplies its characters (R4); an unmapped value an argument function receives from a callee (`...args: any[]`) is residual only when the function's own parameter is a declared record; R6 and R7 relate a signature's result and an index value with the whole relation (so `flatMap`'s `U | ReadonlyArray<U>` is R2, no regression: `library-callback-facts.test.ts` caught it).
  7. §6.3 touches amendment: `packages/front/test/lower-panic.test.ts` added (its `UNREACHED` entry for the deleted `elementFlow` tuple branch and the sweep's reads of the new relation had to change). Checked: no in-progress task touches it; open T-CHK-13 depends on this task; open T-BLT-08 does not, so V8 needs the edge (Open 2).
  8. `.reports/tsl/census/qadi.json`, `fixtures/golden/tsir/**` and the digest are in `touches` but unchanged: the delta is empty.
  9. Not changed on purpose: the early `continue` of `libraryCallFlowRefusal` when the argument or parameter type is absent or the ARGUMENT does not map. An argument type the mapper refuses is refused by the argument's own lowering before the call is built (probed: `(x: any)` TSL-E100, generic `T` TSL-E122, `m.values()` TSL-E118, a generator TSL-E103), so it never reaches the relation; the parameter side is where C01.7 was.
- Open:
  1. FILE (separate filer): `rg -n "ELEMENT_CONTAINERS" packages` cannot reach zero from this task: the private constant and its comment in `packages/tsir/src/builtins/catalogue.ts` (T-BLT-01's table behind `libTypeFacts`, lines 355-359) and the test title in `packages/tsir/test/builtins-catalogue.test.ts:99` still carry the name. Adding those paths to this task's `touches` is a V8 error against T-FLOW-06 (claimed, touches `catalogue.ts`) and T-BLT-14 (todo), so it needs a rename (for example `ELEMENT_ARGUMENT_OWNERS`) in a task ordered after those, or T-FLOW-06 doing it. T-BLT-EXIT and T-FLOW-EXIT expect the grep to be empty.
  2. FILE/PLAN COMMIT on main: `T-BLT-08` `depends_on` needs `T-FLOW-11` (its `UNREACHED` note says T-BLT-08 removes the `elementFlow` entry; this task deletes the line and the entry, so T-BLT-08's `lower-panic.test.ts` edit is now independent of it). With that edge `node scripts/check-plan.mjs` shows only the V10 error already on main.
  3. T-CHK-13 (depends on this task) will see the call-flows sweep sites: the relation's intersection, tuple and residual-text reads are listed UNREACHED with reasons because no user `declare function` call is built (TSL-E217 precedes it) and no admitted library callee has such a parameter; T-CHK-13 may add a sweep fixture or keep them.
  4. Risk noticed: any call to a library or external whose parameter type is a bare type parameter, mapped or conditional type with a non-record argument is now refused `TSL-E305` (R9b). None in qadi or the fixture apps today.
- Next: reviewer: re-run the generators in D-11 order after rebasing (nothing is expected to move), then `lower-panic.test.ts` (the UNREACHED texts are keyed by exact line text of `call-flows.ts`). After a rebase, if main changed `lower-panic.test.ts`, keep both UNREACHED edits.

### 2026-10-05T16:20Z · rev-T-FLOW-11 · review → in-progress (CHANGES REQUESTED)
- Verdict: changes requested. The relation is well built and everything re-run is green, but independent probes found silent misses (soundness) and mutations found five test gaps. Nothing is merged.
- Reviewer commits: `a70967ae` on main (plan: `T-BLT-08.depends_on += T-FLOW-11`, trackers regenerated, `--check-trackers` exit 0; resolves Open 2 and the V8 error); on the branch (rebased onto a70967ae): the `ELEMENT_CONTAINERS` rename in `catalogue.ts` / `builtins-catalogue.test.ts` plus touches amendment (resolves Open 1; grep is empty; V8 vs T-FLOW-06 is only an "active overlap" warning, T-FLOW-06 does not change `catalogue.ts`; T-BLT-14 is ordered after via T-BLT-08). The T-OUT-06 V10 error no longer exists on main (`check-plan` exit 0 there).
- Re-run on the rebased tree (all exit 0): `gen-tsir-goldens --check` (48), `gen-corpus-lean --check` (129), `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check`; `pnpm typecheck:packages`; `check-front-hygiene`; spec `check-registries`/`check-links`/`check-ccr`; `verify --gate` (586 PROVEN, digest file unchanged, claims-part jq diff vs main empty); `pnpm vitest run packages/front packages/tsir packages/cli/test/verify.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` (85 files, 5974 tests); `node scripts/tsl-census.mjs` on this tree and on a fresh clean main worktree (`../tsl-rev-main-T-FLOW-11`, main 30ba68bf), `cmp` of the two `qadi.json` exit 0 and both equal the committed file (qadi @ c75220e86f3a). Census wrote only `../qadi/node_modules/.cache/tsl-census/*`.
- Findings (checklist for the implementer):
  - [x] F1 (soundness, R6): a value an argument function receives from the callee that the mapper does not take (`any`/`unknown` in `String#replace`'s `...args: any[]`, `JSON.parse`'s reviver `value: any`) is only checked with `nonRecordFlow({ k: "num" }, own)`, which sees a top-level record or option of one. A function parameter that holds a record INSIDE an array, map, tuple or set is silently `related(R6)`. Repros (relateArgument gives `related:R6`, `libraryCallFlowRefusal` ok): `JSON.parse(s, (k: string, v: ReadonlyArray<Len>) => v)`, `... v: ReadonlyMap<string, Len>`, `... v: readonly [Len, Len]`, `declare function f(g: (x: any) => void)` with `f((l: ReadonlyArray<Len>) => undefined)`, and end to end `s.replace("a", (m: string, p1: ReadonlyArray<Len>) => m)` is EXTRACTED (`Len` as the parameter is refused, so the code knows the case). Node witness: `JSON.parse("[[1]]", (k, v) => Array.isArray(v) && typeof v[0] === "number" ? v.map((x) => ({ ...x }).length) : v)` gives `[[null]]`, i.e. a number reached `Len` and `length` was lost. Fix direction: for an unmapped passed value use `reachesRecord(own)` (any declared record reachable in the function's parameter) instead of the top-level `nonRecordFlow` probe; add the probes above to the fixture and the tests.
  - [x] F2 (soundness, R2): a union parameter the mapper does not take is related as soon as ONE candidate is related, and when the argument has no checker type (every nested site: an element of an array/Set/Map/tuple supplied to R4/R5/R7, a function result in R6) or is not assignable to any single constituent (an optional argument, `X | undefined`), the candidates are ALL constituents, so a vacuous constituent (`undefined`, `number`) absorbs the flow of the record-bearing one. Repros, all `related` and accepted: `declare function d(x: Iterable<Len> | undefined)` called with `xss: ReadonlyArray<ReadonlyArray<number>> | undefined` (R2); `declare function d(x: Iterable<Iterable<Len> | undefined>)` with `xss: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>` (R4); `declare function d(x: readonly [Iterable<Len> | undefined])` with `d([xss])` (R5); `declare function d(f: () => Iterable<Len> | undefined)` with `d(() => xss)` (R6); `declare function d(x: Record<string, Iterable<Len> | undefined>)` with `{ readonly a: Xss }` (R7). In each, `number[][]` elements land at `Len`. The same argument against the union with the plain `Iterable<Len>` is refused, so this is an R2 gap, not a callee gap. Fix direction: give nested sites a checker type (the element argument of the argument's own checker type, a signature's return type) so the assignability filter applies, and/or look through an option argument; a candidate the argument cannot be assigned to must not absorb a flow. Not reachable today through a catalogue-admitted library callee that I could find (`new Set<Len>(xss | undefined)` is refused earlier, TSL-E205), but it is reachable through any package callee, and the relation is claimed total.
  - [x] F3 (test gap, kills real mutants): mutants that survive `call-flows.test.ts`: (i) `nonRecordWithin` returning null for an option (an `X | undefined` argument of a non-record payload becomes R9a-vacuous at an unrelatable parameter): add a probe whose argument is `number | undefined` (or `Len[] | undefined`) against a generic/mapped parameter, expecting R9b; (ii) R2 `assignable.length > 0 ? assignable : parts` replaced by `assignable` (none-assignable fallback is untested): add a `@ts-expect-error` union probe; (iii) R5 optional position skipped: add `takesTuple([l, xs])` (record first, array at the optional slot); (iv) R6 `facts.has("unknown")` dropped (only `any` is tested): add a callback passed `unknown`, for example `declare function f(g: (x: unknown) => void)` with `f((l: Len) => undefined)`; (v) R7 numeric index (`info.key === "string"` forced true): add a `{ [n: number]: Len }` parameter with a record argument that has a non-index field holding an array.
  - [x] F4 (minor, either fix or state in spec): `a${string}` (a template-literal or `Uppercase<string>` parameter) is a string subtype that holds no record but is not in `INERT_FACTS`, so `dTemplate("ab")` is refused R9b (`string pattern type`). Sound, over-refusing; add `templateLiteral`/`stringMapping` to R8's inert facts with a test, or note it in the spec.
- Mutations (independent, 35 on `call-flows.ts` against `call-flows.test.ts`): 27 killed; survivors: R2 empty-assignable fallback (F3 ii), R2 `source === undefined -> []` (equivalent: the empty set falls back to all parts), R5 optional skipped (F3 iii), R6 `unknown` (F3 iv), R7 string flag (F3 v), `nonRecordWithin` option (F3 i), `isInert` without `"literal"` (equivalent: literals also carry `stringLike`/`numberLike`). Implementer survivors: M5 (message order of a flow and a residual in one union, both refuse TSL-E305) accepted; H7b (`facts.length > 0`) accepted (a type with no facts is a contained panic, which `certain` rejects); H14 (`reachesRecord` of `lib`/`opaque`) accepted as defensive but killable with a `{ e: Effect<Len> }` object parameter if wanted.
- Verified and fine: R9b is TSL-E305 with the pinned message located at the argument; R9a is narrow (an array field or an `number | undefined` payload is residual, except the option mutant above); R8 is wider than the table and the spec says so; R2 keeps loud-on-panic through `certain` (a contained panic throws, TSL-E241); four new `UNREACHED` entries are keyed by the exact line text and justified, the stale `elementFlow` entry is gone, `lower-panic.test.ts` passes; spec 007 rev 1.12 / README 1.206 match the code (rule table R1-R9, (a)(b)(c)); `return undefined` remains only at 448 and 467 (`libraryCallFlowRefusal`, not a relation function). Probes that behaved correctly: bare type parameter (arguments unmappable are refused upstream: TSL-E100/E101/E116/E122/E214), mapped/conditional (R9b), intersections, string enum into `Iterable<Len>` (flow), `any` argument (refused upstream), `({ ...[1, 2] })` style flows (`Object.values<Len>({ ...r })` TSL-E305), `String.raw` object parameter (R8), `flatMap` `U | ReadonlyArray<U>` (R1/R2), overloads (`dFnOverload` picks the resolved signature), library `Array.from`/`new Set`/`Map`/`Object.entries`/`concat`/`push` flows (TSL-E305).
- Gaps to file (not filed): (1) a second `any`-handling hole of the same family if F1 is fixed only for functions: the rest parameter `...rest: ReadonlyArray<Len>` of an argument function receives each remaining callee argument, and `suppliedElements` does not model it; (2) `Promise.all<Len>(xss)` is refused R9b (`PromiseLike<Len>`, an object type the mapper refuses): sound but a possible over-refusal for T-CHK-13/T-BLT; (3) `isInert` enumerates a `FactSet` outside `certain` (lazy `tuple`/`array` settle): harmless today because `object` is never inert, but the scan's LAZY pattern only matches `.has("tuple"|"array")`.
- Next: implementer fixes F1-F3 (F4 optional), re-runs `call-flows.test.ts`, `lower-panic.test.ts`, the five `gen-*.mjs --check`, census `cmp` against a clean main worktree, and returns to review. The branch is rebased on a70967ae; main has since moved by plan commits only.

### 2026-10-05T17:00Z · impl-T-FLOW-11 · in-progress -> review (review round 1 fixed)
- Did: `packages/front/src/lower/call-flows.ts`, `packages/front/test/call-flows.test.ts` (+16 tests, 157 total), `packages/front/test/fixtures/call-flows/input.ts` (+~110 lines of probes), `packages/front/test/lower-panic.test.ts`, spec 007 §6 (rev 1.12, within CCR-EL-208; no new number).
  - F1 (R6): an unmapped value the callee passes (`any`, `unknown`) is now checked with `reachesRecord(own)` (any declared record reachable in the function's parameter: array, Map, Set, tuple, option, callback; a library value counts) instead of the top-level `nonRecordFlow({k:"num"})` probe. Probes: reviver with `ReadonlyArray<Len>`, `ReadonlyMap<string, Len>`, `ReadonlySet<Len>`, `readonly [Len, Len]`, `Len | undefined`, `Len`; `s.replace("a", (m, p1: ReadonlyArray<Len>) => m)`; `unknown` and `any` passed to a callback taking `ReadonlyArray<Len>` / `Len`; each refused TSL-E305 located at the function, with controls (`ReadonlyArray<number>`, `number`) related. End to end (`extract`, `.tmp/impl-e2e`): `JSON.parse(s, (k, v: ReadonlyArray<Len>) => v)` and the `ReadonlyMap` one, `s.replace("a", (m, p1: ReadonlyArray<Len>) => m)` now refused TSL-E305 (before: TSL-E101 for the two JSON.parse probes, EXTRACTED for the replace probe); the numeric controls still extract.
  - F2 (R2): `unionRule` now (1) splits the ARGUMENT into its own constituents when its checker type is a union (`X | undefined` is `X` and `undefined`; each must be related), (2) relates each to the parameter constituents it is assignable to (related when one is, as before), (3) leaves every parameter constituent a candidate when the site has no checker type or the value is assignable to none, and then ALL must be related (a constituent the value cannot be assigned to never absorbs a flow). Nested sites carry checker types: an array's/Set's/iterable's element argument (`elementSource`), a tuple's slots (`tupleParts`, `tupleElements`), a Map's key and value arguments (`Site.parts`, `mapEntryParts`), a string's or string enum's own type, the callback's return type (`returnTypeOf`), an object's member type (`memberSource`). Five sites (R2 `Iterable<Len> | undefined` given `Xss | undefined`, R4, R5, R6, R7) are flows at `[]`, `[].[]`, `[].[]`, `(result).[]`, `a.[]`; each has a control. Eight further probes (`Len | Iterable<number>` at an element, a slot, a callback result, Map entries, an object field, a string, a string enum, an array at a pair) pin that the checker types keep a related constituent from being over-refused. Side effect: `Promise.all<Len>(xss)` is now a flow at `[]` and `Promise.all<Len>(ls)` related (R4), no longer R9b: the gap is closed, pinned.
  - F3: probes + tests for `number | undefined` at an unrelatable parameter (R9b), the none-assignable fallback (`Iterable<Len> | number` given a boolean; and `Iterable<Len & Tagged> | T` given arrays, where a flow and a residual meet and the residual is reported), R5 optional slot (`readonly [any, Len?, any?]`), R6 `unknown`, R7 numeric index (`NumberedBag`, `NumberedArrays`), H14 (`Handle<Len>` library value inside an object parameter), a sourceless site (a `Shelf` supplied against `{ readonly a: Xss }`), an argument union with a flow and a residual.
  - F4: `templateLiteral` and `stringMapping` added to `INERT_FACTS`: `` `a${string}` `` and `Uppercase<string>` parameters are R8 (spec 007 §6 table updated).
  - Gap (1), rest parameter: modelled. The argument function's last parameter, when array-typed, is also related at its ELEMENT type for the callee's arguments at and beyond its index (the callee's parameter count bounds the walk). T-CHK-21 did NOT make it unreachable: an array-typed rest lambda `(m: string, ...rest: ReadonlyArray<Len>) => m` was EXTRACTED before (silent) and is refused TSL-E305 now (e2e above; `replaceRest`, `restBeyond`, `restBeyondLate` and the controls pin it). Note the plan commit 5c26a178 on main adds T-CHK-24 (refuse rest function types): when it lands the case is refused earlier; the relation's rest model stays defensive.
  - Gap (3), `isInert`: the enumeration now runs inside `certain(() => [...adapter.typeFacts(type)])`; the lower-panic scan has a new `ENUMERATION_OUTSIDE` pattern (`...certain(() => ...typeFacts(`) that makes a spread of a `certain` result a bare read, with a self-test; four new UNREACHED entries keyed by exact line text (union split, tuple slots, Map entry type arguments) for reads no sweep input reaches (the stale R2 line is gone).
  - spec 007 §6: rows R2, R6, R8 rewritten, history line extended (rev 1.12, no new CCR, `spec/README.md` unchanged).
- Acceptance (all unpiped, exit codes): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (429 tasks valid, 5 warnings, both TRACKERs stale by design on a branch); `node spec/scripts/check-registries.mjs` 0, `check-links.mjs` 0, `check-ccr.mjs` 0; `pnpm vitest run packages/front packages/tsir packages/cli/test/verify.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` 85 files, 6028 tests, 0 failed on the final tree (the first run failed once on a stale UNREACHED key after a refactor; fixed, `lower-panic.test.ts` alone re-run 86 passed); `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` 0 each; `pnpm ts-lean verify --gate ...` 0 (586 PROVEN), digest unchanged by git, claims-part jq diff vs main empty; `node scripts/tsl-census.mjs` on this tree 0 and on a fresh clean main worktree (5c26a178) 0, `cmp` of the two `qadi.json` 0, equal to the committed file (`git diff -- .reports` empty). The full `pnpm check` was not run (no gate-triggering path; disk 4 GiB).
- Mutations (against `call-flows.test.ts`, each restored; 36 mutants of the new code): KILLED: F1 `reachesRecord` -> top-level probe, `unknown` dropped, `any` dropped, rest element target dropped, rest walk bound, rest `i >= last`, argument split off, related-absorbs without assignable, no none-assignable fallback, sourceless filter dead, R5 optional skipped, R7 string flag forced, `nonRecordWithin` option -> null, `reachesRecord` lib -> false, template and string-mapping facts off, element/tuple/string/enum/Map-entry/member/result/array-R5/array-R7/tuple-R7/checker-element sources dropped, `Site.parts` ignored, `mapEntryParts` name check, tuple parts, both union verdict orders (the message-order mutant M5 of the first round is now killed by two probes). The five round-1 survivors (R2 fallback, R5 optional, R6 `unknown`, R7 numeric, `nonRecordWithin` option) and H14 (`lib`) all die. SURVIVORS: (a) `reachesRecord` of `opaque` -> false: the type mapper never produces `opaque` at this site (only `module.ts`/`throws.ts` build it), defensive; (b) enumeration of the fact set outside `certain` in `isInert` (call-flows tests cannot observe it: an object type is never inert, so the later mapper read raises the same panic) — killed instead by the lower-panic scan (`bare` site flagged, verified by mutating the source and running the static test) and its self-test; (c) the absent-constituent filter was removed as equivalent (its mutant survived: an absent part relates to `undefined` anyway).
- Deviations: (1) R2's sourceless policy is "ALL must be related" rather than "the review's candidate filter": a sourceless nested site with a union parameter relates more strictly than the first round (an over-refusal possible for an element, field or variadic slice whose checker type the relation cannot name; none in qadi, the fixture apps or the catalogue's library calls; spec 007 §6 states it). (2) No new CCR, revision stays 1.12.
- Gaps: none new to file. T-CHK-24 (on main, plan) refuses rest function types; the relation's rest model needs no change then.
- Evidence: census on this tree and the clean main worktree wrote only `../qadi/node_modules/.cache/tsl-census/*` (known T-TRK-16); nothing else under `../qadi`. Scratch worktree `../tsl-base-T-FLOW-11` created and removed by me.
- Next: reviewer: re-verify F1-F4, the rest model (`restBeyond*`), and the `lower-panic.test.ts` UNREACHED/scan edits.
