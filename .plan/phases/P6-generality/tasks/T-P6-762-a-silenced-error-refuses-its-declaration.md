---
id: T-P6-762
title: "A declaration with an error of TypeScript that a comment silences is refused"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T03:45Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/silenced-errors.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/drt/test/**"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/**"
  - "packages/smt/test/**"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-762.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-762
---

# T-P6-762 — A declaration with an error of TypeScript that a comment silences is refused

> **Filed 2026-12-31T03:45Z under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. It repairs a wrong result on main, so it lands alone and waits for nobody (§9.2). T-P6-740, 751, 731 and 761 stand on it.

## Goal
No claim rests on a type that TypeScript itself denies.

## Why
Under `@ts-ignore` or `@ts-expect-error` a value can have another type than its place. The front end believes the place. Run on main c9afb7188 against Node (2026-12-31): 263 programs with a wrong value under one of these comments, through `any` or `unknown`, or under `@ts-nocheck`. 41 of them end with a TypeError in Node, and the TSIR says `throws: null` and `effects.throws: false`:
- a library call: `"ab".padEnd(b)`, `Math.floor(b)` with a bigint, `xs.toSorted("t")`, `xs.map()`;
- a call of a value that may be `undefined`, and a read through one;
- a call of a function of the program: `h(b)`, where `h` takes a number and is `"ab".padEnd(x)`.

`return v` with a text in a function that returns a number gives a false type. A text in the place of a callback (`xs.map("t")`) ends the extraction of the whole program with an internal error. The entry `a:trust-N` covers none of this: its note says that the types are not assumed.
`any`, casts through `unknown` and `@ts-nocheck` are refused today, and stay so.

## Scope
1. The errors that TypeScript reports without the comments (the second opening of the project, T-P6-685) refuse the declaration that holds them, with a code of its own.
2. An error that stands in no function (a type, an interface, a class, a signature, a const's own value, a statement at load, an import) refuses the declarations of its module and of every module that reaches it.
3. A short list of kinds refuses nothing. Each has a reason and a program that was run in Node. A number that is not on the list refuses.
4. One exception that is judged: a call of a function of the program with overloads that fits the implementation, in its arguments and in its result. Four functions of tempo have it.
5. The words of `a:trust-N` say the same in the report and in the entry, and are true.

## Acceptance criteria
- [ ] Each form that was found has a row that is checked against Node, and is red without the repair
- [ ] A row for each place of scope 2, with a user in another file
- [ ] A text as a callback refuses one function, and the rest of the program is extracted
- [ ] `h` keeps its answer when its caller is refused, and no report counts the caller as covered
- [ ] `any`, `as unknown as T`, `as never`, `b as number` and a lying predicate answer as before; `@ts-nocheck` is refused by the real commands
- [ ] The number of accepted functions that the rule costs in the corpora, measured with the code; the list of our own expectations that change, each with its reason
