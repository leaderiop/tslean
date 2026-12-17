---
id: T-P6-67
title: "A value of a wider record type that flows to a record class type is refused, not silently narrowed to the class's record"
phase: P6
lane: front
status: done
owner: wf98-impl-T-P6-67
claimed_at: 2026-12-16T20:21:17Z
size: M
priority: critical-path
depends_on: [T-P6-62]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/record-class-wider-value*.test.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-67 — A value of a wider record type that flows to a record class type is refused, not silently narrowed to the class's record

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P6-62](T-P6-62-record-class-literal-extra-members.md)
> **Filed by:** T-P6-62 (wf95-impl-T-P6-62), from its probe of the positions a record class value reaches.

## Goal

A value whose type is a record with keys beyond the fields of an admitted record class (T-P6-05, T-P6-09), and that flows to a position of that class type (a return, an argument, an annotated binding, a field, an element), is refused, located, instead of being converted to the class's record (which drops the extra own properties the JavaScript object keeps).

## Why

T-P6-62 refuses an object LITERAL at a record class type that gives a member of the class (a get accessor, a method) its own property. The same narrowing happens without a literal at the class type: TypeScript does not excess-check a non-fresh value. In T-P6-62's probe (a temporary fixture with `class Rect { readonly w; readonly h; get area(); scaled(k) }` and `class Pt { readonly x = 0; readonly y = 0 }`), both of these are `extracted`:

```ts
export function viaLocal(): Rect { const o = { w: 1, h: 2, area: 7, scaled: (k: number) => k }; return o }
export function widePtLocal(): Pt { const o = { x: 1, y: 2, z: 3 }; return o }
```

`o` lowers to the anonymous record (`RecordAreaHScaledW-…`, `RecordXYZ-…`) and the return converts it to the class's record, dropping `area`/`scaled` and `z`. Node returns the object with those own properties; the DRT compares an instance of a record class by its own data properties (T-P6-49), so it would report a divergence: a silent wrong translation (critical-path). An interface or alias record target is unaffected as far as the DRT is concerned (it compares a plain record by its declared fields); confirm that rather than assume it.

## Read first

- `packages/front/src/lower/expr.ts` `recordClassMemberProperty` (T-P6-62) and `plainObject`; `packages/front/src/types.ts` `recordClassOf`
- the T-P6-49 and T-P6-62 handoff logs; `packages/cli/test/drt-class-member-kinds.test.ts`

## Deliverables

- the refusal (an existing code if one fits, as T-P6-62 used `TSL-E214`; else a new one with its row in `spec/components/008-tsl-diagnostics.md` and a CCR, amending touches per PROTOCOL §6 step 3) at each flow of a wider record value to a record class type
- tests in `packages/front/test/record-class-wider-value*.test.ts`: `viaLocal` and `widePtLocal` refused, located; a value of exactly the class's record (a fresh instance, a parameter of the class type) still admitted at every position
- a DRT row (a temporary fixture or an amendment of `packages/cli/test/drt-class-member-kinds.test.ts`, by §6.3) showing the divergence before and none after

## Acceptance criteria

- [x] `viaLocal` and `widePtLocal` are refused with the chosen code, located (front test)
- [x] a value of the class type and a fresh instance flow to every class-typed position unchanged (front test)
- [x] the DRT reports no divergence on the admitted functions of the new fixture
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf98-train-1, exit 0, baseline-only

## Pitfalls

- `packages/front/src/lower/expr.ts` is a §8.1 shared hub: local edits only, cap 2.
- The flow positions are many (return, argument, binding, field, element, spread); prefer one check at the conversion the lowering already makes over one per syntax site.

## Out of scope

- A literal at a record class type (T-P6-62).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T21:52Z · wf98-impl-T-P6-67 · in-progress → review
- Did: `packages/front/src/lower/expr.ts` (hub, shared 2/2 with T-P6-58; local additions only): `widerRecordClassValue` + `widerRecordFlow` + `WIDER_VALUE_KINDS`. One check at the value's CONTEXTUAL type, so every syntax site (return, argument, annotated binding, assignment, field, element, assertion, async result, generic call result, lambda body) is judged by one function: each union part of the value's checker type is related only to the contextual parts it is assignable to (`isAssignable`), both mapped in a detached mapper session (no declaration registered: TSIR goldens unchanged), then walked through option, array (and tuple to array), tuple, `Set`, `Map` values, a function's result and a plain record's fields down to a record class target; a key of the value's record (or a union-variant tag the variant record leaves out) outside the class's record fields is refused `TSL-E214` (no new code, no spec change), located at the value, naming the key, the path below the value and the class's fields. Called from three places: a guard before `lowerExpr`'s dispatch for identifier, property/element access, call, `await`, `as`, `<T>`, `!`; after `recordClassMemberProperty` in `lowerObjectLiteral` when the literal has spreads (`{ ...a, ...b }`: no single operand is the wider value), and in `lowerArrayLiteral` when it has spreads (`[...os]`: a spread operand has no contextual element type). Not judged: literals, conditionals, parenthesized and `satisfies` (their parts are, at their own position), binary expressions (TypeScript gives the operands the contextual type: `a ?? b` is refused at `a`), `new` (only a subclass is wider, and its construction is TSL-E205 already).
- Tests: new `packages/front/test/record-class-wider-value.test.ts` (5 tests, temp fixture with a second module): `viaLocal`, `widePtLocal` refused and located; 32 refused functions each located at the value with its exact span (every position, container and value form above, an imported class, a union of record classes, a union variant's tag, two spreads); the path wording; 16 admitted functions (a parameter of the class type, a fresh instance, a literal-typed local with exactly the class's fields, at every position; `TagB` into `TagA | TagB`; generic `id(p)`) with their TSIR unchanged; an interface target, a recursive interface pair, a union below a field and into a union stay extracted.
- Conflict with T-P6-06 (done), resolved by the strict reading: `viaBase` (`baseX(p)` with `p: Point3`, `baseX(p: Point)`) is a wider record value at a record class argument and is now refused TSL-E214. Touches amended on main first (01bc8aa44): `packages/front/test/class-heritage.test.ts` (viaBase refused, located at `return baseX(p) + p.z`, message), `packages/translate/test/class-heritage.test.ts` (viaBase no longer emitted), `packages/cli/test/drt-class-heritage.test.ts` (viaBase out of the RUN list), `packages/front/test/lower-panic.test.ts` (SWEEP `class-heritage` += `typeText`, which the refusal's message reaches). Why not exempt a read-only callee at lowering: probes on main (temp fixture) show the narrowed value can leave a callee whose result is a number through the throw channel (`function throwIt(p: Pt): number { throw p }` is extracted), and a lowering-time judgement sees neither the callee's throws nor its calls (module `let` state TSL-E231 and a parameter mutation TSL-E313 are refused already). Filed T-P6-70 (39e394eb7, normal) to admit such arguments post-lowering by the callee's effects and to bring `viaBase` back.
- Acceptance:
  - `npx vitest run packages/front/test/record-class-wider-value.test.ts` → exit 0, 5 passed
  - `npx vitest run packages/front/test/class-heritage.test.ts packages/translate/test/class-heritage.test.ts packages/front/test/record-class-wider-value.test.ts packages/front/test/record-class-literal-extra-members.test.ts` → exit 0, 4 files, 35 passed
  - `npx vitest run packages/cli/test/drt-class-heritage.test.ts packages/cli/test/drt-class-member-kinds.test.ts` → exit 0, 2 files, 4 passed (0 divergences)
  - DRT row (temporary fixture `.tmp/t-p6-67-drt/input.ts` in the worktree, not committed: classes `Rect { w; h; get area; scaled(k) }`, `Pt { x = 0; y = 0 }`, `interface IPt { x; y }`; functions `viaLocal`, `widePtLocal` (as in this task's Why), `wideField(n): { p: Pt }` (`const o = { x: n, y: 2, z: 3 }; return { p: o }`), `exactLocal(n): Pt` (`{ x: n, y: 2 }` via a local), `wideIface(n): IPt` (`{ x: n, y: 2, z: 3 }` via a local), `freshRect(w, h)`, `freshPt()`, `passRect(w)` (a `Rect` through an annotated local), `rectsOf(w)` (`[r, new Rect(1, w)]`); extracted, oracle built by the real toolchain (`buildProgramOracle`), `runDrt` profile `test`, seed `0x7e0f0667`, 100 cases, as `drt-class-member-kinds.test.ts`): BEFORE (main d7225969e code) 9 functions run, divergences 202: `viaLocal` 1 (`unencodable/ok`: Node's own `scaled` function), `widePtLocal` 1 and `wideField` 100 (`shape`: `$.z` / `$.p.z: undeclared field on the Node value`), `wideIface` 100 (`$.z`); AFTER (branch 78ce98cde) `viaLocal`, `widePtLocal`, `wideField` refused TSL-E214, the admitted class-typed functions `exactLocal` 100 ok, `freshPt` 1 ok, `freshRect` 100 ok, `passRect` 100 ok, `rectsOf` 100 ok: 0 divergences, 0 harness. `wideIface` (an interface target) still diverges 100/100: see Deviations 1.
  - `pnpm check` exits 0: deferred to §9 step 5 (or the merge train §9.1)
- Pre-review gate (§7), final tree:
  - `npx vitest run packages/front` → exit 0, 164 files, 8788 passed (the run before the test edits had 2 failures, both the T-P6-06 conflict above: `class-heritage.test.ts` viaBase and `lower-panic.test.ts` SWEEP `class-heritage: typeText`; `lower-panic.test.ts` alone after the fix: 343 passed)
  - `npx vitest run packages/translate` → exit 0, 192 files, 3260 passed
  - `npx vitest run packages/cli` → exit 0, 36 files, 890 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0 (qadi.json fresh, 91/986 extracted)
  - `--step 71-tsir-determinism`, `--step 72-tsir-goldens`, `--step 73-assumptions`, `--step 74-corpus-lean` (152 files byte-identical), `--step 88-census-generality-fresh` → each exit 0, ok (no extraction outcome of the qadi or generality corpus changes: TSL-C3 unaffected)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok; a comment word `covers` was a corpus-name hit, reworded); `node scripts/check-plan.mjs` → exit 0 (742 tasks valid); `node scripts/check-plan.mjs --touches-diff T-P6-67` → exit 0 (7 paths, all inside touches on main); no tracker change on the branch.
- Hub: `hub packages/front/src/lower/expr.ts: clean` with T-P6-58 (`git merge-tree --write-tree --name-only tsl/T-P6-58-math-member-over-literal-union-key HEAD`: expr.ts auto-merges; the one conflicted path, `spec/README.md`, is not changed by this branch).
- Tree: 63c46f9c219df9b421facd5b0383e81b6900b8f5; base main 39e394eb7.
- Baseline-only: not run (the full gate is the reviewer's / train's).
- Probes (implementer mutations, each applied alone, run against `record-class-wider-value.test.ts`): each `WIDER_VALUE_KINDS` entry removed (Identifier → 3 tests fail, PropertyAccess, ElementAccess, Call, Await, As, TypeAssertion, NonNull → 1 each) killed; New and Binary removed were survivors, judged equivalent (reasons above) and REMOVED from the set; guard in `lowerExpr` removed → killed (3); object-literal spread check removed → killed (`objectSpreads`); array-literal spread check removed → killed (`arraySpread`); `isAssignable` filter removed → killed (3: `okUnion`, …); depth guard removed → killed (`okChain`: stack overflow); variant tag keys dropped → killed (`variant`); key test inverted → killed (3); record field walk removed → killed (`recordField`); option case → `undefined` and option not peeled → killed (`optionalElements`); array, tuple-to-array, tuple, `Set`, `Map`, function-result cases each → `undefined` → killed; non-record source (`record?.k !== "record"` → `record === undefined`) → killed (`okNestedUnion`); non-record target (`into?.k` → `into === undefined`) → killed (`okIntoUnion`); `contextual === undefined` guard removed → killed (4). Survivors justified: `source.decl === target.decl` short-circuit removed → equivalent on every input (a class's own record holds exactly its fields; a same-decl plain record walks into identical types), kept to bound the walk; `value === undefined` guard removed → unreachable (the checker types every expression node; `typeAt` in the same file throws on it), kept for typing.
- Regenerated artifacts: unchanged (TSIR goldens, corpus Lean, generality census all fresh; none listed in touches).
- Flakes: none.
- Evidence: this entry (DRT before/after counts above); commits 40095a335, 35cb721bf, 78ce98cde.
- Deviations:
  1. The task's claim "an interface or alias record target is unaffected as far as the DRT is concerned" is false: `wideIface` diverges 100/100 (`$.z: undeclared field on the Node value`; `packages/drt/src/compare.ts` `undeclaredFields`: the model's records are exact, EL-COMP-015 §4). Out of this task's scope (its title and Goal are record class targets); filed T-P6-69 (ad0d2231c, critical-path, depends on T-P6-67). The third acceptance line is ticked on the admitted class-typed functions of the fixture; `wideIface` is T-P6-69's evidence.
  2. T-P6-06's `viaBase` admission is withdrawn (refused TSL-E214, strict at arguments as this task's Goal lists them); follow-up T-P6-70 (39e394eb7). Touches amended on main (01bc8aa44): 4 test files in 3 packages: estimate miss (a second and third package).
- Open: T-P6-69 (interface/alias target), T-P6-70 (unobservable argument narrowing, viaBase).
- Next: reviewer: the temporary DRT fixture and runner are described above (the runner imports `extractTypeValid`, `buildProgramOracle`, `corpusFunctions`, `runDrt` exactly as `packages/cli/test/drt-class-member-kinds.test.ts`); re-create the fixture under the worktree's `.tmp/` to re-run it.

### 2026-12-16T23:10Z · wf98-rev-T-P6-67 · review → in-progress (changes requested)
- Rebased onto main 19de8e7b7 (T-P6-66 merged; clean). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-67` → exit 0 (7 paths inside touches on main).
- Acceptance re-run: `npx vitest run packages/front/test/record-class-wider-value.test.ts packages/front/test/class-heritage.test.ts packages/translate/test/class-heritage.test.ts packages/front/test/record-class-literal-extra-members.test.ts` → exit 0, 4 files, 35 passed.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (742 tasks valid).
- Deviations judged: 1 (an interface target diverges; T-P6-69 filed) accepted. 2 (T-P6-06's `viaBase` withdrawn as TSL-E214, T-P6-70 filed, touches amended on main) accepted: refusing is the sound reading of this task's Goal (arguments), the follow-up is filed. 3 accepted.
- Reviewer probes (temporary fixture, not committed), branch code: refused as expected: `bounded<T extends Pt>` instantiation, `return { o }` shorthand, `o satisfies Pt`, `(o)`, `ns.map(() => o)`, a default parameter, `[a]: [Pt] = [o]`, `Array.from(os)`, `[...set]`, `os.filter`, `os.find`, `for (const o of os) take(o)`, `Object.values`, a `Record<string, W>` at `Record<string, Pt>`, `ps.push(...os)`, `ps.unshift(...os)`, `ps.splice(0, 0, ...os)`, `ps.concat(o)`, `ps.concat([o])`, `m.set("a", o)`, `s.add(o)`, `os.reduce<readonly Pt[]>`, `Object.fromEntries`, `os.flat()`, an alias `type Ws = readonly W[]` source, a `[number, W]` at `[number, Pt]`.
- Reviewer mutations (each alone, against record-class-wider-value + front class-heritage): `depth > 8` → `depth > 1` killed (2); only the first union part of the value judged killed (1); array-literal spread check limited to `items.length > 1` killed (1); tuple case `target.elems[index]` → `target.elems[0]` SURVIVED (no test has a wider value at a non-zero tuple slot; a `[number, W]` at `[number, Pt]` is then extracted); source `unaliased(from, decls)` → `from` survived (a `type Ws = readonly W[]` source is still refused under the mutant: no input found where it matters).
- Findings (changes requested):
  - [ ] **Silent narrowing left: `Array.prototype.concat` with an array argument.** `export function concatMut(os: W[]): Pt[] { const ps: Pt[] = []; return ps.concat(os) }` (and the `readonly` form, and `ps.concat(os, ps)`) is `extracted`; the translator emits `ext_es_Array_prototype_concat_… ps (List.map (fun x => ({ x := x.x, y := x.y } : Record_Pt)) os)`, dropping `z`, which Node's `concat` keeps: the same divergence as `wholeArray`. Cause: the argument's contextual type is `ConcatArray<Pt>` (or `Pt | ConcatArray<Pt>`), which `scratch.map` does not map, so the part is skipped (`continue`). This task's Deliverable is the refusal "at each flow of a wider record value to a record class type". Fix it (for example, judge an unmappable contextual part by its number-index element type as an array, or check `extCall` arguments against the TSIR parameter type the conversion uses), and add `concat` cases (array argument, readonly receiver, several arguments) to `record-class-wider-value.test.ts` as refused, located. Then check that no other contextual part is skipped silently in the same way, or record why the skip cannot narrow.
  - [ ] **Test gap (mutation survivor):** add a refused case with the wider value at a non-zero tuple slot (`(t: readonly [number, W]): readonly [number, Pt] => t`), so `target.elems[index]` → `target.elems[0]` is killed.
  - [ ] Survivor `unaliased(from, decls)` → `from`: add a test it kills (an alias source the mapper keeps as an alias ref), or record in the handoff why it is equivalent on every reachable input.
- `pnpm check`: not run (bounce before §9 step 5).
- baseline-only: n/a.

### 2026-12-16T23:40Z · wf98-impl-T-P6-67 · in-progress → review
- Did (the three findings of wf98-rev-T-P6-67):
  1. **`Array#concat` (and every unmappable contextual part).** `packages/front/src/lower/expr.ts` (hub, local addition only): `elementwiseTarget` + `ITERABLE_REFERENCES`. When the detached mapper has no TSIR type for a contextual part the value is assignable to, the part is read as the array a conversion to it builds: a type with a number index (`ConcatArray<Pt>` of `Array#concat`, `ArrayLike<Pt>` of `Array.from`) as `readonly Pt[]` of its index's value; an iterable library reference (`Iterable<T>`, `IterableIterator<T>`, …) as `readonly T[]` of its first type argument. `widerRecordFlow`'s array case also walks a `Set` source's elements and a `Map` source's `[key, value]` entries (only reachable through such an iterable target: TypeScript assigns no `Set`/`Map` to an array type). Now refused TSL-E214, located at the argument: `ps.concat(os)` (mutable and readonly receiver), `ps.concat(qs, os)`, `ps.concat(t)` with `t: readonly [W]`, `Array.from<Pt>(os)` (was extracted: the external's result type `List Record_Pt` drops `z` too), `Array.from<[string, Pt]>(m)` with `m: ReadonlyMap<string, W>` (was extracted), `Array.from<Pt>(s)` with `s: ReadonlySet<W>` (was refused TSL-E304, now TSL-E214 first).
     Other skips of `widerRecordClassValue`, checked by probes (temporary fixtures `.tmp/probe67{,b,c,d}/` in the worktree, not committed; branch code): (a) a contextual part the value is not assignable to (`isAssignable` false): no flow goes through it; (b) an unmappable SOURCE part: the value's own lowering maps its type and refuses an unmappable one (`os.values()` into `Array.from<Pt>` is TSL-E118), so nothing is converted; (c) an unmappable target that is neither indexable nor iterable: probes found none reachable with an extracted call: `Promise.all` (TSL-E123), `new Set<Pt>(os)` / `new Map<string, Pt>(es)` (TSL-E214 now, TSL-E205 before), `Object.assign` / `Object.entries` / `Object.fromEntries` / `push(...os)` / `includes` / `indexOf` / `map` callbacks / `Map#set` (TSL-E214 already), a function value at a contravariant parameter (`apply(idPt, w)` with `g: (w: W) => Pt`: TSL-E217, the higher-order callee TSL-E309). Admitted, unchanged: `ps.concat(qs, p, [new Pt()])`, `Array.from<Pt>(ps)`, `Array.from<[string, Pt]>(m)` with `m: ReadonlyMap<string, Pt>`, and `ps.concat(os)` at an interface element (`readonly IPt[]`, T-P6-69's).
  2. **Tuple slot test gap:** `tupleSlot` (`(t: readonly [number, W]): readonly [number, Pt] => t`) refused, located, its message names `[1]`. (It was already refused on the previous tree; only the test was missing.)
  3. **Survivor `unaliased(from, decls)` → `from`: equivalent on every reachable input, recorded, not tested.** The front end never builds a TSIR `alias` declaration: `git grep -n 'k: "alias"' -- packages/*/src` finds only the schema (`packages/tsir/src/schema.ts:263`), the translator's reader (`type-decls.ts`) and three `?? { k: "alias" }` fallbacks; no TSIR golden or generality fixture holds `"k": "alias"` (`grep -rl '"k": *"alias"' fixtures/golden/tsir fixtures/generality` → none). The mapper inlines every alias (`type Ws = readonly W[]` maps to `array`), so `unaliased(t, decls)` is `t` for every type `scratch.map` returns, for the source and the target alike. Kept (not removed): it costs nothing and keeps the walk right if a later mapper emits `alias` declarations.
- Tests: `packages/front/test/record-class-wider-value.test.ts` (still 5 tests): REFUSED += `tupleSlot`, `concatArray`, `concatReadonly`, `concatSeveral`, `concatTuple`, `fromArrayLike`, `fromSet`, `fromMap` (each located at the argument with its exact span); path wording += `tupleSlot` `[1]`, `concatArray` / `concatReadonly` (value type and `[]`), `fromSet` `[]`, `fromMap` `[][1]`; admitted += `okConcat`, `okFrom`, `okFromMap`; interface target += `okConcatInterface` extracted.
- Implementer mutations (each alone, `npx vitest run packages/front/test/record-class-wider-value.test.ts`): `?? elementwiseTarget(…)` removed → killed (`concatArray`); number index ignored → killed (`concatArray`); `info.key === "number"` inverted → killed (`concatArray`); iterable branch → `undefined` → killed (`fromSet`, `fromMap`); `Set` source case removed → killed (`fromSet`); `Map` source case removed → killed (`fromMap`); mapped element → `undefined` → killed (`concatArray`); reviewer's `target.elems[index]` → `target.elems[0]` → killed (`tupleSlot`). Survivor: `readonly: true` → `false` in the synthesized array, equivalent (`widerRecordFlow` never reads `readonly`).
- Acceptance:
  - `npx vitest run packages/front/test/record-class-wider-value.test.ts` → exit 0, 5 passed
  - `pnpm check` exits 0: deferred to §9 step 5 (or the merge train §9.1)
- Pre-review gate (§7), final tree (load 1-min 25–99 during the runs, other waves):
  - `npx vitest run packages/front` → exit 0, 165 files, 8807 passed
  - `npx vitest run packages/translate` → exit 0, 192 files, 3260 passed
  - `npx vitest run packages/cli` → exit 0, 36 files, 890 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` → each exit 0, `all steps passed` (no extraction outcome of the qadi or generality corpus changes: TSL-C3 unaffected)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (742 tasks valid; stale-tracker warning only, branch); `node scripts/check-plan.mjs --touches-diff T-P6-67` → exit 0 (7 paths inside touches on main); no tracker change on the branch.
- Hub: `hub packages/front/src/lower/expr.ts: clean` with T-P6-58 (`git merge-tree --write-tree --name-only tsl/T-P6-58-math-member-over-literal-union-key fffd23501` → tree 00446e62a, no conflicted path).
- Base: main 19de8e7b7 (no rebase needed). Baseline-only: not run (the full gate is the reviewer's / train's).
- Flakes: none.
- Deviations: none new (1–2 of the first entry stand).
- Next: reviewer: re-probe concat / `Array.from` and the tuple slot; §9 step 5.

### 2026-12-17T01:20Z · wf98-rev-T-P6-67 · review (approved (train))
- Re-review of fffd23501 + 4ebe01382 (the three findings of the previous entry). Base: main 19de8e7b7 (branch already on it; no rebase). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-67` → exit 0 (7 paths inside touches on main). Hub edit is local (new `elementwiseTarget`, `ITERABLE_REFERENCES`, two new cases in `widerRecordFlow`'s array case, one `??` at the existing call): no rename, move or signature change.
- Findings: (1) `Array#concat` / `Array.from` narrowing: fixed, tested (8 refused, located; 3 admitted; interface target extracted). (2) tuple slot: `tupleSlot` refused, message names `[1]`. (3) `unaliased` survivor: equivalence justification accepted (`git grep -n 'k: "alias"' -- packages/*/src` re-run: schema, translator reader and fallbacks only; the front mapper never emits an alias decl).
- Acceptance re-run: `npx vitest run packages/front/test/record-class-wider-value.test.ts packages/front/test/class-heritage.test.ts packages/translate/test/class-heritage.test.ts packages/front/test/record-class-literal-extra-members.test.ts` → exit 0, 4 files, 35 passed. DRT rows: `packages/cli/test/drt-class-heritage.test.ts` and `drt-class-member-kinds.test.ts` passed inside the cli suite below (0 divergences).
- Reviewer probes (temporary `packages/front/test/zz-rev67-probe.test.ts`, deleted, not committed; branch code): refused TSL-E214: `Iterable<Pt>` user parameter given `W[]`, `ArrayLike<Pt>` user parameter given `W[]`, `ps.concat(p, os)`, `ps.concat(os)` with nested `readonly (readonly W[])[]`, `Array.from<Pt | undefined>` of `(W | undefined)[]`, `Array.from<W, Pt>(os, (w) => w)` (at the callback result), `Array.from<readonly Pt[]>(s)` with a `ReadonlySet<readonly W[]>`, `new Array<Pt>(...os)` / `Array.of<Pt>(...os)`; refused by other codes first: a generator source (E238/E103), `os.values()` (E118), a `Map<W, number>` key (E113), a `W[] | Pt[]` union (E103). Admitted unchanged (no false positive): `Array.from<number>(set)`, `a.concat(b)` of numbers, `Array.from<string>("abc")`, `a.concat(b, [new Pt()])` of `Pt`.
- Reviewer mutations (each alone, `npx vitest run packages/front/test/record-class-wider-value.test.ts`): `"Iterable"` dropped from `ITERABLE_REFERENCES` → killed (2 tests); iterable type argument `[0]` → `[1]` → killed (2); Map entry tuple `[key, value]` → `[value, key]` → killed (2); Set source path `${path}[]` → `${path}` → killed (1); synthesized target `array` → `option` → killed (2). 5/5 killed, no survivor.
- Pre-merge gate (§9 step 5 / §9.1), tree 4ebe01382, load 1-min 55–83 (other waves):
  - `npx vitest run packages/front` → 2 failed / 8805 passed: `corpus-accounting.test.ts` and `lower-module.test.ts` "Test timed out in 30000ms"; re-run alone → 2 files, 10 passed (load 55.69)
  - `npx vitest run packages/translate` → exit 0, 192 files, 3260 passed
  - `npx vitest run packages/cli` → 1 failed / 889 passed: `drt-gate.test.ts` leakyExit (`expected 0 to be greater than 0`, a timing test); re-run alone → 44 passed (load 54.32)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` → each exit 0
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (ok); `node scripts/check-plan.mjs` → 0 (742 tasks valid, stale-tracker warning only: branch).
- Hub: `hub packages/front/src/lower/expr.ts: clean` with T-P6-58 (`git merge-tree --write-tree --name-only tsl/T-P6-58-math-member-over-literal-union-key HEAD` → tree 55a48f246, no conflicted path).
- Regenerated artifacts: none listed; R4 n/a.
- Deviations: 1 (interface target, T-P6-69) and 2 (viaBase withdrawn, T-P6-70) stand as accepted in the previous review; the E205 → E214 code change for `new Set<Pt>(os)` / `new Map<string, Pt>(es)` is refusal-to-refusal, accepted.
- `pnpm check`: not run (merge train §9.1 runs the full gate). baseline-only: n/a (train).
- Verdict: approved (train).
- train: ready

### 2026-12-17T03:55Z · wf98-train-1 · review → done
- full gate: train wf98-train-1, `pnpm check` exit 0 (`run-check: all steps passed`) on stack top d77b86813 (main 4b22f583d + this branch); vitest 17070 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline, `fiber.succeedWith is not a function`): baseline-only. Load 1-min 24–93 during the run (other waves).
- Main moved during the gate (f137cfc06: plan amend of T-P5-03b's task file only): §9.1 step 6, re-ran what it can affect: `node scripts/check-plan.mjs` → exit 0 on the stack rebased onto f137cfc06 (tree bfc7bc56e identical to this branch's).
- R4: no regenerated artifact listed; n/a. No append-only or rebase conflict.
- Status done; merged by the train (`git merge --ff-only`).
