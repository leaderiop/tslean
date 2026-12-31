---
id: T-P6-327
title: "An interface with a string index signature, and a generic function that calls itself are refused"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-31T15:58Z
size: M
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/package-types.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/mutation-mono.test.ts"
  - "packages/front/test/fixtures/mono-defaults/input.ts"
  - "packages/front/test/fixtures/mutation-mono/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/fixtures/panic-visible-calls/overloads/**"
  - "packages/front/test/values-of-an-instance.test.ts"
  - "packages/front/test/nonnull-type-parameter.test.ts"
  - "packages/front/test/fixtures/nonnull-type-parameter/input.ts"
  - "vitest.config.ts"
  - "packages/front/test/fixtures/mono-faults/input.ts"
  - "packages/front/test/record-keys-and-index-signatures.test.ts"
  - "packages/front/test/fixtures/record-keys-and-index-signatures/**"
  - "packages/translate/test/record-keys-and-index-signatures.test.ts"
  - "packages/translate/test/fixtures/record-keys-and-index-signatures/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-789.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-789
---

# T-P6-327 — An interface with a string index signature, and a generic function that calls itself are refused

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The two forms extract like their accepted twins.

## Why
`Object.entries(r)` of the same value is accepted, `keys`, `values` and `hasOwn` are not (E305). `interface D { [k: string]: T }` gives "numeric index signature" while the same `type` works (E104). `size<T>(xs: T[])` that calls itself at the same `T` is ordinary recursion, not polymorphic recursion (E122).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/expr.ts`
- `packages/front/src/types/map-type.ts`
- `packages/front/src/types/collect.ts`
- `packages/front/src/mono.ts`

## Instructions
1. (`keys`, `values` and `hasOwn` of a dictionary are T-P6-786 since 2026-12-31.)
2. Map the interface form as the type form; keep the message for a real numeric signature.
3. E122 only when a recursive call changes the type arguments without end.

## Acceptance criteria
- [x] the forms equal Node, also for a dictionary with integer-like keys
- [x] `npx vitest run packages/front/test/record-keys-and-index-signatures.test.ts packages/translate/test/record-keys-and-index-signatures.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/member-sources.ts`, `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T15:58Z · obj-O7 · claimed
- `touches` narrowed to the files of instructions 2 and 3, which nobody holds.
- Instruction 1 (`keys`, `values`, `hasOwn`) waits: it needs new forms in the hub `forms.ts`, which T-P6-328 and T-P6-766 hold (the cap of PROTOCOL §8.1), and `table.ts` and component 015, which T-P6-328 holds. Its files come in by an amendment when they are free.

### 2026-12-31T16:27Z · obj-O7 · plan amendment
- `touches` += three test files and two of their programs: they pin that a generic which calls itself at the same type arguments is refused.

### 2026-12-31T16:47Z · obj-O7 · plan amendment (allowed by the coordinator)
- Split: instruction 1 is T-P6-786, which depends on T-P6-328, and gate 1 (T-P6-332) depends on it. The two other forms do not wait for it.
- `touches` += `lower-panic-sweep.ts`, which T-P6-312, T-P6-537 and T-P6-785 hold too: a self-call asks the checker five questions that the sweep of `mono-defaults` did not list. They rebase over it.

### 2026-12-31T18:08Z · obj-O7 · plan amendment (allowed by the coordinator)
- `touches` has two more paths, `lower-panic.test.ts` and `fixtures/mono-faults/input.ts`: each new `certain` of `mono.ts` needs a named kill or an argued entry there. T-P6-785 has the first file too, and rebases over this.

### 2026-12-31T17:14Z · obj-O7 · claimed → review
- Did:
  - An interface whose only member is a string index signature, its own or an inherited one, is the dictionary that the type literal of the same members is (`types/collect.ts`, `types/structural.ts`). A numeric, merged or mixed one keeps its refusal.
  - A generic function that calls itself is resolved in each of its instances (`planSelfCalls` in `mono.ts`; `lower/expr/call.ts` asks it). E122 stays for type arguments without end and for more than 16 instances; it also stays for a generic that nothing else calls.
  - Three existing tests and two of their programs said that each self-call is refused; they say now which ones are. The panic sweep of `mono-defaults` lists five more questions. CCR-EL-789.
- Acceptance, on 3216d206c where nothing else is said:
  - `npx vitest run packages/front/test/record-keys-and-index-signatures.test.ts` → exit 0, 15 passed; the same file under `packages/translate/test` → exit 0, 1 passed (run by the reviewer): 22 functions give Node's value in the real Lean compiler, among them dictionaries with the keys `1`, `2`, `10`, `01` and an own `__proto__`.
  - `npx tsc -p packages/tsconfig.json --noEmit` → exit 0; `node scripts/check-test-types.mjs` → exit 0; `check-plan.mjs --touches-diff T-P6-327` → exit 0, 29 paths.
  - goldens, corpus Lean and loop examples with `--check` → exit 0; `record-tsir.mjs --check` → exit 0, 592 recordings.
  - `mutation-mono` 60, `catch-panic-not-defect` 8, `construct-coverage` 9, `deep-types-cost` 9, `instance-id-schema` 5, `instance-names` 4, `lower-panic-classes` 116, `lower-panic-fixtures` 279 → exit 0 each; `mono` 10 and `mono-defaults` 25 by the reviewer.
  - Before the rebase only, all green: `unsound-programs` 26, `false-theorems` 11, `types` 38, `recursive-types` 11, `generic-recursive-interfaces` 19, `generic-type-declarations` 17, `generic-union-mapped-once` 76, `long-programs` 73, `call-flows` 394, `substitution-base` 25, `object-prototype-field` 21, `same-node-guard` 14, `mono-inference` 8, `lower-panic-queries` 42.
  - NOT finished on this head: the other front tests again, the records of the new tests with `check-gate-readers`, `static-steps`, `source-readers`, the whole translate suite. They run or wait in the queue. The box of the two suites stays open until they are green on the landing head.
- Tree: 07b4703e75c7fdd8e0710c893b65feb5d538738f (3216d206c, before this entry); base 016753e4e.
- Baseline-only: no
- Probes: 20 hand mutants before the rebase, 20 killed, 0 survivors, green before. Not repeated after it.
- Regenerated artifacts: one new recording and its request list; nothing else moved.
- Flakes: none
- Evidence: this branch
- Deviations: 1. Instruction 1 is T-P6-786 (coordinator). 2. `lower-panic-sweep.ts` in the touches (coordinator).
- Open:
  - `some<T | undefined>(...)` is refused as more than 16 different tuples, although TypeScript's type closes after one step: the options nest. By reading, the fold of T-P6-265 ends that (found by the reviewer).
  - `interface Tree { [k: string]: Tree | number }` is refused with TSL-E118, "nests deeper than the mapper supports": safe, but it does not say that the dictionary is recursive (found by the reviewer).
- Next: after T-P6-320 the recording of the new translate program is made again, since each outcome names its generic: `node scripts/record-tsir.mjs packages/translate/test/record-keys-and-index-signatures.test.ts`. T-P6-312, T-P6-537 and T-P6-785 rebase over one line of `lower-panic-sweep.ts`.

### 2026-12-31T17:15Z · obj-O7-rev-421 · review → done (head 1c993951c)
- **Verdict:** approved. The merge waits for the hold: the box of the unsound and the false-theorems suite stays open, because nobody ran them on this head. If one is red, this `done` does not hold.
- **The code is that of 3216d206c:** 1c993951c changes the task file only. By range-diff the three code commits are those from before the rebase; only the commit of the panic sweep differs.
- **Looked for: an instance of a self-call with wrong type arguments that is accepted.** None found. Three projects of my own, compared with Node on 3216d206c, 1000 inputs each: 124 functions, 114 equal, 0 differing, 4 outside the model, 6 refused by the translator (TSL-E500, TSL-E507).
  - Equal: exchanged and turned arguments, defaults, explicit arguments, a literal from outside with any number from inside, records of two modules with one name, an option of an option (`undefined` and `null`), and dictionaries.
  - Self-calls in a callback: equal through `reduce`, a local function and a function argument, with 2 to 6 different answers. Through `some` and `flatMap` the translator refuses them. With `map(...).join()` the model gives no answer: these are the 4 outside, and they prove nothing.
- **Tests run by me on 3216d206c, all passed:** `mono-defaults` 25, `mono` 10, `mutation-mono` 60, `record-keys-and-index-signatures` 15 (front) and 1 (translate).
- **Not run by me:** the mutants of the author, the gates, the other suites, the recordings and the census. They are in the handoff or in the hold.
- **No result from the author either** for `static-steps`, `source-readers` and the whole translate suite, with `unsound-programs` and `false-theorems`: he stopped them before they started. Place 2 runs them on the join, which is the head that lands.
- **After the rebase over T-P6-320** the new recording is made again. The command under "Next" of the handoff does not do that: `record-tsir.mjs <test file>` keeps a recording that exists. Delete the old file first, or use `--all` (found by place 2, told by the author). A change of code there needs a new look.
