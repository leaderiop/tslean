---
id: T-P6-73
title: "Regular expressions: `String#matchAll` (an iterator of match arrays) and a function replacement of `replace`/`replaceAll` through the modelled engine"
phase: P6
lane: front
status: review
owner: wf110-impl-T-P6-73
claimed_at: 2026-12-18T05:52:53Z
size: M
priority: normal
depends_on: [T-P6-44]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/test/regex.test.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Regex.lean"
  - "lean/TsLean/Tests/Regex.lean"
  - "packages/front/test/regex-match-all.test.ts"
  - "packages/front/test/fixtures/regex-match-all/**"
  - "packages/translate/test/regex-match-all.test.ts"
  - "packages/translate/test/fixtures/regex-match-all/**"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009, ADR-EL-015]
evidence: []
ccr: CCR-EL-340
---

# T-P6-73 — `String#matchAll` and a function replacement through the modelled engine

> **Found by:** T-P6-44's implementer (wf108-impl-T-P6-44, 2026-12-18), PROTOCOL §6 step 5. T-P6-44 runs `RegExp#exec`,
> `String#match`, `String#search` and `String#replaceAll` (a `g` literal, string replacement) through the engine of
> T-P6-07 and carries a match array as `(string | undefined)[]` (`REGEXP_MATCH_ARRAY_TYPE`). Its Instructions also list
> `String.matchAll:regexp` and `String.replace:regexp:fn`; both need a carrier T-P6-44 does not build, so they stay the
> opaque external there and are filed here.

## Goal

`s.matchAll(re)` (ECMA-262 §22.1.3.14, RegExp.prototype[@@matchAll] §22.2.6.9) and `s.replace(re, fn)` /
`s.replaceAll(re, fn)` with a function replacement (GetSubstitution's function branch, §22.1.3.19 step 9 / §22.2.6.11
step 14.k) run the engine, each with its claim level stated and DRT rows against Node.

## Why

- `matchAll` returns a `RegExpStringIterator`: TSIR has no iterator value type, so the call stays the opaque external.
  Its uses in practice are `for (const m of s.matchAll(re))`, `[...s.matchAll(re)]` and `Array.from(s.matchAll(re))`,
  each of which can be lowered to the list of every match array (the `allMatches` loop of `lean/TsLean/Regex.lean`)
  without an iterator value.
- A function replacement calls user code once per match with `(match, p1, …, pn, offset, string)`, a capture that did
  not participate passed as `undefined`: the callback's arity and the per-match call protocol are not modelled.

## Instructions

1. `String.matchAll:regexp`: decide in the handoff whether the result is admitted only where it is consumed at once
   (`for…of`, spread, `Array.from`) as a list of match arrays, refusing any other use (the iterator value escaping).
   The `g` flag is required (a `TypeError` otherwise, §22.1.3.14 step 2.b.iii); the regular expression is cloned
   (`lastIndex` of the argument untouched).
2. `String.replace:regexp:fn` / `String.replaceAll:regexp:fn`: the callback's parameters are the match, the captures
   (`string | undefined`), the offset and the string; a callback declaring fewer parameters takes a prefix. Model it
   through the callback machinery of the array forms (`CallShapeFacts.callbacks`).
3. DRT every row against Node on generated inputs (non-BMP, lone surrogates, undefined captures), as
   `packages/translate/test/regex-match.test.ts` does.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/regex-match-all.test.ts packages/translate/test/regex-match-all.test.ts` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0; the handoff lists the groups that moved
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- The match array's `index`, `input`, `groups` and `indices` properties (T-P6-44 refuses their reads `TSL-E214`).
- Named groups, lookbehind, `\p{…}`, the `v` flag (`TSL-E247`).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-18T07:00Z · wf110-impl-T-P6-73 · in-progress → review
- Did (claim c8a235c33, CCR-EL-340; hub packages/front/src/lower/expr.ts shared 1/2, hub packages/tsir/src/builtins/forms.ts shared 1/2, hub packages/translate/src/facade.ts shared 1/2; touches amended ca1926fb6 +packages/tsir/test/regex.test.ts):
  - Decision (Instructions 1): `s.matchAll(re)` is admitted only where its iterator is consumed at once, as the iterable of a `for…of` or the operand of a spread in an array literal (through parentheses). There `matchAllCallType` (`packages/front/src/lower/expr.ts`) types the call `REGEXP_MATCH_LIST_TYPE` (`(string | undefined)[][]`, new in `forms.ts`) and the new form `String.matchAll:regexp` (a literal with `g` at the call only, `globalLiteralAtCall`, the rule of `replaceAll`) emits `TsLean.JsString.matchAllRegExp` (the match array of every match, `allMatches`). Every other use keeps the checker's iterator type, which no form accepts: the iterator as a value or a second pass (`TSL-E102`, its `[Symbol.iterator]` member), no `g` / a `g` constant (`TSL-E102`), a spread into a rest parameter (`TSL-E214`). `Array.from(s.matchAll(re))` is NOT admitted: `Array.from` has no form on main, so it stays the opaque external whose `Iterable` parameter cannot be related (`TSL-E305`); admitting it needs an `Array.from` form first (not filed: no corpus use, see census below). matchAll writes no argument (a clone, §22.2.6.9): it is not a `LASTINDEX_FREE_FORMS` member and no `REGEX_ARGUMENT_WRITERS` member.
  - Instructions 2: `String.replace:regexp:fn` / `String.replaceAll:regexp:fn` (`forms.ts`, rows in `es/string.ts`, both `LASTINDEX_FREE_FORMS` in `catalogue.ts`) emit `TsLean.JsString.replaceRegExpFn` / `replaceAllRegExpFn` (`lean/TsLean/Regex.lean`): every match found first, then the replacer called per match with `TsLean.JsString.ReplacerCall` (match array, position, string), as §22.2.6.11 does. The replacer is NOT modelled through `CallShapeFacts.callbacks` (deviation 1): its arity is free (a prefix of match, captures, position, string), so the facade row (`replacerRow`, `facade.ts`) adapts the program's replacer: each declared parameter `i` is read at its kind by `ReplacerCall.str/opt/num c i` (`replacerParamKind`, shared by the form and the row): `string` (fails the model on an undefined capture, the position or a missing argument), `string | undefined`, `number` (the position only); a zero-parameter replacer is applied to `()`. A rest parameter, any other parameter type (an unannotated `any` included) or a non-string result is no form's call (opaque external, `TSL-E313` on a literal). A throwing replacer makes the call throw its error (DRT row `throwOnB`).
  - Lean: `matchAllRegExp`, `ReplacerCall` (+ `str`/`opt`/`num`), `replaceRegExpFn`, `replaceAllRegExpFn`; guards in `lean/TsLean/Tests/Regex.lean` (each expected value Node's).
  - Spec: EL-COMP-012 revision 1.11 §6.1 (table rows, the T-P6-73 paragraph, §14 narrowed), `spec/README.md` 1.341 CCR-EL-340. No new diagnostic code, no TSIR schema change.
  - Tests: `packages/front/test/regex-match-all.test.ts` (+ fixture: admitted uses, every escaping use, replacer kinds and refusals, writes), `packages/translate/test/regex-match-all.test.ts` (+ fixture: 13 functions x 78 inputs = 1014 rows, non-BMP, lone surrogates, undefined captures, empty matches under `g`/`gu`, a throwing replacer; every row a `#guard` against a fresh Node run; a control guard rejected), `packages/tsir/test/regex.test.ts` (new T-P6-73 block; T-P6-07's two form tests updated: a function replacement is now the `:fn` form, and the row's last reason is the `:fn` form's, so the source/lastIndex rules are shown on a function-replacement call), catalogue golden regenerated (`TSL_UPDATE_CATALOGUE_GOLDEN=1`: matchAll/replace/replaceAll rows carry the new forms). `packages/translate/test/regex-match-all.test.ts` joins `SPAWNING_TESTS` (Lean probe; membership-only hunk).
- Acceptance:
  - `npx vitest run packages/front/test/regex-match-all.test.ts packages/translate/test/regex-match-all.test.ts` → exit 0, 8 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, then `--check` → exit 0. Groups that moved: none. The census files are byte-identical (git status clean on `.reports/tsl/census/generality/`); TSL-C3 unchanged (std-semver 30/89, tempo 19/148, zod 21/288). The corpus has no matchAll and no annotated replacer (tempo `parts.ts:39` passes a non-literal pattern and an unannotated replacer, `any` parameters: still opaque).
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer).
- Cheap gates (final tree): `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs` ok · `node scripts/check-plan.mjs` exit 0 (756 valid, warnings only) · `node scripts/check-plan.mjs --touches-diff T-P6-73` exit 0 (19 paths inside) · `node scripts/check-lean-axioms.mjs TsLean` clean · `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (331 registered, 331 cited) · `npx vitest run tests/vitest-projects.test.ts packages/translate/test/regex-match-all.test.ts` exit 0 (10 passed) · `lake build TsLean.Tests.Regex` exit 0.
- Pre-review gate (whole suites, after the last source change ce05628bd): `npx vitest run packages/tsir` exit 0 (2083 passed); `npx vitest run packages/translate` exit 0 (200 files, 3298 passed); `npx vitest run packages/front` exit 0 (176 files, 8927 passed). Check-steps, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 88-census-generality-fresh.
- Tree: code tree 32ec67209 at 47c39f411 (before this handoff commit); base main ca1926fb6.
- Baseline-only: n/a for the implementer (no full run, §7).
- Probes (implementer mutations, each hand-applied and reverted; `mutation → killing test`):
  - forms.ts matchAll: receiver guard removed → regex.test.ts "String.matchAll:regexp: …"; argument guard removed → same; g-literal guard removed → same; result guard removed → same; `globalLiteralAtCall` `.includes("g")` dropped → same + replaceAll fn test.
  - forms.ts replacer: receiver guard removed → regex.test.ts T-P6-07 replace test; pattern guard removed → same; not-fn guard → regex.test.ts source-rule test; rest guard → "String.replace:regexp:fn: …"; parameter-kind guard → T-P6-07 replace test; result guard → "String.replace:regexp:fn: …"; replaceAll fn g-literal guard → "String.replaceAll:regexp:fn: …"; `replacerParamKind` str / num / opt `none` / opt payload branches each removed → "replacerParamKind …" or the replace tests; `:fn` forms out of `REGEX_ARGUMENT_FORM_IDS` → T-P6-07 replace test; `:fn` forms out of `LASTINDEX_FREE_FORMS` → source-rule test.
  - expr.ts `matchAllCallType`: never types → front "matchAll in a for…of head …"; member check dropped → same (splitLoop keeps split's own type); parentheses not skipped → same (loopParens); for-of branch removed → same; spread branch removed → same; array-literal check dropped → front "every other use …" (restSpread).
  - facade.ts: zero-parameter `()` dropped → translate "the front end records …" (+ Lean); `opt` reader → `str` → translate DRT test; reader index shifted → translate DRT test.
  - Regex.lean: `matchAllRegExp` g check → `true`, `ReplacerCall.str` undefined capture → empty, str at the string → fail, `opt` at the position → none, opt at the string → none, opt beyond → fail, `num` elsewhere → 0, `replaceRegExpFn` ignores g, `replaceAllRegExpFn` g check → `true`: each → a `#guard` of `lean/TsLean/Tests/Regex.lean` (lake build fails).
  - Survivors, justified equivalent on every reachable input: `globalLiteralAtCall`'s `pattern.form === "RegExp.literal"` (the only libCall of the regular-expression type at `args[0]` is `RegExp.literal`); `matchAllCallType`'s `ref.owner`/`ref.placement` checks (only `String#matchAll`, an instance member, exists); its `parent === undefined` return (a call always has a parent); `String.matchAll:regexp` in `REGEX_ARGUMENT_FORM_IDS` (`globalLiteralAtCall` already requires a literal at the call, the `fresh` source); the facade row's refusals (replacer not `fn`, a parameter of no kind, no `lean`/`types`): the form has accepted the call with the same `replacerParamKind`, and both FACADE callers pass `lean` and `types`. One survivor removed instead: the three new forms were first in the front's synthesized-site set `REGEXP_ARGUMENT_FORMS`; removing them changed nothing (their parameters are `RegExp` and the replacer type, no protocol record), so they were taken out (ce05628bd).
- Regenerated artifacts: `.reports/tsl/census/generality/**` unchanged; `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` regenerated (rows' forms). TSIR goldens, Lean corpus, digest: not touched (steps 72/74/75 green).
- Hubs: no other active task holds expr.ts, forms.ts or facade.ts on main (ca1926fb6): `hub packages/front/src/lower/expr.ts: clean`, `hub packages/tsir/src/builtins/forms.ts: clean`, `hub packages/translate/src/facade.ts: clean` (no co-holder branch to merge-tree against). Edits are local: new forms, rows, functions and a new entry of the `typed` chain in `lowerCall`.
- Flakes: none. Loads during the runs 13-61 (the load-24 guard was respected for the claim).
- Evidence: this branch; DRT rows in `packages/translate/test/regex-match-all.test.ts`.
- Deviations: (1) Instructions 2 says to model the replacer "through the callback machinery of the array forms (`CallShapeFacts.callbacks`)": that machinery fixes a form's callback arity (`expected` or `expected - 1` parameters); a replacer's arity is free (a prefix of n + 3 arguments, n the capture count), so the replacer is adapted in the facade row from the TSIR `fn` type (the rest bit is on it) and read through `ReplacerCall`. (2) `Array.from(s.matchAll(re))` is not admitted (no `Array.from` form; see Did).
- Open: none.
- Next: reviewer runs §9; the train runs `pnpm check`. DRT mutation not applicable (no change to the DRT harness or `scripts/drt-mutation.mjs`).

