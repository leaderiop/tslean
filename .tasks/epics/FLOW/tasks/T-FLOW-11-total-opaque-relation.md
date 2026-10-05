---
id: T-FLOW-11
title: "The opaque-site relation is total: every residual parameter is related, refused, or a located ASSUMED reliance"
phase: FLOW
lane: front
status: claimed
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
- [ ] Silent misses recorded — the handoff lists each probe's outcome before (found / silent / refused) and after (rule or residual outcome)
- [ ] Total relation — `pnpm vitest run packages/front/test/call-flows.test.ts` → all pass; every rule R1–R9 and residual outcome (a)/(b) has a test; (c) has one if used
- [ ] Table gone — `rg -n "ELEMENT_CONTAINERS" packages` → no match
- [ ] No silent path — `rg -n "return undefined" packages/front/src/lower/call-flows.ts` → none inside the relation functions (the reviewer checks each remaining occurrence)
- [ ] Census — the goldens check passes after justified regeneration, and `.reports/tsl/census/qadi.json` is regenerated with the delta listed in the handoff
- [ ] Spec — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; spec 007 §6 has the rule table and no open residual sentence
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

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
