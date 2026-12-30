---
id: T-P6-644
title: "`drt` reports the `SyntaxError` that `JSON.parse` throws out of a function as a confirmed difference, and only its message is not modelled"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-30T01:01Z
size: S
priority: normal
depends_on: [T-P6-610, T-P6-394]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/error-throws.test.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/cli/test/drt-uncaught-syntax-error.test.ts"
  - "packages/cli/test/fixtures/drt-uncaught-syntax-error/**"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/translate/test/json-parse-in-a-carrying-try.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-666.md"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: CCR-EL-666
---

# T-P6-644 — An uncaught `SyntaxError` of `JSON.parse` is no difference

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O1-rev-262 on the coordinator's order, found in the review of T-P6-394. It is older than that task: no `try` is needed.

## Goal
`drt` says of a case in which both sides throw the same kind of error, and the model does not have its message, that it is outside the model, and names why.

## Why
```ts
export const helper = (s: "4" | "{"): number => JSON.parse(s) as number
```
At `"{"` the run says, confirmed:

```
Node threw SyntaxError: "Expected property name or '}' in JSON at position 1 (line 1 column 2)"; Lean threw {"k":"str","value":"SyntaxError"} (the Lean value is not the error record { name, message })
```

The model is right in what it states: `parse` throws where the text is no JSON. It throws `TsLean.Json.syntaxError`, the text `SyntaxError`, which stands for the error and has no message. So `drt` blames the translator for each function that lets the error out. The comment of `syntaxError` says that such a throw "is compared only where the program catches it"; the run does not do that.

## Read first
- `classifyError` in `packages/drt/src/compare.ts` (T-P6-43), and the reasons of `outside` there
- `syntaxError` and `parse` in `lean/TsLean/Lib/Json.lean`
- EL-COMP-009 §8.1 and §8.2

## Instructions
1. Red first, with real Lean: the program above, a cast to a record, a `try` with only a `finally`, and the same out of a class member.
2. The rule (coordinator): the same kind of error on both sides, with a message that the model does not have, is outside the model, with a reason of its own in the report. It is never equal and never a difference. Another kind of error, or a throw against a value, stays a difference.
3. A program can throw the text `"SyntaxError"` itself. Then Node throws a text, and that comparison stays as it is. Look for a Lean that throws this text where Node throws a `SyntaxError` for another reason: say in the handoff whether a wrong translation can hide there, and give the thrown value a form that no program has if it can.
4. What else the case shows is not lost: a write of an argument that differs, or a value of the wrong shape, is a difference as before.
5. Decide from what the model says of the error, not from the name `JSON.parse`. Say in the handoff which other forms throw an error without its message.

## Acceptance criteria
- [x] `npx vitest run packages/cli/test/drt-uncaught-syntax-error.test.ts` → exit 0, red before the fix: no divergence, and the cases stand under the new reason and in no count of agreement
- [x] Rows that stay a difference: Node throws a `RangeError` or a `TypeError` against the `SyntaxError` of Lean; Node throws and Lean gives a value; Lean throws and Node gives a value; the post-state differs
- [x] A function whose cases are all of this kind is not counted as compared
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The message of V8 in the model.
- A second kind of throw beside `JSON.parse` in one function (`TSL-E240`), and `instanceof` or a rethrow of the caught value: the front end refuses them.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:58Z · obj-O6 · claimed → review
- Did: `TsLean.Json.syntaxError` is a value of its own, a variant `TsLean.JsError.withoutMessage` with the name of the error, in place of the text `"SyntaxError"`. `classifyError` (`packages/drt/src/compare.ts`) reads it: the same constructor and `name` in Node, an equal post-state and no violation give `outside` with the reason `error-message`. A row of `analyze` says it in words. EL-COMP-009 §8.1, EL-COMP-011 §12, CCR-EL-666.
- Acceptance: `npx vitest run packages/cli/test/drt-uncaught-syntax-error.test.ts` exit 0, 2 passed (real Lean); `error-throws`, `compare`, `effect-gate`, `lean-comparison`, `json-parse-in-a-carrying-try` exit 0, 117 passed; `npx tsc -p packages/tsconfig.json --noEmit` exit 0; `node scripts/spec-changes.mjs --check` exit 0. The gate groups are named in the message to the reviewer.
- Tree: 0d0e3f5e2d3147f62b19f06288a8660c5cccbb43; on 3494bc609 (place 2), since `cleaned` of the fixture needs T-P6-394.
- Baseline-only: no
- Probes: 7 mutants of the changed rule, 7 killed (`scripts/hand-mutants.mjs`)
- Regenerated artifacts: one recording, of the new fixture. No generated Lean text changes: it names `TsLean.Json.syntaxError`, as before.
- Flakes: none
- Evidence: `packages/cli/test/drt-uncaught-syntax-error.test.ts`: the first row compares the program with itself, the second the same Lean with a changed copy, and each change is reported.
- Deviations: (1) A write of a parameter cannot be shown with a whole program: the front end refuses it (`TSL-E313`). The post-state has rows with made-up answers in `error-throws.test.ts`; the whole program shows an argument that Node writes and the model does not (`shape`).
- Open: could a wrong translation hide here? With the text it could: a program that throws `"SyntaxError"` and one that lets the error out looked the same to Lean. Now only `parse` and `parseAs` give this value. What stays unseen: a Lean that says "no JSON" at another text than Node's error came from, when both throw at that input. No other form throws an error without its message: `JSON.parse` is the only form with `throws` in the table of the built-ins, and `reduce` without a first value is not emitted.
- Next: another form of the library that throws an engine error takes the same shape with its own name, and needs no change in `drt`.

### 2026-12-30T02:09Z · obj-O1-rev-262 · review → done (head c19e47365)
- **Read**: the whole change on 3494bc609.
- **Does the new reason hide a difference?** None found. About 70 small functions of mine, with `JSON.parse` in and out of a `try`:
  - Every one that reads, returns, stores, compares or rethrows the caught error is refused (`TSL-E100`, `E101`, `E213`, `E303`, `E407`), so the value cannot reach a program. A second kind of throw beside the parse is refused too (`E240`, `E205`), and so is a throw of an object that resembles the value (`E116`).
  - 10 accepted functions that let the error out (two or more parses, a parse in a callback, a loop or an inner function, a method on the parsed value), 60 cases each, compared with Node through real Lean: no difference reported, and each case with the reason `error-message` in no count of agreement.
- **By reading**: a thrown constructor or name that differs, a value on one side and a differing post-state are judged before the new reason. An Effect defect goes through the same rule.
- **Limit**, as the entry above says: when both sides throw at one input, a Lean that failed at another text than Node is not seen.
- **Checks by me**: `static-steps`, `guards`, `source-readers`, `source-rows` green on c19e47365. No mutant by me; the author's 7 of 7 are not run again. Whole suites: in the gate.
