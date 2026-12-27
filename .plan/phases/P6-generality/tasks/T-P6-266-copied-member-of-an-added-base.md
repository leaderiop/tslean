---
id: T-P6-266
title: "A member that comes to a type by an added `extends`, copied by a mapped type (`Readonly<G>` after another file writes `interface G extends Added {}`), is taken for a member of the copy"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T17:32Z
size: S
priority: critical-path
depends_on: [T-P6-206, T-P6-361]
human_gate: null
touches:
  - "packages/translate/test/copied-added-member.test.ts"
  - "packages/translate/test/fixtures/copied-added-member/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-266 — a copied member that its source has by an added `extends`

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf184-rev-T-P6-206, from the probes of the review of T-P6-206. Older than T-P6-206. No wrong meaning: the translator refuses the read (TSL-E500, T-P6-244).

## Goal
A read of a member that a mapped type copies from a type has one answer, whether the added declaration is written in that type or in a type it was made to extend.

## Why
`G` is a type of the package `tsl-box`; the file below (or another package) adds to it:

```ts
interface Added { readonly w: boolean }
declare module "tsl-box" { interface G<T> extends Added { readonly direct: boolean } }
type T = readonly number[]
const q = (x: T): x is T & Readonly<G<number>> => x.length > 0
export function direct(x: T): boolean { return q(x) ? x.direct : false } // refused TSL-E214
export function based(x: T): boolean { return q(x) ? x.w : false }       // extracted, then refused TSL-E500 by the translator
```

The same for `T & Pick<String, "w">` after `interface String extends Added {}`. `memberSources` judges a copied member by the type its declaration is written in. `w` is written in `Added`, which is its home. That it reached `G` by an `extends` from outside is known to `baseTypes` of `G` alone, and a mapped type has no base types: the adapter has no query for the type a mapped type copies.

## Read first
- `packages/front/src/lower/expr.ts`: `memberSources`, `homeOf`; `packages/front/src/tsapi.ts`: `baseTypes`, `memberDeclarations`

## Instructions
1. Red first: `Readonly`, `Pick`, `Omit`, `Partial`, a mapped type of the program, a copy of a copy, and an interface that extends a copy, each over a type of a package, of `effect` and of the library, added to by the program and by a package.
2. One rule: a homomorphic mapped type has a member as the type it copies has it. Look first for what the checker API gives of that type (the declaration of the mapped type and its alias arguments are fallbacks). If it cannot be found, decide between a refusal and today's outcome, and write why.
3. Keep `Record<"z", number>` and a mapped type over keys of its own: the member is the copy's.

## Acceptance criteria
- [x] The question of the amendment of 2026-12-26T12:28Z (is a value wrong?) is decided by runs in Node against Lean, with the names that Lean's own types have (`isEmpty`, `head`, `length`, `reverse`, `fst`)
- [x] `npx vitest run packages/translate/test/copied-added-member.test.ts` → exit 0: no read of a copied added member is emitted, at each kind of value the model holds
- [x] Hand-applied mutants of the translator's refusal are killed by it
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A record whose declared type is the copy (`x: Readonly<G<number>>`): the model holds its fields.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `priority` normal → critical-path: the study could not decide whether the value is wrong. The first step is to decide it by a run in Node against the evaluated Lean term. T-P6-316 waits for the answer.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/member-sources.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T17:32Z · obj-O1 · claimed (slice of O1), plan amendment (PROTOCOL §6.3)
- First step done: no value is wrong. The predicate says that a list or a text has the member; the model holds the list as it is, and the translator refuses a field that the stored value does not have (TSL-E500, T-P6-244), whatever the member is called and whoever wrote it. The front end's TSL-E214 says the same thing earlier for a member written in the type itself.
- The checker's API has no query for the type a mapped type copies, and its declaration and alias arguments do not give it for an alias of a copy (`type C = Readonly<G>`) or in a generic. Instruction 2 leaves the choice then: today's outcome stays, since both are refusals and a guess would be wrong for some copies.
- So the task holds that outcome by a test that no reader of the front end can weaken. `touches` and the criteria say so.

### 2026-12-27T17:36Z · obj-O1 · done → review, no value is wrong
- Probes in Node and in Lean, at base ed6da11ec: a copied added member claimed of a list, a text, a pair, a set, a map, a function, a number, a boolean, a bigint, a record, a union, a dictionary and an optional list, with the names `isEmpty`, `head`, `reverse`, `fst`, `snd`, `length`, `size` that Lean's own types or the model's rows have. None is emitted but `length` of a list and a text and `size` of a set, which those values have; those give what Node gives. Where the copy is the declared type (`x: Readonly<Pick<Date, "units">>`) the model holds the field, and the answers agree.
- So this was no false statement, and T-P6-316 need not have waited for it. No code is changed.
- The test holds it at 25 reads: by `Pick`, `Readonly`, `Partial`, `Omit`, a mapped type of the program, a copy of a copy, and an interface that extends a copy. The library's `Date` stands for the type that is added to; the translator does not ask who wrote it.
- Not done, on purpose: the earlier message `TSL-E214` for these reads. The checker gives no way to the copied type; the message of `TSL-E500` says what is wrong ("a type predicate or an intersection claims it").
- Mutants by hand of `packages/translate/src/expr/field.ts`: 5 (the check of the stored value's fields gone, for a list, for a text, for the others; the tuple's refusal), each fails the test.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0. `npx vitest run packages/translate/test/copied-added-member.test.ts` → 28 passed. The one recording is new; no other changed. `compare-outputs` was not run, as no source is changed.
- Deferred: `pnpm check` (§9.2).

### 2026-12-27T17:42Z · obj-O1-rev-266 · review, approved, status done
- The claim holds beyond the list of the author. 143 more functions, extracted and translated: each read of a member that the value is made without is refused, by the front end or by `TSL-E500`. Names of Lean's own (`toList`, `data`, `toNat`, `size`, `length` of a number, a set); copies made optional, required, mutable, renamed, widened by `undefined` or `null`; an index by a literal and by a constant; destructuring; a method call and a method as a value; a copy of a copy; generics; and a record claimed, then read through a loop, `filter`, `find`, `every`, a tuple, a list, an object, a closure, a spread, an assertion function, an argument and a result.
- What is emitted reads a member the value has. Five such functions (`trim` and `at` of a text, `length` and an element of a list, `length` of a text) give in Lean what they give in Node; the emitted record reads were judged by reading the Lean text.
- Mutants of `field.ts` and `held.ts`: 17, 16 killed. `field.ts` emitting at one kind of value only (list, text, number, boolean, set), for one name only (6 names), for optional reads only, for `fst` or `snd` of a pair, and the check of the stored record: each turns a row red. The survivor takes away the refusal of a union for `hint`; the check of the stored value's fields after it refuses the same read, so no output changes.
