---
id: T-CHK-04
title: "Lowering and call-flows through the adapter; call-flows tested through its own interface"
phase: CHK
lane: front
status: in-progress
owner: claude-impl-chk04
claimed_at: 2026-10-04T13:56Z
size: L
priority: normal
depends_on: [T-CHK-03, T-BUG-05]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "scripts/check-front-hygiene.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.1, C09.2, C09.4, C09.5]
fulfils: []
relates: []
---

# T-CHK-04 — Lowering and call-flows through the adapter; call-flows tested through its own interface

## Goal
`packages/front/src/lower/expr.ts` (about 21–24 checker calls) and `packages/front/src/lower/call-flows.ts` (about 8–12) call only adapter queries.

What goes:
- **Hand-decoded flags:**
  - the rest-parameter bit read `((signature.flags ?? 0) & 1)` (`expr.ts:559-567`) → `signatureShape(sig).rest`;
  - `(flags & 7) !== 2` (`expr.ts:1517`) → `bindingKind`;
  - `TypeFlags.Number` in `call-flows.ts#indexInfos` → `IndexInfo.key`.
- **API-shape views:** the casts at `call-flows.ts:44` (`TypeView`), `:130` and `:263`, and the handle views in `expr.ts`.
- **Panic containment:** the copies in `call-flows.ts` (`:117`, `:132`, and the `try`s around `getParameterType`/`getReturnTypeOfSignature`/`getResolvedSignature`) are removed; the adapter contains panics.

`call-flows.ts` gains its **own interface test**: `packages/front/test/call-flows.test.ts` calls `libraryCallFlowRefusal` on small real projects. Both files leave the ratchet, and the goldens, corpus and census stay byte-identical.

## Why
- **C09.1:** after T-CHK-03 the lowering is the largest remaining direct checker user.
- **C09.2:** `callbackShape` reads the private `Signature.flags` field and decodes bit 0 by hand (`expr.ts:566`: "SignatureFlags.HasRestParameter is bit 0"). The pinned API exposes `Signature.hasRestParameter` and the `SignatureFlags` enum. `call-flows.ts` casts the checker (`:130`, `:263`) and types (`:44`) to structural views.
- **C09.5:** two of the three panic-containment copies are in `call-flows.ts`.
- **C09.4:** no test imports `call-flows.ts`. It runs only through full extraction of `fixtures/ownership-exact` (546 lines), because it needs a live `LowerContext` and checker. It is the file T-P3-15's review rounds kept extending, and the file T-FLOW-08/T-FLOW-11 rewrite next, so they need a test at its interface to rewrite against.

## Findings addressed
- **C09.1, C09.2 and C09.5:** the lowering's and `call-flows.ts`'s part.
- **C09.4:** closed. `call-flows.ts` is tested through its own interface.

## Decision
- **D-09 "Consequences" CHK-03** (final id T-CHK-04, D-10 §12):
  - `callbackShape` uses `callSignatures` + `signatureShape`;
  - the `& 1` read goes away;
  - the `call-flows.ts` casts at 44/130/263 go away.
- **D-10 §7:**
  - on `lower/call-flows.ts`: SRC-02 → CHK-02 → **CHK-04** → FLOW-08 → FLOW-11 ("CHK before FLOW on this file");
  - on `lower/expr.ts`: BUG-05 → **CHK-04** → FLOW-08 → BLT-03 → BLT-05 → BLT-06 → BLT-08;
  - on the hygiene script: CHK-03 → **CHK-04** → CHK-05.
- **This task does not change what `call-flows.ts` decides.** The relation (the hand-built assignability, C01.7) is T-FLOW-11's; this task only changes how it asks the checker.

## Read first
- `packages/front/src/tsapi.ts` (T-CHK-01) and the inventory in T-CHK-01's handoff: the query for each `expr.ts`/`call-flows.ts` call site.
- `packages/front/src/lower/expr.ts`: every `ctx.checker` (`rg -n "ctx\.checker" packages/front/src/lower/expr.ts`), `callbackShape` (`:548-568`), the handle views (`:1110`, `1147-1174`, `1204-1209`, `1243`, `1289-1290`, `1364`), `:1517`.
- `packages/front/src/lower/call-flows.ts`, all of it, as T-CHK-02 left it (`withScratch` gone, `mapTypeDetached`).
- `.plan/phases/P3-ownership/tasks/T-P3-15-*.md`: the review cases the relation must keep refusing and accepting.
- `packages/front/test/ownership-exact.test.ts` and `packages/front/test/fixtures/ownership-exact/`: today's only coverage of `call-flows.ts`.
- `packages/front/test/lower-expr.test.ts`: the lowering test harness (context construction as T-CHK-02 left it).

## Deliverables
- **`lower/expr.ts`:** every checker call is an adapter query, and there is no flag enum, no numeric mask and no `as unknown as { … }` naming a handle member.
  - `callbackShape` → `{ parameters: shape.parameters.length, rest: shape.rest }` from `ctx.adapter.signatureShape(single call signature)`;
  - `:1517` → `bindingKind(list) !== "const"`.
- **`lower/call-flows.ts`:** the `TypeView`/`view` cast is deleted (`unionParts`, `referenceName`); the `getSignaturesOfType`/`getIndexInfosOfType` casts are deleted (`callSignatures`, `indexInfos`); every checker `try` is gone (the adapter contains panics).
  - `isTypeAssignableTo` → `isAssignable`. `undefined` (a panic) keeps today's meaning: a candidate, as the old `catch { return true }`.
  - `getResolvedSignature` → `resolvedSignature`;
  - `getContextualType` → `contextualType`;
  - `getParameterType` → `parameterType`;
  - `getReturnTypeOfSignature` → `signatureShape(...).returnType`;
  - `isTupleType` + `getTypeArguments` → `typeFacts(t).has("tuple")` + `typeArguments`;
  - `getTypeAtLocation([at])[0]` → `typeAt(at)`;
  - the argument list's `(node as unknown as { readonly arguments?: … })` stays: it is an AST view, allowed.
- **`packages/front/test/call-flows.test.ts` and `packages/front/test/fixtures/call-flows/{tsconfig.json,input.ts}`:** interface tests (Instruction 3).
- **`packages/front/test/lower-expr.test.ts`:** one new case, "a callback with a rest parameter is detected from the signature shape", through the lowering of an index-callback facade call. The existing cases are unchanged.
- **`scripts/check-front-hygiene.mjs`:** the `lower/expr.ts` and `lower/call-flows.ts` ratchet entries are removed.

## Interface
No new production interface. `libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined` keeps its signature, and is now tested directly.

## Instructions
1. **Claim**, and record the goldens, corpus and census baselines (T-SRC-02 Instruction 1).
2. **Migrate `call-flows.ts` first** (smaller, and it becomes testable), then `expr.ts`. After each file:
   - `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/lower-expr.test.ts`;
   - goldens `--check`.
3. **`call-flows.test.ts`.** Build a `LowerContext` exactly as `lower-expr.test.ts` does (`withProject` → `createTypeMapContext` → `makeLowerContext({ adapter, … })`), find each call node in `fixtures/call-flows/input.ts` by its source text, and assert `libraryCallFlowRefusal(ctx, node, callee)`. The fixture has one function per case, taken from T-P3-15 and its two reviews.
   - **Refused (`TSL-E305`, message path asserted):**
     - `Array.from(xss, (l: Len) => ({ ...l }))` with `xss: number[][]`;
     - `Array.of<Len>(xs)`;
     - `[{ length: 1 }].fill(xs)`;
     - `new Map<string, Len>().set("a", xs)`;
     - `Array.from<Len>(s)` with `s: string`;
     - `Array.from(m, (l: Len) => l)` with `m: Map<…>`;
     - `new Map<string, Len>(m)`;
     - `Object.values<Len>({ a: xs })`;
     - `s.replace("a", (m: Len) => …)`.
   - **Accepted (`undefined`):** each of the same callees with record-typed arguments (negative controls), and a call with no arguments.
   - **Panic containment:** a call whose parameter type makes `typeArguments` meet a non-reference handle returns a result, not a throw.
4. **`expr.ts`:** migrate the checker calls, `callbackShape` and `:1517`, and add the `lower-expr.test.ts` rest-parameter case.
5. **Hygiene:** remove both ratchet entries. `node scripts/check-front-hygiene.mjs` → ok.
6. **Byte-identity:** goldens `--check`, corpus `--check`, census `cmp`. Then `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/call-flows.test.ts` (with its fixture), and the `lower-expr.test.ts` rest-parameter case.
- **Deleted:** none. `ownership-exact.test.ts` stays as the end-to-end guard. Its `call-flows`-specific cases (the T-P3-15 library-argument rows) are now also pinned at the interface. Do **not** delete them here: T-FLOW-04 owns `ownership-exact.test.ts`'s shape.
- **Kept unchanged (regression guards):** `ownership-exact.test.ts`, `lower-expr.test.ts` (existing cases), `hardening.test.ts`, `construct-coverage.test.ts`, `callee-identity.test.ts`, `identity-wiring.test.ts`, and the goldens.

## Acceptance criteria
- [ ] Off the checker:
  - `rg -nE "\.checker\b|checker\s*\.|rawChecker|(TypeFlags|SymbolFlags|ObjectFlags|SignatureFlags|SignatureKind|NodeFlags)\.|flags[^;]*& *[0-9]|1 << [0-9]" packages/front/src/lower/expr.ts packages/front/src/lower/call-flows.ts` → no match;
  - `rg -n "try \{" packages/front/src/lower/call-flows.ts` → no match.
- [ ] Ratchet shrank: `rg -n "lower/(expr|call-flows)\.ts" scripts/check-front-hygiene.mjs` → no match; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- [ ] `call-flows.ts` is tested through its interface: `pnpm vitest run packages/front/test/call-flows.test.ts` → all pass (every refused, accepted and containment case of Instruction 3); `rg -n "call-flows" packages/front/test/call-flows.test.ts` shows a direct import of `../src/lower/call-flows.ts`.
- [ ] `pnpm vitest run packages/front/test/lower-expr.test.ts packages/front/test/ownership-exact.test.ts packages/front/test/hardening.test.ts` → all pass.
- [ ] Byte-identical: goldens `--check`, corpus `--check`, census `cmp`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **A panic in `isTypeAssignableTo` counted the constituent as a candidate** (`catch { return true }`). With `isAssignable` returning `undefined` on a panic, keep that reading exactly (`!== false`). Changing it widens or narrows refusals, which is not this task.
- **`getSignaturesOfType(param, 0)`:** kind `0` is `SignatureKind.Call`; the adapter's `callSignatures` is the same query.
- **Batching:** `expr.ts`'s hot paths use `getTypeAtLocation([node])[0]`. Use `typeAt`, which batches internally, and do not loop single calls where a batch exists (`typesAt`).
- **Do not change the relation** (which constituents, which element containers): that is T-FLOW-08/T-FLOW-11. Byte-identical outputs prove it.

## Out of scope
- `lowerOpaqueCall` (T-FLOW-08) and the relation's rewrite on `isAssignable` (T-FLOW-11).
- `effect.ts` and `mono.ts` (T-CHK-05).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
