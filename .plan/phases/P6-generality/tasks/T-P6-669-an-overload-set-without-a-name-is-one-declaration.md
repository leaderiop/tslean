---
id: T-P6-669
title: "Signatures of a default function without a name and an implementation with one are one overload set, with one outcome"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-31T11:42Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/translate/test/overload-implementations.test.ts"
  - "packages/translate/test/fixtures/overload-without-a-name/**"
  - "packages/front/test/fixtures/panic-nameless-signature/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/packages_translate_test_fixtures_overload-without-a-name_tsconfig.json_input.ts_other.ts.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-669 — An overload set whose signatures have no name

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1-rev-262 on the coordinator's order.

## Goal
`export default function(a: string): string;` followed by `export default function g(…) { … }` gets one outcome, that of the overload set: extracted when `overloadGap` finds nothing, else one `TSL-E230` that says why.

## Why
```ts
export default function(a: string): string;
export default function g(a: string | number): string | number { return 1 }
export const u = (): number => g("x").length // `undefined` in Node
```
TypeScript takes this without an error. `overloadRun` (`lower/module.ts`) puts together neighbours of the same name, and the signature has none. So the signature is refused alone (`TSL-E230`, "has no body"), and `g` is extracted without the look of `overloadGap` at what the signature claims.

**No wrong result came out of it** (measured on a719b6c54). `g` itself is typed by its own signature and agrees with Node. Every use of it is refused `TSL-E213`: a call in the file and from another one, recursion, `map(g)`, `{ g }`, `ns.default`, a re-export, and handing it to a parameter of type `typeof g`. That is so only because the symbol's first declaration is the signature without a name. Whoever repairs that lookup makes the claim of the signature believed.

**The forms with and without `default` agree.** The report that started this said that `export default function g` with overloads is extracted where the same function without `default` is refused. That was wrong: the two programs compared had different signatures. 14 sets in three forms each (named, `default` with a name, `default` without one) had the same answer for the function. Among them were a result the body does not keep, `any` in the implementation, two overloads with different results, a type predicate and more arguments than the implementation has; each of these is refused in all three forms. The functions of the accepted sets, and their callers where the translator takes them, had the values of Node in Lean (36 functions equal, none different; four callers are refused by the translator).

## Instructions
1. A signature without a name belongs to the implementation that follows it: in a module that is right without an error of TypeScript, `export default function(…);` can have no other one.
2. The set has one outcome under the name of the implementation. A use of an accepted set resolves as a use of any other.

## Acceptance criteria
- [ ] The program above has one refusal, `TSL-E230`, which names the result that the body does not keep; no outcome for `<anonymous>`
- [ ] The same set with fitting signatures is extracted, and a call of it from its own file and from another one has the value of Node
- [ ] Rows for two signatures without a name, and for a signature with more parameters than the implementation

## Found beside it, not part of this task
- A default function without any name is extracted, and an `import g from` that calls it is refused `TSL-E213`. Too strict, not wrong.
- `(a?: unknown)` does not count as a parameter that takes `undefined`, so a set with a signature `(): number` over it is refused `TSL-E230`; and a call that omits it is refused by the translator (`TSL-E500`). Too strict, not wrong.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
