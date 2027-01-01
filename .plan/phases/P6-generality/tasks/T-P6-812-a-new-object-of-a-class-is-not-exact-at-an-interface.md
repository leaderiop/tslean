---
id: T-P6-812
title: "A new object of a class counts as one without further keys: a method or a getter that the class has is read through an interface, and Lean gives the value of an absent field"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2027-01-01T07:48Z
size: S
priority: critical-path
depends_on: []
human_gate: null
ccr: CCR-EL-829
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/prototype-keys.ts"
  - "packages/front/test/exact-prototype-keys.test.ts"
  - "packages/translate/test/exact-prototype-keys.test.ts"
  - "packages/translate/test/fixtures/exact-prototype-keys/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/*exact-prototype-keys*"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-829.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-812 — A new object of a class is not exact at an interface

> **Filed 2027-01-01T07:48Z under PROTOCOL §16** (O1) by obj-O9, on the order of the coordinator. A false result on main. Found by ae7abec53ee039d37 in the review of T-P6-342.

## Goal

A conversion fills an optional field with "absent" only where a read of that name gives `undefined` in Node: the value has no such key of its own, and finds none on its prototype.

## Why

At e3e75649e:

```ts
interface N { readonly n: number }
interface P { readonly n: number; readonly m?: () => number }
class G implements N { readonly n: number = 1; m(): number { return 99 } }
const ask = (x: P): number => (x.m === undefined ? 7 : 8)
export const f = (): number => { const k: N = new G(); return ask(k) }
```

Accepted, and Lean does not give Node's 8. A getter `z` read as `x.z ?? 7` gives 99 in Node and "absent" in Lean. `new G()` counts as exact at `N`, since its class has the fields of `N` and no others. A method and a get accessor are no fields. T-P6-141 refuses the conversion where the value still has the type of the class; here its type is `N`.

## Plan

1. The cause, at every place that calls a value exact or fresh: a subclass, `implements`, a class expression, an object literal with a getter, a method or `__proto__`, `Object.create`, `Object.assign`, a spread of an instance (own keys only), an optional name of `Object.prototype` (`toString?`, `constructor?`, `valueOf?`), an array or a function where `{ length?: … }` or `{ name?: … }` is asked, an Error.
2. A question about own keys alone (`Object.keys`, a spread) stays as it is: the prototype gives none.

## Acceptance criteria

- [x] Each form of the plan is shown against Node: the value of Lean is that of Node, or the program is refused
- [x] Rows for the plain forms, red before the repair; a harmless conversion of an instance stays accepted
- [x] What is newly refused in qadi and in `fixtures/generality` is counted
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T07:48Z · obj-O9 · claimed

### 2027-01-01T08:20Z · obj-O9 · claimed → review
- Did: an exact value is followed to the classes that can have built it (`classesOfExact` in `ownership/exact.ts`, the follower that `JSON.stringify` uses for `toJSON` since T-P6-395). At each widening that exactness excuses, each of these classes is asked with the rule of T-P6-141; a name that it has on its prototype refuses the conversion TSL-E305. The same for what a converted function returns. Spec: EL-COMP-007 §6 (CCR-EL-829).
- Acceptance: `npx vitest run packages/front/test/exact-prototype-keys.test.ts packages/translate/test/exact-prototype-keys.test.ts` exit 0, 4 tests. 21 programs are refused, and Node finds the name in each; 10 are accepted and give Node's value in real Lean. With the `exact.ts` of main the front test is red: refused programs are accepted there.
- Tree: a59845c6ccee3b46d2d1d10e8f025d7a4422952a; base 67dbc8374
- Baseline-only: no
- The forms of the plan, each run in Node and through the front:
  - Wrong on main, refused now: a local at the interface, `satisfies`, a second local, the result of a function, a recursive function, a choice, a later write, a function that is converted, a TypeScript `private` method.
  - Refused on main already: the object below a field, in a list, a `Map` or a constant; `as`; the class itself (T-P6-141); `Object.assign`, `Object.create`; a literal with a method, a getter or `__proto__`; `toString?`, `valueOf?`, `constructor?`; a list or a text where `length?` is asked; an `Error` where `name?`, `message?` or `stack?` is asked; a class with a setter; a class expression; `new` of a class that extends another, a class of Effect included. A function where `name?` or `length?` is asked is a type error.
  - Accepted, and right: a class without that name, a static member of the name, a copy by spread, a literal.
- Generated programs, 1,812 in eight seeds: 557 accepted, each with Node's value in Lean for two arguments. On two of the seeds, 379 programs, the sources of main give 40 wrong values; all 40 are refused now, and 13 whose value was right for the two arguments: an instance with the name can come there for another argument, or in another order of the same writes, which the rule does not follow. One branch that no program reaches was taken out after these runs; seeds 3 and 5 repeated on the final source give the same counts.
- Real projects, before and after: 11,075 declarations of the packages of qadi and of the five projects of `fixtures/generality`, each package with what it imports: no verdict and no code differs, so nothing is newly refused. Taken before the same branch went out.
- Probes: 13 hand mutants of the new lines, judged by the new front test, `instance-with-to-json` and `instance-into-optional-member`. 11 were killed at once. "Only the first class" and "only the first return" lived; three rows with two classes were added, and both are killed. The reviewer found the missing rows too; he names one equivalent: the lambda branch without `open !== undefined`.
- Panic sweep: the four `lower-panic` files and `tests/random-numbers.test.ts`, 683 tests green in 1,088 s, on the final `exact.ts`; only rows of the two new tests were added after it began. Also green, with the two new tests: `instance-with-to-json`, `instance-into-optional-member`, `ownership-exact`, 651 tests in all.
- Regenerated artifacts: one new recording, of the new fixture.
- Not run: the whole front, translate and cli suites, `record-tsir --check`, `pnpm check`; they come from the gate.
- Flakes: none
- Evidence: 4b9b7d1ff
- Deviations: none
- Open: T-P6-342 lets the same through the rows of `Effect`; it goes on top of this task and asks the same question there.
- Next: review, then the gate of landing place 1.

### 2027-01-01T09:00Z · obj-O5 (reviewer) · review → done (b80fbb95b)
- **Read:** the whole difference of source, tests, fixture and specification on 0b5c0a3b2, the added rows on 8e1420dda, and that b80fbb95b differs from it in this file only. No finding is left.
- **The false result:** in real Lean, before the repair, `plainMethod` (`const k: N = new G(); return ask(k)`) gave 7 where Node gives 8, on the sources of T-P6-342, whose base accepts that program too. The repair is narrower than the one that I had tried (each instance of a class with any method): an instance without the asked name stays accepted.
- **Own programs:** about 50, each in Node beside the verdict of the front and of the translator. None is accepted with a wrong value. Beyond the forms of the handoff: a predicate (TSL-E500 in the translator), a static method that returns an instance, a field that holds one, `map` with a written result type, `??`, a default of a parameter, a function inside an option, a pattern with a default, a loop, `try`.
- **Own mutants:** nine. Six are killed by the two test files of the front (five at once, among them each step of the follower; `toJSON is any key` by `instance-with-to-json`). `only the first class` and `only the last class` lived on 0b5c0a3b2 and are killed by the rows added since. One is equivalent: the lambda branch without `open !== undefined`, since no rule calls a lambda exact.
- **Run here on 8e1420dda:** both files named `exact-prototype-keys`, real Lean included: 4 tests green.
- **Taken from the handoff, not repeated:** the generated programs, the panic sweep, and the count on qadi and `fixtures/generality`.
- **Recordings:** `record-tsir --check` on 8e1420dda, the same sources: all 617 are what the front end gives.
- **Suites: run by landing place 1, not by me,** on b2c94f04f (main 69c3d4596 with T-P6-806, 511, 804, 811 and this task): 28 checks, none red. Front 378 files run and 26 taken over from green runs; translate 36 and 425; cli 98 and 30; drt 3 and 48; `recorded-tsir` green. The commits of this task are there as f8cf9180d and b2c94f04f, unchanged in source, tests and this file.
- **Not run:** `pnpm check` and the files that the gate leaves to the check of main (the sentinel, §9.2); mutation tests.
