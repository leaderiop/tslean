---
id: T-P6-211
title: "`xs?.[0]` is written `Option.bind` without `_root_`, so a sibling module `option.ts` that declares `bind` captures it"
phase: P6
lane: translate
status: done
owner: wf176-impl-T-P6-211
claimed_at: 2026-12-25T20:51:20Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/fixtures/cross-module-ref/core-heads/**"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/test/nested-option.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-211 — Lean core names the translator writes without `_root_`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf175-impl-T-P6-207: found by the probe of that task. Loud where it was probed: Lean rejects the module.

## Goal
Every Lean core name the translator writes is `_root_`-qualified, as the rule of T-P2-55 asks.

## Why
Lean resolves `Option.bind` inside the enclosing namespaces first, so beside a module `option.ts` (`<Parent>.Option`) that declares `bind`, the `Option.bind` that `emitIndex` writes for `xs?.[0]` is that module's function ("Application type mismatch"). The field form writes `_root_.Option.bind`. The `core-heads` test checks the heads and has no element read. `Option.getDM` in the `Unknown.hasProperty` row of `facade.ts` is written the same way.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex`, and the comment on `_root_` in the `field` case
- `packages/translate/src/facade.ts`: the row whose `fn` is `Option.getDM`
- `packages/translate/test/cross-module-ref.test.ts`: the `core-heads` block

## Instructions
1. Red first: add the element read (and the other heads found) to the `core-heads` fixture.
2. Find every core head written bare in `packages/translate/src/**`, dot notation on a value apart, and qualify it; the test must fail for a new one.
3. The corpus text changes (three files hold the form today): regenerate the corpus and the digest, and follow D-22 M1 to M5 for the DRT mutation report.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/cross-module-ref.test.ts` → exit 0, red before the fix
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node scripts/drt-mutation.mjs --check-fresh` → exit 0 after regeneration; the digest's claims part is unchanged (PROTOCOL §8 R3)
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The `?.` forms on a receiver with both nils (T-P6-207).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T21:02Z · wf176-impl-T-P6-211 · in-progress → review
- Did:
  - `expr.ts` `emitIndex` writes `_root_.Option.bind`; the `Reflect.has:unknown` row of `facade.ts` writes `_root_.Option.getDM`. The source scan finds no third dotted name.
  - `lean-names.ts`: `Except` joins `EMITTER_VOCABULARY`. The codecs write it with one component, so a module `outer.ts` that declares `Except` captured it in the codecs of `outer/inner.ts` ("Application type mismatch", measured). The rule for a name with one component is T-P2-40's: the declaration is renamed. No emitted text changes.
  - The guard, `core-name-guard.test.ts` with `support/core-heads.ts`. It holds no list of core names: it rejects every dotted name whose head has the shape of a module's namespace component, in the literals of `packages/translate/src/**` (TypeScript's scanner, substitutions included) and in the emitted corpus; the fixtures are checked in `name-capture.test.ts`. It also checks that each unqualified name a codec reads is vocabulary.
  - `core-heads` fixture: the element read of a list and of a text, `k in v`, and `outer.ts` with `outer/inner.ts`.
  - Pins of the old text updated: `mutation-expr-s07`, `nested-option`; `mutation-names-lean-names` pins the vocabulary.
- Acceptance:
  - `npx vitest run --maxWorkers=4` on 43 files, `cross-module-ref.test.ts` included (the task's tests, `mutation-expr-s*`, the tests of names, facade and codecs, the `*guard*` files) → exit 0, 944 passed. Before the source changes, the two `core-heads` tests of `cross-module-ref` failed; with the two heads rooted and `Except` not yet vocabulary, the Lean one still failed.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `node scripts/drt-mutation.mjs --check-fresh` → exit 0, corpus 6d6f888669230b27
  - `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → 1 passed (the digest is unchanged)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-211` (16 paths, all inside), `gen-tsir-goldens --check`, `gen-loop-examples --check` → exit 0 each
  - `node scripts/run-check.mjs --step` with the 17 static steps of §9.2 rule 3 → exit 3 (its pass), 17 ok
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tree: one commit on `main` b8642438e, then this entry. The 43 files and the gates ran before a rebase over one commit that changes only a task file; the digest test and the mutants ran after it.
- Baseline-only: not measured (no full check, §9.2)
- Probes: 19 mutants run, 19 killed, 0 survivors.
  - `Option.bind` bare; `Option.getDM` bare as `fn`; the same in `names` → "no literal of the translator's sources …" (the first two also → both `core-heads` tests, Lean included)
  - `_root_.Option.${combinator}` bare → the literals test and the corpus test
  - `"Option" + ".join"` (joined from two literals) → `name-capture` "over every translator fixture"
  - `Except` out of the vocabulary → "a name with one component …", and the `core-heads` Lean test
  - the guard itself: the property-name exemption off, the form-id exemption for any function or any text, backticks kept, `.lean` kept, substitutions lost, regular expressions not rescanned, comments kept, quoted names kept, locals ignored → "the source check …" or "the emitted-text check …"
- Hub: `expr.ts` with T-P6-216: clean (`git merge-tree`, before that rebase). `facade.ts`: no co-holder.
- Regenerated artifacts: unchanged
- Flakes: `nested-option.test.ts` "every row agrees with Node" failed once in a run of 6 files right after the draft moved to a `main` with a changed `lean/TsLean`; the assertion printed the warnings of the `lake build` it had started. It passed alone (load 52) and in the 43-file run (load 21 at its end). The load of the failing run was not recorded.
- Evidence: none
- Deviations:
  1. Instruction 3 (regenerate the corpus, the digest and the DRT report) did not apply: the corpus holds no bare head today, so those paths left the touches in the claim.
  2. The claim added `lean-names.ts`, the guard and three test files to the touches.
  3. The change was drafted in a detached worktree while the hub `expr.ts` was full, and applied to the branch after the claim.
- Open: the source check cannot judge a head that is itself a `${…}` or a name joined from two literals; it is found where a corpus or fixture program emits it, as the fifth mutant shows. No bare name of that kind is known.
- Next: review.

### 2026-12-25T21:11Z · wf176-rev-T-P6-211 · review → in-progress (changes requested)
- Verdict: changes requested. One defect in the code, of the cause this task fixes, and the hole in the guard that hides it. The rest of the diff is right.
- Findings:
  - [x] **F1. `Repr` and `BEq` are captured as `Except` was.** `type-decls.ts`, `shapes.ts` and `typeof-unions.ts` write `deriving Repr, BEq`; the first and the last write it in the namespace of a module. With `outer.ts` = `export function Repr(n: number): number { return n + 1 }` and `outer/inner.ts` = `import { Repr } from "../outer.ts"; export function f(x: string | number): number { return typeof x === "string" ? Repr(1) : x }`, Lean rejects the module: "No deriving handlers have been implemented for class `Repr`". The same for `BEq`; the control (`Rep`) builds. A record that holds the union (`structure … deriving Repr, BEq`) fails too. Add both names to `EMITTER_VOCABULARY` (no corpus text changes; writing them from `_root_` would change `Shapes.lean`), or say why another way is better. Add both to `core-heads/outer.ts`, with a `typeof` union and a record that holds it in `outer/inner.ts`, and run it in Lean. Update the pin in `mutation-names-lean-names.test.ts`.
  - [x] **F2. The guard for a name with one component reads the codecs only.** `freeCodecNames` looks at no type declaration, and `name-capture.test.ts` `checkModule` checks only functions and constants, so nothing reports F1: `deriving Repr, BEq, Hashable` in `typeof-unions.ts` passes `core-name-guard.test.ts`. Check every part of a module file that no other test checks (structures, inductives with their helpers, abbreviations, `deriving`), in the corpus and in the fixtures, and show that the mutant dies. The comment of `freeCodecNames` that sends the reader to `name-capture.test.ts` for "the other declarations" is then to be corrected.
- Not a finding: the oracle files write `Empty`, `String` and `IO` with one component, but they are in `<Root>.Oracle.…`, which no module can declare in (`layoutProblems` refuses the path). A scan of the emitted text of every translator fixture finds no other free name with one component.
- Filed: T-P6-242, a field named `Option`, `List`, `Bool`, `Int` or `TsLean` captures the type of the next field in its structure. Another cause (a binder of the structure), older than this task.
- Commands on 73d0d2eb8:
  - `npx vitest run` on `cross-module-ref`, `core-name-guard`, `name-capture`, `mutation-names-lean-names`, `mutation-expr-s07`, `nested-option` → exit 0, 6 files, 115 passed
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `drt-mutation.mjs --check-fresh` → exit 0; `check-plan.mjs --touches-diff T-P6-211` → 16 paths, all inside; `check-front-hygiene.mjs` → ok; tracker diff empty
  - `pnpm typecheck:packages`: not judged, its one error was in a probe file of the reviewer, since removed. The pre-merge gate was not run (no approval).
- Mutants on `core-name-guard.test.ts`: 9 run, 7 killed: `Option.bind` bare, `Option.getDM` bare, `Except` out of the vocabulary, another result type in the decoder, `Pure.pure` in the decoder, `Empty.elim` bare, `Except.toOption` bare. Survivors: `deriving …, Hashable` (F2), and another name for `Empty` in the oracle (no capture possible there; the build of the oracle judges the name).
- Deviations 1 to 3 of the implementer: accepted. `--check-fresh` and `--check` confirm that the corpus text does not change.
- Baseline-only: not measured (no full check, §9.2)
- Next: the implementer fixes F1 and F2. The next review repeats §9 steps 1 to 4 for the new diff, then the gate.

### 2026-12-25T21:39Z · wf176-impl-T-P6-211 · in-progress → review
- Did:
  - **F1.** `Repr` and `BEq` join `EMITTER_VOCABULARY`: a declaration of that name is renamed, as for `Except`. No emitted text changes. `core-heads/outer.ts` declares both; `outer/inner.ts` has a `typeof` union and a record that holds it; four rows of `cross-module-ref.test.ts` run them in Lean and in Node. The pin of the vocabulary holds both names.
  - **F2.** `freeCodecNames` is replaced. `besideDeclarations` is a module's file without the functions and constants the validator of `name-capture.test.ts` judges, so it is what is LEFT (header, structures, inductives with their helpers, abbreviations, `deriving`, codecs) and a part added later is judged without being named. `freeNames` gives the names with one component it reads; `capturableTypeNames` those that are not vocabulary. It runs over the corpus (`core-name-guard`), every translator fixture (`name-capture`) and `core-heads`.
  - The corpus holds no `deriving` clause in a module (all are in `Shapes.lean`), so `core-name-guard` also translates a module with every kind of type declaration. The mutant of F2 dies there.
  - A constructor in a pattern counts as read, where the old check took it for a binder; the type of a field with a default counts too. The validator now reports a function or constant whose text starts with no `def`, where it skipped it.
  - The wrong comment left with `freeCodecNames`.
- Acceptance:
  - `npx vitest run --maxWorkers=6` on 33 files (the task's tests, the tests of names, type declarations and codecs, the `*guard*` files), on the tree rebased onto `main` b5a2cf518 → exit 0, 565 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `node scripts/drt-mutation.mjs --check-fresh` → exit 0, corpus 6d6f888669230b27
  - `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0 (the digest is unchanged)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-211` (16 paths, all inside), `gen-loop-examples --check`, `gen-tsir-goldens --check` → exit 0 each
  - `node scripts/run-check.mjs --step` with the 17 static steps of §9.2 rule 3 → exit 3 (its pass), all ok
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
  - The DRT, digest, goldens, loop-example and static-step runs were made before the rebase, over plan commits only.
- Mutants: 24 run, 23 killed, 1 equivalent. "The vocabulary never asked" survived at first; the row with `Hashable` put in the emitted text was added and kills it. Not mutated: the new report of a text that starts with no `def`, which no fixture and no corpus file reaches.
  - `Repr`, `BEq`, `Except` each out of the vocabulary → the Lean test and the text test of `core-heads`, and the pin; the first two also → "the same in every kind of type declaration …"
  - `deriving Repr, BEq, Hashable` in `typeof-unions.ts`, and in `type-decls.ts` → "the same in every kind …"
  - another name for the kind of an `opaque`, the `Option` of a union's helper and of a `typeof` union's, its `none`, the type of a constructor, `Except` in the decoder → the same test (two of them the corpus test too)
  - the guard itself, 12: each of the four forms of a declared name, a capitalised word in a pattern taken for a binder, no pattern binders, no parameter binders, one scope for all declarations, functions kept, types left out, the vocabulary never asked → `core-name-guard`; `variable` no keyword → "over every translator fixture"
  - Equivalent: another type for `unit : Unit := ()` in `type-decls.ts`. A record without fields always has a canonical shape, so that line is never emitted in a module; the one of `shapes.ts` is in `<Root>.Shapes`, where no module declares.
- Probes: a root namespace `Repr` or `BEq` captures nothing (hand-written Lean, both `deriving` clauses under each), so `RESERVED_LEAN_ROOTS` stays as it is.
- Filed: T-P6-245, a function named like an instance Lean derives (`instReprRecord_Holder`) is declared twice. Another cause: two declarations of one namespace with one name.
- Hub: `expr.ts` with T-P6-216: clean (`git merge-tree`). `facade.ts`: no co-holder.
- Baseline-only: not measured (no full check, §9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations: none in this round.
- Open: a field that captures a later field's type is T-P6-242's; `freeNames` counts such a name as vocabulary and does not report it.
- Next: review.

### 2026-12-25T21:49Z · wf176-rev-T-P6-211 · review → done (approved)
- Verdict: approved. F1 and F2 are fixed by the general rule: the two classes are vocabulary, and the guard judges what is left of a module's file, not a list of its parts.
- Acceptance, on the branch and again in the gate:
  - `npx vitest run` on `cross-module-ref`, `core-name-guard`, `name-capture`, `mutation-names-lean-names`, `mutation-expr-s07`, `nested-option` → exit 0, 6 files, 117 passed
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `drt-mutation.mjs --check-fresh` → exit 0
- Mutants: 11 run, 11 killed.
  - `Repr`, `BEq` each out of the vocabulary; `Option.bind` and `Option.getDM` bare → `core-heads` (text and Lean) and `core-name-guard`
  - `deriving …, Hashable` in `typeof-unions.ts` and in `type-decls.ts` (the survivor of the last review); `String` for an enum's carrier; `Maybe` for the `Option` of a union's helper → `core-name-guard`
  - the guard: nothing left of the file, declared names not taken out, `deriving` not read → `core-name-guard`
- Probe (removed): an outer module that declares about 100 functions with names of Lean core, its classes and its keywords (`Repr`, `BEq`, `Except`, `Monad`, `Bind`, `String`, `reprPrec`, `ite`, `deriving`, …), and an inner one with a record, a tagged union, a `typeof` union, a recursive record, loops, `?.`, a bigint. Every declaration is emitted but one, over the depth budget and then split; Lean accepts the program. Without `Repr` or `BEq` in the vocabulary it does not.
- Pre-merge gate (§9.2 rule 3) on b7c1ce78e, rebased onto `main`:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 299 files, 4216 passed (record 40f3efdd2ae172e9)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-211` (16 paths, all inside), `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh` → exit 0 each
  - `run-check.mjs --step` with the 17 static steps → exit 3 (its pass)
  - the `*guard*` files → exit 0, 14 files, 267 passed; the 8 files the wave's prompt lists → exit 0, 312 passed
  - the digest test of `verify.test.ts` → exit 0
- `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Deviations: none of this round. The new report of a text that starts with no `def` has no mutant; accepted, it is a check of the validator that replaces a silent skip.
- Hub: `expr.ts` with T-P6-216: clean (`git merge-tree`).
- Regenerated artifacts: unchanged. Tracker diff on the branch: empty.
- Baseline-only: not measured (no full check, §9.2)
- Flakes: none
- After the gate `main` moved by plan commits only (task files and trackers): rebased, `check-plan.mjs` → exit 0; nothing else re-run.
