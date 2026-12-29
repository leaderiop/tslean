---
id: T-P6-605
title: "An answer that the checker does not give is never read as harmless, and the order of the questions changes no result"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-29T05:06Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/test/a-node-without-an-answer.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/asked-before.ts"
  - "packages/front/test/fixtures/missing-answers/**"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/test/order-of-questions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-605 — An answer that the checker does not give is never read as harmless

> **Filed 2026-12-29T05:05Z under PROTOCOL §16** (O1) by obj-O1-rev-430, on the coordinator's order, from the review of T-P6-461/497/498. For a506a7f575ffdb1ad, after T-P6-593 and before T-P6-359. Reviewer: obj-O1-rev-430. Normal since instruction 1 is answered: no answer that has to exist was missing in 39,251 calls.

## Goal
Where the checker gives no symbol, no declaration, no signature or an empty list, the front end refuses or names an entry. It never accepts on that ground. The TSIR of a program does not depend on the order in which the checker was asked.

## Why
The adapter (`tsapi.ts`) gives a missing answer as `undefined` or `[]`. `certain` throws when the checker panicked, but not when it answers "none". A rule that reads "none" as "nothing to worry about" accepts a program that it did not understand.

**No false result is known.** What was measured with the checker alone, TypeScript 7.0.2, one fresh session for each order:

| Program and questions | Answers that depend on the order |
| --- | --- |
| well typed, signatures asked only at calls and `new`: 24 projects and one file of overloaded and generic calls, nine orders | 0 of 156,771 and 0 of 10,674 |
| the same file, signatures asked at every node | 57 of 10,674 |
| not well typed (TS7006), the row below | 1 name |

- **A signature asked at a node that is no call spoils the later answers.** The parameters of the functions around it become `any`, and their members have no symbol. All callers of `resolvedSignature` that I read hand it a call or a `new`, but the adapter takes any node.
- **The first report of this risk was too strong.** It named 193 and 2,071 differences. The script had asked for signatures at nodes that are no calls, and its file had type errors.
- The search looked at names and their types, not at the TSIR, and at a sample of the projects.

The overloaded call with the member. `k` of `z.k` has no symbol when it is asked in source order, and one when it is asked from the end:

```ts
type A = { readonly k: "a"; readonly v: number }
type B = { readonly k: "b"; readonly v: string }
function two(f: (x: A) => number): number
function two(f: (x: B, z: A) => string): string
function two(f: (x: never, z: never) => number | string): number | string { return typeof f === "function" ? 1 : "s" }
export const p = two((x, z) => x.v + z.k)
```

TypeScript reports TS7006 for it, so it is refused today: TSL-E001, and TSL-E002 with `noImplicitAny` off.

## Instructions
1. List every rule of the front end that reads "no symbol", "no declaration", "no signature" or an empty list from the checker as harmless, or as a ground to accept. Each has to refuse, or name an entry, when the answer is missing. Where "none" is a true answer (a type without properties), the list says why. A rule that can accept wrongly is repaired here; add its file to `touches`.
2. Extract each program of the sample twice, with the declarations asked in opposite order, and compare the TSIR. Give a program where the outcome changes, or state that none was found and how it was searched.
3. The overloaded call above is a row: refused, in both orders.
4. `resolvedSignature` of the adapter does not ask the checker at a node that is no call. It fails loudly there, with a row.

## Acceptance criteria
- [x] The list of instruction 1 is in the handoff, with the answer for each rule
- [x] Each repaired rule has a row in which the answer is missing
- [x] The two orders are compared on the sample, with the number of programs and declarations
- [x] The overloaded call is refused in both orders
- [x] A signature asked at a node that is no call fails loudly
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T12:11Z · obj-O9 · in-progress → review
- Head: f6b4189fd on `tsl/T-P6-605`, from 94fe210e1. T-P6-606 lands before it (agreed with ab8aa09ce4c03d8c2), then it is rebased.
- Did:
  1. `contain` in `tsapi.ts` has a third argument without a default: what of the checker's answer is no answer although there has to be one. Such a miss counts as a panic, so `certain` throws it and the declaration is refused (`TSL-E241`, "the checker gave no answer to ..."). The rules that ask are unchanged, but for one (`addedIterator` in `member-sources.ts`: a written constraint that is not given).
  2. A name has a symbol. The exceptions are a member that the type of its holder does not list (of an `any`), and a name whose type is an error: a label, the name of a tuple's element, and a name that TypeScript does not find in a line whose error is silenced (that one keeps its `TSL-E213`).
  3. `resolvedSignature` throws at a node that is neither a call nor a `new`. It is a bare error, a defect of ours, so nothing swallows it.
  4. Tests: `missing-answers.test.ts` and `order-of-questions.test.ts`. The probe of `lower-panic-sweep.ts` can now also make the checker give no answer without a panic.
- **Instruction 1, how the list was made:** not only by reading. Each line of `packages/front/src` that asks the checker (a row of `lower-panic.test.ts` holds that list against the source) was run over the fixtures of the panic sweep with the answer "none": its first read, repeated for every later one, and its last read. 1,390 runs. Where the result was then accepted, or accepted as something else, the line is a rule of the list. 76 lines were. After the repair 17 are left.
- **The 59 that now refuse** (line numbers of 94fe210e1):
  - `symbolAt`: `lambda.ts:205`, `member-symbols.ts:16`, `regex.ts:52`, `stmt.ts:1012`, `module-init.ts:1513`, `mono.ts:776`, `origin.ts:57`, `collect.ts:197`
  - `typeAt`: `call-flows.ts:998`, `lib-call.ts:41`, `narrowing.ts:41`, `collect.ts:204`, `map-type.ts:370`, `map-type.ts:461`, `naming.ts:726`, `naming.ts:743`, `naming.ts:839`; `typeOfSymbol`: `map-type.ts:539`, `structural.ts:303`; `nonNullable`: `naming.ts:343`
  - `canonicalSymbol`: `module-init.ts:1985`; `declarationsOf`: `module-init.ts:1986`, `classes.ts:376`, `collect.ts:143`, `naming.ts:491`; `primaryDeclaration`: `lambda.ts:207`, `regex.ts:53`, `classes.ts:300`; `sourceFileOf`: `module-init.ts:1987`, `classes.ts:301`, `naming.ts:498`
  - `unionParts`: `constant-value.ts:36`, `narrowing.ts:119`, `spread-merge.ts:91`, `module-init.ts:1440`, `:1638`, `:1975`, `:2652`, `map-type.ts:371`, `naming.ts:335`, `naming.ts:744`
  - `resolvedSignature`: `claimed-results.ts:405`, `arguments.ts:36`, `module.ts:2450`; `parameterType`: `call-flows.ts:999`, `module.ts:1453`, `:1454`, `:2645`, `structural.ts:797`; `rest`: `arguments.ts:39`, `lib-call.ts:49`, `structural.ts:786`; `parameters`: `arguments.ts:40` (a signature with a rest parameter and an empty list contradicts itself)
  - `isAssignable`: `call-flows.ts:298`, `map-type.ts:1314`; `admitsUndefined`: `naming.ts:300`; `aliasTypeArguments`: `structural.ts:615`; `stringLiteralText`: `constant-value.ts:37`; whether a type is a tuple or an array: `narrowing.ts:47`
  - `parentSymbol`: `origin.ts:72`, `classes.ts:388` (a member that something declares has a parent); `baseConstraint`: `member-sources.ts:212`
- **The 17 that stay.** "None" is a true answer there, and the checker gives no sign by which a wrong one could be told. Each case is a program that type-checks:
  - `callSignatures`, at `lib-call.ts:43` and `structural.ts:557`; `constructSignatures`, at `structural.ts:558`: a record cannot be called, and a function is no class
  - `indexInfos`, at `call-flows.ts:539`, `collect.ts:252`, `structural.ts:187`: a record without an index signature
  - `properties`, at `effect.ts:539`, `spread-merge.ts:23`, `brand.ts:49`, `collect.ts:445`, `map-type.ts:538`, `map-type.ts:1144`, `structural.ts:188`: `const none = {}`, an interface or a class without a member
  - `parameters`, at `module.ts:1452`, `module.ts:2581`, `structural.ts:788`: `(): number => 1`
  - `typeSymbol`, at `structural.ts:110`: a tuple has none, nor has the type of `e?.payload` in `optional-list-of-unknown/input.ts:39`. A class, an interface and a mapped type without a symbol are refused.
- **What keeps it so:** `contain` does not compile without the rule. A query whose rule is not "always" has to be a row of `MAY_BE_NONE`, with a reason and a place that has nothing; the rows are held against the source of `tsapi.ts`. A question to the checker outside `contain` turns a row red, but for nine named helpers that run inside it.
- **Does it happen?** Over all 695 projects of the repository (1,798 files): 39,251 calls, none without a signature; no expression without a type; no declaration that did not resolve; no name without a symbol but the exceptions of point 2. So no program on main is known to be accepted wrongly.
- **Instruction 2:** 694 of the 695 projects extracted twice, the second time from a checker already asked for the symbol and the type of every node and the signature of every call, from the last node to the first: 36,170 declarations, 26,247 of them accepted, 2,503,799 questions. No outcome changes. In 4 projects the variants of a tagged union that comes from an Effect schema, and the places of their records, stand in another order: `fixtures/tsconfig.json`, `front/.../schema-union-text-mapper`, `translate/.../schema-nested-record`, `translate/.../schema-tagged-struct`. Nothing else differs in them. T-P6-619 repairs it. Left out: `translate/.../shared-types`, whose types have 2^31 nodes when written out. `front/.../no-prototype-deep` threw in my comparison and was not compared.
- **Instruction 3:** the overloaded call is refused in both orders, with `noImplicitAny` on and off (`order-of-questions.test.ts`).
- Nothing lost: `compare-outputs --package front` 0 of 711 programs changed, 1 new. The census of qadi is byte for byte the committed one, and `tsl-census --corpus generality --check` (tempo, zod and the others) exits 0. These ran one commit before the head; the last commit only joins two module variables into one.
- Acceptance at the head: `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `check-plan --touches-diff` (8 paths) and `affected-tests` exit 0; `tsc` exits 0; `missing-answers`, the panic tests and `src-memo-order`: 613 of 613. One commit earlier 56 test files of the front package, 3,966 of 3,966. No full check was run (§9.2).
- Probes: 54 mistakes by hand, 52 found. The two survivors: a list of exceptions that another condition already covered (now removed), and the type of a written type argument in `typeArgumentsOf`: when it is lost, the match over the parameter types answers, or nothing does, which refuses.
- Deviations: none of the instructions. `packages/front/src/lower/expr/member-sources.ts` was added to `touches`.
- Regenerated artifacts: none.
- Flakes: none. An own scratch comparison did not end (it wrote the 2^31 nodes out); it was ended by hand and is not in the branch.
- Next: the reviewer is a868d9042a7000864.

### 2026-12-29T12:35Z · obj-O9 · review → review
- After the review of a868d9042a7000864, which approves the code at f6b4189fd.
- One sentence above is too strong: "the checker gives no sign by which a wrong one could be told". The declaration in the source is such a sign. The reviewer compared the lists of members, parameters, call and index signatures with the source in 594 fixture projects, 51,816 checks, and they never differed.
- Open for the joined tree: main has `predicateOf` and `primitiveType` (T-P6-592). A signature whose declaration writes a type predicate has to give one, with a row; an inferred one goes to `MAY_BE_NONE`; `primitiveType` always answers. Then the panic sweep, `missing-answers` and the range-diff from f6b4189fd.
- Next: rebase after gate E, behind T-P6-606 and T-P6-608.

### 2026-12-29T14:12Z · obj-O9 · review → review
- Head: 7bf163c59 on `tsl/T-P6-605`, rebased onto 7bbdbda60 (behind T-P6-606 and T-P6-608). Main has only plan commits since.
- Range-diff from f6b4189fd: commits 2 and 4 are the same, 1 and 3 changed in the rebase, 5 is new.
- New in commit 5:
  1. `predicateOf`: a signature whose declaration writes a type predicate (`x is T`, `asserts x`) has to give one, and an `x is T` has to give its type; otherwise the declaration is refused. This holds for the signatures of one object type. That of a union is made by the checker, which may truly give none. A predicate that the checker finds in a body stays without a sign.
  2. `primitiveType` always has to answer.
  3. `a-node-without-an-answer.test.ts`: the checker gives no symbol, type or signature for one node, whoever asks and however often, one node after the other. Nothing refused may then be accepted.
- The sweep with the answer "none", again on the joined tree: 1,660 runs. 15 lines are left where the result differs without a refusal (17 before). Two are new in the list, both in code that came with main: `constructSignatures` at `module-init.ts:2789` (`isFunction`, a value that is no class) and `properties` at `member-order.ts:76` (an empty record). Both rules are `MAY_BE_NONE`, where "none" can be true. At the second the first recorded difference is a thrown internal error, not an accepted program.
- Checks at the head: `compare-outputs --package front` 0 of 731 programs changed, 1 new; the front tests selected for it 4,247 of 4,247; `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `check-plan --touches-diff` (9 paths) and `affected-tests` exit 0. In the last, the three cases of `evaluate-decision.differential.test.ts` fail as the listed known failures (the effect version of ../qadi). No full check was run (§9.2). The censuses were not run again after the rebase.
- Next: a868d9042a7000864 reviews the range-diff, then a7951d5ea849e3dc6 lands it.

### 2026-12-29T14:19Z · obj-O1-rev-430 · review → done (head 7bf163c59)

- **Did**: read the range-diff from f6b4189fd (two commits "=", the differences of the other two are main's new code in `tsapi.ts`) and commit 5 whole: `predicateOf`, `primitiveType`, the test that silences the checker at one node.
- **Acceptance**: the rules are listed with the answer for each; each repaired rule has a row; the orders were compared; the overloaded call is refused in both orders; a signature at a node that is no call fails loudly.
- **The two new lines of the "none" sweep** are accepted as `MAY_BE_NONE`: `constructSignatures` in `isFunction` (`module-init.ts:2789`), as most types have none, and `properties` at `member-order.ts:76`, where a record without a member has no order.
- **Tree**: 7bf163c59 on 7bbdbda60; main has only plan commits since. The task file is main's, with this entry.
- **Recordings**: none changed.
- **Probes**, on this head: the checker without an answer at one node, 2,113 runs over 38 programs, and at one place of our code, 1,425 runs over 25 programs. Nothing refused is accepted. Four entries that stay say more than before. The entries that go (`a:cast.1`, `a:trust-1`) speak of a function that is refused with and without the fault.
- **Mutants**: none by me on this head; 54 by obj-O9, the two survivors were judged at f6b4189fd.
- **Commands**: `npx tsc -p packages/tsconfig.json` 0; missing-answers, a-node-without-an-answer, order-of-questions, member-order, src-memo-order, lower-panic and the tests of predicates 436 passed.
- **Not run by me**: `compare-outputs` (0 of 731 changed) and the 4,247 selected front tests, both by obj-O9; the whole front suite; the censuses, which nobody ran after the rebase; `pnpm check` (deferred to the sentinel, §9.2).
- **Limits**: a wrong "none" where `MAY_BE_NONE` stands is not seen. 51,816 comparisons with the source in 594 projects found none (at f6b4189fd).
- **Valid for**: this head, and one more move if range-diff shows only "=" and no recording, report or digest changes.
- **Baseline-only**: no
- **Regenerated artifacts**: none
- **Flakes**: none
