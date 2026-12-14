---
id: T-P6-07
title: "Regular-expression literals: a RegExp value and its `test`/`exec` (and the string methods that take one) through the built-in catalogue"
phase: P6
lane: front
status: done
owner: wf54-impl-T-P6-07
claimed_at: 2026-12-13T13:24:15Z
size: L
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/translate/src/**"
  - "packages/front/test/regex-literal.test.ts"
  - "packages/front/test/fixtures/regex-literal/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/fixtures/regex-literal/**"
  - "lean/TsLean/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/regex.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/front/src/types.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "lean/TsLean.lean"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/unary-plus.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/fixtures/recursive/input.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/golden/tsir/manifest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - "lean/TsLeanCorpus/Apps/SchemaAliasWidening.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SchemaStructWidening.sourcemap.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-004, ADR-EL-009, ADR-EL-015]
evidence: []
ccr: CCR-EL-308
---

# T-P6-07 — Regular-expression literals: a RegExp value and its `test`/`exec` (and the string methods that take one) through the built-in catalogue

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#6** — `TSL-E208` *regular expression literal*: 25 declarations in all 3 libraries (compare-versions 4, luxon 11, zod 10) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A regular-expression literal lowers to a TSIR value of the `RegExp` built-in, and the members real code uses on it (`RegExp#test`, `RegExp#exec`, `String#match`, `String#replace`, `String#split` with a RegExp argument) have catalogue rows and translator emissions whose claim level is stated (a modelled engine, or an opaque external with a declared assumption).

## Why

The only construct gap present in all three libraries (25 declarations; version parsing, date-token parsing, format validation). `packages/front/src/lower/expr.ts` refuses every literal (TSL-E208). The catalogue already lists the RegExp members with no facade row (`packages/tsir/src/builtins/es/date-regexp.ts`). A `g`/`y` regex is stateful (`lastIndex`): `RegExp#test` on a module constant is TSL-E313 today (zod `isValidIP`), and must stay so.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `compare-versions@497a7e0` `v:src/satisfies.ts#satisfies`: Regular expressions are outside the verified subset: regular expression literal
- `luxon@4262a38` `v:src/impl/digits.js#hanidecChars`: Regular expressions are outside the verified subset: regular expression literal
- `zod@ca42965` `v:src/types.ts#base64Regex`: Regular expressions are outside the verified subset: regular expression literal

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/tsir/src/builtins/es/date-regexp.ts` (the RegExp rows and their mutation notes)
- `packages/front/src/lower/expr.ts` (the TSL-E208 site)
- [ADR-EL-015](../../../../spec/decisions/015-claim-levels-and-untrusted-z3.md) (claim levels: an opaque external makes the claim ASSUMED)
- [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md) (strings are UTF-16 code units: a regex model must match on code units, or on code points under `u`/`v`)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- a TSIR form for a regex literal (source, flags) and its lowering
- catalogue rows and translator emissions for the listed members, each with its claim level
- tests and DRT rows against Node

## Instructions

1. Decide the model in the handoff, with evidence: (a) an opaque external `TsLean.RegExp` whose operations are declared assumptions (ASSUMED claims, DRT-tested against Node), or (b) a Lean regex engine over UTF-16 code units for the flag-free, non-backreference subset (PROVEN claims). (a) first is acceptable if (b) is filed as a follow-up task; a change to the TSIR schema follows ADR-EL-004 (versioned contract) and needs a CCR.
2. Lower the literal (pattern text and flags as written) to the new TSIR form; refuse flags the model does not carry (`d`, `y`, `v` as needed), located, with a registered code.
3. Rows for `RegExp#test`, `RegExp#exec`, `String#match`, `String#replace` (string replacement only, not a function replacement unless modelled), `String#split` with a RegExp; `g`/`y` regex on a non-fresh value stays TSL-E313 (lastIndex).
4. DRT every row against Node on generated inputs, including non-BMP strings.

## Acceptance criteria

- [x] the 25 census declarations no longer carry TSL-E208 for the literal (they may carry other codes; listed in the handoff)
- [x] DRT rows for each member agree with Node — `pnpm ts-lean drt …` (or the vitest DRT test added) → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `lastIndex` makes a global regex stateful: a shared `g` regex is not a value (TSL-E313).
- JavaScript regex semantics differ from POSIX/PCRE (backtracking order, `\\d` vs Unicode digits, `^`/`$` under `m`); an engine must be DRT-tested on adversarial inputs.
- The TSIR schema change ripples into `fixtures/golden/tsir/**`: follow PROTOCOL §8 R1–R3.

## Out of scope

- The `RegExp` constructor. The census sees it under two codes because the front end refuses the two spellings at different stages: `new RegExp(…)` reaches the constructor registry (TSL-E205 *new RegExp*, 2 declarations: luxon 1, zod 1), while a bare call `RegExp(…)` resolves its callee first and stops at the ambient declaration (TSL-E213 *callee RegExp names an ambient declaration*, 5 declarations, luxon). Both are the same built-in and the census classes both as constructs (ranks 20 and 15); together they are 7 declarations, below rank 10 (10 declarations), so T-P6-02 files no task for them. A later census re-ranks them once this task has modelled the regex value the constructor would produce.
- Named groups, lookbehind, backreferences beyond what the chosen model carries (refused, located)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/regex-literal.test.ts`, `packages/front/test/fixtures/regex-literal/**`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/diagnostics.test.ts`; `packages/translate/test/**` → `packages/translate/test/regex-literal.test.ts`, `packages/translate/test/fixtures/regex-literal/**`

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).

### 2026-12-13T13:50Z · wf54-impl-T-P6-07 · claimed (scope amendment, PROTOCOL §6.3, plan commit on main)
- `touches` += `packages/tsir/src/builtins/forms.ts` (the new call forms need `FormId`s and `accepts` rules), `packages/tsir/src/builtins/catalogue.ts` (a form selected only where the member's `lastIndex` write is unobservable must not read as a receiver write), `packages/tsir/src/builtins/regex.ts` (new: the one pattern parser the front end refuses with and the translator compiles from) and `packages/tsir/src/builtins/index.ts` (its export), `packages/tsir/src/builtins/es/string.ts` (the `String#replace`/`#split` rows gain the RegExp forms), `packages/tsir/test/regex.test.ts`, `builtins-forms.test.ts`, `mutation-forms.test.ts` (parser and form tests), `packages/front/src/types.ts` (the type mapper maps `RegExp` to the regex value type; it refused it `TSL-E104`), `packages/translate/test/facade.test.ts` and `opaque-entries.test.ts` (rows and opaque-table pins), `lean/TsLean.lean` (append-only import of the new `TsLean.Regex` module), `spec/components/012-jsstring-semantics.md` and `spec/README.md` (check-step 83 `form-id` requires every `FormId` to be named in EL-COMP-012 §6; `CCR-EL-308` reserved at the claim).
- Overlap check (§3.4): no claimed/in-progress/review/blocked task lists any of these paths; `spec/README.md` Change History and the `lean/TsLean.lean` import block are append-only.

### 2026-12-13T16:40Z · wf54-impl-T-P6-07 · in-progress → review
- Did: model (b), a real engine, decided with evidence. `lean/TsLean/Regex.lean` (new) is the continuation-passing Matcher of ECMA-262 §22.2.2 over UTF-16 code units (code points under `u`), total by a fuel bound (exhaustion is `failModel .unsupported`), with `RegExp.test`, `JsString.replaceRegExp` (GetSubstitution, `$n`/`$nn` fallback) and `JsString.splitRegExp` (@@split, captures spliced). `packages/tsir/src/builtins/regex.ts` (new) is the one pattern compiler (`compileRegex`): the front end refuses with it (TSL-E247, construct and offset) and the translator emits from it; `i` is compiled into the sets (non-Unicode Canonicalize), negated classes, `.`, `s` and class escapes resolved at compile time. No TSIR schema change: the literal is a `libCall` of the RegExp constructor row, form `RegExp.literal`, args the pattern and flags texts, type the opaque `es/RegExp` (`REGEXP_VALUE_TYPE`, the `ERROR_VALUE_TYPE` precedent); new FormIds `RegExp.literal`, `RegExp.test`, `String.replace:regexp`, `String.split:regexp` (catalogue rows in `es/date-regexp.ts`, `es/string.ts`; golden regenerated). `lastIndex`: `RegExp.test` is selected only with `CallShapeFacts.regexReceiver` fresh (a literal at the call) or stateless (a `const` bound to a literal without `g`, through imports); `LASTINDEX_FREE_FORMS` makes `builtinCallOf` read that libCall as non-writing; every other receiver stays the extCall, TSL-E313 (zod `isValidIP`'s module constant included). The type mapper maps the ES lib `RegExp` (every declaration in a lib file) to the value; a member read of it is TSL-E214 (as the error value), a member write TSL-E314. The flow relation is synthesized for the `:regexp` string forms (the checker's `{ [Symbol.replace]… }` parameter type is the lib protocol, no declared record). The translator: `regex-term.ts` (balanced `Node` terms; `mentionsRegExp`), facade rows, `TsLean.RegExp` in `leanType`; the value has no tsl-value/0 codec, so a record field holding one, an oracle position and a thrown regex are refused (this fixed tempo's and zod's `lake build` in `ts-lean verify`, where a `pattern: RegExp` field had got `encRaw`). TSL-E208 retired (registered, never produced; the E237 precedent); TSL-E247 new. `packages/front/src/adapters/effect.ts`: an Effect Schema value read in code (`Schema.String.check(…)` in a function body) is TSL-E401; it met TSL-E213 once the regex inside stopped refusing first, which broke T-P5-02's "no E213 in the Effect fixtures" invariant. Spec: EL-COMP-012 §6.1 (rev 1.9), EL-COMP-008 (rev 1.78), README (rev 1.308), CCR-EL-308.
- Touches amended (§6.3, overlap checked against T-P2-64, the only other active task: none): `packages/front/src/adapters/effect.ts`, `packages/front/test/{adapter-effect,unary-plus,recursive-types,lower-panic}.test.ts`, `packages/front/test/fixtures/recursive/input.ts` (tests that pinned TSL-E208; `hasDigit` now uses a lookbehind to keep its TSL-E217 chain; the panic sweep runs over `regex-literal`, whose `certain` reads it must reach), `fixtures/golden/tsir/manifest.json`, `.reports/tsl/census/qadi.json`, the two `lean/TsLeanCorpus/Apps/Schema*Widening.sourcemap.json` (regenerated: E208 → E401). `vitest.config.ts`: SPAWNING_TESTS membership only (+ `packages/translate/test/regex-literal.test.ts`).
- Acceptance:
  - census declarations: the task's 25 were the pre-D-13 corpus (compare-versions/luxon/zod); the current generality census had 17 TSL-E208 declarations (std-semver 3, tempo 4, zod 10) → 0. Now: std-semver `isValidString` extracted, `parseRange` TSL-E247 (lookbehind), `parseOperatorRanges` TSL-E103; tempo `fixedLengthByOffset`, `normalizeLiteral` extracted, `offsetToSecs` TSL-E305 (`String#match`, T-P6-44), `iso8601Match` TSL-E244; zod's 10 format regexes TSL-E244 (the refused class `ZodString` calls `.test` on them and the module-state scan counts the catalogue write without the receiver rule: T-P6-44).
  - `npx vitest run packages/translate/test/regex-literal.test.ts` → exit 0, 5 tests; 52 functions × ~140 generated inputs plus the limit rows (> 7000 `#guard`s, real Lean, Node computed in-process), non-BMP characters, lone surrogates, line terminators; a negative control.
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0; `--check` → exit 0. Groups moved (declarations, per library): TSL-E208 *regular expression literal* 17 (std-semver 3, tempo 4, zod 10) → 0; TSL-E104 *index signature mixed with properties* 6 (tempo 6) → 0; TSL-E104 *Index signatures are outside `Record<string, V>`* 2 (zod 2) → 0; TSL-E313 *`RegExp#test` mutates its receiver, the module constant* 1 (zod) → 0 (now TSL-E217 `isValidIP`, 1, zod); TSL-E244 *… the class <name>, which is not extracted* 1 (zod) → 11 (zod); TSL-E244 *… the function <name>* 5 → 6 (tempo +1); TSL-E305 *the parameter type `{ [Symbol.match](…` 5 → 6 (tempo +1); TSL-E103 8 → 9 (std-semver +1); TSL-E100 *A value typed `any`* 22 → 23 (zod); new TSL-E201 *`in` operator* 1, TSL-E215 *`++`/`--`* 1 (tempo), TSL-E247 *lookbehind* 1 (std-semver). Extracted: std-semver 25 → 26, tempo 10 → 13, zod 5 → 5; type-only tempo 14 → 17, zod 27 → 28. TSL-C3 59/524 (11.26 %) → 65/524 (12.40 %): std-semver 27 → 28, tempo 14 → 18, zod 18 → 19; verify agrees on all three.
  - `pnpm check`: deferred to §9 step 5 (no §7 (a)/(b) exception: no `scripts/**`, `package.json`, lockfile, lake files or `schema.ts`; vitest.config membership only).
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); `node scripts/check-plan.mjs` exit 0 (688 tasks valid; the 2 warnings are the trackers, stale on a branch by design); `node scripts/check-builtin-ids.mjs` exit 0; `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/regex-literal.test.ts` exit 0 (12 tests).
  - generators: `scripts/gen-tsir-goldens.mjs` (manifest regenerated, then `72-tsir-goldens` exit 0), `scripts/tsl-census.mjs` (qadi 69 → 71 extracted / 986, 658 → 656 refused; `71-census-freshness` exit 0), `scripts/gen-corpus-lean.mjs` (two source maps; `79-source-maps` exit 0), mutation-catalogue golden (`TSL_UPDATE_CATALOGUE_GOLDEN=1`), generality census (`88-census-generality-fresh` exit 0). Re-runs byte-identical (`--check` forms).
  - pre-review gate (final tree): `npx vitest run packages/tsir` exit 0 (32 files, 2059 tests); `npx vitest run packages/front` exit 0 (137 files, 8248 tests); `npx vitest run packages/translate` exit 0 except the corpus source-map test, regenerated after that run, then `npx vitest run packages/translate/test/sourcemap.test.ts` exit 0 (24) and `regex-literal.test.ts` exit 0; translate src unchanged since. Check-steps, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`: 70-front-hygiene 0, 83-builtin-ids 0, 71-census-freshness 0 (after regeneration), 71-tsir-determinism 0, 72-tsir-goldens 0 (after regeneration), 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 76-lake-proofs 0, 50-lake-tslean 0, 51-lake-tslean-tests 0, 77-regeneration 0, 78-lean-determinism 0, 79-source-maps 0, 80-lake-oracle 0, 88-census-generality-fresh 0.
- Tree: `cf65d0415111c7532fb7fae471b1d5dd8253f07a` before this entry; base 7f462bc97 (main has since gained only the T-P6-44 filing, 862307a53).
- Baseline-only: not run (implementer; §9 step 5).
- Probes (implementer mutations, each applied, its test run, restored; 30, all killed):
  - selectForm without the lastIndex skip → front `regex-literal.test.ts` "a receiver whose lastIndex may be observed…", tsir `regex.test.ts` "RegExp.test needs a receiver…"
  - builtinCallOf keeps the receiver write → tsir "a RegExp.test libCall writes nothing…"
  - String.split admits a regex separator → front "replace and split … :regexp forms"
  - String.split:regexp admits a string separator → tsir "String.split takes a string separator…" (form's own `accepts`)
  - String.replace:regexp admits a string pattern → tsir "String.replace:regexp takes…"
  - RegExp.test admits any receiver type → tsir "RegExp.test needs a receiver…"
  - regexReceiverOf: literal not fresh → front "RegExp#test on a fresh literal…"
  - `let` admitted → front TSL-E313 test (`letTest`)
  - `g` admitted → front TSL-E313 test (`globalConstTest`)
  - non-literal initializer admitted → front TSL-E313 test (`aliasTest`)
  - isEsLibRegExp `return true` → front "the TypeScript type RegExp…" (generic interface and class named `RegExp`)
  - member read of a regex admitted → front "a member read is TSL-E214", `unary-plus.test.ts`
  - the flow relation kept for the `:regexp` forms → front ":regexp forms" (TSL-E305)
  - TSL-E247 not refused → front "what the engine does not carry is TSL-E247"
  - compileRegex admits lookbehind → tsir refusal rows `/(?<=a)b/`, `/x(?<!a)b/`
  - Effect Schema read without E401 → `adapter-effect.test.ts` (2 tests)
  - isRegExpValueType requires `origin` → `mutation-emit-types.test.ts` `{"k":"opaque"}`
  - facade `RegExp.test` → another function → translate "the front end records…", the DRT rows
  - codec field refusal removed → translate "a record holding one is a codec comment…"
  - oracle refusal removed → same test
  - thrown regex not refused → translate "the front end records…" (`throwsRegex` TSL-E509 line)
  - Lean: empty iteration accepted → `Tests/Regex.lean` (the nested-star guard); captures not reset → `resetCaps`; lookahead drops its captures → `lookCap`; undefined back-reference fails → `undefRef`; split at the previous end → the `(?:)` split guard; `$n` past the groups → `capB`; `^` ignores `m` → the multiline guard; empty match not advancing a code point → the `(?:)/gu` guard; greedy tries empty first → `greedyStar`.
  - First-run survivors (String.split:regexp separator rule, isEsLibRegExp, four Lean branches) got the tests named above.
- Regenerated artifacts: changed: generality census (above), `.reports/tsl/census/qadi.json` (69 → 71 extracted: `Permission.ts` `SEGMENT_PATTERN`, `isValidSegment`; 11 Effect Schema reads TSL-E213 → TSL-E401; codes E208 → E244/E247), `fixtures/golden/tsir/manifest.json` (2 refusals E208 → E401), two corpus source maps (same), the mutation-catalogue golden. The corpus Lean is unchanged (`74-corpus-lean`).
- Flakes: none.
- Evidence: commits b0611182a..76025f520 on `tsl/T-P6-07-regex-literal`; `.reports/tsl/census/generality/census.json`.
- Deviations:
  1. No TSIR schema change (a `libCall` form, not a new node): ADR-EL-004 needs no version bump for new FormIds (T-P0-78 precedent). Accepted by the Instructions ("a change to the TSIR schema … needs a CCR" applies only if made).
  2. `RegExp#exec` and `String#match` (Instructions 3) deferred: their result holds `undefined` elements and `index`/`groups`; filed T-P6-44 (plan commit 862307a53 on main), with `matchAll`, `search`, `replaceAll`, a callback replacement and the module-state scan's receiver rule.
  3. Census count 17, not 25: the generality corpus changed under D-13 (compare-versions and luxon are controls now; luxon is a refused project).
  4. Model (b) with `u` and `i` (not only the flag-free subset): every row DRT-tested; `i` with `u` is refused (simple case folding is not modelled).
  5. Touch amendments above (§6.3), including `effect.ts` (TSL-E401 for Schema values read in code), needed to keep T-P5-02's invariant true once E208 stopped masking it.
- Open: T-P6-44. A global augmentation of `RegExp` in user code (`declare global { interface RegExp … }`) keeps the type refused (TSL-E104), on purpose: a declaration outside the lib.
- Next: reviewer runs `pnpm check` (§9 step 5); the translate DRT test takes ~45 s (one Lean elaboration of > 7000 guards).


### 2026-12-13T15:00Z · wf54-rev-T-P6-07 · review → in-progress (changes requested)
- Reviewed: §9 steps 1–4 from `/home/yopu/Project/Perso/tsl-T-P6-07` at 4f69624eb. Tracker diff vs main empty; diff inside `touches` (vitest.config.ts: SPAWNING_TESTS membership only); no §7 (a)/(b) exception.
- Acceptance re-run: `npx vitest run packages/translate/test/regex-literal.test.ts packages/front/test/regex-literal.test.ts packages/tsir/test/regex.test.ts` → exit 0, 54 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 65/524, 12.40 %, verify agrees). Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (2 tracker warnings, by design on a branch); `node scripts/check-lean-axioms.mjs TsLean` clean.
- Reviewer mutations: Canonicalize without the non-ASCII→ASCII rule (`regex.ts` `canonical`) → killed by tsir `regex.test.ts` (2) and translate DRT; `regexReceiverOf` returns `stateless` for a `g` literal → killed by front "a receiver whose lastIndex may be observed…".
- Independent probe: a differential fuzzer (random patterns over chars/classes/escapes/groups/lookahead/back-references/anchors/quantifiers, random flags, inputs with astral pairs, lone surrogates, `ſ`, `K`, line terminators; compiled with `compileRegex`, emitted with `regexNodeTerm`, run by `lake env lean --run` against Node for `test`, `replace(re, "<$1|$&|$2>")`, `split`): 940 patterns × 8 inputs × 3 operations; disagreements below, plus targeted probes.
- Baseline-only: not run (no approval, §9 step 5 not reached).
- Findings (each needs a fix, a DRT/Lean row that fails before it, and a re-run of the census if refusals move):
  - [ ] **F1 (soundness) back-reference under `u` splits a surrogate pair.** `Regex.step` `.backref` compares code units (`sameUnits`), so a captured lone lead surrogate matches the lead half of a pair and the match continues mid-pair. `/(.)\1/u.test("\uD83D🐀")`: Node `false`, the model (`compileRegex("(.)\\1","u")` → `TsLean.RegExp.test`, reproduced with `lake env lean`) `true`. Fix: under `u` a back-reference matches whole characters (reject an end that falls between a lead and a trail of the input, ECMA-262 §22.2.2.7.4 over the code-point list), or refuse back-references under `u` (TSL-E247).
  - [ ] **F2 (soundness, DRT) V8 tries match positions inside a surrogate pair under `u`; the model never does.** The Lean search and the global/split loops advance by AdvanceStringIndex (spec), but Node (the DRT oracle, Instruction 4) also succeeds at a mid-pair position for patterns that match there without reading a character. Node vs model: `/\B/u.test("a\u{1F600}b")` true vs false; `"x\u{1F600}".replace(/\B/gu, "<>")` inserts at index 2 (mid-pair) and 3 vs only 3; `"a\u{1F600}b".split(/\B/u)` → `["a\uD83D", "\uDE00b"]` vs `["a😀b"]`; `"\u{1F600}".replace(/(?!\u{1F600})/u, "-")` → `"\uD83D-\uDE00"` vs `"😀-"`; fuzzer: `"sſ😀c😀 ".split(/\Ba{0,1}/su)` and `"K1😀kA".split(/\Ba{0,1}/su)`. Same for `(?!\uDE00)\B`, `a*\B` under `gu`. Fix: either model V8's positions, or refuse (TSL-E247) under `u` every construct that can succeed at a mid-pair position without consuming (`\B`, negative lookahead, and lookaheads/alternatives reaching them), justified against Node; extend the DRT generator with these patterns on inputs whose astral characters sit next to non-word characters (the current 7000 rows never hit it).
  - [ ] **F3 (soundness) the `:regexp` string forms accept a regex of any provenance.** Reviewer probe (throwaway fixture): `export function replParam(re: RegExp, s: string) { return s.replace(re, "x") }` and `splitParam(re, s) = s.split(re)` are **extracted**, while `re.test(s)` on the same parameter is TSL-E313. A caller can pass a value the model cannot represent: `/a/y` (sticky: `replace` matches only at `lastIndex` and writes it; `TsLean.RegExp` has no sticky flag), a `d`/`v`/`i`+`u`/lookbehind/named-group regex, a subclass overriding `[Symbol.replace]`/`[Symbol.split]`/`exec`, or an instance with an own `exec` (RegExpExec calls it). Fix: select `String.replace:regexp` / `String.split:regexp` only when the regex argument's provenance is known (a literal at the call, or a `const` bound to a literal: the `regexReceiver` rule applied to `args[0]`), keeping other provenances on the opaque external; or make the restriction an explicit ASSUMED claim (ADR-EL-015) in EL-COMP-012 §6.1. Add the parameter case to the front tests.
  - [ ] **F4 (minor) `String#replace` with a `g` regex writes `lastIndex := 0` on `args[0]`** (§22.2.6.11 step 11.c, and RegExpBuiltinExec on the final failed match) but the new row's facts are `{}`, so `builtinCallOf` reports no write. Record the write (operand `args[0]`, only for `g`), or justify in the handoff and spec why it is unobservable in the admitted subset (note `Object.freeze(re)` makes a `g` replace throw).
  - [ ] **F5 (nit) `JsString.splitGo` returns its partial accumulator when fuel runs out** (`| 0, _, _, acc => pure acc`): a silent wrong result if the bound were ever short. Make it `failModel .unsupported` like the matcher (the bound 2·size+4 looks sufficient, but the fallback should not be an answer).
- Deviations judged: 1 (no schema change, `libCall` form) accepted; 2 (exec/match deferred to T-P6-44) accepted; 3 (17 not 25, D-13) accepted, reproduced by the census; 4 (`u`/`i` covered) accepted in principle but F1/F2 show `u` is not yet Node-faithful; 5 (touch amendments) accepted; 6 (Effect Schema read → TSL-E401) accepted.
- Next: implementer fixes F1–F5; the next review repeats steps 1–4 on the new diff, re-runs the fuzzer probes above, then the pre-merge gate.

### 2026-12-13T17:40Z · wf54-impl-T-P6-07 · in-progress → review (fixes for F1–F5)
- Did (commit a7ef72a6c):
  - **F1** `lean/TsLean/Regex.lean` `.backref`: under `u` the captured units must not end on the lead half of a pair of the input (`splitsPair`), i.e. the comparison is over characters (§22.2.2.7.4). Lean guards (`Tests/Regex.lean`, `dotRef`): `/(.)\1/u` on `"\uD83D🐀"` false, without `u` true, `"😀😀"` true, `"\uD83D\uD83D"` true. DRT: new fixture rows `unicodeBackref` (`/(.)\1/u.test`) and `unicodePairs` (`replace(/(.)\1/gu, "<$1>")`); the generated inputs contain `"\uD83D😀"` (alphabet pairs) and the new samples `"\uD83D🐀"`, `" 😀\uD83D\uD83D"`, … . Both fail before the fix (checked: fix reverted → `lake build TsLean.Tests.Regex` fails at the `dotRef` guard; `regex-literal.test.ts` 1 failed).
  - **F2** refusal, not a V8-position model: `compileRegex` refuses under `u` (TSL-E247, located at the first `\B` / `(?!`) a pattern that can succeed at a mid-pair position only through `\B` or a negative lookahead (`midPairEmpty`: `any` without `plain`). Argument (probed in Node 26.13): at a mid-pair position V8 never reads a character (`/(?=\uDE00)/u`, `[\uDC00-\uDFFF]`, `[^\u{1F600}]`, `\uDE00` all fail there), and `^`, `$`, `\b` fail (neither half is a line terminator or a word unit), so only a path consuming nothing succeeds; a path made of empty pieces only (`(?:)`, `x*`, a back-reference, a positive lookahead over them) succeeds at every position, so V8 already matched at the pair's lead and never reached the middle (`/(?:)/gu`, `/x*/gu`, `/\B|x*/u` agree with the model). The reviewer's cases `/\B/u`, `/(?!\u{1F600})/u`, `/\Ba{0,1}/su`, `/(?!\uDE00)\B/u`, `/a*\B/gu` are all refused (tsir refusal rows, plus `x?(?=(?!a))`, `a|\B`); `/\Bb/u`, `/(?!\u{1F600})./u`, `/\b/u`, `/(?=[^a])/u`, `/(?=\W)/u` stay admitted and are new DRT rows next to astral characters and non-word characters (`unicodeNotEdgeThenB`, `unicodeEdges`, `unicodeBeforeNonA`, `unicodeNotAstral`, `unicodeOnEdges`, `unicodeBeforeNonWord`; new samples `"-😀-"`, `"😀😀b"`, `"a😀😀a"`, `"😀b😀"`, `"\uDE00😀\uD83D"`), plus tsir PATTERNS rows compared with Node's `exec` at every start. Independent fuzz (scratch vitest file, deleted): random patterns over `a b - . \w \W \b \B \d [^a] \u{1F600} \uD83D \uDE00 ^ $ (?=a) (?!a) (?=\W) (?!\u{1F600}) (a) (.) \1 (?:)`, nested alternatives and quantifiers, flags `u gu su "" g`, inputs over `a b - space 😀 \uD83D \uDE00 1`: 25758 inputs, every code-point-boundary start, compiled pattern (the tsir transcription of the Lean matcher) vs Node `exec` → 0 disagreements.
  - **F3** `selectForm`: `String.replace:regexp` and `String.split:regexp` need `CallShapeFacts.regexArgument` (new; the front's `regexSourceOf`, the old `regexReceiverOf` generalised: `fresh` literal at the call, `stateless` const literal without `g`, `global` const literal with `g`). Any other source (parameter, field, call result, `let`) stays the opaque external: the reviewer's `replParam`/`splitParam` are now `replaceParam`/`splitParam` in `packages/front/test/fixtures/regex-literal/input.ts`, refused TSL-E305 (the lib's `[Symbol.replace]`/`[Symbol.split]` protocol record parameter). `split` admits `global` (it matches on a new splitter; `splitGlobalConst`).
  - **F4** recorded and restricted: `String.replace:regexp` joins `LASTINDEX_FREE_FORMS` and is selected only for `fresh`/`stateless` (a `g` const → the opaque external, `replaceGlobalConst` TSL-E305); `builtinCallOf` adds the write `args[0]` to every other `String#replace`/`replaceAll`/`match`/`search` whose first argument is the regex value (`REGEX_ARGUMENT_WRITERS`; not `split`/`matchAll`, which clone; a string pattern is not written). Spec EL-COMP-012 §6.1 states the rule and the frozen-regex case.
  - **F5** `JsString.splitGo` fuel exhaustion is `failModel .unsupported`.
  - Spec: EL-COMP-012 §6.1 (back-reference under `u`, the mid-pair refusal, provenance and `lastIndex` paragraph) and the rev 1.9 change-history row; EL-COMP-008 rev 1.78 row and the TSL-E247 register row (example `/\B/u`); README rev 1.308 row. Same CCR-EL-308. `selectForm` now runs a form's `accepts` before the regex provenance/`lastIndex` gates (a non-string receiver keeps its own reason; `mutation-forms.test.ts` unchanged).
- Acceptance (re-run):
  - `npx vitest run packages/translate/test/regex-literal.test.ts` → exit 0, 5 tests (8 new fixture functions, 7 new samples); inside the whole translate run below.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, unchanged (TSL-C3 65/524, 12.40 %; verify agrees): no corpus literal uses the newly refused shapes, and no census declaration moved.
  - `pnpm check`: deferred to §9 step 5 (no §7 (a)/(b) exception in this diff).
- Pre-review gate (final tree a7ef72a6c): `npx vitest run packages/tsir` exit 0 (32 files, 2068 tests); `npx vitest run packages/front` exit 0 (137 files, 8249 tests; run before the `accepts`-first reorder, whose only behavioural change is a reason text; front `regex-literal.test.ts` re-run after it, 8 passed); `npx vitest run packages/translate` exit 0 (178 files, 3202 tests). Check-steps, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` → 0: 70-front-hygiene, 83-builtin-ids, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 50-lake-tslean, 51-lake-tslean-tests, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 88-census-generality-fresh; after the reorder 71-census-freshness, 72-tsir-goldens, 74-corpus-lean, 88-census-generality-fresh re-run → 0. No generator output changed.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (688 tasks; 2 tracker warnings, by design on a branch); `node scripts/check-builtin-ids.mjs` 0; `node scripts/check-lean-axioms.mjs TsLean` 0 (clean); `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` 0.
- Implementer mutations (each applied, its tests run, restored):
  - Lean `.backref` pair check removed → `Tests/Regex.lean` `dotRef` u guard; translate DRT (1 failed)
  - Lean `inp.unicode &&` dropped from the pair check → `Tests/Regex.lean` `dotRef` non-u guard
  - Lean `splitsPair` lead test corrupted → `Tests/Regex.lean`
  - `compileRegex` mid-pair refusal removed → 7 tsir refusal rows
  - refusal on `any` alone (`plain` ignored) → tsir PATTERNS (`\B|x*`)
  - negative lookahead not recorded as a mid-pair assertion → refusal rows `(?!\u{1F600})`, `x?(?=(?!a))`, `(?!\uDE00)\B`
  - `midPairEmpty` negative lookahead `any: false` → the same three rows
  - `selectForm` provenance gate removed → tsir ":regexp string forms read only a literal…", front "a pattern that is not a literal…"
  - `global` admitted for the `lastIndex` forms → the same two
  - `String.split:regexp` not gated by provenance → the same two
  - `String.replace:regexp` dropped from `LASTINDEX_FREE_FORMS` → 4 tests (tsir forms, tsir `builtinCallOf`, front forms, front provenance)
  - `builtinCallOf` regex-argument write dropped → tsir "a String member given a regular expression writes its lastIndex…"
  - `split` added to `REGEX_ARGUMENT_WRITERS` → same test, front forms (`splitGlobalConst`)
  - front `regexSourceOf` reads a `g` const as `stateless` → front provenance test, front TSL-E313 test
  - front `regexArgument` not passed → front ":regexp forms" test
  - front unknown source read as `global` → front provenance test
  - equivalent, no test: the front passing `regexReceiver: "global"` to `RegExp.test` (selectForm rejects anything but `fresh`/`stateless`); `splitGo` fuel fallback back to `pure acc` (unreachable: q advances at least every second iteration, the bound is 2·size+4).
- Tree: a7ef72a6c on base 7f462bc97 (main has gained only plan commits since, last 862307a53).
- Baseline-only: not run (implementer; §9 step 5).
- Flakes: none. Load during the runs 11–48 (other waves).
- Open: none new. T-P6-44 (exec/match/…) unchanged.
- Next: reviewer repeats §9 steps 1–4 (fuzzer probes), then §9 step 5.

### 2026-12-13T15:53Z · wf54-rev-T-P6-07 · review → in-progress (changes requested, second review)
- Reviewed: §9 steps 1–4 from `/home/yopu/Project/Perso/tsl-T-P6-07` at b360add13 (fix commit a7ef72a6c). Tracker diff vs main empty; every changed path inside `touches`; no §7 (a)/(b) exception. F1–F5 are fixed as described; the F2 refusal (deviation) and the F4 restrict-and-record choice are accepted: the `midPairEmpty` argument holds (a `plain` path is a path of empty pieces, so V8 succeeds at the pair's lead) and is backed by the probes below.
- Acceptance re-run: `npx vitest run packages/translate/test/regex-literal.test.ts packages/front/test/regex-literal.test.ts packages/tsir/test/regex.test.ts` → exit 0, 64 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (688 tasks, 2 tracker warnings by design); `node scripts/check-lean-axioms.mjs TsLean` clean; `check-registries`/`check-links`/`check-ccr` 0; `node scripts/check-builtin-ids.mjs` 0.
- Independent probes: the first review's differential fuzzer (compileRegex → `regexNodeTerm` → `lake env lean --run` vs Node, `test`/`replace(re,"<$1|$&|$2>")`/`split`), its atoms extended with `-`, `\B`, `(?!a)`, `(?!-)` and inputs with `-`, `😀`, `🐀`, lone `\uD83D` next to astral characters, flags mostly `u`/`gu`/`su`/`mu`: 750 admitted patterns × 8 inputs × 3 operations = 18000 rows (seeds 11, 23, 37; 53 admitted `u` patterns with `\B` or `(?!` in seed 11 alone) → 0 disagreements. The first review's failing cases plus `/\B|x*/gu`, `/(?:\B)?/gu`, `/(?=-)/gu`, `/\b/gu`, `/(.)\1/gu` on `"a😀b"`, `"\uD83D🐀"`, `"-😀-"`, … → 336 rows, 0 disagreements; `/\B/u`, `/(?!a)x*/gu`, `/(a)|\B/u`, `/x*\B|\B/gu`, `/(?=(?!a))/u` refused TSL-E247. Front probe (throwaway fixture): `s.replace(p: string | RegExp)` TSL-E103; `s.replace(re: RegExp)`, `s.search(G)`, `s.replace(b ? /a/ : /b/g, "-")`, `s.replace(G as RegExp, "-")`, `s.replace(G!, "-")` TSL-E305; `s.replace(S, "$&$&")` (non-`g` const) and `s.replace((/(x)/g), "[$1]")` extracted as `String.replace:regexp`.
- Reviewer mutations (each applied, tests run, restored): `midPairEmpty` alt `plain` with `every` → killed (tsir PATTERNS `\B|x*`); positive lookahead `{any:false, plain:false}` → killed (refusal row `x?(?=(?!a))`); `rep` min 0 `{false,false}` → killed (4 tsir tests); `isRegExpArgument` always true → killed (tsir "a String member given a regular expression writes…"); `selectForm` regex source `regexReceiver ?? regexArgument` → killed (tsir ":regexp string forms read only…"); front `regexArgument` only for `fresh` → killed (front ":regexp forms"); front `regexSourceOf` ignores `const` → killed (front TSL-E313). Equivalent: `builtinCallOf` without `catalogued.facts.writes === null &&` (no `String` row writes). **Survivors: the two below.**
- Baseline-only: not run (no approval, §9 step 5 not reached).
- Findings:
  - [ ] **F6 (test gap, F1 fix) the Lean `splitsPair` trail test is unguarded.** Mutation `0xDC00 ≤ trail && trail ≤ 0xDFFF` → `trail == trail` in `lean/TsLean/Regex.lean`: `lake build TsLean.Tests.Regex` passes and `npx vitest run packages/translate/test/regex-literal.test.ts` passes (5/5). The mutant rejects a back-reference ending after a lone lead that is followed by anything: `/(.)\1/u.test("x\uD83D\uD83Dx")` and `/(.)\1/u.test("\uD83D\uD83D😀")` are `true` in Node, `false` for the mutant (the tsir PATTERNS row `x\uD83D\uD83Dx` exercises only the TS transcription, and the Lean guard `#[0xD83D, 0xD83D]` ends at the string's end). Fix: add `#guard`s in `lean/TsLean/Tests/Regex.lean` (`dotRef 0x10FFFF true` on `#[0x78, 0xD83D, 0xD83D, 0x78]` and on `#[0xD83D, 0xD83D, 0xD83D, 0xDE00]` → `some true`) and the two inputs as DRT samples; show the mutant killed.
  - [ ] **F7 (test gap, F3 fix) `regexSourceOf`'s "any other expression is unknown" is unguarded.** Mutation `if (unwrapped.kind !== SyntaxKind.Identifier) return undefined` → `return "stateless"` in `packages/front/src/lower/expr.ts`: `npx vitest run packages/front/test/regex-literal.test.ts` passes (8/8). The mutant would select `RegExp.test` on `mk().test(s)` / `o.re.test(s)` and `String.replace:regexp`/`String.split:regexp` on `s.replace(b ? /a/ : /b/g, "-")`, `s.split(o.re)`, `s.replace(G as RegExp, "-")` (each a value of unknown provenance: the hole F3 closed for identifiers). No fixture has a call-result, member, conditional or `as` source. Fix: add fixture functions in `packages/front/test/fixtures/regex-literal/input.ts` with a call-result and a member receiver for `.test` (expected TSL-E313 or the refusal they get today) and a conditional, member and `as` pattern for `replace`/`split` (TSL-E305 today), asserted in `regex-literal.test.ts`; show the mutant killed.
- Heads-up for the next round (not a finding): `main` moved to 862307a53 (T-P4-24 moved the qadi pin and regenerated `.reports/tsl/census/qadi.json`, `qadi-e2e.json`, `.reports/pilot/qadi-census.json`); `git merge-tree` shows no conflict, but after rebasing regenerate the qadi census (`71-census-freshness`) and check `qadi-e2e.json` (`tests/tsl-census-e2e.test.ts`) against this branch's front-end changes; amend `touches` (§6.3) if it moves.
- Next: implementer adds the two test sets (no implementation change expected), rebases onto `main`, re-runs the affected suites; the next review repeats steps 1–4 for the new diff, these two mutations, then the pre-merge gate (train).

### 2026-12-13T17:30Z · wf54-impl-T-P6-07 · in-progress → review (fixes for F6, F7)
- Rebased onto `main` 862307a53 (no conflict; `main` gained only T-P4-24's pin/census/CI files and plan commits, no code).
- Did (commit d2e07e781, tests only, no implementation change):
  - **F6** `lean/TsLean/Tests/Regex.lean`: `dotRef 0x10FFFF true` on `#[0x78, 0xD83D, 0xD83D, 0x78]` and on `#[0xD83D, 0xD83D, 0xD83D, 0xDE00]` → `some true` (Node: `/(.)\1/u.test("x\uD83D\uD83Dx")` true, `/(.)\1/u.test("\uD83D\uD83D😀")` true). `packages/translate/test/regex-literal.test.ts`: both inputs added to `SAMPLES` (DRT rows for every fixture function).
  - **F7** `packages/front/test/fixtures/regex-literal/input.ts`: `makeRegex`, `callResultTest` (`makeRegex().test(s)`), `memberTest` (`o.re.test(s)`), `replaceConditional` (`s.replace(b ? /a/ : /b/g, "-")`), `splitMember` (`s.split(o.re)`), `replaceAs` (`s.replace(GLOBAL as RegExp, "-")`); `packages/front/test/regex-literal.test.ts` new test "a call-result, member, conditional or as source is of unknown provenance…": `callResultTest`/`memberTest` TSL-E313 (message names "the result of a call" / "the field `re` of the parameter `o`"), `replaceConditional`/`replaceAs`/`splitMember` TSL-E305 (opaque `replace`/`split` argument 1), `makeRegex` extracted.
- Mutations (each applied, tests run, restored; `git diff` empty after):
  - Lean `splitsPair` `0xDC00 ≤ trail && trail ≤ 0xDFFF` → `trail == trail` → `lake build TsLean.Tests.Regex` fails at `Tests/Regex.lean:94` and `:95` (the two new guards); `npx vitest run packages/translate/test/regex-literal.test.ts` 1 failed (rows `unicodeBackref`/`unicodePairs` on `#[120, 55357, 55357, 120]` and `#[55357, 55357, 55357, 56832]`).
  - front `regexSourceOf` `if (unwrapped.kind !== SyntaxKind.Identifier) return undefined` → `return "stateless"` → `npx vitest run packages/front/test/regex-literal.test.ts` 1 failed (the new unknown-provenance test).
- Heads-up (rebase): `node --experimental-strip-types scripts/tsl-census.mjs` → `qadi.json` byte-identical to the rebased file; `node --experimental-strip-types scripts/qadi-census.mjs --out .reports/pilot` → `.reports/pilot/qadi-census.json` unchanged (legacy extractor); `node --experimental-strip-types scripts/tsl-census.mjs --translate` → `qadi-e2e.json` **changed** (commit 9c2fb6e41; touches amended §6.3, no active task lists it): summary unchanged (e2e 74/991, 465 translated declarations, was 464; synthesized types 333, was 332), refusal codes moved by this branch's front changes: 16 Effect Schema values TSL-E213 → TSL-E401 (`AttributeResolver#attributeSpan`, …), `DecisionLog#CURSOR`, `Permission#SEGMENT_PATTERN`, `PredicateLiteral#SUPPLEMENTARY_PLANE` TSL-E208 → TSL-E244, `PredicateLiteral#IDENTIFIER_PATTERN` TSL-E208 → TSL-E247, `Permission#isValidSegment` TSL-E313 → TSL-E217, `Policy#POLICY_TAGS` TSL-E107 → TSL-E401. A second `--translate` run is byte-identical. `npx vitest run tests/tsl-census-e2e.test.ts` → pass (with the tsir run below).
- Acceptance: `npx vitest run packages/translate/test/regex-literal.test.ts` → 5 passed (within the translate run); `node scripts/tsl-census.mjs --corpus generality --check` → via check-step 88, exit 0. `pnpm check`: deferred to §9 step 5.
- Pre-review gate (tree 9c2fb6e41 + this entry): `npx vitest run packages/front` exit 0 (137 files, 8250 tests); `npx vitest run packages/translate` exit 0 (178 files, 3202 tests); `npx vitest run packages/tsir tests/tsl-census-e2e.test.ts` exit 0 (33 files, 2073 tests). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` → 0 for 50-lake-tslean, 51-lake-tslean-tests, 70-front-hygiene, 71-census-freshness (replayed, not skipped), 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (689 tasks, 2 tracker warnings by design); `node scripts/check-lean-axioms.mjs TsLean` clean.
- Environment: the first run-check attempt refused (exit 5, "3.5 GiB free … need TSL_MIN_FREE_GB=5"; machine-wide, this worktree's `.tmp` is 70 MB); waited until 5.7 GiB free, then ran. Free space was 3.8 GiB again afterwards: the reviewer's full run may hit the same guard. Load during runs 7–81 (other waves).
- Flakes: none.
- Baseline-only: not run (implementer; §9 step 5).
- Next: reviewer repeats §9 steps 1–4 for d2e07e781/9c2fb6e41, the F6/F7 mutations, then the pre-merge gate.

### 2026-12-13T17:13Z · wf54-rev-T-P6-07 · review → in-progress (changes requested, third review)
- Reviewed: §9 steps 1–4 for d2e07e781/9c2fb6e41, then the step 5 pre-merge gate (train), from `/home/yopu/Project/Perso/tsl-T-P6-07`, rebased onto `main` 10f3d8917 (no conflict; `main` gained only plan commits). Tracker diff vs main empty; every changed path inside `touches` (vitest.config.ts: SPAWNING_TESTS membership only); no §7 (a)/(b) exception. F6 and F7 are fixed as described.
- F6/F7 mutations (reviewer, each applied, run, restored; `git diff` empty after): Lean `splitsPair` trail test → `trail == trail` → killed: `lake build TsLean.Tests.Regex` fails at `Tests/Regex.lean:94` and `:95`, and `npx vitest run packages/translate/test/regex-literal.test.ts` 1 failed (`unicodeBackref`/`unicodePairs` on `#[120, 55357, 55357, 120]` and `#[55357, 55357, 55357, 56832]`). Front `regexSourceOf` non-identifier `return undefined` → `return "stateless"` / `"global"` / `"fresh"` → each killed by front `regex-literal.test.ts` "a call-result, member, conditional or as source is of unknown provenance…" (1 failed of 9).
- `qadi-e2e.json` deviation (§6.3): regenerated independently, `node --experimental-strip-types scripts/tsl-census.mjs --translate` → exit 0, 74/991, byte-identical to the committed file; accepted (the moved codes are this branch's front changes).
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (690 tasks, 2 tracker warnings by design); `node scripts/check-lean-axioms.mjs TsLean` clean; `node scripts/check-builtin-ids.mjs` 0; `check-registries`/`check-links`/`check-ccr` 0.
- Pre-merge gate (rebased tree ff833e603): `npx vitest run packages/front` 0 (137 files, 8250 tests); `npx vitest run packages/translate` 0 (178 files, 3202 tests); `npx vitest run packages/tsir tests/tsl-census-e2e.test.ts tests/vitest-projects.test.ts` 0 (34 files, 2080 tests). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` → 0 for each of 70-front-hygiene, 83-builtin-ids, 71-census-freshness (replayed at e0365e0d, fresh), 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 50-lake-tslean, 51-lake-tslean-tests, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 88-census-generality-fresh.
- Extra probe outside the touched packages (the train's full gate would hit it): `npx vitest run packages/cli packages/drt` → **2 failed** (both in `packages/cli/test/verify.test.ts`, reproduced twice); `npx vitest run packages/smt tests` → only the 3 known `evaluate-decision.differential` failures (baseline). `main` was green on `verify.test.ts` at T-P4-24's full gate (868b826d9), and `main` has gained only plan commits since, so both failures are this branch's.
- Baseline-only: no (the two failures below).
- Findings:
  - [ ] **F8 (test broken by the branch) T-P6-33's TSL-C3 test uses a regex literal as its front-end refusal.** `packages/cli/test/verify.test.ts:319` builds `export const re = /a+/` and expects `2/4 … values 2/3 (… 1 refused by the front end …)`; with regex literals extracted it prints `3/4 (75.00 %) … values 3/3 (… 0 refused by the front end …)`. Fix: replace `re` with a construct the front end still refuses for a reason unrelated to this task (for example a lookbehind literal `/(?<=a)b/`, TSL-E247, or another standing refusal), keep the test's intent (a front-end refusal in the denominator), and amend `touches` (§6.3; no active task lists `verify.test.ts`).
  - [ ] **F9 (stale regenerated artifact) the corpus report digest.** `verify.test.ts` "exits 0, writes a schema-valid report whose digest is the golden…" fails at line 149: the claims part is unchanged (line 148 passes) but `report.sha256` moved (`eecb4ba8…` → `30a8bdfc…`), most likely the corpus TSIR manifest's 2 refusals TSL-E208 → TSL-E401 (`fixtures/golden/tsir/manifest.json`, regenerated by this branch) flowing into the report. Fix (R1/R3): add `packages/cli/test/golden/corpus.report.digest.json` to `touches` (§6.3, a regenerated artifact, no ordering edge; T-P2-119 also lists it), regenerate it with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` after the TSIR goldens and Lean corpus generators, compare `jq '{verdict, steps, summary, register, theorems}'` against `main` (expected: no claims change), say in the handoff what moved in the report, and run `npx vitest run packages/cli/test/verify.test.ts` → exit 0 twice (byte-determinism).
- Next: implementer fixes F8–F9 (also run the whole `npx vitest run packages/cli`, since the diff then touches it, per the §7 pre-review gate); the next review repeats steps 1–4 for the new diff and the pre-merge gate (train).

### 2026-12-14T19:58Z · wf54-impl-T-P6-07 (continued by wf77-impl-T-P6-07) · in-progress → review (fixes for F8, F9; rebase onto main dc47b733b)
- Rebased onto `main` dc47b733b (131 commits since 10f3d8917, incl. T-P6-05, T-P2-121, T-P6-31). One conflict: the generality census (regenerated artifact) in fd1b510b8; resolved by taking `main`'s file, then regenerating at the top (`node scripts/tsl-census.mjs --corpus generality`, commit d459302bf: TSL-C3 59 → 65 of 524, the same 65/524 as before the rebase; `--check` → exit 0).
- Did:
  - **F8** (commit 83e7c8d50) `packages/cli/test/verify.test.ts` T-P6-33 TSL-C3 test: `export const re = /a+/` → `/(?<=a)b/` (a lookbehind, refused TSL-E247 by this task's front end); the expected line (2/4, values 2/3, 1 refused by the front end) and `manifest.refused = ["v:index.ts#re"]` are unchanged, so the test keeps its intent. Touches amended (§6.3): `packages/cli/test/verify.test.ts` (no active task lists it).
  - **F9** (same commit) R1/R3: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` and `scripts/gen-corpus-lean.mjs` → no change after the rebase; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0 (verdict pass; 376 declarations, 319 extracted, 57 refused; 775 theorems PROVEN; TSL-C3 218/320). Claims part `jq -S '{verdict, steps, summary, register, theorems}'` on `main` vs branch → identical. What moved: only `report.sha256` (`d91575d8…` → `26ea1b74…`, bytes 1362154 unchanged): in `.reports/tsl/verify/report.json` the refusal code of `v:apps/schema-alias-widening.ts#segmentBrand` and `v:apps/schema-struct-widening.ts#segmentBrand` TSL-E208 → TSL-E401 (the Effect Schema value whose inner regex no longer refuses first, as in the TSIR manifest). Touches amended (§6.3, regenerated artifacts, no ordering edge): `packages/cli/test/golden/corpus.report.digest.json`, `.reports/tsl/verify/report.json` (committed with the digest, as T-P2-24/T-P2-119/T-P6-20 did).
  - **Rebase fallout** (commit 601a58bf1; tests only, all inside touches), found by the whole front suite on the rebased tree:
    - `packages/front/test/memo-in-tests.test.ts` (T-P2-121, new on main) flagged `regex-literal.test.ts`'s module-level async IIFE: the extraction now runs through `memoInTests` inside the first test that reads it.
    - `regex-literal.test.ts` "the TypeScript type RegExp is the regex value type…": `userClassCount` became TSL-E107 because T-P6-05 refuses a class outside the record shape (`readonly count: number = 1`, TSL-E121); the fixture `user-regexp-class.ts` now declares `readonly count!: number` (the admitted shape), so it still tests what it is about (a user class named `RegExp` maps to its record, not the engine value).
    - `lower-panic.test.ts` SWEEP (T-P2-121's committed list): added `"regex-literal": ["symbolAt", "primaryDeclaration", "canonicalSymbol"]` and `typeSymbol` to `"expr"` (the pairs the test named). The test "every contained read and certain wrap of the swept files is reached by the fixtures" awaits every target's trace and timed out at 30 s under load (122 s at load 65, 46 s at load 45; alone 27 s at load 27, passed): it now has an explicit 300 s timeout.
- Acceptance:
  - `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 38 passed (standalone, load ~18) and again inside the whole cli run below (byte-identical reports, golden digest matches).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 65/524, 12.40 %).
  - `pnpm check`: deferred to §9 step 5 (no §7 (a)/(b) exception: `vitest.config.ts` changes only by the `SPAWNING_TESTS` entry already reviewed).
- Pre-review gate (tree 83e7c8d50/d459302bf, front re-run on 601a58bf1):
  - `npx vitest run packages/cli` → 879 passed, 2 failed, both in `packages/cli/test/drt-gate.test.ts` ("a request that never answers is div? …", "leakyExit (shared worker, 3 cases) …"; load 33–65). §11.10 re-run alone: `npx vitest run packages/cli/test/drt-gate.test.ts` → exit 0, 44 passed (load 26.4). Load flakes; the file is unrelated to this diff.
  - `npx vitest run packages/front` → first run 4 failed (the rebase fallout above); after 601a58bf1: exit 0, 144 files, 8333 tests (load 26–37).
  - `npx vitest run packages/translate` → exit 0, 178 files, 3202 tests.
  - `npx vitest run packages/tsir tests/tsl-census-e2e.test.ts tests/vitest-projects.test.ts` → exit 0, 34 files, 2080 tests.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` → "all steps passed" for each of 70-front-hygiene, 83-builtin-ids, 71-census-freshness (replayed at qadi e0365e0d, fresh), 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 50-lake-tslean, 51-lake-tslean-tests, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 88-census-generality-fresh.
- Cheap gates (601a58bf1): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (703 tasks; 8 warnings: 2 trackers stale by design on a branch, 6 T-P2-64 overlaps not involving this task); `node scripts/check-lean-axioms.mjs TsLean` clean; `node scripts/check-builtin-ids.mjs` 0; `check-registries`/`check-links`/`check-ccr` 0. Tracker diff vs main empty; every changed path inside `touches` (`vitest.config.ts`: `SPAWNING_TESTS` membership only).
- Mutations (test-only fixes; each "mutation" is the pre-fix state, observed failing): `re = /a+/` → verify.test.ts TSL-C3 test fails (reviewer's F8 output); old digest → verify.test.ts line 149 fails (F9); module-level IIFE → memo-in-tests fails; `readonly count: number = 1` → regex-literal.test.ts `userClassCount` TSL-E107; SWEEP without the new pairs → lower-panic SWEEP control test fails. No implementation change in this round.
- Baseline-only: not run (implementer; §9 step 5).
- Flakes: drt-gate.test.ts ×2 (above), lower-panic all-traces timeout (fixed by the explicit timeout). Load 18–72 during the runs (other waves).
- Next: reviewer repeats §9 steps 1–4 for 83e7c8d50..HEAD, then the pre-merge gate (train).

### 2026-12-14T21:45Z · wf77-rev-T-P6-07 · review (approved (train), fourth review)
- Reviewed: §9 steps 1–4 for 83e7c8d50..1bb011abf (F8, F9, rebase fallout) and the whole diff vs `main` dc47b733b, from `/home/yopu/Project/Perso/tsl-T-P6-07` at 1bb011abf. The branch is already on `main` dc47b733b (merge-base = `main`; no rebase needed). Tracker diff vs main empty; every changed path inside `touches` except this task file and `vitest.config.ts` (`SPAWNING_TESTS` membership only); no §7 (a)/(b) exception (no `scripts/**`, `package.json`, lockfile, lake files or `schema.ts`). F8 and F9 fixed as described.
- Deviations judged: the §6.3 touch amendments (`verify.test.ts`, the digest, `.reports/tsl/verify/report.json`) accepted (regenerated artifacts, reproduced below). Rebase fallout accepted: `memoInTests` extraction (T-P2-121 rule), the `user-regexp-class.ts` field in T-P6-05's admitted shape (the test keeps its intent: a user class named `RegExp` maps to its record), the lower-panic SWEEP pairs; the 300 s timeout on lower-panic's all-traces test is accepted as a budget for added work (the test's assertions are unchanged; not a weakened gate).
- Acceptance re-run: `npx vitest run packages/translate/test/regex-literal.test.ts packages/front/test/regex-literal.test.ts packages/tsir/test/regex.test.ts` → exit 0, 65 passed (DRT rows vs Node included); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 65/524, 12.40 %; `TSL-E208` occurs 0 times in `census.json`); `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 38 passed (load 25).
- Reviewer mutations (independent; each applied, run, restored, `git status` clean after): `compileRegex` back-reference under `i` refusal removed → killed (tsir `/(a)\1/i` refusal row); `y` flag refusal removed → killed (tsir `/a/gy` row); quantifier-on-assertion refusal removed → killed (tsir `/(?=a)*/`, `/^*/` rows); Lean `substitute` `$'` drops from `pos` not `e` → killed (`lake build TsLean.Tests.Regex` fails at the `capB` guard, and translate `regex-literal.test.ts` 1 failed). Survivors: none.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (703 tasks, 8 warnings: 2 trackers stale by design on a branch, 6 T-P2-64 overlaps not involving this task); `node scripts/check-builtin-ids.mjs` 0; `node scripts/check-lean-axioms.mjs TsLean` clean; `check-registries`/`check-links`/`check-ccr` 0.
- R4 (regenerated artifacts): `gen-tsir-goldens.mjs` 0, `gen-corpus-lean.mjs` 0, `pnpm ts-lean verify --gate --report … --digest …` 0 (verdict pass, TSL-C3 218/320) → no file changed; digest claims part `jq -S '{verdict, steps, summary, register, theorems}'` main vs branch identical (sha256 b5ad7f3b…). The only digest change vs main is `report.sha256` (2 `segmentBrand` refusals TSL-E208 → TSL-E401), justified in the implementer's F9 entry. Generality census and qadi census fresh (check-steps 88, 71).
- Pre-merge gate (tree 1bb011abf = rebased tree; load 18–29): `npx vitest run packages/front` 0 (144 files, 8333 tests); `packages/tsir` 0 (32 files, 2068); `packages/translate` 0 (178 files, 3202); `packages/cli` 0 (32 files, 881); `npx vitest run tests/tsl-census-e2e.test.ts tests/vitest-projects.test.ts` 0 (12). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` → "all steps passed", nothing skipped, for each of 70-front-hygiene, 83-builtin-ids, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 50-lake-tslean, 51-lake-tslean-tests, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 88-census-generality-fresh.
- Flakes: none in this review.
- Baseline-only: full gate not run (merge train, §9.1); `pnpm check exits 0` stays for the train's full gate.
- Verdict: approved (train)
train: ready

### 2026-12-14T23:20Z · wf77-train-1 · review → done (merge train §9.1)
- Train wf77-train-1: carried T-P6-07 alone (board `.git/tsl-train`, head 448e11141 on `main` dc47b733b; already on `main`, stack = 448e11141, no rebase needed).
- R4 on the stack top: `gen-tsir-goldens.mjs` 0, `gen-corpus-lean.mjs` 0, `pnpm ts-lean verify --gate --report … --digest …` 0 (verdict pass, TSL-C3 218/320) → no file changed, no regeneration commit.
- full gate: train wf77-train-1, `pnpm check` exit 0 in detached worktree ../tsl-train-wf77-1 at 448e11141 ("run-check: all steps passed"; vitest 3 failed | 16353 passed, the 3 failures the known KNOWN-FAILURE `evaluate-decision.differential` tests); baseline-only: yes. Load 19–107 during the run (other waves).
- `main` did not move during the gate (dc47b733b). Status done; merged `--ff-only` by the train.
