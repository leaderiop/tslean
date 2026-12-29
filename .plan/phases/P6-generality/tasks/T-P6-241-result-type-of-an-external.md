---
id: T-P6-241
title: "A call of an external whose result type no argument fixes (`Object.values(o)`, `Object.entries(o)`) is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-29T16:30Z
size: S
priority: normal
depends_on: [T-P6-225, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/test/external-result-type.test.ts"
  - "packages/translate/test/fixtures/external-result-type/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-241 — result type of an external

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-225, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A call of an external names each type of its signature that no argument fixes, so the module elaborates.

## Why
```ts
export interface B { readonly v: number | undefined }
export function count(b: B): number { return Object.values({ e: b }).length }
export function entries(b: B): number { return Object.entries({ e: b }).length }
export function named(b: B): number { const xs = Object.values({ e: b }); return xs[0]?.v ?? 1 }
```

`externals.ts#generalisedType` makes each type of the module a variable of the signature: `opaque ext_es_ObjectConstructor_values_… {α0 α1 : Type} (p0 : α0) : JsResult ε (List α1)`. Nothing in the call says what `α1` is, and a reader that does not fix it (`.length`, a field read) leaves it open: "don't know how to synthesize implicit argument `α1`". Every other declaration of the module is lost. The emitter knows the type: it is the one the call has in the TSIR.

## Read first
- `packages/translate/src/externals.ts`: `generalisedType`, `externalSignature`
- `packages/translate/src/expr.ts`: the case `extCall`; `typedFunctions` and `ascribed`, which give another open type its own

## Instructions
1. Red first: the three functions above, a static call and a member call, a result that is an option, a tuple or a function, an optional chain, a call in a condition.
2. Decide from the signature, not from the member's name: a variable of the result that no parameter names is given its type at the call. An external whose result types are all fixed keeps its text, so the corpus stays byte-identical.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/external-result-type.test.ts` → exit 0, red before the fix, and the module of the fixture elaborates in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `Object.values` or `Object.entries` (they stay externals).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- Scope: two more programs of report section 2.2 have the same cause and no task of their own: `const xs: { a: number }[] = Array.from({ length: 1 })` (after T-P6-301) and `Reflect.getPrototypeOf(o) === null`. Add both as red rows.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T19:51Z · wf191-impl-T-P6-296 · plan amendment (PROTOCOL §6.3)
- Scope: the `Object.assign` part of T-P6-296 moves here, its cause is this task's. Add it as a red row, built in real Lean: `export function f(a: { readonly n: number }): number { const b = Object.assign({ ...a }, { n: 2 }); return a.n * 10 + b.n }` (Lean: "Invalid field notation", the type of `b` is open).

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/ext-call.ts`, `expr/emission.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-29T16:30Z · obj-O6 · todo → claimed
- `touches`: the signature knows which of its variables no parameter names (`externals.ts`), and the call is written in `expr/ext-call.ts`; there is no `expr/emission.ts`. Added the recordings and the list of tests that start programs. Branch `tsl/T-P6-241`.

### 2026-12-29T16:38Z · obj-O6 · claimed → review
- Did: `externalSignature` says `openResult` where the result has a type variable that no parameter names (`externals.ts`); `expr/ext-call.ts` then writes the call as `(ext … : JsResult _ T)`, `T` the type the call has in the TSIR, also after `?.`. The error type stays open, as before, so Lean finds it from the block.
- Acceptance:
  - `npx vitest run packages/translate/test/external-result-type.test.ts`: exit 0, 4 passed; the module of the fixture elaborates in real Lean, and the same module without the types is rejected with "don't know how to synthesize"
  - `gen-corpus-lean.mjs --check`: exit 0, 161 files byte-identical
  - 11 test files on externals and optional chains: exit 0, 153 passed; `npx tsc -p packages/tsconfig.json --noEmit`: exit 0; `record-tsir.mjs --check`: exit 0
  - `pnpm check`: not run (deferred, §9.2)
- Tree: ace7c364955b2ce07dd8287d846d00d1d2a73ce8 (a438e8e07); base 9338a2059
- Baseline-only: no
- Probes: 7 mutants by hand, 7 killed
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: a438e8e07
- Deviations: 1. The programs `Array.from({ length: 1 })` and `Reflect.getPrototypeOf(o) === null` are no longer emitted: the front end refuses both (`TSL-E214`), so they have no row. 2. No extracted program gives such a call after `?.`; the row changes the type of an extracted call by hand. A result that holds a function (`Object.values` of a record of functions) is refused by the front end (`TSL-E100`).
- Open: `o.xs?.flat()` where the elements of `xs` are records and no lists is emitted, and Lean rejects the module, with and without this change. Another cause; noted under O6.
- Next: nothing

### 2026-12-29T16:43Z · obj-O1-rev-262 · review → done
- Read: the diff in full. The type that is stated and the type in the signature come from the same TSIR type, and an external has no body, so to state it can only narrow what Lean takes.
- A wrong type, real Lean. In the emitted text, ten rows: numbers, another record, an option, no list, a list in an option, for `named`, `assigned`, `entries` and `count`: Lean rejects nine. It accepts one, `inALoop` with a list of numbers, where nothing reads an element. In the TSIR, for `named`: the translator emits no such function.
- More programs, each built in real Lean: an empty list as the argument and as the receiver, `undefined`, a list that is assigned to, an instance of a generic function, a union without a tag, a result inside another call, one that is returned or filtered. All build.
- Ran: the new test file, 4 of 4. No mistakes by hand of my own; the author's seven are in his entry. Not run: `pnpm check` (sentinel).

### 2026-12-29T23:14Z · obj-O6 · done → review
- Why: before the landing `unsound-programs.test.ts` still called `h27.ts#h27a2` false. The emitted statement is right: it asks an external for a record and returns its field. The judge had no answer to try for a record of the program.
- Did: `recordAnswers` in `test/support/unsound-programs.ts` gives one, field by field, beside the answers there were. The program leaves `expected-failures.json`, which is empty now.
- The judge still finds a false statement about a record: two equal calls of the external cannot give two records (`h27same` with Node's answer turned round), and a string where the field is a number.
- Tests: `unsound-programs.test.ts` 26 passed. Whole suites: not run, in the gate.
- Mutants by hand: the result is in the message to the reviewer.
- Next: a reviewer reads the change of the judge.

### 2026-12-29T23:17Z · obj-O1-rev-262 · review → done
- **Read:** 5feadc3de, the change of the judge; the rest was approved before (91091e2c2).
- **The judge did not become too mild.** `recordAnswers` only adds choices, and each is a function of the external's name and its operands: equal calls get equal records, and Lean checks the type of every field. So an answer that fits Node is a real witness that the statement is not false. A field without an answer gives none, and the program stays "false statement".
- **Ran by me on 5feadc3de:** `static-steps`, `guards` (489), `source-readers` (315), `source-rows` (74), green.
- **By the author:** `unsound-programs.test.ts` 26 passed; `open-tasks`, `value-printer-guard`, `translate-front-free-guard` 48 passed. His four mutants were still running, without a result when I wrote this.
- Whole suites: in the gate.

### 2026-12-29T23:11Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the judge of the unsound programs had no answer for a record that an external gives, so it called the right statement of `h27.ts#h27a2` false. It gets one, and the program leaves `expected-failures.json`.

### 2026-12-29T23:38Z · obj-O6 · note, the status stays done
- Mutants by hand of the judge's answers: `never`, `always` and `no-field-answers` killed; `one-answer-each`, which keeps only the choices that answer a record field by field, survived.
- Did: the row that was missing (fd6cb97d9). `h27own` in `src/h27.ts` gives 34 from a record whose two fields differ, so only the record that the external was given fits, and the function can throw, so the choice that raises does not. With the mutant the row is red, without it green (by hand).
- Tests: `unsound-programs.test.ts` and `tests/unsound-programs-open-tasks.test.ts`, 28 passed. The reviewer read the row and said yes. Whole suites: not run, in the gate.
