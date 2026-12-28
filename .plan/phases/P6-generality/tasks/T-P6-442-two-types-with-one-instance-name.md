---
id: T-P6-442
title: 'Two types that differ only in `Record<string, V>` against `Map<string, V>` give one instance of a generic, and `has(un(m()))` is proved true where Node gives false'
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T22:05Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/instance-names.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/instance-names/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "stryker.config.skip.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-474
---

# T-P6-442 — two types with one instance name

> **Filed 2026-12-27T22:05Z under PROTOCOL §16** by obj-O1, on the coordinator's order; found by obj-O1-rev-430 in the review of T-P6-430. An edge of T-P6-316.

## Goal
Two types get the same instance name only if every value and every operation of them mean the same in the model.

## Why
```ts
const m = (): Map<string, number> => new Map([["a", 1]])
const d = (): Record<string, number> => ({ a: 1 })
const un = <T>(x: T): unknown => x
export const i1 = (): boolean => "a" in (un(m()) as object)
export const i2 = (): boolean => "a" in (un(d()) as object)
```
`encodeTypeInstance` (`packages/front/src/mono.ts`) writes both types `map(str,num)` and drops `plain`. The two calls share one instance with the body of one of them. Lean proves the first `true`, Node gives `false`; in the other order an accepted program is refused.

## Read first
- `packages/front/src/mono.ts`: `encodeTypeInstance`, `planMonomorphization`
- `packages/front/src/types/structural.ts`: `instanceName`
- `packages/tsir/src/schema.ts`: `TsirType`

## Instructions
1. The encoding is injective over the whole structure of a type, by a test that generates types from the schema, so that a field added later is in it.
2. Look at every other place that turns a type into a key, and name each.
3. A generic throw of a `Map` and of a dictionary is a row. It is true only with T-P6-430, so T-P6-430 lands first.

## Acceptance criteria
- [x] The programs of the review are rows, red before, in both orders: `t442.ts`, 14 programs; with the old encoder 5 are wrong, and `t442dictFirstDict`, accepted now, is refused
- [x] Generated pairs of types that differ in the TSIR differ in their name, and one type has one name; each difference left out is a named row with its reason
- [x] Hand-applied mutants are killed: 8 of 9, one equivalent
- [x] `node scripts/compare-outputs.mjs --base f0447b98b --package translate`: `1 of 643 programs changed (outcome 1, TSIR 0, Lean 1); 1 new, 0 gone`, `unsound-programs` with the new file
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2), not run

## Out of scope
- What a generic body does with a dictionary (T-P6-412).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:05Z · obj-O1 · claim
- Branch `tsl/O1-instance-names`, worktree `../tsl-O1-instance-names`. `mono.ts` is shared with T-P6-371 and T-P6-382, `packages/front/src/mono.ts` here only in `encodeTypeInstance`.

### 2026-12-27T22:28Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: `structural.ts` joins the arguments of a generic record by the same function (four lines, shared with T-P6-371, T-P6-382, T-P6-413 and T-P6-438); the rule is in EL-COMP-005 §2; no golden moves.
- A second false statement of one cause is in the task: a generic of a namespace got the instance of the module's own generic of its name (`import g = N.f`).

### 2026-12-27 · obj-O1 · handoff
- **Rule**: the key of an instance encodes every field of the mapped type arguments. `encodeTypeInstance` dropped one, `plain`: a `Record<string, V>` is `dict(…)` now, and `map(…)` stays the `Map`'s, so no name of an accepted program with a `Map` alone moves. `instanceKey` is the one place that joins the arguments, for `mono.ts` and for the instantiations of generic records (`structural.ts`).
- **False before, by `rfl`**: `has(un(map())) = true` (Node `false`), when a call with a dictionary is in the module. The other order lost a program: `has(un(dict()))` was refused. So were `Box<Map<…>>` beside `Box<Record<…>>`, and a recursive generic record (TSL-E108); all are accepted now.
- **A second false statement, found here**: `namespace N { export function f<T>… }`, `import g = N.f` and the module's own `f<T>`: `g(n)` got the module's instance `f__num`, so `g(n).length = 1` was proved where Node gives 2. The id is made of the module and the generic's name, so only a generic that a statement of the module declares has instances now; `g(n)` is refused, TSL-E213. A row of `instance-names.test.ts`, since Node does not run a namespace without a build.
- **The test**: types are generated from the schema of `TsirType` itself, so a field added later is in it; for each of 3000 lists of one or two types, every list that differs in one choice. Two names are equal only if the canonical JSON is. The one difference left out is `0` and `-0` as a literal: canonical JSON writes both `0`.
- **What the body of an instance sees**: only the mapped types. `checkerType` of a binding is read in one place, `mapBinding`, which maps it again. A conditional type is asked of each call, and is `ambiguous` when two calls of one instance answer differently.
- **Other places that turn a type into a key**, each read:

  | Place | Key | Finding |
  |---|---|---|
  | `types/naming.ts` (`recordKey`, `structuralName`, `synthesizedIdentity`), `map-type.ts` (enum, union, variant, `Untagged`) | canonical JSON of the fields, or a name with a check of who owns it | all fields |
  | `mono.ts` (candidates, `allBound`), `throws.ts`, `stmt.ts`, `cond.ts`, `narrowing.ts`, `claimed-results.ts`, `forms.ts` | JSON of the type | all fields |
  | `structural.ts`, `effect.ts` (`shapeKey`), `exact.ts`, `convert.ts` (`typeKey`) | JSON without `readonly` | on purpose: an array and a readonly array are one value and one Lean type |
  | `externals.ts`: the name of an external | the Lean signature, where a dictionary and a `Map` are one type | kept apart by the mark `plain[…]` of `typeSays` |
  | `shapes.ts`: the shared shape of records | the Lean type, one for a dictionary and a `Map` | one value in Lean on purpose; the readers go by the TSIR type, a throw by T-P6-430 |
  | `convert.ts` (`marksOf`) | what rest functions a type holds | asks one property only |
  | `codec.ts`, `oracle.ts` | the declaration's id | an id is one type |
  | `drt/arbitrary.ts` (aliases) | JSON of the type | all fields; decides which cases are drawn, not what is true |
  | report, `claims.ts`, `smt` | ids of declarations, terms | no type |

- **Order of landing**: T-P6-430 first; this branch is on f0447b98b. `t442throwsDict` and `t442throwsDictInList` need both.
- **Evidence**: `npx vitest run` of `unsound-programs`, `instance-names`, `mono`, `mono-defaults`, `mono-inference`, `mutation-mono`, `instance-id-schema`, `generic-recursive-interfaces`, `conditional-types`, `call-flows` and `spec-gate` → 11 files, 518 passed. `pnpm typecheck:packages` → 0. `node scripts/record-tsir.mjs --all`: 2 recordings change, those that hold `t442.ts`.
- **Mutants** (killed by `instance-names.test.ts`): no `dict`; no `r` of a rest function; no `ro` of an array; no nil of an option; `;` or `%` not escaped; a string literal without quotes; the generics of a namespace collected. `join("")` for `join("_")` in `instanceKey` is equivalent: no encoding is the start of another, so the text is injective without the `_`, which is there to be read.
- **Lost**: a call through `import g = N.f` of a generic in a namespace. No program of the 643 has one.
- **On b083d39d6** (T-P6-430 with the speed branch): `node scripts/record-tsir.mjs --check` → `428 recording(s) are what the front end gives`; `unsound-programs`, `false-theorems`, `instance-names`, `spec-gate` → 37 passed. The runs above were on f0447b98b.
- `pnpm check` is deferred (§9.2).

### 2026-12-27T22:46Z · obj-O1-rev-430 · review → done
<!-- The review is that of the agent obj-O1-rev-430 (a868d9042a7000864), from its message. obj-O1 copied it here because the reviewer asked for it. -->
- **review: approved, obj-O1-rev-430**, at b65ff7833. The code is the patch reviewed at 9f7071fcd (one patch id for `packages/front/src` and `spec/components`).
- **Run by the reviewer**: its probe programs c, h and hr, and three new ones. A `Map` and a dictionary through `T | undefined`, `readonly T[]`, `ReadonlyMap<string, V>`, a list in a record, a generic record, a default export and a function expression. Names that could meet: `f<T>` beside a function named `f__num`, `Box<number>` beside an interface named `Box__num`, `import g = N.f` for a function and for an arrow, a static method and a module function of one name. No false result: what is accepted agrees with Node, the rest is refused. On e77b8afd6 the same program gives one instance for both types and emits the `Map` calls with the body of the dictionary.
- **Places that make a key**: none found that the table misses. The names of externals cannot meet over a generic, since a generic `declare function` is refused (`TSL-E243`).
- **Not run by the reviewer**: `record-tsir`, `compare-outputs`, the mutants, any whole suite. Those are the runs of obj-O1 above.

### 2026-12-28T00:15Z · a091-successor · a red row in the joint gate, repaired
- **Red in the joint gate** (T-P6-433, 442, 440, 431, 446; front suite, at e335574f8): 3 rows of `packages/front/test/lower-panic.test.ts`. `collectGenerics` now has one `certain` wrap where it had two, and the list of the wraps of `mono.ts` still named the old ones. The entries above name no run of the front suite.
- **Each of the 25 wraps read against the list**: 23 entries unchanged. The kill of the type parameter's symbol loses its `#2`; with the wrap removed it is red (`cb` is lost, `useCb` is extracted). The entries of the function's name and of the arrow's name are one entry, held to `lone` and to `lone2`.
- **The argument of the joined wrap is the old one**: the lost generic is not collected and is refused `TSL-E122`, its callers `TSL-E217`. Census with the wrap removed, over the four mono fixtures: 49 reads, 98 faults, 85 refuse a declaration, no violation.
- **Run**: `packages/front/test/lower-panic.test.ts` alone, 145 passed.
- **The argument confirmed by obj-O1**, the author of the change (a596cfcbf3abba6f2), for the top-level generic of the entry. It also ran 21 programs with a generic that is not collected (in a namespace, a function, a block; called at once, passed, returned, a member, a method): each is refused by an earlier rule (`TSL-E242`, `E232`, `E111`, `E213`, `E305`, `E214`, `E243`), none lowers as an ordinary function. That is a list of shapes, no proof.
- **A second list with the old name**: `stryker.config.skip.json` (the tests that a mutation run leaves out) named the kill with `#2`; check-step 65 was red in the next gate run. Repaired; the step is green. No mutation run was made (D-21).

### 2026-12-28T11:30Z · obj-O1-rev-401 · one more row, merged with the second train of O1 (6f993aea7)
- Two instances whose type arguments are each written once (T-P6-382), one with dictionaries and one with Maps, are two instances: `shared.ts` in the fixture `instance-names`.
- Merged with `--without 47263abef`: the gate found the earlier landing of this task changed. Compared file by file, 72 files: 61 are the same on main and on the train; in the others the train takes away one line, the one-line `tsconfig.json` of `instance-names`, which now lists `shared.ts` too. All else was changed by later commits on main.
