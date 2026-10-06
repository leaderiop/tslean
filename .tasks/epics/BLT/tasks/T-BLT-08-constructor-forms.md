---
id: T-BLT-08
title: "Constructor forms: new Map(m), new Map(entries) and new Set(s) are translated and agree with Node; other arguments are refused"
phase: BLT
lane: translate
status: done
owner: impl-T-BLT-08
claimed_at: 2026-10-05T21:37:46Z
size: M
priority: normal
depends_on: [T-BLT-07, T-CHK-06, T-FLOW-06, T-P2-55, T-BLT-17, T-CHK-21, T-FLOW-11, T-BLT-18]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/walk.test.ts"
  - "packages/tsir/test/support/positions.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/collection-constructors.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/fixtures/collection-constructors/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "lean/TsLean/Tests/GridCollections.lean"
  - "scripts/grids/collections.mjs"
  - "lean/TsLeanCorpus/**"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic/input.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/tsir-walk.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/translation.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/name-collision.test.ts"
  - "packages/front/test/throws.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: [ADR-EL-004]
evidence: []
ccr: CCR-EL-211
decision: [D-03, D-10, D-11]
findings: [C03.5, C03.11]
fulfils: [T-P2-59]
relates: [T-P0-67]
---

# T-BLT-08 — Constructor forms: new Map(m), new Map(entries) and new Set(s) are translated and agree with Node; other arguments are refused

## Goal
Three constructor forms become catalogue forms with `FACADE` rows:
- `Map.new:copy`: a `Map`/`ReadonlyMap` argument of the same key and value types, emitted as `TsLean.JsMap.copy`;
- `Map.new:entries`: an array of `[K, V]` tuples, emitted as `ofEntries`/`ofEntriesM` over keys;
- `Set.new:copy`: a `Set`/`ReadonlySet` of the same element type, emitted as `TsLean.JsSet.copy`.

`JsMap.copy` and `JsSet.copy` are identity definitions with a `@[simp]`/`rfl` lemma, and grid rows compare them with Node on insertion order, duplicate keys (last write wins) and key equality. `new Map(m)`, `new Map(entries)` and `new Set(s)` agree with Node end to end.

`new Set("ab")`, iterator arguments, other iterables and mismatched element types are refused with TSL-E205 and a detail naming the argument kind. This delivers `.plan` **T-P2-59**.

The task also completes T-BLT-06's typing note:
- `libCall.form` becomes a required TypeScript field;
- the hand-built `libCall` literals in front, tsir and translate tests carry it;
- the translator reads `expr.form` directly.

## Why
**C03.5.** `new Map(m)` is lowered to `libCall lib:es/Map#constructor` with an argument and emitted as `TsLean.JsMap.empty m`, which does not elaborate (T-P2-59). The front made the constructor id inline (`lower/expr.ts:446-455`, before T-BLT-03), and `libcall-rows.test.ts:23` exempted constructors from the row check, so nothing caught it.

**C03.11.** Two unfiled siblings, found by D-03's probe:
- `new Set(s)` over a set emits `List.map key s` over a `JsSet`;
- `new Set("ab")` emits `List.map key` over a string term.

Since T-BLT-03, all three are refused with TSL-E205, which is sound but loses coverage. This task models the faithful forms and keeps the refusal for everything else.

## Findings addressed
- **C03.5 (full):** constructors are catalogue rows with forms (T-BLT-01, T-BLT-03). The two argument forms are modelled here, with Node agreement.
- **C03.11 (full):** `new Set(s)` is modelled. `new Set("ab")` and other iterables get a located TSL-E205 with a detail.

## Decision
- **D-03 §4.**
  - Map constructor forms `Map.new` (no argument, `JsMap.empty`), `Map.new:copy` (the copy is the same value under value semantics; emitted as `JsMap.copy`, an identity def with a `rfl` lemma) and `Map.new:entries` (`ofEntries`/`ofEntriesM` over keys; needs T-P0-67).
  - Set constructor forms `Set.new`, `Set.new:array` and `Set.new:copy`.
  - "Any other argument is refused with **TSL-E205** and a detail naming the argument kind: a string, an iterator, a non-array iterable, a mismatched element type."
- **D-03 §10:** T-P2-59 is absorbed here, together with its two unfiled siblings.
- **D-10 §10:** `fulfils: T-P2-59`, owned by T-BLT-08. Claim both in one commit, merge both together, and the reviewer re-runs T-P2-59's own acceptance.
- **D-10 §6 and §7:** the translator column runs … BLT-07 → FLOW-06 → **BLT-08** → OUT-03. `lower/expr.ts` runs … BLT-06 → **BLT-08**. `Map.new:entries` needs tuples, which T-CHK-06 admits (it fulfils T-P0-67).
- **T-BLT-06's typing note.** The tightening lands here, the first BLT task ordered after every owner of the test files that build `libCall` nodes by hand (T-OUT-01, T-FLOW-01/02/04/06/10, T-BLT-02/04).

## Read first
- `.plan/phases/P2-translator/tasks/T-P2-59-map-constructor-argument.md`: the goal and acceptance criteria, reproduced below.
- `.tasks/decisions/D-03-builtin-rows.md` §4, "Inventory → Probe" (rows `new Map(m)`, `new Set(s)`, `new Set("ab")`).
- `lean/TsLean/Map.lean` (`empty` :67, `ofEntries` :139, `ofEntriesM` :144) and `lean/TsLean/Set.lean` (`empty` :30, `ofValues` :74, `ofValuesM` :81); `spec/components/015-jscollections-semantics.md` §1 (JsKey, SameValueZero), §2 (Map) and §3 (Set).
- `scripts/grids/collections.mjs` and `scripts/gen-lean-grids.mjs`: how a grid row becomes a Lean `#guard` (`node scripts/gen-lean-grids.mjs --check`).
- `packages/tsir/src/builtins/forms.ts` and `es/collections.ts` (T-BLT-01/06); `packages/translate/src/facade.ts` (T-BLT-07).
- An existing Node-vs-Lean e2e suite to copy, for example `packages/translate/test/set-has.test.ts` and its fixture.
- `packages/tsir/src/schema.ts`'s `libCall` member and `forms.ts#libCallForm` (T-BLT-06's typing note).

## Deliverables
- **`packages/tsir/src/builtins/forms.ts` and `es/collections.ts`.** The three forms get real `accepts` rules; each rejection reason names the argument kind. The rules:

  | Form | Accepts |
  |---|---|
  | `Map.new:copy` | exactly one argument of type `map` with the result's key and value types |
  | `Map.new:entries` | exactly one argument of type `array` whose element is a `tuple` of two with the result's key and value types, or a `readonly` array of such |
  | `Set.new:copy` | exactly one argument of type `set` with the result's element type |

  `Set.new:array` is unchanged.
- **`packages/translate/src/facade.ts`.** Rows for the three forms, replacing T-BLT-07's "not modelled yet" placeholders:
  - `Map.new:copy` → `TsLean.JsMap.copy m`;
  - `Map.new:entries` → `TsLean.JsMap.ofEntries (List.map (fun p => (key p.1, p.2)) xs)`, or the fallible `ofEntriesM` for number keys, exactly as `Set.new:array` chooses `ofValuesM`;
  - `Set.new:copy` → `TsLean.JsSet.copy s`.
- **`lean/TsLean/Map.lean` and `Set.lean`.**
  - `def JsMap.copy (m : JsMap α) : JsMap α := m` and `def JsSet.copy (s : JsSet) : JsSet := s`, each with `@[simp] theorem copy_eq : copy m = m := rfl`.
  - A doc comment citing ECMA-262 §24.1.1.1 / §24.2.1.1 (a copy iterates the source in insertion order; with value semantics the copy is the same value).
- **`scripts/grids/collections.mjs`.** New rows that Node evaluates:
  - `new Map(m)` over maps with several entries (order kept);
  - `new Map(entries)` with duplicate keys (the last write wins, ECMA-262 §24.1.1.1 AddEntriesFromIterable, and the key keeps its first position);
  - `0`/`-0` keys and `NaN` keys, as the `JsKey` vocabulary represents them (EL-COMP-015 §1; −0 folds into 0, ADR-EL-008);
  - `new Set(s)` order.

  `lean/TsLean/Tests/GridCollections.lean` is regenerated from them.
- **Tests.**
  - `packages/front/test/collection-constructors.test.ts`: extraction through the front. `new Map(m)`, `new Map(entries)` and `new Set(s)` lower to `libCall` with the right `form`. `new Set("ab")`, `new Set(it)` (an iterator), `new Map(iterable)` and a mismatched element type refuse TSL-E205, each with its detail.
  - `packages/translate/test/collection-constructors.test.ts` with its `fixtures/collection-constructors/**`: the Node-vs-Lean e2e, including T-P2-59's probe `(m: ReadonlyMap<string, Rule>) => new Map<string, Rule>(m).size`.
- **The typing tightening.**
  - `packages/tsir/src/schema.ts`: the `libCall` TS member becomes `readonly form: FormId | null` (required). The Schema struct stays `optionalKey` with a comment: a ≤0.2 document has no key, and `validateForms` sets it.
  - `packages/translate/src/expr.ts`: reads `expr.form` directly, never `libCallForm`.
  - The hand-built `libCall` literals in `packages/front/test/{ownership-exact,ownership-local,ownership-params,receiver-mutation}.test.ts`, `packages/tsir/test/{walk.test.ts,support/positions.ts}` and `packages/translate/test/{expr,stmt,recursive}.test.ts` get `form`: `null` for probe models (`lib:es/Probe#m`, `lib:es/Array#push`), and the real `FormId` where the test means a modelled call.
  - `libCallForm` stays exported **only** for `packages/smt/src/encode.ts`, because `packages/smt/test/precision.test.ts` builds `Math.floor` nodes by hand (cast through `unknown`) and is not in this task's `touches` (it is shared with T-RUN-02 and T-RUN-05). Its doc comment names the one remaining caller and **T-RUN-05**, which deletes it (T-RUN-05 depends on this task).
- **Spec (one CCR).**
  - `015-jscollections-semantics.md` §2/§3: the three forms, their emission and the refused argument kinds.
  - `016-construct-coverage.md`: the `NewExpression` row names the modelled constructor forms.
  - `008-tsl-diagnostics.md` (append-only): the TSL-E205 details for constructor arguments.
- **`lean/TsLeanCorpus/**`:** regenerated only if a corpus fixture uses the new forms. Otherwise `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` stays byte-identical.

## Interface
```ts
// packages/tsir/src/schema.ts (after)
| ({ readonly k: "libCall"; readonly model: LibModelId; readonly form: FormId | null;
     readonly receiver: TsirExpr | null; readonly args: ReadonlyArray<TsirExpr> } & ExprMeta)
```
```lean
-- lean/TsLean/Map.lean, lean/TsLean/Set.lean
def JsMap.copy (m : JsMap α) : JsMap α := m
@[simp] theorem JsMap.copy_eq (m : JsMap α) : JsMap.copy m = m := rfl
def JsSet.copy (s : JsSet) : JsSet := s
@[simp] theorem JsSet.copy_eq (s : JsSet) : JsSet.copy s = s := rfl
```

## Instructions
1. **Claim.**
   - Claim **together with `.plan` T-P2-59**, in one plan commit: set T-P2-59 to `claimed` with the same owner and `claimed_at`, per D-01 §3.
   - Confirm T-BLT-07, T-CHK-06, T-FLOW-06 and T-P2-55 are done. Tuples must reach TSIR, which is T-CHK-06/T-P0-67's job; check that `[string, number][]` maps to `array(tuple)`.
   - Run T-P2-59's probe on the base. It must be refused with TSL-E205 (T-BLT-03's behaviour); record the output.
2. **Grid first.** Add the Node rows to `scripts/grids/collections.mjs`, add `copy` to `Map.lean` and `Set.lean`, then run `node scripts/gen-lean-grids.mjs` and `~/.elan/bin/lake build TsLean.Tests.GridCollections` (after T-PIPE-01, use the toolchain module's discovered `lake`). The grid must agree with Node.
3. **Forms and facade.** Implement the three `accepts` and the `FACADE` rows, then add `builtins-forms.test.ts` cases, one accepted and one of each refused kind per form.
4. **Front.** `lowerCall` already refuses an unmodelled constructor with the form's reason (T-BLT-03). Check the reason texts are specific (a string, an iterator, a non-array iterable, a mismatched element type), and adjust `forms.ts` if not. Edit `lower/expr.ts` only if the refusal site needs the argument kind. Then write `packages/front/test/collection-constructors.test.ts`.
5. **E2E.** Write the Node-vs-Lean suite following `set-has.test.ts`. It must cover T-P2-59's probe with duplicate keys (for example a map built with `set("a", r1)` then `set("a", r2)`, then copied) and `size`, `get` and iteration order after the copy.
6. **The tightening.**
   - Make `form` required.
   - Run `pnpm typecheck:packages` and fix every reported literal in the listed files. If a file outside `touches` is reported, stop, check V8 against in-flight tasks, and amend `touches` under PROTOCOL §6.3.
   - Switch `translate/src/expr.ts` to `expr.form`.
   - Leave `libCallForm` for `smt/src/encode.ts` only. **T-RUN-05** owns its removal (add `form: "Math.floor"` to `precision.test.ts`'s hand-built nodes, switch `encode.ts` to `expr.form`, delete `libCallForm`); note in the handoff anything it needs beyond that.
7. **Spec** (one CCR, reserved at claim). Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
   - **`ForOfStatement` row (found by T-CHK-10).** Spec 016 says `forOf` over "arrays and strings", but the front extracts a string head and the translator refuses it (TSL-E500, "`for…of` over a `str` value has no emission (arrays and sets only)"; `packages/translate/src/stmt.ts#emitForOf`). You already edit this file: make the row true. State "arrays and sets; a string head is refused TSL-E500" (the code-unit vs code-point decision is EL-COMP-012, as for `new Set("ab")` above), or, only if you also implement it with a Node-vs-Lean row, keep "strings". Record which in the handoff.
8. **Final checks.**
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`;
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`;
   - `node scripts/gen-lean-grids.mjs --check`;
   - `pnpm check`;
   - `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/front/test/collection-constructors.test.ts` (forms and refusals through extraction);
  - `packages/translate/test/collection-constructors.test.ts` and its fixtures (Node vs Lean);
  - grid rows in `scripts/grids/collections.mjs`, which generate `GridCollections.lean` `#guard`s;
  - new cases in `packages/tsir/test/builtins-forms.test.ts`.
- **Deleted:** none (T-BLT-07 already deleted `libcall-rows.test.ts`, whose constructor exemption hid this bug).
- **Rewritten:** the hand-built `libCall` literals listed in "Deliverables" (adding `form`), with no change to what they assert.
- **Kept unchanged (regression guards):** `set-has.test.ts`, `facade.test.ts` and the TSIR goldens (`new Set()`/`new Set(xs)` over arrays are unchanged, so `Set.new` and `Set.new:array` emit exactly as before).

## Explicit deliverables added from the T-BLT-03 review

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report (`[claude-filer19]`). The Goal and Deliverables above already wire the forms; the following two are stated explicitly because the reviewer found them unwired on `main`.
- `Map.new:copy`, `Map.new:entries` and `Set.new:copy` are `FORMS` entries (`packages/tsir/src/builtins/forms.ts`) that no row lists in `forms` (only the catalogue message reaches them). This task adds them to the `Map.new` and `Set.new` rows' `forms` in `es/collections.ts`, and a test in `builtins-forms.test.ts` fails on any `FormId` that no row lists (mutation proof: drop one from its row, the test fails).
- Once the forms are reachable, the `UNREACHED` entry in `packages/front/test/lower-panic.test.ts` for the tuple branch of `call-flows.ts#elementFlow` (the `Map.new:entries` entries argument) is removed and a fixture declaration reaches it; the test's "UNREACHED entries that no longer exist" and "add a fixture declaration" assertions then hold. Coordinate with T-CHK-13/14/15, which depend on this task and also edit that file (they rebase onto this removal).


## Acceptance criteria
T-P2-59's own acceptance, verbatim (the reviewer re-runs these for the paired `.plan` task):
- [x] `new Map<string, Rule>(m)` is either translated to Lean that elaborates and agrees with Node on a few rows (duplicate keys included) or refused with a located code: `pnpm vitest run packages/translate/test/collection-constructors.test.ts` passes. It shows `new Map<string, Rule>(m)` translated, elaborating, and agreeing with Node, including a duplicate-key row.
- [x] A test that fails before the change: `collection-constructors.test.ts`'s `new Map(m)` case fails on the base commit (translated-and-agrees is expected, but TSL-E205 is observed). Record the red run in the handoff.
- [x] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [x] `pnpm check` exits 0.

This task's own acceptance:
- [x] Siblings (C03.11): `new Set<number>(s)` over a set is translated and agrees with Node. `new Set<string>("ab")`, `new Set(it)` over an iterator, and `new Map(iterable)` over a non-array iterable each refuse TSL-E205 with the argument kind in the detail: `pnpm vitest run packages/front/test/collection-constructors.test.ts` passes.
- [x] Grid: `node scripts/gen-lean-grids.mjs --check` exits 0, and the `TsLean` test build passes (check step `51-lake-tslean-tests`).
- [x] Forms: `pnpm vitest run packages/tsir/test/builtins-forms.test.ts packages/translate/test/facade.test.ts` → pass. No `FACADE` row still refuses with "not modelled yet": `rg -n "not modelled yet" packages/translate/src/facade.ts` → no match.
- [x] Tightening: `rg -n "readonly form\?:" packages/tsir/src/schema.ts` → no match. `rg -n "libCallForm" packages/translate/src packages/front/src` → no match (only `packages/smt/src/encode.ts` and `forms.ts` remain, as recorded).
- [x] Goldens and corpus: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (regenerated only if a fixture uses the new forms, with each diff explained).
- [x] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [x] Paired merge: T-P2-59 is set to `done` in the same merge commit, with a handoff entry pointing to T-BLT-08.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Map construction semantics.** `new Map(entries)` keeps the **first** insertion position of a duplicate key and the **last** value (AddEntriesFromIterable calls `set`, which updates in place). Model it with `ofEntries` exactly as `JsMap.set` folds. The grid proves it: never assume.
- **Key equality.** Map/Set keys compare by SameValueZero. The model folds −0 into 0 (ADR-EL-008), and NaN keys go through `JsKey` (EL-COMP-015 §1). The number-keyed forms use the fallible `…M` variants for the same reason as `Set.new:array` (two erased `frac` keys cannot be told apart, T-P1-21).
- **A string is iterable.** `new Set("ab")` builds `{"a","b"}` in JavaScript. It is refused here (TSL-E205, "a string"), because modelling code-unit vs code-point iteration is a separate decision (EL-COMP-012). Don't admit it silently.
- **`ReadonlyMap` arguments.** The copy form accepts `ReadonlyMap`/`ReadonlySet`, because the resolved TSIR type is `map`/`set` either way. The model id of the constructor stays `lib:es/Map#constructor` (ADR-EL-005).
- **`libCallForm` survives only for SMT, until T-RUN-05.** Deleting it here would break `packages/smt/test/precision.test.ts`, which is not in this task's `touches` (T-RUN-02 and T-RUN-05 edit it). T-RUN-05 depends on this task and deletes the accessor; T-BLT-EXIT checks that the remaining caller is exactly `smt/src/encode.ts`.

- **Extern signature consistency (added 2026-10-05, `[claude-filer21]`).** When a constructor argument is converted (copy form, element conversion) and the call still lowers to an `extCall`, a user-supplied `ext_es_*` implementation receives the CONVERTED argument. Test that the recorded external parameter types in `module.externals` are the post-conversion types, and state the expected `ext_es_*` signature for each constructor form in the handoff. Other library callback shapes that stay opaque are recorded in the BLT README "Known limits".

## Out of scope
- `new Set(string)` iteration semantics (code units vs code points), `new Map(iterator)`, `WeakMap`/`WeakSet` constructors: they stay refused (TSL-E205).
- Backward functions over the new forms: T-OUT-03.
- Deleting the parity test and adding the id-literal gate: T-BLT-09.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T01:10Z · impl-T-BLT-08 · claimed → review
- Did: `forms.ts` real `accepts` for `Map.new:copy`, `Map.new:entries`, `Set.new:copy` (and the `Set.new:array` reason) with one shared, order-independent reason per constructor naming the argument kind (a string, an iterator or other non-array iterable, a Set/Map/tuple, undefined/null/optional, a mismatched element type, a key type that is not string/number/boolean); `es/collections.ts` lists the three forms in the `Map`/`Set` constructor rows; `facade.ts` rows (`JsMap.copy m`, `JsMap.ofEntries`/`ofEntriesM (List.map (Prod.map key id) xs)` by the result's key kind, `JsSet.copy s`); `FacadeCall` receiver/result types are alias-resolved by the emitter. Lean: `JsMap.copy`, `JsSet.copy` (identity, `@[simp] copy_eq := rfl`) with ECMA-262 §24.1.1.1/§24.2.1.1 docs; grid rows in `scripts/grids/collections.mjs` (copy over every seed incl. NaN/-0 keys, frac copy, copy-then-set, Set copy) and `GridCollections.lean` regenerated (668 guards). Typing tightening: `libCall.form` is a required TS member (Schema key stays `optionalKey`, comment, one cast closing the `TsirExpr` union); `translate/src/expr.ts` and `facade.ts` read `expr.form`; `libCallThrows` reads the recorded form; hand-built `libCall` literals in 17 test files carry `form`. Tests: new `front/test/collection-constructors.test.ts` (26), `translate/test/collection-constructors.test.ts` (Node-vs-Lean, 6) with `fixtures/collection-constructors/{input,refusals}.ts`, `builtins-forms.test.ts` (constructor forms; every `FormId` is listed by a row), `facade.test.ts`, `form-migration.test.ts` (form-less `libCallThrows` test converted to a `form: null` test; `libCallForm` derivation tests kept over explicitly form-less casts), `lower-expr` (a)/(b), `ownership-exact`, `lower-panic` (+ `mapFromEntries` panic fixture). Spec: 015 rev 1.4 (§2, §3), 016 rev 1.4 (`NewExpression`, `ForOfStatement`), 008 rev 1.35 (TSL-E205 detail), spec/README rev 1.208 (CCR-EL-211).
- Acceptance (all unpiped, on the rebased tree 87a1c4b0..e38cb2fb over main 203ce6e9):
  - T-P2-59 acceptance: `pnpm vitest run packages/translate/test/collection-constructors.test.ts` exit 0, 6 passed (probe `(m: ReadonlyMap<string, Rule>) => new Map<string, Rule>(m).size` translated, elaborates in real Lean, agrees with Node; duplicate keys via a fresh-temporary `set` chain and via an entries array; -0/NaN keys; frac documented fault). RED on base: with `main`'s `packages/tsir/src/builtins` and `packages/translate/src` checked out, the front test's 7 form cases and its probe case fail (TSL-E205 observed); restored. Digest: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0, digest file unchanged (`git status` clean), claims diff against `main` (`jq '{verdict, steps, summary, register, theorems}'`) empty; `pnpm vitest run packages/cli/test/verify.test.ts` exit 0, 19 passed. `pnpm check` exit 0 (below).
  - Siblings: `pnpm vitest run packages/front/test/collection-constructors.test.ts` exit 0, 26 passed (`new Set(s)` extracted; `new Set("ab")`, `m.keys()`/`m.entries()` iterators, Set/Map as the wrong iterable, null/undefined/optional, mismatched element types each TSL-E205 with the kind in the message).
  - Grid: `node scripts/gen-lean-grids.mjs --check` exit 0; `lake build TsLean.Tests.GridCollections` exit 0; `pnpm check` runs the TsLean test build.
  - Forms: `pnpm vitest run packages/tsir/test/builtins-forms.test.ts packages/translate/test/facade.test.ts` exit 0; `rg -n "not modelled yet" packages/translate/src/facade.ts` exit 1 (no match).
  - Tightening: `rg -n "readonly form\?:" packages/tsir/src/schema.ts` exit 1; `rg -n "libCallForm" packages/translate/src packages/front/src` exit 1; remaining: `smt/src/encode.ts` and `forms.ts` (see deviation 1).
  - Goldens/corpus: `gen-tsir-goldens.mjs --check` exit 0 (48), `gen-corpus-lean.mjs --check` exit 0 (129), `gen-lean-grids`, `gen-loop-examples`, `gen-lean-tokens` `--check` exit 0: all byte-identical, nothing regenerated except `GridCollections.lean`.
  - Spec gates: registries, links, ccr exit 0 (204 registered, 204 cited). `node scripts/check-plan.mjs` exit 0; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0.
  - `pnpm check` exit 0 (`run-check: all steps passed`), ratchet "8092 tests, 0 unexpected failure(s), 3 known failure(s)" (the evaluate-decision differential). Required: the diff touches `schema.ts` and `vitest.config.ts`. Run at load 36-60. It covers the complete front, tsir, translate, smt, drt and cli suites. A first full run (before the last commit) failed 11 tests, all hand-built `libCall` literals without `form` in test files that were not in `touches` (and `name-capture`, see deviation 2); fixed, second run green.
- Tree: HEAD e38cb2fb on branch `tsl/T-BLT-08-constructor-forms` (rebased onto main 203ce6e9; main moved by plan commits only).
- Baseline-only: yes.
- Probes: 17 mutations, all KILLED: copy ignores a mismatch; entries ignores the value type; Set copy accepts any set; key-kind restriction dropped; string kind message generic; `Map.new:copy` removed from the row's `forms` (7 tests, including the new "every FormId is listed by a row"); `libCallThrows` returns null for a null form; facade entries always `JsKey.str`; entries never monadic (ofEntries instead of ofEntriesM); copy marked monadic; entries swaps the pair; `JsMap.copy := empty` (the `rfl` lemma no longer builds, the e2e and its control fail); number-keyed entries forced pure (e2e + emission test fail). Survivors: none.
- Regenerated artifacts: only `lean/TsLean/Tests/GridCollections.lean` (grid generator). Goldens, corpus, digest byte-identical. DRT: not re-run separately beyond `pnpm check` step 80 (pr), because no DRT input moved.
- Census `cmp`: not required by this task and not run; nothing under `../qadi` was touched.
- Ext signatures per constructor form (T-CHK-21/T-FLOW-06/T-FLOW-11 pitfall): none of the three forms (nor `Map.new`, `Set.new`, `Set.new:array`) lowers to an `extCall`; a constructor argument no form accepts is refused TSL-E205, so there is no `ext_es_*` for a `Map`/`Set` constructor. What a constructed value flows into is typed on the copy: `new Map<string, number>(m).get(k)` is `ext_es_Map_prototype_get_<h> {ε} (p0 : JsMap JsNum) (p1 : JsString) : JsResult ε (Option JsNum)`, and `Map#set` over a record map is `... (p0 : JsMap α0) (p1 : JsString) (p2 : α0) : JsResult ε (JsMap α0)`; pinned by `collection-constructors.test.ts` "the externals that read a constructed map receive the copy" and run in Lean with probe-defined bodies.
- Deviations:
  1. `libCallForm` keeps its derivation fallback, as the task file prescribes (Deliverables, Pitfalls): `smt/test/precision.test.ts` builds `Math.floor` nodes by hand without `form` and is outside `touches` (shared with T-RUN-02/05). The translator, `facade.ts` and all of `front/src` no longer call it (`rg` empty); `libCallThrows` reads the recorded form. The orchestrator brief said to delete the fallback; doing so breaks `smt/test/precision.test.ts` (T-RUN-05 adds `form: "Math.floor"` to those nodes, switches `encode.ts` to `expr.form` and deletes `libCallForm`, then `deriveLibCallForm` stays only for the 0.2 migration).
  2. `Map.new:entries` emits `List.map (Prod.map key id) xs` rather than the task's `fun p => (key p.1, p.2)`: the name-capture validator (`name-capture.test.ts`, T-P2-40) rejects a translator-invented binder `p`. Same value; names `Prod.map`/`id` are probed in Lean by `facade.test.ts`.
  3. Plan edits: the claim also narrowed `.plan` T-P2-59's `touches` globs (commit 2ac9bdc1): claiming it with `packages/front/test/**` made `check-plan` fail D-01 V10 against todo T-CHK-24. `touches` of T-BLT-08 amended (17 test files that build `libCall` by hand, `fixtures/panic/input.ts`, `lower-expr.test.ts`, `facade.test.ts`, `form-migration.test.ts`, `vitest.config.ts` for `SPAWNING_TESTS`). `depends_on` gained T-BLT-18: it also touches `packages/tsir/test/form-migration.test.ts` (V8). If the reviewer prefers the reverse order (T-BLT-18 depends on T-BLT-08), flip the edge in a plan commit; nothing else changes.
  4. The task's `lower-panic.test.ts` instruction (remove the UNREACHED entry for `call-flows.ts#elementFlow`'s tuple branch) is moot: T-FLOW-11 deleted `elementFlow`; no UNREACHED entry names the entries argument. A `mapFromEntries` declaration was added to the panic fixture anyway and the sweep is green.
  5. The Node-vs-Lean test observes order, `size`, `get` and `has` but not iteration order after the copy: `Map#keys()`/`entries()` iterators have no TSIR mapping (TSL-E118), `for…of` over a Map is not emitted. Insertion order is proved by the `GridCollections` rows (keys/values/entries of the copy against Node). Duplicate-key copies are built through a fresh-temporary `set` chain (a `set` on a local is TSL-E313).
  6. `ForOfStatement` row (spec 016, found by T-CHK-10): states "arrays and sets; a string head is refused TSL-E500" (no string `for…of` implemented).
- Open / gaps: (a) a mapper-refused result type (`new Map<string | number, number>`) reaches `selectForm` as a lowering Diagnostic object in `type`; `Set.new`/`Set.new:array` would accept it today (pre-existing, not new; the new forms refuse it as a mismatched element type). Worth a filed follow-up: `typeAt` in `lower/expr.ts` casts a Diagnostic to `TsirType`. (b) `Set.new:array` still does not compare the array's element type with the result's ("unchanged" per the task). (c) map keys that are string-literal unions or enums are refused by the entries form (only string/number/boolean keys build `JsKey`s).
- Next: reviewer rebases, re-runs the generators in D-11 order, `pnpm check`, then merges T-BLT-08 and T-P2-59 together.

### 2026-10-06T02:00Z · reviewer-T-BLT-08 · review (merge blocked on one plan edge, no code change requested)
- Reviewed: diff, forms/facade/Lean/grid/spec, deviations 1-6 (all accepted; deviation 1 follows the task, BLT README and T-RUN-05), real-compiler probes of every constructor shape, Node-vs-Lean differential, 15 independent mutations (13 killed by the tsir/facade/front tests, `SPAWNING_TESTS` and the panic fixture killed by their own guards; the alias `types.resolve` in `translate/src/expr.ts`/`facade.ts` survives, see gaps).
- Rebased over main a0eea8cc (T-OUT-06 landed at README 1.208): the Change History entry is now 1.209 (CCR-EL-211), revision 1.209.
- Blocker: `node scripts/check-plan.mjs` exits 1 on this branch with `unordered overlap: T-BLT-08 and T-BLT-22 both touch packages/tsir/test/form-migration.test.ts (D-01 V8)`. T-BLT-22 was filed on main after this branch's base. The fix is `depends_on: [T-BLT-08, T-BLT-18, T-P5-03b]` in T-BLT-22 (it is a todo that waits for T-P5-03b; T-BLT-08 merges first). Until it lands, check step 10 and four tests (`tests/check-plan.test.ts`, three in `tests/check-step-10-plan-lint.test.ts`) fail; every other test (8099) passes with the 3 known failures.

### 2026-10-06T11:50Z · closer-T-BLT-08 · review -> done (merged with T-P2-59)
- Rebased 4 commits over main 85260b75 (one conflict, spec/README.md Change History: kept 1.214..1.208, this task's entry renumbered 1.209 -> 1.215, revision 1.215; specs 008/015/016 revisions 1.35/1.4/1.4 are +1 over main and did not conflict; the earlier "1.209" note above is historical). Post-rebase `pnpm typecheck:packages` exit 0, no hand-built libCall literal needed a further `form`.
- Regenerated in D-11 order after the rebase: gen-tsir-goldens exit 0 (no diff), gen-corpus-lean exit 0 (no diff), `ts-lean verify --gate --digest` exit 0 (digest byte-identical; claims part jq-identical to main, sha b1139d9b), gen-lean-grids exit 0 (no diff). DRT `--profile pr` then `--profile nightly` last, both exit 0: `.reports/tsl/drt/*` unchanged, `modules` hashes did not move. `lake build TsLean.Tests.GridCollections` exit 0; `#print axioms` of `JsMap.copy_eq` and `JsSet.copy_eq`: no axioms.
- Gates: three acceptance greps exit 1 (no match); five `gen-*.mjs --check` exit 0; check-front-hygiene exit 0; check-plan exit 0 (only the expected T-BLT-08/T-P2-59 overlap warning plus stale trackers, before --write); nine `spec/scripts/check-*.mjs` exit 0 (incl. check-dod-table); `vitest run packages/{front,tsir,translate,smt,drt,cli}` exit 0, 194 files, 7962 tests; census qadi.json cmp-identical between the branch and a fresh clean main worktree (note: both differ from main's committed `.reports/tsl/census/qadi.json` because the ../qadi checkout moved since it was committed; the committed file is not touched by this task and was restored). Census wrote only ../qadi/node_modules/.cache/{tsl-census,tsl-census-e2e,tsl-probe} (known T-TRK-16).
- Full `pnpm check` on the rebased final tree (HEAD 727e5be6): exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), ratchet "8461 tests, 0 unexpected failure(s), 3 known failure(s)", step 90 ok. Load 17 at start, 104 at end (other agents). No flakes.
- Merged `--ff-only` under .git/tsl-main.lock; T-BLT-08 and T-P2-59 flipped to done together, criteria ticked, both trackers regenerated.
