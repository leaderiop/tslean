---
id: T-P6-308
title: "A false `!` inside an optional chain gives `undefined` in Lean where Node throws: `o?.a[0]!.b`, `o?.a.find(p)!.toString()`"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T13:02Z
size: S
priority: critical-path
depends_on: [T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/src/expr/assume-cast.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/model-run/expr/assume-cast.ts"
  - "packages/translate/src/model-run/evaluation.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/fixtures/nonnull-in-chain/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "fixtures/README.md"
  - "packages/translate/src/chain-link.ts"
  - "packages/translate/test/nonnull-in-chain-values.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "packages/translate/src/operations.ts"
  - "packages/translate/test/operations.test.ts"
  - "spec/changes/CCR-EL-441.md"
kpis: [TSL-S2]
adrs: []
evidence: ["commit 9f1d970e7", "commit 669a348c2"]
ccr: CCR-EL-441
---

# T-P6-308 — A false `!` inside an optional chain gives `undefined` in Lean where Node throws: `o?.a[0]!.b`, `o?.a.find(p)!.toString()`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A `!` that is false is a fault inside an optional chain, as it is outside one.

## Why
```ts
o?.a[0]!.b                            // o = { a: [] }: Node TypeError, Lean undefined (a:nonNull.4)
o?.a.find((x) => x > 5)!.toString()   // o = { a: [1] }: Node TypeError, Lean undefined (a:nonNull.1)
```
The chain and the `!` share one nil in the emitted term, so a nil of the element reads as a nil of `o`.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. Red first: both programs, a `!` in the middle and at the end of a chain, on a call result, on an index and on a field.
2. Keep the two nils apart: only a nil of a `?.` receiver short-circuits the chain; a nil under `!` faults.
3. A true `!` and a chain with no `!` emit the same Lean as before.

## Acceptance criteria
- [x] both programs fault in Lean on the inputs above and equal Node on inputs where `!` is true
- [x] `npx vitest run packages/translate/test/nonnull-in-chain.test.ts packages/translate/test/nonnull-in-chain-values.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T18:28Z · wf198-impl-T-P6-263 · plan amendment (PROTOCOL §6 step 5)
- Paired with T-P6-384: `chainIndexD` (`chainIndex({ a: [] })`) extracts since T-P6-263 and shows the same wrong value. Claim both and merge both; the fix here makes its row right.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/optional-chain.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/field.ts`, `expr/index-read.ts`, `expr/assume-cast.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T13:02Z · obj-O1 · claimed with T-P6-384 (slice of O1)
- The way: the `!` of a chain takes the receiver of its last link apart. A nil receiver skips the chain, as before; with a receiver that is there, a nil under the `!` is the same model failure as under a `!` outside a chain. A chain with no `!` is not touched. `touches` narrowed to that.

### 2026-12-27T16:00Z · obj-O1 · in-progress → review (with T-P6-384, on fcc25970b: O5 with T-P6-352)
- **Red**: `middle(a) = a?.b!.c` at `{ xs: [], s: "", full }` was `none` in Lean by `rfl`, and Node throws a TypeError; so `o?.a[0]!.b` at `{ a: [] }`, `o?.a.find(p)!.toString()` at `{ a: [1] }`, and from inside the program `chainIndex({ a: [] })`.
- **The rule**: the value of a chain is one option, which does not say whether the chain was skipped or the member was nil. A `!` in a chain tells them apart where the last link under it reads its receiver (`chain-link.ts`): a nil there skips the rest, and with any other value the `!` is the unwrap it is outside a chain, a model failure on a nil. The emission (`emitChainAssertion`) and the evaluation of constants (`evalAssumeCast`) use the same link. `f?.(x)!` asserts the result of the call; the front end puts the `!` into the branch that calls. A `!` whose link cannot be found is refused (TSL-E500).
- **Neighbours, 47 functions over real Lean and Node** (`nonnull-in-chain-values.test.ts`), each with the receiver absent, the claim true and the claim false: field, element, character, `find`, `Map#get`, a key, two and three `!` in one chain, `!!`, `null` and both nils, a chain in the argument of a link, a receiver with effects read once, a receiver that a predicate widens, a tag, a literal, `typeof`, `??`, `try`, a `switch`, a spread; and constants that are evaluated while the module loads.
- **Lost**: `TABLE?.[k]!.c`, where the read is a choice between the members of a constant that may be absent (`chosen`, TSL-E500). It gave the skipped chain for a false `!`. (`nullUnder`, a member that may be `null` read through `?.`, was refused before for that read, and is.)
- `expected-failures.json`: the keys `T-P6-308` and `T-P6-384` are gone.
- Mutants by hand: 22 on this code, 17 killed. The five left: the test that the link was found, for a reader that would take the receiver otherwise (no program does; it refuses), the memo of the receiver (`??=`; nothing reads it twice), the `use` handed on to the receiver in both readers (the plain path does the same), and the link set to `undefined` before each `!` outside a chain. Four things that no program told apart are removed: the comparison of a copied receiver, its own type, a receiver of an `extCall`, and the assumption given to the read. Without the front half, `record-tsir --check` fails.
- Evidence, on this tree: `npx tsc -p packages/tsconfig.json` → exit 0. The tests of this change, `mutation-expr*`, every `*chain*` test, `unsound-programs`, `false-theorems`, `construct-coverage`, `import-layers-translate`, `unsound-programs-open-tasks` → 445 passed; `vitest-projects` fails on the two lines of O5 and T-P6-352 that are on their way. `gen-corpus-lean.mjs --check` → 158 files byte-identical. `compare-outputs.mjs --base fcc25970b` → `4 of 630 programs changed; 1 new`: `n01.ts` of the unsound programs, seen from its three projects, and the fixture of the first test. A chain with no `!` keeps its text.
- Deviations: `touches` amended on `main` (039fd61b0). Deferred: `pnpm check` (§9.2).
- Next: review. Then T-P6-401.

### 2026-12-27T15:26Z · obj-O1-rev-308 · review of 4d08f2366: approved with the repairs of this commit (with T-P6-384)
- **Programs of my own**, about 110 functions over real Lean and Node, and 22 constants evaluated while the module loads: no wrong value. fcc25970b gave wrong values for the same programs in some 60 calls. Where Lean fails and Node answers, the `!` is false and nothing follows it (`a?.f!`, `a?.f! ?? 7`, `a!?.b`, `f?.(n)!`); fcc25970b fails there too.
- **Lost and not named, repaired**: a chain whose link is a call of a built-in with no body in the model (`a?.s.codePointAt(i)!.toFixed()`, `a?.s.split(",").pop()!.trim()`) was refused. `linkReceiver` takes the receiver of an `extCall`.
- **`TABLE?.[k]!.c`, repaired**: the refusal is not needed. The front end puts the `!` on each member the key may name. fcc25970b was right there for a true `!`.
- Still refused: `f?.(n)!!.c`, a second `!` that claims nothing more (`twiceCalled`).
- Mutants: the 5 living ones live here too and change no value. Of 14 more, 13 are killed; the one left repeats the bindings of the receiver, and the front end refuses each receiver with an effect that I tried.
- Evidence on this tree: `npx tsc -p packages/tsconfig.json` → exit 0; 28 test files, 437 passed; `record-tsir.mjs --check` → 418 recordings are what the front end gives; `compare-outputs.mjs --base fcc25970b` → `4 of 630 programs changed; 1 new`.
- Deferred: `pnpm check` (§9.2). The merge waits for O5 and T-P6-352.

### 2026-12-27T16:20Z · obj-O1 · the last lost program, and a second look at the lines of the review (status review)
- **`f?.(n)!!.c` is back.** `lowerNonNull` reads what is under every `!` of a row (`underNonNull`), so `x!!` is `x!` wherever a `!` is read: rows `twiceCalled`, `twiceChosen` and `thriceMiddle`, each with the receiver absent, the claim true and false. `assertsInChain` no longer asks for a second `!`: there is none in TSIR. With `underNonNull` taken out, the four rows with a doubled `!` are refused.
- **The six lines of the review for `TABLE?.[k]!.c` are right.** A key that names no member reaches the failing arm of `literalUnionKeyedRead`, which is no `field` and keeps its own assumption; each member is claimed at its own link, so a nil beside a member that is there does not fail for it; an optional member of the literal is refused before. The line for an `extCall` takes the receiver as for a `libCall`.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0; `record-tsir.mjs --all` → 1 written, 1 dropped, the recording of this test; the test of this task and the tests of the front end about casts, assumptions and chains → 12 files, 438 passed.

### 2026-12-27T15:45Z · obj-O1-rev-308 · ec1fdfe52: approved
- 27 more functions, 117 calls in Node and in Lean: `(a?.b!)!.c`, `((a?.b!)!)!.c`, `a!?.b!!.c`, `(f?.(n)!)!.b!.c`, `(TABLE?.[k]!)!.c`, and a `!` after `as` and `satisfies`. 111 agree. In the other six Lean fails and Node answers `undefined`: each has a false `!` that the chain does not continue (`a!?.b`, `(a?.b!)?.k`), as before the task.
- The front end lowers two `!` with nothing between them as one, so `chain-link.ts` no longer asks for a cast under a `!`. Parentheses between the two keep both, and end the chain.

### 2026-12-27T20:38Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the guard that lists who imports from `convert.ts`; `expr/assume-cast.ts` does now.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O1-rev-308, in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
- `nullUnder` is refused by the exactness check now (`TSL-E305`, T-P6-425), before the translator; its row says so.

### 2026-12-28T07:41Z · obj-O1-rev-401 · the landing with T-P6-429
- T-P6-429 notes which expression adds which Lean names, and it would have named the operations of a receiver twice below a `!` in a chain (`a[i + 1]?.b!.c`): at the receiver and at the `!`, which writes its text. `OperationLog.here()` notes them at the `!` as those of the receiver. Rows in `operations.test.ts` and `nonnull-in-chain-values.test.ts`, each red without its part.
- **review: approved**, obj-O1-rev-430: no name lost its place over 17,642 recorded declarations; twelve programs of its own.
- Deviation: `packages/translate/src/operations.ts` and its test were edited before they were in `touches` on main (§6 step 3 asks for the other order). No active task held them; amended on main in the same landing.
