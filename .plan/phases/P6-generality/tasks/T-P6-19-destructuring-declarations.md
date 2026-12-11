---
id: T-P6-19
title: "Destructuring `const`/`let` declarations (`const [a, b] = e`, `const { x, y } = o`, holes and nesting) lower to one binding per name through a single evaluation of the initializer"
phase: P6
lane: front
status: done
owner: wf43-impl-T-P6-19
claimed_at: 2026-12-11T00:24:40Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/fixtures/destructuring-declarations/**"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/destructuring-declarations.test.ts"
  - "packages/translate/test/fixtures/destructuring-declarations/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-287
---

# T-P6-19 — Destructuring `const`/`let` declarations lower to one binding per name through a single evaluation of the initializer

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E230` *destructuring declarations bind several names* (census rank 44: 1 declaration, compare-versions 1; the census counts a declaration's first refusal only, so later destructurings are masked).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A local `const`/`let` declaration whose name is an array or object binding pattern lowers to a fresh temporary holding the initializer (evaluated once) followed by one binding per name, read by index (array pattern, holes skipped) or by property (object pattern), recursively for nested patterns, with the same refusals the equivalent hand-written reads would get.

## Why

`packages/front/src/lower/stmt.ts` refuses every non-identifier declaration name (`TSL-E230` "destructuring declarations bind several names — declare each binding separately"). Destructuring a pair or a split result is ordinary TypeScript.

Evidence (`ts-lean extract --project … --json`; probes in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/utils.ts#compareStrings` (L35): `const [ap, bp] = forceType(tryParse(a), tryParse(b));` → `TSL-E230`. `compareStrings` is the element comparison of `compareSegments`, which `compareVersions` calls.
- `compare-versions@497a7e0` `v:src/satisfies.ts#satisfies` has `const [a, b] = range.split(' - ', 2)` and `const [v1, v2, v3, , vp] = validateAndParse(version)` (a hole), masked today by `TSL-E208`.
- Probe: `const [ap, bp] = forceS(a, b)` with `forceS: (a: string, b: string) => string[]` → `TSL-E230`; the same body with `const t = forceS(a, b); const ap = t[0]; const bp = t[1]` gets past the declaration (and stops at the next construct, `TSL-E212`, T-P6-20).

## Read first

- `packages/front/src/lower/stmt.ts` (the variable-declaration lowering and the `TSL-E230` site)
- `packages/front/src/lower/expr.ts` (element and property reads: what `t[0]` on an array, a tuple and a string lowers to, and its option type under `noUncheckedIndexedAccess`-free typing)
- spec 008 row `TSL-E230`
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer

## Deliverables

- the lowering of array and object binding patterns in local declarations (including holes, nesting, and a `let` pattern)
- tests, including a Node agreement test, and the narrowed `TSL-E230` row
- the regenerated census

## Instructions

1. Lower `const <pattern> = e` to `const $t = e` (a synthesized, collision-free name, see T-P2-51) and, for each name in source order, `const name = <read of $t>`; an array pattern element reads `$t[i]` by its position (holes advance the index), an object pattern element reads `$t.key` (a renamed `key: name` too).
2. The type of each binding is the checker's type at the binding name; the read must lower exactly as the hand-written read would (a tuple member, an array element whose type the checker gives as `T` although JavaScript may yield `undefined` past the end: keep the existing rule for `xs[i]` and say in the handoff which it is).
3. Keep refused, located, with a registered detail: a default value in a pattern (`[a = 1]`), a rest element (`[a, ...rest]`, `{ a, ...rest }`: R-Exact for objects), a computed key, and destructuring of an iterable that is not an array or tuple (it runs the iterator protocol).
4. Parameters with a binding pattern (`function f([a, b])`, luxon's "parameter of <name> has no simple name") stay out of scope unless the same lowering covers them at no extra cost; say so in the handoff.

## Acceptance criteria

- [x] array, object, nested and holed patterns extract and agree with Node; the refused forms stay refused with their detail — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] `v:src/utils.ts#compareStrings` (compare-versions) no longer carries `TSL-E230` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t19` (codes listed in the handoff)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- The initializer is evaluated once: never re-lower `e` per name (a call with a side effect or a throw would run twice).
- An array pattern on a `string` reads code units by index, not code points (ADR-EL-009), and destructuring a string uses its iterator (code points): refuse a string initializer rather than get it wrong.
- The synthesized temporary must not collide with a source name (T-P2-51).

## Out of scope

- Destructuring assignment (`[a, b] = [b, a]`) and `for (const [k, v] of …)` heads unless they reuse this lowering for free
- Parameter defaults (`TSL-E230` *parameter `<name>` has a default value*, luxon)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/destructuring-declarations.test.ts`, `packages/front/test/fixtures/destructuring-declarations/**`, `packages/front/test/lower-stmt.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/destructuring-declarations.test.ts`, `packages/translate/test/fixtures/destructuring-declarations/**`

### 2026-12-11T02:40Z · wf43-impl-T-P6-19 · in-progress → review
- Did: `packages/front/src/lower/stmt.ts`: a `const`/`let` declaration whose name is an array or object binding pattern lowers to `let l:pat' = e` (immutable, `freshSynthesizedLocal`, T-P0-61's `'` ids: no source name collides; a source `pat` beside it is `l:pat`) and, per name in source order, `let name = <read>`; a nested pattern reads its value into a temp of its own (`l:pat'#2`, …) and recurses. An update/assignment that is the whole initializer is hoisted first (T-P0-61), as for a name. The forms are checked before the initializer (`refusePatternForms`, first in source order, located at the element/key). `packages/front/src/lower/expr.ts`: `patternReceiver` (array/tuple for an array pattern; a record or union, not an enum, for an object pattern), `lowerPatternElementRead` (`{k:"index", arr: $t, index: lit i}` typed at the binding name), `lowerPatternPropertyRead` (`{k:"field", optionalChain:false}`, with the data-class member refusal of `lowerPropertyAccess`); `uncheckedIndexReadType` takes the "use takes absent" decision as a thunk (unchanged for `xs[i]`). A receiver whose type the mapper refused keeps the mapper's refusal (`TSL-E101` for `[number, unknown]`), as the hand-written `const t = e` would.
- Instruction 2 (which rule): the existing `xs[i]` rule, unchanged. A tuple member is read as it is (projection `pat'.1`). An ARRAY element with `noUncheckedIndexedAccess` on is the checker's `T | undefined` (an option); with it off it is refused `TSL-E246` like `const a = xs[i]` (a declaration's initializer never takes the absent value), unless the element type already admits `undefined`. compare-versions `compareStrings` is the off case.
- Instruction 4: destructuring parameters (luxon "parameter of <name> has no simple name"), `for…of` heads, `catch` bindings and module-level destructuring stay out of scope: the parameter lowering binds a parameter id and has no statement prefix to put the temp in, so it is not free. Destructuring assignment untouched.
- Tests: `packages/front/test/destructuring-declarations.test.ts` (25: TSIR of the destructured form equals the hand-written `const pat = e; const a = pat[i]` byte for byte after span removal for a tuple, a holed array, an object with renamed/optional/quoted keys, and U+FEFF/lone-surrogate keys; one call for `mk(n)`; `let` mutability; nested temp ids; 12 refused forms with line, column and detail under both flag settings; pattern refusal before an initializer refusal; the flag-off E246 rule; the fixture project: data-class member `TSL-E401` as by hand, a two-member string enum is not a record, a hoisted assignment initializer). `packages/translate/test/destructuring-declarations.test.ts` (4: 45 rows Lean `#guard` vs fresh Node, tuples, arrays with holes past the end, objects, nested, `let`, a throwing initializer (Node throws 7, Lean `.error (.thrown 7)`), source `pat` beside the temp; emitted-shape checks for one evaluation; a control guard that must fail). Added to `SPAWNING_TESTS` (rule (d)).
- Acceptance:
  - `pnpm vitest run packages/front/test/destructuring-declarations.test.ts` → exit 0, 25 passed; `npx vitest run packages/translate/test/destructuring-declarations.test.ts` → exit 0, 4 passed (the Node agreement)
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t19` → exit 1 (as on main: other declarations refused); `v:src/utils.ts#compareStrings` refused `TSL-E246` (main: `TSL-E230`), at L35 (the element `ap`); other compare-versions outcomes unchanged (compare TSL-E214, operatorResMap E244, allowedOperators E305, assertValidOperator E205, compareVersions E313, satisfies E208, semver E208, validateAndParse E205, isWildcard/tryParse extracted, forceType E219, compareSegments E103, validate/validateStrict E208)
  - `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0. Group "TSL-E230 destructuring declarations bind several names" (rank 45): 2 declarations before (std-semver@f834d02 2, tempo 0, zod 0), 0 after (the row is gone). std-semver: `formatComparator` (was E230) and `formatRange` (was E217 through it) are now extracted end to end; `testComparatorSet` (was E230) is now E217 (it calls the refused `testComparator`), so the E217 group keeps 1 declaration with that example. std-semver extracted 17 → 19, end to end 20/89 → 22/89; TSL-C3 9.35 % → 9.73 % (49 → 51 of 524). Code table: TSL-E230 43 → 41 (std-semver 7 → 5). Control compare-versions: E230 1 → 0, flag column noUncheckedIndexedAccess 0 → 1 (compareStrings E246). No other group moved.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (283 registered, 283 cited); CCR-EL-287 reserved at claim, EL-COMP-008 1.66 (TSL-E230 row narrowed, Change History cites it), spec README 1.287
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (step 88 module also exit 0)
  - `pnpm check` → deferred to §9 step 5 (reviewer / train)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (645 valid; the stale-tracker warning is by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/destructuring-declarations.test.ts` exit 0 (11).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 121 files, 7725 tests. `npx vitest run packages/translate` → 151/152 files, 1 failure: `tuples.test.ts` row 11 (`const [a, b] = t` expected TSL-E230; it is now lowered) — fixed (row moved to the emitted positions with an assertion), `npx vitest run packages/translate/test/tuples.test.ts` → 16/16. Check-steps one module at a time: 71-census-freshness exit 1 first (qadi.json stale: `renderCases` E230 → E213, it now stops at the pre-existing "callee fieldsClause does not resolve"), regenerated with `node --experimental-strip-types scripts/tsl-census.mjs` against the unchanged pin, then exit 0; `node scripts/qadi-census.mjs --out .reports/pilot` → no change; 71-tsir-determinism 0; 72-tsir-goldens 0 (51 byte-identical); 73-assumptions 0; 74-corpus-lean 0 (138 byte-identical); 88-census-generality-fresh 0.
- Tree: base f58ae25c (main at claim); see the branch head.
- Baseline-only: n/a (no full check run by the implementer, §7)
- Probes (implementer mutations, each applied alone, `.tmp`-free script in the private dir): 24 run, 24 killed, 0 survivors. M1 rest guard removed → restD/objRestD; M2 computed/numeric key guard → computedD/numericD; M3 default guard → defaultD/objDefaultD; M4 nested form check → nestedRestD; M5 array receiver guard → strD/setD/mapD; M6 object receiver guard → arrayObjD + enum fixture; M7 hole skip in form check → holesD; M8 hole does not advance → holesD equivalence + Lean rows; M9 temp mutable → tupleD/holesD equivalence; M10 flag-off rule bypassed → flag-off E246 test; M11 pattern read takes absent → same; M12 enum holder admitted → fixture enumPattern; M13 tuple receiver dropped → tupleD; M14 refused-type guard removed → refusedTypeD (E101); M15 data-class member check removed → fixture readMessage E401; M16 key read as API `.text` → loneD (U+FEFF key); M17 initializer update not hoisted → fixture assignedInit; M18 patterns not routed → tupleD; M19 object pattern not a pattern → objD; M20 nested not destructured → nestedD; M21 let names immutable → letD; M22 optionalChain true → objD; M23 index off by one → tupleD + Lean rows; M24 `xs[i]` takesAbsent → false → flag-dependent-types.test.ts. Two `bug()` guards (a declaration name that is neither an identifier nor a pattern; a pattern declaration without an initializer; a key with no static name) are unreachable on type-valid TypeScript (the grammar requires an initializer; `refusePatternForms` admits only identifier/string keys).
- Regenerated artifacts: `.reports/tsl/census/generality/**` changed (above); `.reports/tsl/census/qadi.json` changed (one declaration's first code); TSIR goldens and Lean corpus unchanged (no corpus fixture has a local destructuring); digest not an input.
- Flakes: none.
- Evidence: `.reports/tsl/census/generality/report.md`, commits on `tsl/T-P6-19-destructuring-declarations`.
- Deviations: (1) touches amended (§6.3; no active task touches them): `packages/front/test/internal-error-sweep.test.ts` (its "local of a destructuring" callee kind expected the declaration refusal TSL-E230; now lowered, the row runs like "local of a property read"), `packages/translate/test/tuples.test.ts` (audit row 11), `.reports/tsl/census/qadi.json` (check-step 71 refresh rule). (2) `spec/README.md` (CCR register, §8) and the `SPAWNING_TESTS` entry in `vitest.config.ts` (owner decision 2026-12-01) are outside `touches` by rule. (3) An object pattern requires a record or union receiver: `const { length } = xs` (array, string) and an enum value are refused TSL-E230 where the hand-written `xs.length` lowers; conservative, because a built-in property or a detached method read needs the property-access node's origin. (4) The temp's Lean name is `pat'` (`«pat'#2»` for a nested one), as T-P0-61's `upd'`.
- Open: none filed. Destructuring parameters and `for…of` heads remain TSL-E230 (luxon); a follow-up could reuse `destructure` with a statement prefix.
- Next: reviewer: §9 step 5 / train; the census and qadi.json regenerate after rebase if main moved them.


### 2026-12-11T02:20Z · wf43-rev-T-P6-19 · review → in-progress (changes requested)
- Reviewed: branch head a977167b on main f58ae25c (main has not moved). Diff read against Deliverables, Out of scope, Pitfalls and §7; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1 to 4 accepted: the touches amendments overlap no active task (`node scripts/check-plan.mjs` reports no V9), the README CCR row and the `SPAWNING_TESTS` entry are outside touches by rule, and the record-or-union receiver of an object pattern is a conservative refusal.
- Acceptance re-run (reviewer):
  - `npx vitest run packages/front/test/destructuring-declarations.test.ts packages/translate/test/destructuring-declarations.test.ts` → exit 0, 29 passed
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t19r` → exit 1 (other declarations refused, as on main); `v:src/utils.ts#compareStrings` is `TSL-E246`, and no `TSL-E230` appears in the output
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 51/524, 9.73 %)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (283 registered, 283 cited)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (the stale-tracker warning is expected on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/destructuring-declarations.test.ts` → 11 passed.
- Throwaway probes, Lean `#guard` against Node with the fixture's flags, all agree: a destructuring `for (let [i, m] = … ; …)` initialiser (the temp rides in the loop state), `as const` tuples, a temp in a lambda and in a block (`pat'#2`), a `let` pattern reassigned inside a `for…of` body, and a nested `let [[a, b], c] = m` with `a` and `b` reassigned. An object pattern over a discriminated union reading a non-tag field gets the translator's `TSL-E500`, the same refusal a hand-written `u.v` gets.
- Reviewer mutations (each applied alone; tests: the two new files, `tuples.test.ts`, `internal-error-sweep.test.ts`):
  - R8 temp name `pat'` → `pat`: killed (front temp test)
  - R25 temp `mutable: true`: killed (the four hand-written equivalence tests)
  - R26 object key read from the binding name instead of `propertyName`: killed (objD, loneD, nested, flag-off)
  - R9 `ctx.diagnostics.push(refusal)` removed in `destructure`'s refused-type guard: survived. It is equivalent on the probed input: the program diagnostics and the outcome are identical with and without the push (`TSL-E101` at 3:54, once). Not a finding.
  - **R12 nested pattern bound with `mutable` → `false` (`stmt.ts:380`, `destructure(ctx, name, lowered, mutable)`): SURVIVED.** On `let [[a, b], c] = m; a = a + c; b = b * 2` the mutant still reports `extracted` and `emitted`, but the emitted Lean fails: `error: Variable \`a\` cannot be mutated. Only variables declared using \`let mut\` can be mutated.` The unmutated branch agrees with Node (608, 302, 98 for n = 3, 0, −2). No test covers a `let` pattern with a nested pattern, yet "nesting, and a `let` pattern" are Deliverables, and the handoff's M21 covers only the flat `letD`.
- Baseline-only: n/a (no full gate: changes requested).
- Findings (to fix before the next review):
  - [ ] F1: add a regression test for a nested `let` pattern whose inner names are reassigned. (a) Front: in `packages/front/test/destructuring-declarations.test.ts`, assert that the names bound through a nested pattern of a `let` (for example `let [[a, b], c] = m`) are `mutable: true` and that the temps stay `mutable: false`. (b) Translate: add a Node-vs-Lean row to `packages/translate/test/fixtures/destructuring-declarations/input.ts` and `ROWS` that reassigns a nested name, for example `let [[a, b], c] = m; a = a + c; b = b * 2; return a * 100 + b`. Show that mutation R12 above is killed by both.
  - [ ] F2 (optional, recommended): a destructuring `for (let [i, n] = …; …)` initialiser is now lowered too, because the `for` initialiser goes through `lowerDeclarationList`. It agrees with Node in the reviewer's probe, but no test pins it and the handoff and spec row do not mention it. Either add one row (front or translate) and name it in the TSL-E230 row and the handoff, or state that it is covered by the existing `for` tests.

### 2026-12-11T02:35Z · wf43-impl-T-P6-19 · in-progress → review
- Did (reviewer findings of 02:20Z):
  - F1 fixed. `packages/front/test/destructuring-declarations.test.ts`: new `letNestedD` (`let [[a, b], { k }] = m; a = a + k; b = b * 2; k = k - 1`) and the test "a nested `let` pattern binds its inner names mutable; every temp stays immutable" (lets in order: `l:pat'` false, `l:pat'#2` false, `l:a` true, `l:b` true, `l:pat'#3` false, `l:k` true). `packages/translate/test/fixtures/destructuring-declarations/input.ts`: new `letNested(a, b)` (a nested tuple and a nested object pattern under `let`, each inner name reassigned), run for the three PAIRS rows against Node (1086, −243, −280), plus an emitted-shape check (`let mut x/y/k`, no `let mut pat'`).
  - F2 taken (recommended option). Front: `forD` (`for (let [i, n] = t; i < n; i++) { s += i; n = n - 1 }`) and a test that the loop's `init` is `[let l:pat' immutable, let l:i mutable, let l:n mutable]`. Translate: `forPattern(a, b)` (names reassigned in the body and the update), three Node-vs-Lean rows (3, 0, −258). Spec 008: the `TSL-E230` row and the CCR-EL-287 Change History entry (1.66, this task's own entry, amended in place) now say a `for (let [i, n] = …; …)` initialiser is lowered through the same declaration list and that every name of a `let` pattern, nested ones included, is mutable. No new CCR (same task, unmerged entry).
- Mutation R12 (`destructure(ctx, name, lowered, mutable)` → `false`, stmt.ts:380), applied alone and reverted: KILLED by 3 tests — front "a nested `let` pattern binds its inner names mutable…", translate "every row agrees with Node…" (Lean: `Variable \`x\` cannot be mutated`), translate "the initializer is bound once…" (`let mut x` shape). `git diff --stat packages/front/src/lower/stmt.ts` empty after revert. No source file changed in this round.
- Acceptance / gates:
  - `npx vitest run packages/front/test/destructuring-declarations.test.ts` → exit 0, 27 passed; `npx vitest run packages/translate/test/destructuring-declarations.test.ts` → exit 0, 4 passed (51 Node-vs-Lean rows)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (283 registered, 283 cited)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (645 valid; stale-tracker warning by design on a branch)
  - Pre-review gate: `npx vitest run packages/front` → exit 0, 121 files, 7727 tests; `npx vitest run packages/translate` → exit 0, 152 files, 2877 tests
  - Check-steps: none re-run this round: the round changes only test files, a test fixture under `packages/translate/test/fixtures/` (not a corpus, census or golden input) and spec 008 prose; no lowering, translator, census or Lean input changed since the 02:40Z entry's runs.
  - `pnpm check` → deferred to §9 step 5 (reviewer / train)
- Load: `cat /proc/loadavg` 8–10 during the runs. Flakes: none.
- Baseline-only: n/a (no full check by the implementer, §7)
- Deviations: none new; all files inside touches (spec 008 already listed).
- Next: reviewer re-review; §9 step 5 / train.

### 2026-12-11T02:50Z · wf43-rev-T-P6-19 · review (approved (train))
- Re-review of the 02:35Z round (head d3a59d3e on f58ae25c), then rebased onto main e8370024 (T-P2-88: one new translate test file and plan files; no conflict), head 81a1fe80. Diff read against Deliverables, Out of scope, Pitfalls and §7; every changed file inside touches (spec/README.md CCR row and the `SPAWNING_TESTS` entry by rule); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F1 and F2 of the 02:20Z entry are fixed: the new tests (`letNestedD`, `forD`, translate `letNested`, `forPattern`) read correctly, and the spec 008 row and the CCR-EL-287 entry (amended in place, the task's own unmerged entry) name both. Deviation (no new CCR) accepted.
- Acceptance re-run (reviewer, rebased tree unless noted):
  - `npx vitest run packages/front/test/destructuring-declarations.test.ts packages/translate/test/destructuring-declarations.test.ts packages/translate/test/tuples.test.ts packages/front/test/internal-error-sweep.test.ts` → exit 0, 183 passed (pre-rebase; the rebase changed no input of these)
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t19rv` → exit 1 (other declarations refused, as on main); `v:src/utils.ts#compareStrings` refused `TSL-E246`; no `TSL-E230` in the output
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (before and after rebase)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (283 registered, 283 cited)
  - `pnpm check` → the train's full gate (§9.1)
- Reviewer mutations (each applied alone at `stmt.ts:380`, reverted, `git status` clean):
  - R12 `destructure(ctx, name, lowered, mutable)` → `false`: KILLED by 3 tests (front "a nested `let` pattern binds its inner names mutable…", translate "every row agrees with Node…", translate "the initializer is bound once…").
  - R28 → `true` (the names of a nested `const` pattern bound mutable): survived the two new files. Equivalent in observable behaviour on the probes: extraction outcomes and diagnostics identical with and without the mutant (throwaway probe: a lambda capturing nested const names, the same in a loop, a nested record name assigned through (`TSL-E314` both), a nested function-valued name called, an alias of a nested record); its consumers do not distinguish it (`ownership/external.ts` reads the init only when it is a lambda or a var, a nested name's init is always an index or field read of a temp; `receiver-mutation.ts` needs an allocation init); Lean accepts the unneeded `let mut` (every Node row still agrees). Only the TSIR `mutable` flag and the `let`/`let mut` spelling differ. Not a finding; a follow-up test could pin `const` nested names `mutable: false`.
- Pre-merge gate (§9 step 5, train):
  - `npx vitest run packages/front` → exit 0, 121 files, 7727 tests (pre-rebase; the rebase touched no front file)
  - `npx vitest run packages/translate` → exit 0, 152 files, 2877 tests pre-rebase; on the rebased tree → exit 0, 2933 tests (T-P2-88's new file included)
  - `npx vitest run tests/vitest-projects.test.ts` → 7 passed
  - check-steps, one module at a time, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`: 71-census-freshness 0 (qadi.json fresh), 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 88-census-generality-fresh 0 (pre-rebase; the rebase changed no input of them)
- Cheap gates (rebased): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (stale-tracker warning by design on a branch).
- R4: regenerated artifacts listed are the generality census and qadi.json; main moved no census input, both `--check` / step 71 fresh on the rebased tree; no TSIR goldens, Lean corpus or digest listed or changed.
- Load: 6 to 13 (1-minute) during the runs. Flakes: none.
- Baseline-only: n/a (no full gate by the reviewer: train)
- Verdict: approved (train)
train: ready

### 2026-12-11T02:30Z · wf43-train-5 · review → done
- Merge train wf43-train-5 (§9.1), carrying T-P6-19 alone. Not the reviewer of this task.
- Board: waited for train wf44-train-4 (T-P2-87) to finish and remove `.git/tsl-train` (one train at a time, §9.1), then wrote `.git/tsl-train` under the §5 lock (main cca39d21, branch head 143bfdb7, `train: ready` verified).
- Stack: detached worktree at main cca39d21; the branch's 14 commits cherry-picked cleanly (main had moved by T-P2-87 only: one new translate test file and plan files, no overlap), stack top c51dc91a. Regenerated artifacts listed are the generality census and qadi.json only (no TSIR goldens, Lean corpus or digest), and main moved no census input, so R4 regenerated nothing; check-steps 71 and 88 green in the gate.
- full gate: train wf43-train-5, `pnpm check` on the stack top c51dc91a → exit 0, "run-check: all steps passed"; vitest 3 failed | 15105 passed (15108), the 3 failures being the known `evaluate-decision.differential` KNOWN-FAILURE baseline; baseline-only: yes. Start 01:59Z at load 1.49, end 02:28Z. Main did not move during the gate.
- Branch rebased onto main cca39d21 in this worktree; its tree is identical to the gated stack top (`git diff --quiet HEAD c51dc91a`).
- Ticked: `pnpm check` exits 0. Status done.
