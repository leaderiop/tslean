---
id: T-P6-716
title: "The report and the docs say which values a claim holds equal, and what a function handed in must not do"
phase: P6
lane: evidence
status: claimed
owner: obj-O1
claimed_at: 2026-12-31T01:15Z
size: S
priority: normal
depends_on: [T-P6-680, T-P6-694, T-P6-764]
human_gate: null
touches:
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/support/forging-library.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/callback-arguments.ts"
  - "packages/tsir/src/function-input.ts"
  - "packages/tsir/src/index.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-716.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/verify/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-716
---

# T-P6-716 — The report says which values a claim holds equal

> **Filed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's question about the values that the model still merges after T-P6-680. The numbers are those of the branch tsl/T-P6-680, 2952ee286.

## Goal
A user who reads a proved `f x = g x` learns, on the screen and in the docs, which values of Node the claim holds equal although a caller outside the program can tell them apart. Where the claim rests on a function that is handed in, the screen says in one line what that function must not do, with the name of the parameter.

## Why
`MERGED_VALUES` (`packages/tsir/src/merged-values.ts`) lists the values that Node tells apart and that have one term in Lean. `one = two` is PROVEN for each pair.

| The two values | Told apart inside an accepted program? | By a function that the caller hands in |
| --- | --- | --- |
| 0 and -0 | no: the boundary `zeros` names the claim (T-P6-680), T-P6-683 makes them two values | yes |
| two orders of the same keys, also in a thrown object | no: `Object.keys`, `JSON.stringify`, of a spread or a list too: TSL-E305; `Object.entries`: E230; `${o}`: E219; a caught or `unknown` one: E101 | yes |
| an own key that holds `undefined`, and a missing one | no: `in`: E201; `in` on `unknown` is accepted and each call with one of the two is refused, E512; `Object.keys`, `entries`, `hasOwn`: E246; `JSON.stringify`: E305; spread over a default: E216. A default in a destructuring and `=== undefined` are accepted, and Node gives one answer for both | yes |
| two arrays or two records of one content | no: `===`, `!==`, `findIndex`, `some`: E303; `includes`, `indexOf`, `Set`: E304; `Map` key: E205; `Object.is`: E207; `==`: E200; `switch`: E235; a write that another name reads: E313. `[x].includes(y)` on `unknown` lists is accepted, and the model stops there | yes |
| two functions of one body: identity, text, `name`, `length` | no: the same codes as for two arrays; `name`, `length`: E214 | yes |
| an argument that is `undefined`, and a missing one | not asked with the full list of ways above | yes |
| a hole in a list, and an `undefined` | not asked with the full list of ways above | yes |
| two values at the type `unknown` of one kind that the model does not look into, as two bigints | not asked with the full list of ways above | yes |
| how often a function that is handed over calls another one; how often and in which order it reads what it is given | not asked with the full list of ways above | yes |
| a key that the type does not name; how a key is defined; the class that made an object; a frozen object | not asked with the full list of ways above | yes |

The last column is `f(one) === f(two)` with `f` a parameter: accepted, `false` in Node, and never `false` in Lean. The claim rests on `a:function-input.<name>.<n>`, which names each entry of the list since T-P6-694: 16 entries, 17 since T-P6-680, which took one out (the fractions) and added two (how often a function calls another one; how often and in which order it reads what it is given). `packages/cli/test/merged-values.test.ts` runs each one on both sides.

How the middle column was asked: 279 declarations through the front end, the Lean oracle and Node on 4f1b507cd (T-P6-521). Every value that the model gave equals the one of Node. It is a search over the ways named here and no proof that there is no other. A call of a package function is refused for every operand, so it answers nothing here.

What stays: the screen says of the assumption only "code outside the program behaves as described"; and that `ab () = ba ()` holds although `JSON.stringify` tells the two results apart is written for the operands of an external (EL-COMP-013 §3, T-P6-293) and nowhere for a claim.

## Instructions
1. The row of a theorem that rests on `a:function-input` says in one line, with the name of the parameter, what the function must not do. The words come from `MERGED_VALUES`.
2. A summary line says what "equal" means in a claim, from the same list, where a theorem compares values that can hold one of them. Say in the handoff how it is decided, and that it is not printed on a claim that has none.
3. `docs/getting-started.md` and EL-COMP-013 §3 say the same to a reader who writes a theorem.
4. Ask the rows that say "not asked" with the ways of the others, and fill them in.

## Acceptance criteria
- [ ] The screen names the parameter and the values, for each entry of `MERGED_VALUES`; red before the change
- [ ] A claim with no such value and no such function has neither line
- [ ] No row of the table says "not asked"
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Making any of these values two values in the model (T-P6-683 does it for -0).

## Handoff log
