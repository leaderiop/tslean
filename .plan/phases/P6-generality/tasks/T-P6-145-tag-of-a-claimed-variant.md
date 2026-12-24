---
id: T-P6-145
title: "The tag of a value a type predicate narrowed wrongly (`claims(s) ? s._tag : …`) is emitted as the claimed variant's literal, a wrong value"
phase: P6
lane: translate
status: done
owner: wf149-impl-T-P6-145
claimed_at: 2026-12-24T22:06Z
size: S
priority: critical-path
depends_on: [T-P6-140]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/tag-of-a-claimed-variant.test.ts"
  - "packages/translate/test/fixtures/tag-of-a-claimed-variant/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "lean/TsLeanCorpus/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-145 — the tag of a value narrowed by a predicate that lies

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-rev-T-P6-113`, the reviewer of T-P6-113, who met it in a probe.

## Goal
The tag read of a tagged-union value that a user type predicate narrowed to a variant it is not is a model failure, as every other read of that value is, or is Node's tag; never the claimed variant's literal.

## Why
Extracted with no diagnostic, emitted with no refusal, accepted by Lean, and wrong. Measured on T-P6-113's branch against Node with `{ _tag: "B", b: 3 }` (Node answers `"B"`, the model `"A"`):

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
interface Extra { readonly more: string }
function claims(x: S | undefined): x is A { return x !== undefined }
function isMore(x: S | undefined): x is A & Extra { return x !== undefined }
export function local(s: S): string { return claims(s) ? s._tag : "n" }
export function member(t: readonly [number, S]): string { return claims(t[1]) ? t[1]._tag : "n" }
export function elem(xs: readonly S[]): string { return claims(xs[0]) ? xs[0]._tag : "n" }
export function merged(s: S): string { return isMore(s) ? s._tag : "n" }
```

`main` had the first three before T-P6-113, and `merged` for a local and a field (T-P6-42 chose the literal). T-P6-113 gives an index read narrowed to an intersection the same literal; before it, that read did not compile. The `field` case of `emitExpr` (`narrowedTag`) and `memberFieldReceiver` (`tag`) return the literal without reading the receiver. The reads of a data field go through `tsAs_<tag>` and fail in the model.

## Read first
- the `field` case of `emitExpr` (`narrowedTag`), `memberFieldReceiver`, `narrowedVariant`, `classNarrowing` (it writes the tag literal after `tsAs_<tag>` has succeeded, which is right) in `packages/translate/src/expr.ts`; T-P2-80, T-P6-42, T-P6-113

## Instructions
1. Record the wrong values red through the real compiler, for a local, a field, a tuple member, an array element and a merged record.
2. Read the tag from the declared union's value where the receiver is stored at a union, or keep the literal after the receiver was taken through `tsAs_<tag>`. The literal stays where the receiver is declared at the variant itself.
3. A tag read of a checked narrowing (`s._tag === "A" ? s._tag : …`) may keep the literal if the emitter can tell it from a predicate's. Explain each corpus file that changes.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tag-of-a-claimed-variant.test.ts` → exit 0: Node-vs-Lean rows for a predicate that tells the truth, and a model failure or Node's tag for one that lies, for each of the five receivers
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An option of a union narrowed to one variant (T-P6-140).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T22:41Z · wf149-impl-T-P6-145 · in-progress → review
- Did: `expr.ts`: new `storedUnionTag`: a tag read of a value narrowed from a place stored at the union (local, field, tuple member, element, each nil form) is `Union_X.tsTag` of the stored value, so it is Node's tag. It serves the `field` case of `emitExpr`, the intersection narrowing (the literal of `memberFieldReceiver` is gone) and `s._tag === "A"` (`typeTest tagEq`), which was folded to `true` from the claimed type: the same wrong value, not named in the task. Where no union is stored (a cast, a call, a value declared at the variant) the literal stays, after the receiver's bindings: `(s as A)._tag` and `variantOf(s)._tag` had dropped the failing cast and the throwing call. `claims(s) ? s?._tag : …`, which Lean rejected, is emitted too.
- Red first: with `main`'s `expr.ts` the probe reported 23 rows that did not evaluate to `true`, among them all five receivers of the task.
- Acceptance:
  - `npx vitest run packages/translate/test/tag-of-a-claimed-variant.test.ts` exit 0, 2 tests
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 158 files byte-identical
  - `npx vitest run packages/translate`: not run, the reviewer's (§9.2). Run instead: 49 translate test files on unions, narrowing, tags, options and `mutation-expr*`, plus `tests/vitest-projects.test.ts`: exit 0, 50 files, 453 tests, on the rebased tree
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `gen-loop-examples.mjs --check` exit 0; `node scripts/check-plan.mjs` and `--touches-diff T-P6-145` exit 0
- Tree: 99bb82e73357428ead3ae974dee1d84d8c0c2246 (before this entry); base bd2c6d424
- Baseline-only: no full check (§9.2)
- Probes: 11 hand-applied mutants, 11 killed: the stored tag not read (field) → task test; not compared (test) → task test; receiver dropped before the literal, field and test → task test; the option guard removed → narrowed-nilable-variant, nilable-chain-tag; a `?.` guard put back → task test; the name guard removed → task test and others; the receiver read at its narrowed type → task test; the nils of the place kept → task test; the bindings dropped, field and test → task test. The nine that do not concern the `?.` guard ran before that guard was removed.
- Regenerated artifacts: unchanged
- Flakes: none
- Hub `packages/translate/src/expr.ts`: clean against the T-P6-133 branch (`git merge-tree`)
- Deviations: 1. `mutation-expr-s03.test.ts` pinned the text Lean rejects for `u?._tag` on a union; the row now expects the tag (touches amended on `main`). 2. `predicate-intersection-narrowing.test.ts` pinned the literal; same. 3. A tag read of a member shared by two unions with different discriminants, whose variant records are different Lean types, is now refused (TSL-E500) as every other field read of it is (T-P6-41); the literal was emitted before.
- Open: 1. T-P6-158 filed: `k._tag === "q"` on a union discriminated by `kind` compares `kind`, also on `main`. 2. **`main` is red without this task**: `packages/translate/test/number-predicates-interpreted.test.ts` fails to load (`TypeError … reading 'Date.timeValue'`, `builders.ts:52`, an import cycle through `program.ts:5`), also with `main`'s `expr.ts`; it passed on the base of the claim. In a shared worker it made 7 `mutation-expr-*` files fail to load too, which pass without it. T-TRK-52 changed the imports of `program.ts` in between; that it is the cause is likely, not proven.
- Next: the reviewer's suite of `packages/translate` will show item 2 until `main` is fixed.

### 2026-12-24T22:50Z · wf149-rev-T-P6-145 · review → in-progress
- Verdict: **changes requested**. The rule for the five receivers is right; one regression against `main`.
- Findings:
  - [ ] **F1 (defect, regression).** A tag read or tag test whose receiver is a field read through a `?.` on a holder the checker narrowed to present is now Lean that does not type-check; `main` emits it and it is Node's tag. With `interface Holder { s: S }`: `function f(h: Holder | undefined) { return h?.s._tag === "A" ? h?.s._tag : "n" }`. The same for `d.oh?.s._tag`, `d.hs[0]?.s._tag`, a `switch (d.oh?.s._tag)` whose arms read it, `d.oh?.s._tag === "A" && d.oh?.s._tag === "A"`, and the same reads under a predicate that tells the truth. Lean: `Application type mismatch: Option.map (fun o => …) … has type Option … but is expected to have type Union_S in the application Union_S.tsTag`. Cause: `storedUnionTag` now emits the receiver `h?.s`, and the `field` case walks a `?.` with `Option.map` / `Option.bind` also when the receiver's type is no option (`if (expr.optionalChain || expr.obj.type.k === "option")`, line 919), where the literal had hidden it.
    Tried by the reviewer, not committed: with the test `expr.obj.type.k === "option"` alone on that line, all these reads give Node's value, true and lying predicate, and so do `h?.s.a` and `h?.o?._tag`, which `main` rejects in Lean too; the corpus stays byte-identical (158 files). Of 298 tests in `mutation-expr-s0*`, `tag-of*`, `nilable-chain*`, `optional*` one fails: the `va?._tag` line of `mutation-expr-s03.test.ts`, which pins such an `Option.map` on a value that is no option. Look at the `length` branch above it (line 909) for the same condition.
  - [ ] Rows for F1 in `tag-of-a-claimed-variant.test.ts`: `?.` on a parameter, a field and an element holder, read and tested, checked narrowing and lying predicate; each kills the mutant that restores the old condition.
  - [ ] **F2 (wrong value, also on `main`; fix here or file it, `T-P6-EXIT` waiting on it).** `const f = xs.find(claims); return f === undefined ? "none" : f._tag` gives `"A"` for `[B, A]`, Node gives `"B"`. The result of `find` with a predicate is typed at the variant, but the Lean value is still the union: `f.a` and `xs.filter(claims).map((x) => x._tag)` are rejected by Lean, also with a predicate that tells the truth, and only the tag read, a literal that ignores its receiver, passes. The place is the call's result, another cause than F1.
- Acceptance re-run:
  - `npx vitest run` of `tag-of-a-claimed-variant`, `mutation-expr-s03`, `predicate-intersection-narrowing`: exit 0, 46 tests
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`: 158 files byte-identical
  - `npx vitest run packages/translate`: not run, it belongs to the pre-merge gate of an approval (§9.2)
- Cheap gates: `pnpm typecheck:packages` exit 0; front hygiene ok; `gen-loop-examples.mjs --check` no stale file reported; `check-plan.mjs` 856 tasks valid; `--touches-diff T-P6-145` exit 0; tracker diff empty
- Tree: 587c8006f2d82801653d2036f97cf567da92099b; base bd2c6d424
- Baseline-only: no full check (§9.2)
- Probes: 12 hand-applied mutants of the new rule, 12 killed. About 55 probe functions run in Node and in Lean, on the branch and with `main`'s `expr.ts`: the lying predicate is right on the branch for locals, reassigned locals, closures, module constants, nested records, loops, `map` callbacks, `==`, `switch`, templates and boolean tags, where `main` was wrong; F1 and F2 are the exceptions.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1 and 2 accepted (both rows pinned a wrong or ill-typed text). 3 accepted as reported (a refusal, not a wrong value); a member shared by two unions with one Lean type was probed and is right. The destructured read and the cast: accepted, the goal allows a model failure.
- Open: the load failure of `number-predicates-interpreted.test.ts` on `main` is T-P6-159, not this task's.
- Next: F1, its rows, F2; the next review repeats §9 steps 1 to 4 on the new diff, then the pre-merge gate.

### 2026-12-24T23:05Z · wf149-impl-T-P6-145 · in-progress → review
- Did, **F1**: the `field` case decides an absent receiver by its type (aliases followed), not by the spelling `?.`: a `?.` on a receiver the checker narrowed to present is the plain read. The same condition in the `length` of a tuple (line 909 of the review) is changed too: `t?.length` of a present tuple is its arity, `length` of an optional tuple stays refused. The tag of a union value or of a declared variant is read through such a `?.` as through a `.` (`f(s)?._tag`, `a?._tag`), which would otherwise project a field the Lean record does not have.
- F1 rows: 21 fixture functions. `chainParam`, `chainField`, `chainElem` and their `…Tested` (lying predicate), `checkedParam`, `checkedField`, `checkedElem` and their `…Tested` (checked narrowing), `checkedSwitch`, `chainTwice`, `chainData`, `chainLength`: every row of these 16 fails when the old condition is restored (counted with Lean's error cap raised). The other five (`chainOption`, `chainTupleLength`, `chainCall`, `chainVariantCall`, `chainDeclared`) pass under that mutant: they cover the test of an optional field, the tuple and the tag reads above.
- **F2**: filed as T-P6-161, `T-P6-EXIT` waits on it; not fixed here (another cause, and T-P6-134 is the same missing conversion for `filter`). Its file has the forms measured: `tag`, `tested`, `chained` and `indexed` hold the constant, a data field is rejected by Lean.
- Acceptance:
  - `npx vitest run packages/translate/test/tag-of-a-claimed-variant.test.ts` exit 0
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 158 files byte-identical
  - `npx vitest run packages/translate`: not run, the reviewer's (§9.2). Run instead, on the rebased tree: 146 files (145 translate files on unions, narrowing, options, `mutation-expr*` and every one that uses `?.`, plus `tests/vitest-projects.test.ts`): exit 0, 1578 tests
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `gen-loop-examples.mjs --check` exit 0; `node scripts/check-plan.mjs` and `--touches-diff T-P6-145` exit 0
- Tree: dbc95a9175291d7300398b974a90e0f42585059b (before this entry); base 9d7284e0d
- Baseline-only: no full check (§9.2)
- Probes: 8 hand-applied mutants, 8 killed: old condition → task test, `mutation-expr-s03`; never an option → `nilable-*`, `mutation-expr-s03`, task test; alias not resolved → `mutation-expr-s03`; `?.` guard back on the union's tag → task test; on the variant's tag → task test, `mutation-expr-s03`; tuple looked up without the option's payload → `mutation-expr-s03`; refusal of the optional tuple off → `mutation-expr-s03`; both nils not read through `val?` → `nilable-*`
- Regenerated artifacts: unchanged
- Flakes: none
- Hub `packages/translate/src/expr.ts`: clean against the T-P6-133 branch (`git merge-tree`)
- Deviations: 1. Three unit rows pinned an `Option.map`, or a refusal, on a receiver that is no option: `va?._tag` and `t?.length` in `mutation-expr-s03.test.ts`, `x?.next` in `expr.test.ts` (touches amended on `main`); each now expects the plain read, and the option form keeps its row. 2. A data field of an intersection-narrowed value through `?.` (`isMore(s) ? s?.a : …`) stays refused, as T-P6-42 pins it.
- Open: none new (T-P6-158, T-P6-161 filed).
- Next: re-review of the `field` case and the new rows, then the pre-merge gate.

### 2026-12-24T23:18Z · wf149-rev-T-P6-145 · review → done
- Verdict: **approved**, merged under §9.2. F1 is fixed, its rows are there; F2 is T-P6-161, `critical-path`, and `T-P6-EXIT` waits on it.
- Acceptance re-run:
  - `npx vitest run` of `tag-of-a-claimed-variant`, `mutation-expr-s03`, `expr`, `predicate-intersection-narrowing`: exit 0, 73 tests
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` on the rebased tree: exit 0, 247 files, 3792 tests (record 3656e5cd8706edfa)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not run
- Pre-merge gate, rebased tree: static steps 10 to 13, 60, 70, 82 to 85 pass (exit 3, the partial run's pass); steps 53, 74, 75, 77, 79, 88, 89 exit 0; the eight extra test files of the wave prompt exit 0, 312 tests; `gen-loop-examples.mjs --check` exit 0; `--touches-diff T-P6-145` exit 0; tracker diff empty
- Tree: 14b89e48206bcad28e678c2e7f7f3254831d3883 (before this entry); base 84f76f178
- Baseline-only: no full check (§9.2)
- Probes: 17 hand-applied mutants of the new rule, 17 killed. 28 new probe functions (aliases of an option, both nils, a holder inside a union variant, closures, loops, a reassigned local, a record read, plain reads through `?.` on a present receiver): 26 give Node's value in Lean on all their rows, with a predicate that lies and one that tells the truth. One, `t?.[1].s` on an optional tuple, is refused (TSL-E500) by the index read, which this diff does not change. The last, a record read `r["k"]?.s._tag`, was read in the emitted text only.
- `main` moved after the gate by T-P6-151 (`spec/`, `.plan/` documents only): rebased again; `check-plan`, `check-registries`, `check-links`, `check-ccr` and `git diff --check` re-run, exit 0; nothing of the packages changed, so the suite was not repeated
- Regenerated artifacts: unchanged
- Flakes: none
- Hub `packages/translate/src/expr.ts`: clean against the T-P6-133 branch
- Deviations: all accepted. The three unit rows pinned Lean text that does not type-check, or a refusal, on a receiver that is present, and the option forms keep their rows; the data field of an intersection through `?.` is a refusal, not a wrong value.
- Open: none new.
