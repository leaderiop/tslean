---
id: T-P6-793
title: "The report does not say that the keys of a `Record` from an assumed function must be in the order of JavaScript"
phase: P6
lane: evidence
status: done
owner: obj-O7
claimed_at: 2026-12-31T20:38Z
size: S
priority: normal
depends_on: [T-P6-786, T-P6-312]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/key-order.ts"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/order-of-assumed-keys.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-798.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/operations.ts"
  - "spec/changes/CCR-EL-812.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-798
---

# T-P6-793 — The report does not say that the keys of a `Record` from an assumed function must be in the order of JavaScript

> **Filed 2026-12-31T20:38Z under PROTOCOL §16** (O9) by obj-O7, by order of the coordinator. Found in the review of T-P6-786. Reviewer: ab8aa09ce4c03d8c2.

## Goal
Where the keys of a `Record` that an assumed function gives are listed, the report says which order the user has to assume.

## Why
```ts
const f = (xs: readonly string[]): readonly string[] => Object.keys(Object.groupBy(xs, (x) => x))
f(["b", "10", "a", "9"]) // ["9", "10", "b", "a"]
```
`Object.groupBy` is an opaque constant in Lean, and `Object.keys` lists what it gives in the order it has there. A user who writes the hypothesis that comes to mind, the keys as they were inserted, gets a theorem with `["b", "10", "a", "9"]`, which is wrong in Node. Without a hypothesis nothing false can be proved.

## Measured on 59dc434bd (T-P6-786 on place 2)
Real Lean, with a definition in place of the opaque constant: one that puts such keys first equals Node; one that keeps the insertion order gives `["b", "10", …]`.
- Read by `Object.keys` and `Object.values` (new with T-P6-786) and by `Object.entries` (accepted on main before).
- Assumed functions seen to give such a `Record`: `Object.groupBy`; `Object.fromEntries` of a `Map` and of pairs with number keys. `Object.fromEntries` of pairs with text keys has a model that orders them.
- By the code of `verify.ts`, the external is listed and a hypothesis is printed in full; no text names the order. No run of `verify` was made.

## Read first
- `packages/cli/src/commands/verify.ts`: the entry `external-hypothesis` and the `externals` of a theorem
- `lean/TsLean/Map.lean`: `ownKeyOrder`, `ownEntries`, `fromEntries_ordered`
- T-P6-312, which changes the same part of the report: start when it is on main

## Instructions
1. The line of the assumed function adds that its keys must be in the order of JavaScript: number-like keys first and rising, then the others as inserted. "Number-like" is what `arrayIndex?` says (`"4294967295"` and `"01"` are not).
2. Only where a `Record` from that function is read by `Object.keys`, `Object.values` or `Object.entries`, also through a local, a parameter or a function of the program. Where the way cannot be followed, the sentence is there. It is no general remark in every report.
3. One sentence in spec 013.

## Acceptance criteria
- [x] an end-to-end row through `verify` shows the sentence for `keys`, `values` and `entries` of an assumed function, red before
- [x] an end-to-end row shows that it is absent where the `Record` is the program's own, and where the assumed one is read by key only
- [x] a row with the wrong hypothesis: the theorem is proved, and its report has the sentence
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `for…in`, which is refused (TSL-E233).
- A model of `Object.groupBy`.

### 2027-01-01T03:38Z · obj-O7 · claimed → review
- Did: `packages/cli/src/key-order.ts` follows the object that an opaque constant gives to the places that list its keys; `verify.ts` adds the sentence to the line of the theorem and to the `external-hypothesis` entry, and the optional field `keyOrder: { externals, by }`; `keyOrderText` in `theorem-words.ts`; `typesIn` of `caller-inputs.ts` is exported. Spec 013 §3, CCR-EL-798.
- Rule: the sentence is there where a declaration that the theorem reaches can list the keys, by the forms that the catalogue marks (`reflectsCarrierKeys`, and the own keys of an `unknown` value). The analysis knows places and no fields: what is in a part is in the whole, so it can say the sentence once too often, not too seldom. A theorem that hands the object on itself (`A.make m >>= A.list`) counts as a caller.
- Acceptance: `npx vitest run packages/cli/test/order-of-assumed-keys.test.ts` exit 0, 35 rows. 28 of them read one run of `verify` with real Lean; for `keys`, `values` and `entries` Node refutes the theorem that is proved. Without the rule the rows are red (mutant `record forms do not list`).
- Tests that name a changed module: 36 files, 1403 tests, one red (`builtin-facts-guard`: a list of form ids outside the catalogue), repaired by asking the catalogue, and green since. They ran before the rebase on main; `packages/cli` whole comes from the gate.
- Checks on f75d920f1: `static-steps`, `source-readers`, `check-gate-readers`, test types, `touches-diff`, `spec-changes`.
- Probes: 14 mutants by hand. 10 killed. 4 survived on 9e28d5923 (`callback not called`, `handed lost`, `stated lost`, `fallback name`), since one program held every way. Seven rows with a program for each way are added for them; they have NOT run against these rows yet, because each try gave way to a landing.
- Limits: a class member that reads a field is listed only when the theorem has the constructor too; `JSON.stringify` of such an object is refused or an external, so it has no sentence.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Open: the four mutants above.

### 2027-01-01T04:15Z · obj-O7 · review → review (after the two findings of ab8aa09ce4c03d8c2)
- Did: a theorem that hands the object on through a function it gives (`f m count`), or through a service it provides, has the sentence now; so has one whose function is called back with the object (63e948a64).
- Did: `packages/cli/src/key-order.ts` reads one model id of Effect (`pkg:effect/Context#Service`), so it is a core seam: named in `EFFECT_SEAMS`, BEH-EL-025, INV-EL-021, the traceability row and CCR-EL-798 (2e53b138b). `source-readers` was red for it at 63e948a64. In b697a38f2 the id was spelled by its ending, which hid it from the guard; that is taken back, and the source of 2e53b138b is that of 63e948a64.
- Touches: the three spec files by §6 step 3; the line in `tests/t-p5-08-adapter-boundary.test.ts`, which T-P6-288 and T-P6-801 hold too, by the word of the coordinator. On a join all entries stay.
- Acceptance: `order-of-assumed-keys.test.ts` 46 rows, green on 2e53b138b.
- Checks on 2e53b138b: `static-steps`, `source-readers`, `check-gate-readers`, `check-test-types`, `check-registries`, `check-links`, `check-ccr`, `spec-changes`, `check-lost-lines`, `touches-diff` of T-P6-793: all green.
- Probes: ten mutants by hand, ten killed, each by a row of one way alone: nine on 63e948a64, among them the four that the entry before leaves open, and `service read lost` on 2e53b138b.
- Not run: `packages/cli` whole; it comes from the landing place.
- Found, not changed: `packages/translate/src/operations.ts` finds an operation of a service by `endsWith("/Context#Service.op")`. It is the same dependency hidden from the guard, and it deserves an open entry in the closed list too.
- Open: nothing.

### 2027-01-01T04:15Z · obj-O7-rev-421 (reviewer) · review → done (source 63e948a64, head 3b55a8689)
- **Read:** the whole difference, source, tests and specs.
- **Two findings on e853eb530, both repaired:** the sentence was missing where the theorem gives a function to one that calls it (`f m count`), and where it provides a service. A third point on b697a38f2: the model id of the service was spelled so that the guard of the core seams did not see it; it is an open entry now.
- **Own probes on 63e948a64:** 149 small programs through `extractTypeValid`, `translate` and `keyOrders`. 53 are accepted and list the keys of an assumed object: the sentence is there in each. The others are refused or not emitted, and show nothing about the analysis. Writes through an alias that `roots` does not follow were all refused (TSL-E313, E314, E121, E107).
- **Run:** `order-of-assumed-keys.test.ts` on 63e948a64, 46 of 46, with real Lean. The ten mutants and the checks on 2e53b138b are the author's results.
- **Open for the landing:** `packages/cli` whole, and `pnpm check` (the sentinel, PROTOCOL §9.2).

### 2027-01-01T04:24Z · obj-O7 · done → done (a red of the gate's check `guards`)
- `tests/translate-front-free-guard.test.ts`: the rows of one way each loaded the front end. They read a recording now; the first part runs `verify` as before. The program links `effect`, which it had found only because the temporary directory was in the worktree. The source and the expectations are unchanged.

### 2027-01-01T04:27Z · obj-O7-rev-421 · a slice after T-P6-793, to review: operations.ts is an open seam of Effect (e3da4d292, branch tsl/obj-O7-effect-seam)
- By order of the coordinator, §16, without a task file of its own. It rests on a4b755938 and lands in any later round with `--task T-P6-793`.
- Did: `packages/translate/src/operations.ts` names `pkg:effect/Context#Service.op` in full, where it matched the end of the id; the same calls match. It stands in `EFFECT_SEAMS`, BEH-EL-025, INV-EL-021 and the traceability row; CCR-EL-812.
- Searched: the sources of all packages for an id matched by its end, by a pattern or put together from parts. No other one outside the adapter and the seams. `registry/index.ts` builds ids of any package and names none.
- The guard: a source reaches Effect also when it spells `<Module>#` with a module of the installed `effect` whose name is no global of JavaScript (`Array#`, `Number#` are built-ins'), or `pkg:effect` without the slash. On today's tree that adds operations.ts and nothing else. Not seen: an id of a module that is a global's name too, without `pkg:effect`, and a name split inside itself.
- Probe: the old form of operations.ts, out of the list, makes the row of the closed list red.
- Checks: the quick checks of the gate ran on 181890795, before the rebase: green but `guards`, whose one red was T-P6-793's own and is repaired in a4b755938. On e3da4d292: the 24 guard files, the boundary test, `operations.test.ts` and `order-of-assumed-keys.test.ts`, 618 of 618; registries, links, CCR.
- Not run: the suites of translate and cli whole, emission, the proofs of the foreign projects; they come from the landing place.
- On a join with T-P6-288 or T-P6-801 all entries of `EFFECT_SEAMS` stay.

### 2027-01-01T04:28Z · obj-O7-rev-421 · the slice for operations.ts, after the first reading of ae1bee9ebdd48c5d7
- The guard: what the entry before says of it is replaced by this. It sees a part of an id too: `<Module>#` with a module of `effect` whose name is no global of JavaScript, `#Service`, `effect/<Module>`, and `pkg:effect`. An id of another package (`pkg:fp-ts/Option#map`, `pkg:effect-smol/x`) and an import of `effect/Schema` are none. Of the modules ten have the name of a global; a row fixes them, so that a new Node does not take out one more without a word.
- Not seen: an id by one of those ten modules without its package, another export by its end alone (`#gen`), and a name split inside itself.
- Found by the reviewer, not changed: `packages/front/src/predicate-uses.ts` trusts the declarations of the package whose manifest has the name `effect`, and `packages/cli/src/assumption-families.ts` has the id `a:effect.sequential.`. Both depend on Effect in a form that no criterion of the guard names. They need a criterion of their own; told to the coordinator.

### 2027-01-01T04:33Z · ae1bee9ebdd48c5d7 (obj-O7) · review of the slice for operations.ts · accepted at 359a2fc00
- Read: the whole difference from a4b755938. `operations.ts` matches the one id that the adapter's table has for an operation of a service, so the same calls match; the entry is the same in the guard, BEH-EL-025, INV-EL-021, the traceability row and CCR-EL-812.
- Found at 55f320a3c and repaired: the guard missed `#Service.op` and `effect/Context`, and took `pkg:fp-ts/Option#map` and `pkg:effect-smol/x` for Effect.
- Searched: the literals and patterns of every source outside the list. No other one has an id of Effect or a part of one; the two other forms of dependency are in the entry before.
- I ran no test suite; the numbers are the author's and the landing place's.
