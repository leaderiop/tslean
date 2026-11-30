---
id: T-FLOW-29
title: "The opaque-site relation relates a type parameter NESTED in a parameter type through its constraint (`xs: ReadonlyArray<T>` with `T extends Len`)"
phase: FLOW
lane: front
status: in-progress
owner: wf10-impl-T-FLOW-29
claimed_at: 2026-11-30T05:03:33Z
size: M
priority: critical-path
depends_on: [T-FLOW-22, T-CHK-25, T-CHK-39, T-CHK-40, T-P5-05]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.23]
fulfils: []
relates: [T-FLOW-22, T-FLOW-11]
---

# T-FLOW-29 — relate a NESTED type parameter through its constraint

> **Filed 2026-10-11 under PROTOCOL §6.5** (`[impl-flow22]`) from the T-FLOW-22 implementation. T-FLOW-22 relates a parameter whose declared type IS a type parameter of the callee's own signature; this task covers the parameter that merely MENTIONS one.

## Goal
At an opaque site whose callee parameter type contains a constrained type parameter below its top (`declare function f<T extends Len>(xs: ReadonlyArray<T>): void`, `Box<T>`, `T[]`, `[T, T]`, `(x: T) => void`, `T | undefined`), the relation relates the argument's elements to the CONSTRAINT as declared, so `f(xss)` with `xss: ReadonlyArray<ReadonlyArray<number>>` (an array structurally is a `Len`; the callee spreads it as one) is refused, as `f1(x: T)` is after T-FLOW-22.

## Why
T-FLOW-22 reads the declared parameter and looks through it only when it is exactly an own type parameter (`parameterThrough` in `call-flows.ts`). For `takesNestedBound<T extends Len>(xs: ReadonlyArray<T>)` called with `Xss` the instantiated parameter is `ReadonlyArray<ReadonlyArray<number>>`, related to itself (R1, accepted); the pinned row is `nestedBound` in `packages/front/test/fixtures/call-flows/input.ts` (`call-flows.test.ts`: "a parameter that merely mentions the type parameter is not one ... a gap, T-FLOW-29"). Flip that row to a refusal.

The rule cannot be "walk the declared type, replace every own type parameter by its constraint": an UNCONSTRAINED own `T` below the top (`Array.from<T>(iterable: Iterable<T> | ArrayLike<T>)`, `Promise.all`'s tuple form) would read as `unknown` and make every explicit instantiation (`Array.from<Len>(xs)`, all T-FLOW-11 rows) vacuous. A constrained one needs its constraint; an unconstrained one needs its INSTANTIATION (the inferred or explicit type argument), which the closed adapter does not expose.

Also corrects a premise of T-FLOW-22 and spec 007 §6: catalogue callees DO have constrained type-parameter parameters (`Object.assign<T extends {}, U>`, `Object.freeze<T ...>`, `Promise.all<T extends readonly unknown[] | []>`, `Object.create`). T-FLOW-22 pins that their constraints hold no declared record, so none is newly refused (`call-flows.test.ts`, "a library callee with a constrained type parameter"); the nested case must keep that.

## Findings addressed
- C01.23: closed (nested occurrences of a constrained own type parameter are related through the constraint).

## Decision
- D-02 (one relation) and D-09 (every checker read through the adapter, `certain`-wrapped).

## Read first
- T-FLOW-22 handoff and `parameterThrough` / `Through` in `packages/front/src/lower/call-flows.ts`; the adapter queries `declaredSignature`, `baseConstraint`, `declaresConstraint`, `signatureShape(...).typeParameters` in `tsapi.ts`.
- `relate` (the rule order) and `libContainerRule` / `tupleRule` / `signatureRule` / `indexRule`, where a nested type parameter is first met.

## Deliverables
- An adapter way to know, for each own type parameter of the declared signature, its instantiation at the call (a query such as `typeArgumentsOf(signature): readonly { parameter: TypeRef, argument: TypeRef }[]`, or a structural matching of the declared parameter against the instantiated one through `typeArguments`/`unionParts`/`properties`), typed misses, never a throw, `certain`-wrapped, pinned in `tsapi.test.ts` against a real project.
- `call-flows.ts`: the relation walks the DECLARED parameter type with a substitution (a constrained own type parameter becomes its base constraint, an unconstrained one its instantiation); a parameter that mentions no constrained own type parameter is related exactly as before (byte-identical T-FLOW-11 and T-FLOW-22 rows).
- Lower-panic sweep fixtures for every new read; Node-vs-Lean witnesses: array of arrays, `Set`, tuple, option, function-typed parameter, with an accepted control per shape.

## Acceptance criteria
- [x] `nestedBound` is refused TSL-E305 located at the argument, with a Node witness (`{ ...[1, 2] }.length` is `undefined`)
- [x] Every T-FLOW-11 and T-FLOW-22 row is unchanged, and the constrained catalogue callees stay accepted
- [x] Mutations (substitution dropped, an unconstrained parameter read as `unknown`, instantiation read for a constrained one): each killed by a named test
- [x] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the 3 known evaluate-decision failures

## Out of scope
- Constrained parameters of the program's own generic functions (mono, T-CHK-14).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T06:55Z · wf10-impl-T-FLOW-29 · in-progress → review
- Did:
  - `tsapi.ts`: two adapter queries (typed misses, contained reads, asked through `certain`). `typeArgumentsOf(signature, call?)`: for each own type parameter of the declared signature, the explicit type argument the call writes, else the type the resolved signature has where the declared one has the type parameter (parameter and return types matched through reference type arguments of the same target, the union members the two sides do not share, call/construct signatures and properties of anonymous object types; a match below a union leftover is LOOSE and an exact match replaces it); `argument: undefined` when no place answers. `mentionsTypeParameter(type, parameters)`: structural search (union/intersection members, reference type arguments only, anonymous object signatures/properties/index values); mapped, conditional, indexed-access, `keyof`, template, string-mapping, substitution types and depth > 8 are taken to mention one. No native API exposes a signature's mapper, so the instantiation is the structural match the task's Deliverables name as the second option.
  - `call-flows.ts`: `Through` gains `substituted`. `parameterThrough` (top-level T-FLOW-22 path byte-identical in behaviour) hands a parameter that is no own type parameter to `substitutedThrough`: when the declared parameter mentions a constrained (or circularly constrained) own type parameter, the relation walks the DECLARED parameter with a `Substitution` (constrained: base constraint; unanswered: the type parameter itself, residual R9b; unconstrained: its instantiation from `typeArgumentsOf`, left as declared on a miss). `relate` applies the substitution at each type it meets (the substituted type is related with no substitution below, as at the top); `mappedRule` does not map a declared type that mentions a substituted parameter; a new `fieldRule` (R1 in the declared reading: `Box<T>` field by field against the record argument's fields, active only on a type that mentions a substituted parameter); R2's assignability filter reads a bare substituted member as what it stands for (`standsFor`). As at the top, the declared reading only ADDS flows (and the residual of an unanswered constraint); otherwise the instantiated reading decides, so `takesNestedLoose<Len>(xss)` (constraint `{}`) stays refused as T-FLOW-11 refused it. A flow found through a constraint names it (`Relation.flow.through`, same message text as T-FLOW-22).
  - Fixtures/tests: `call-flows/input.ts` T-FLOW-29 block (array, `T[]`, Set, tuple, option, function result, `Box<T>`, `T | U` with a free `U`, `T | Holder`, a visitor callback, loose/explicit constraint, circular, free-only), each refused row with an accepted control and a Node witness; the T-FLOW-22 `nestedBound` row moved there (flipped to a refusal). `generic-constraint/input.ts` + `tsapi.test.ts` pins for both queries (incl. explicit, hidden, merged-union miss, loose vs exact order, mapped, injected panic → typed miss / `certain` throw). `generic-constraint/package` gains 9 exports (one call each, C09.17b), pinned end to end and swept by `lower-panic.test.ts` (`QUERIES` knows the two queries).
- Acceptance:
  - `nestedBound` refused TSL-E305 at `xss`, message "... (number[][]) into its parameter type Len (the constraint of its type parameter `T`) at `[]`: the value there is an array", Node witness `({ ...[1, 2] }).length === undefined`: `pnpm vitest run packages/front/test/call-flows.test.ts packages/front/test/tsapi.test.ts` → exit 0, 321 passed
  - T-FLOW-11 and T-FLOW-22 rows unchanged (no existing expectation edited except the `nestedBound` row the task flips), the 9 constrained catalogue callee rows (`Object.assign`, `Object.freeze`, `Promise.all`, `Promise.race`, `Object.create`) still accepted: same run; `pnpm vitest run packages/front` → exit 0, 92 files, 6771 passed
  - Named mutations (script outside the repo, each applied alone, `call-flows.test.ts` + `tsapi.test.ts`): substitution dropped (M1) KILLED, 10 fail (`nestedBound` ...); unconstrained read as `unknown` (M2: an instantiation substitute relates vacuously, R8) KILLED by `eitherArray` (+ the "`U` member of `T | U` does not absorb the flow" test); instantiation read for a constrained one (M3) KILLED, 11 fail (`nestedBound` ...)
  - `node scripts/check-plan.mjs` → exit 0 (531 tasks valid; the two tracker warnings are the branch's by design); full `pnpm check` on HEAD `491d98bb` → exit 0 ("run-check: all steps passed"), vitest 3 failed | 11777 passed, the 3 failures exactly the KNOWN-FAILURE `evaluate-decision.differential` tests
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → exit 0 each (51 goldens and 138 corpus files byte-identical); `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 188 passed (both source scans: every new read is `certain` and reached); exhaustive sweep of the extended fixture `PANIC_STATIC=0 PANIC_SAMPLES=100000 PANIC_FIXTURES=generic-constraint pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 40 passed, 1337 s wall, load average 16 to 43
- Tree: `cb978b5b481368dbd5e73bd13cdfde983455688a` (HEAD `491d98bb` before this entry); base `6ccb5138`
- Baseline-only: yes
- Probes (21 mutations): KILLED M1, M2, M3, M6 fieldRule dropped (2), M7 `standsFor` dropped (survived first; `lenOrHolderArray` added: a residual member beside `T` masked the flow; now 1), M8 nested unanswered residual not decisive (2), M9 constraint name dropped (9), M10 unanswered substitute vacuous (2), M11 trigger ignores `mentionsTypeParameter` (10), M12 explicit type arguments ignored (1), M13 union matching dropped (1), M15 mentions through references dropped (11), M16 mapped not taken to mention (1), M17 anonymous members not searched (4), M18 a loose match never replaced (1), M19 return type not matched (1), M20 last match wins (1), M21 a union leftover match is exact (1); M18 first survived as "last wins" with first-wins code, which exposed a real imprecision (`T | undefined` against `Len | undefined` answered `Len` where `T` is `Len | undefined`), fixed by the loose/exact rule. SURVIVORS (equivalent, kept as guards): M4 `mappedRule` gate removed (the mapper refuses every type that mentions an unbound type parameter, TSL-E111, so it never maps a declared type today; the gate keeps the declared reading independent of that); M14 reference target check removed (an instantiation never pairs references of different targets). M5 (the gate skipping a callback parameter of a substituted type) survived and was REMOVED from the code: without it the walk reads such a value as an unmapped residual, which the declared reading ignores.
- Regenerated artifacts: unchanged (all `--check` byte-identical; digest not touched)
- Flakes: none (no timing failures in the full run; load average 34 to 44 during it)
- Evidence: commits `e4e2de29`, `8a73a7ba`, `491d98bb`
- Deviations:
  1. `fieldRule` is new relation behaviour (R1's field-wise comparison applied where the mapper cannot read the declared type, only in the declared reading); spec 007 §6 does not describe the substituted reading and is not in `touches` (no CCR). Reviewer: accept as a code-only extension of R1, or file a spec follow-up.
  2. The nested unanswered (circular) constraint follows T-FLOW-22's rule (the type parameter itself, residual R9b, decisive). R9a is judged on the whole argument, so any array argument is refused there, even an array of records (`ReadonlyArray<Link>`). Conservative; only reachable through a constraint the checker itself reports as an error.
- Open: none filed. Noted: `mentionsTypeParameter` is conservative for mapped/conditional types, so the declared reading also runs (harmlessly: only flows count) for parameters like `Partial<X>` that do not mention a bound type parameter.
- Next: reviewer per §9; no regenerated artifact to re-run beyond the `--check` forms.


### 2026-11-30T07:08Z · wf10-rev-T-FLOW-29 · review → in-progress (changes requested)
- Reviewed branch HEAD `2730226e` (base `6ccb5138`), in the task worktree. Tracker diff vs main: empty. Files changed: all inside `touches`.
- Re-run:
  - `pnpm vitest run packages/front/test/call-flows.test.ts packages/front/test/tsapi.test.ts` → exit 0, 321 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- Reviewer mutations (call-flows.test.ts + tsapi.test.ts, each alone): fieldRule disabled KILLED (2); flow's `through` name dropped KILLED (10); unanswered constraint not bound KILLED (2); explicit type arguments ignored in `typeArgumentsOf` KILLED (1); nested unanswered residual not decisive KILLED (2). SURVIVED: R3 the substituted type related WITH the substitution below (`relate(walk, …)` for `relate({ ...walk, substitution: undefined }, …)`); R4 no `instantiation` substitute ever added in `substitutedThrough` (`if (false && argument !== undefined …)`): 321 passed; R6 `mentionsTypeParameter` ignores index-signature values (`return false`): 321 passed.
- Probes (throwaway rows in `call-flows/input.ts`, through `libraryCallFlowRefusal`; not committed): `ReadonlyArray<ReadonlyArray<T>>`, `Iterable<T>`, `{ readonly inner: T }`, `{ get(): T }`, `ReadonlyArray<T & {…}>`, explicit `<ReadonlyArray<number>>`, an alias `Pair2<T>`, `T | null | undefined`, `ReadonlyArray<string>`, `(n) => ReadonlyArray<T>`, `ReadonlyArray<T | undefined>` are all refused through the constraint, as expected. Misses below.
- Deviations: 1 (`fieldRule`, code-only extension of R1) acceptable; 2 (nested circular constraint refuses every array argument) acceptable as conservative; 3 (equivalent M5 gate removed) acceptable.
- Findings (fix, then back to review):
  - [ ] F1 (soundness miss, in scope): `declare function pMap<T extends Len>(m: ReadonlyMap<string, T>): void` called with `ReadonlyMap<string, ReadonlyArray<number>>` is ACCEPTED (same for `Map<string, T>`), while the non-generic `bMap(m: ReadonlyMap<string, Len>)` with the same argument is refused TSL-E305 at `(value)`. The declared reading gates `mappedRule` off for a type that mentions a substituted parameter, and no other rule relates a TSIR `map` argument (libContainerRule takes single-element iterables only), so the walk finds no flow and the instantiated reading accepts. Node witness: a callee `for (const v of m.values()) ({ ...v }).length` reads `undefined`. Relate the map's values (and keys) in the declared reading; add a refused row with an accepted control (`ReadonlyMap<string, Len>`).
  - [ ] F2 (soundness miss, in scope): `declare function pIdx<T extends Len>(x: { readonly [k: string]: T }): void` called with `{ readonly [k: string]: ReadonlyArray<number> }` is ACCEPTED, while the non-generic `{ readonly [k: string]: Len }` is refused at `(value)`. The argument maps to a TSIR `map`, which `indexRule` returns NOT_APPLICABLE for and `mappedRule` is gated off. Fix with F1; add a refused row and a control; a `mentionsTypeParameter` pin for an index-signature value (kills R6).
  - [ ] F3: the fixture declarations `takesNestedRecord`, `nestedRecord`, `nestedRecordLens` (`Readonly<Record<string, T>>`) were added to `call-flows/input.ts` but no test reads them; `nestedRecord` is ACCEPTED. The non-generic `Readonly<Record<string, Len>>` / `Record<string, Len>` with array values is ALSO accepted on main (pre-existing, not this task's), so either pin both rows with their current outcome and file a follow-up task under §6.5 for the `Record<string, Len>` gap (naming it in the row's comment), or remove the dead declarations.
  - [ ] F4 (mutation survivors): R4 shows the `instantiation` substitutes (the only use of `typeArgumentsOf` in the relation) change no outcome in the task's tests: add a row whose verdict depends on an unconstrained type parameter's instantiation, or justify in the handoff why it is unreachable/equivalent (and whether the substitute then belongs in the code). R6 is covered by F2. R3 is equivalent unless a base constraint mentions an own type parameter (a recursive constraint): justify or pin.
  - Note (not a finding of this task): `Promise<T>` with `T extends Len` is accepted, as is the non-generic `Promise<Len>` on main (pre-existing).
- Baseline-only: n/a (no full run: changes requested before §9 step 5).


### 2026-11-30T09:10Z · wf10-impl-T-FLOW-29 · in-progress → review
- Did (the four findings of the 07:08Z review; all inside `touches`, no amendment):
  - [x] F1 + F2: `call-flows.ts` gains `keyedRule`, R1's Map comparison in the declared reading (active only on a type that mentions a substituted parameter, like `fieldRule`, so every T-FLOW-11/22 row is unchanged): a TSIR `map` argument against a `Map`/`ReadonlyMap` reference (key and value type arguments) or an index-signature object type (the string signature's value; keys are strings or numbers, inert), the argument's keys at `(key)` and values at `(value)`, each with the argument's own checker key/value type (`keyedSides`). Rows (`call-flows/input.ts` + the T-FLOW-29 table): `nestedMap` (`ReadonlyMap<string, T>`), `nestedMutableMap` (`Map<string, T>`), `nestedIndex` (`{ readonly [k: string]: T }`) refused at `(value)` "(the constraint of its type parameter `T`)", `nestedMapStringKeys` (`ReadonlyMap<T, string>` given string keys) refused at `(key)`; accepted controls `nestedMapLens`, `nestedMutableMapLens`, `nestedMapKeyLens`, `nestedIndexLens`; the non-generic `lenMapArrays` / `lenIndexArrays` pinned refused at `(value)` with no constraint named (parity). Node witnesses: spreading a value `[1, 2]` (or a key `"ab"`) as a `Len` reads `length` `undefined`. tsapi pin: `viaNestedIndex` (`generic-constraint/input.ts`), `mentionsTypeParameter` sees an index-signature value. Package callees `nestedMapArrays` / `nestedIndexArrays` (refused) and `nestedMapLens` / `nestedIndexLens` (extracted) in `generic-constraint/package`, pinned end to end, so the sweep reaches the three new reads (`referenceName`, `typeArguments`, `indexInfos` in `keyedSides`; the source scan failed until they were added).
  - [x] F3 (option a): both rows pinned with their current outcome in a "pinned gap or its control, filed" test: `nestedRecord`, `nestedRecordLens` and the non-generic `lenRecordArrays` accepted. Cause found: the mapper does not map a `Readonly<Record<string, ReadonlyArray<number>>>` argument and `libraryCallFlowRefusal` skips an unmapped argument (`relationOf` throws "argument 1 does not map"); the same skip accepts a Map with record keys. Filed on main as T-FLOW-33 (C01.27), plan commit `c82bdbbe`, named in the fixture and test comments.
  - [x] F4: R4 now killed by `eitherOnlyArrays` / `eitherOnlyExplicit` (`takesEitherOnly<T extends Len, U>(x: T | U, u: U)` with `U` = `readonly number[]`, inferred and explicit): with the instantiation the array is assignable to the `U` member and related there (accepted, as the instantiated reading); left as declared, `U` takes no argument and only the `T` member is a candidate (refused). So the substitute is reachable and stays. `eitherOnlyLen` (refused through `T`) is the control that the constraint still bites. R6 killed by `viaNestedIndex` and `nestedIndex`. R3 (substitution kept below the substituted type) still survives and is equivalent: pinned with the recursive-constraint row `nestedChain` (`T extends Sized<T>`, `Sized<T> = { length: number; next?: T }`), accepted with and without R3, because the mapper never reads `Sized<T>` (an unbound type parameter) and no other rule takes it apart, whichever substitution is applied below; the top-level form `chainTopArray` (T-FLOW-22 path, not changed here) is accepted the same way. That is a pre-existing soundness gap, filed as T-FLOW-34 (C01.28) in the same plan commit; the rows are pinned accepted with the task named.
  - The reviewer's note (`Promise<T>` / `Promise<Len>` accepted) is not addressed here (pre-existing, not a finding of this task).
- Acceptance (re-run on HEAD `cbef1cdb`):
  - `pnpm vitest run packages/front/test/call-flows.test.ts packages/front/test/tsapi.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 3 files, 531 passed
  - `pnpm vitest run packages/front` → exit 0, 92 files, 6797 passed
  - Mutations (a script outside the repo, each applied alone, `call-flows.test.ts` + `tsapi.test.ts`, 340 tests): R4 KILLED (2: `eitherOnlyArrays`, `eitherOnlyExplicit`); R6 KILLED (2: `viaNestedIndex`, `nestedIndex`); R3 SURVIVED (equivalent, justified above); `keyedRule` off KILLED (4); key side dropped KILLED (1: `nestedMapStringKeys`); Map reference not read KILLED (3); index signature not read KILLED (1: `nestedIndex`); only `ReadonlyMap` read KILLED (1: `nestedMutableMap`)
  - `node scripts/check-plan.mjs` → exit 0 on the branch (531 tasks valid; the two tracker warnings are the branch's by design); on main after the filing commit, `--check-trackers` → exit 0 (546 tasks valid)
  - Full `pnpm check`: not re-run by the implementer on this HEAD (§7 does not require it: no `scripts/**`, config or schema file changed); the last full run was on `491d98bb` (exit 0, the 3 known failures only); the reviewer's §9 step 5 run is the gate.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → exit 0 each (run on `118c9a4a`; the later commit changes only tests and fixtures); exhaustive sweep `PANIC_STATIC=0 PANIC_SAMPLES=100000 PANIC_FIXTURES=generic-constraint pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 40 passed (65 skipped), 1387 s wall, load average 27 to 41 (on `cbef1cdb`)
- Baseline-only: n/a (no full run by the implementer)
- Regenerated artifacts: unchanged (`--check` byte-identical)
- Flakes: none; load average 28 to 41 during the runs
- Evidence: commits `118c9a4a`, `cbef1cdb`; filing `c82bdbbe` on main
- Deviations: none new (1 to 3 of the first entry stand as accepted).
- Open: T-FLOW-33 (C01.27, an unmapped argument is skipped), T-FLOW-34 (C01.28, a recursive constraint is not taken apart), both filed todo, ordered after this task (V8).
- Next: reviewer per §9.

### 2026-11-30T08:22Z · wf10-rev-T-FLOW-29 · review → in-progress (changes requested, round 2)
- Reviewed branch HEAD `b445f02b` (base `6ccb5138`), round-2 diff `0b128719..b445f02b`, in the task worktree. Tracker diff vs main: empty. Files changed: all inside `touches`. F1, F2, F3 (option a, T-FLOW-33 filed in `c82bdbbe`) and the R4/R6 parts of F4 are resolved; the R3 justification (equivalent, recursive constraint filed as T-FLOW-34) is accepted.
- Re-run:
  - `pnpm vitest run packages/front/test/call-flows.test.ts packages/front/test/tsapi.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 3 files, 531 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- Reviewer mutations of `keyedRule` / `keyedSides` (each alone, `call-flows.test.ts` + `tsapi.test.ts`, 340 tests): KILLED K1 `keyedRule` off (5), K2 key side dropped (1), K8 value path labelled `(key)` (3), K9 only `ReadonlyMap` read (1). SURVIVED: K3 residual preferred over flow (`verdicts.find(residual) ?? flow`); K4 the argument's own key/value checker types dropped (`const source = undefined`); K5 the union guard in `keyedSides` dropped; K6 the `mentionsSubstituted` gate dropped; K7 index signature chosen as the last info instead of the string one first; K10 `keyedRule` moved after `inertRule`.
- Probes (throwaway rows through `libraryCallFlowRefusal`, not committed): `ReadonlyMap<string, ReadonlyArray<T>>`, `ReadonlySet<ReadonlyMap<string, T>>`, `ReadonlyMap<string, T> | undefined`, `ReadonlyMap<string, Box<T>>`, `{ [k: string]: ReadonlyMap<string, T> }`, `ReadonlyMap<string, T | U>`, `ReadonlyMap<string, T>` given string values: refused through the constraint at the right path, as expected. `ReadonlyMap<T, T>` given `ReadonlyMap<Len, ReadonlyArray<number>>`, `{ readonly [k: number]: T }`, and `any`/`unknown` keys are accepted, but each argument does not map (`relationOf` throws "argument 1 does not map") and the non-generic forms are accepted on main too: the T-FLOW-33 class, not this task's.
- Findings (fix, then back to review):
  - [ ] F5 (K4, reachable, untested): the argument's own key/value checker types that `keyedRule` passes as `source` feed R2's assignability filter (`standsFor`, the M7 mechanism) at a Map key or value, and no row depends on them. Witnesses (refused in both, but with a different location and reason): `declare function rvQ<T extends Len>(m: ReadonlyMap<string, T | { readonly inner: Len; readonly tag?: any }>): void` with `m: ReadonlyMap<string, ReadonlyArray<number>>` is refused at `(value)` "(the constraint of its type parameter `T`)"; under K4 it becomes the instantiated residual "parameter type `ReadonlyMap<string, readonly number[] | {...}>` ... the mapper refuses". The same for the index-signature form `{ readonly [k: string]: T | { readonly inner: Len; readonly tag?: any } }` (`rvT`), and `ReadonlyMap<T | { readonly inner: Len; readonly tag?: any }, T>` given `ReadonlyMap<string, ReadonlyArray<number>>` (`rvS`) moves from `(key)` to `(value)`. Add such rows (Map value, index-signature value, Map key) with their exact message, each with an accepted control and a Node witness, so K4 is killed.
  - [ ] F6 (survivors to justify or kill): state in the handoff, for K3, K5, K6, K7 and K10, why each is equivalent today (e.g. K3: a mapped Map's key is never a residual because a key the mapper cannot read leaves the whole argument unmapped; K6: `mappedRule` reads every unsubstituted Map first, as for `fieldRule`'s M4; K10: `inertRule` never answers a type that mentions a substituted parameter), or add a row that kills it. For K3 consider reusing `combine(verdicts, "R1", ...)`-style flow-first selection so the order is the one every other rule uses.
- Deviations: 1 to 3 stand as accepted; F3 option (a) and the R3 justification accepted.
- Baseline-only: n/a (no full run: changes requested before §9 step 5).
