---
id: T-P6-44
title: "Regular-expression match results: `RegExp#exec`, `String#match`/`matchAll`/`search`, `replaceAll` and a function replacement through the modelled engine, and the `lastIndex`-free module-state scan"
phase: P6
lane: front
status: in-progress
owner: wf108-impl-T-P6-44
claimed_at: 2026-12-17T22:43:21Z
size: L
priority: normal
depends_on: [T-P6-07]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "lean/TsLean/Regex.lean"
  - "lean/TsLean/Tests/Regex.lean"
  - "packages/front/test/regex-match.test.ts"
  - "packages/front/test/regex-literal.test.ts"
  - "packages/front/test/fixtures/regex-match/**"
  - "packages/translate/test/regex-match.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/regex-match/**"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009, ADR-EL-015]
evidence: []
ccr: CCR-EL-335
---

# T-P6-44 — regular-expression match results and the `lastIndex`-free module-state scan

> **Found by:** T-P6-07's implementer (wf54-impl-T-P6-07, 2026-12-13), PROTOCOL §6 step 5. T-P6-07 models the regex
> value (`TsLean.RegExp`, `lean/TsLean/Regex.lean`, EL-COMP-012 §6.1) and the three call forms whose results the
> carriers already hold (`RegExp.test`, `String.replace:regexp` with a string replacement, `String.split:regexp`);
> its Instructions also list `exec` and `match`, deferred here with this task.

## Goal

The members whose result is a match array (`RegExp#exec`, `String#match`, `String#matchAll`) or an index
(`String#search`), `String#replaceAll` with a regular expression, and `replace` with a function replacement run the
engine T-P6-07 built, each with its claim level stated and DRT rows against Node; and the module-state scan (TSL-E244)
reads `RegExp#test` on a `const` literal without `g` as the non-writing call T-P6-07's lowering already selects.

## Why

- `exec`/`match` results are `RegExpExecArray | null`: elements possibly `undefined` (a capture that did not
  participate), plus `index`, `input` and `groups`. No TSIR carrier models that shape yet; T-P6-07 left them the
  opaque external, and the generality census refuses them through the flow relation (`TSL-E305` on the
  `{ [Symbol.match](…) }` parameter, tempo `offsetToSecs`).
- zod's ten format regexes (`cuidRegex`, `uuidRegex`, …) are `const` literals without `g`, now extracted by T-P6-07's
  lowering, but refused `TSL-E244`: the refused class `ZodString` calls `regex.test(…)`, and the module-state scan
  (`packages/front/src/lower/module-init.ts`) counts the catalogue's `writes` fact of `RegExp#test` without the
  receiver rule (`regexReceiver`, `LASTINDEX_FREE_FORMS`) the lowering applies.

## Instructions

1. Decide the result carrier in the handoff: a record `{ matched, captures : List (Option JsString), index }` with the
   `undefined` captures as `Option`, or a refusal of every use other than `!== null`/destructuring of present captures.
2. Rows `RegExp.exec` (receiver rule as `RegExp.test`), `String.match:regexp` (non-`g`: `exec`; `g`: the list of
   matched strings), `String.matchAll:regexp`, `String.search:regexp`, `String.replaceAll:regexp` (the `g` flag
   required, ECMA-262 §22.1.3.20 step 2.b), `String.replace:regexp:fn` (a callback replacement, if its call protocol
   is modelled).
3. The module-state scan: a `RegExp#test`/`exec` call whose receiver is a `const` literal without `g` writes nothing
   (the same `regexReceiver` read as the lowering, one function shared, not a copy).
4. DRT every row against Node on generated inputs (non-BMP, lone surrogates, undefined captures), as
   `packages/translate/test/regex-literal.test.ts` does.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/regex-match.test.ts packages/translate/test/regex-match.test.ts` → exit 0
- [x] zod's `const` format regexes no longer carry `TSL-E244` from a `RegExp#test` call (listed in the handoff)
- [x] `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0; the handoff lists the groups that moved
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- Lookbehind, named groups, `\p{…}`, the `v` flag and `i` with `u` (simple case folding): `TSL-E247` today; a later
  engine extension, re-ranked by the census.
- The `RegExp` constructor (`new RegExp(s)`, `RegExp(s)`): a pattern known only at run time.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Follows T-P6-07's precedent: facade rows, `regex-term.ts`, `types.ts` and `codec.ts` for the match-result carrier, and `oracle.ts` for DRT. `translate/src/**` is replaced by these files. It holds 4 hubs, so the orchestrator claims it when all 4 have a free slot.

### 2026-12-18T00:40Z · wf108-impl-T-P6-44 · todo → claimed → in-progress → review
- Claim: `baa835aaa` (CCR-EL-335 reserved; touches narrowed `packages/front/src/types.ts` → `packages/front/src/types/structural.ts`; hub `packages/front/src/lower/expr.ts` shared 1/2, hub `packages/tsir/src/builtins/forms.ts` shared 1/2, hub `packages/translate/src/facade.ts` shared 1/2). Amendments (§6.3, on `main`): `ff77d3395` +`packages/tsir/src/builtins/regex.ts` +`spec/README.md`; `32d81cf16` +`.reports/tsl/census/qadi.json` (check-step 71-census-freshness). Filed `f8a8d8da9` T-P6-73 (see Deviations).
- Note on the prompt: the orchestrator's prompt called this a change-request fix with an existing branch; there was no branch and no review entry, the task was `todo`; its own NEW CLAIM line applied, so this is the first implementation.
- Decision (Instruction 1), the result carrier: the record option, without the array's own properties. The lib's `RegExpMatchArray` / `RegExpExecArray` map to `(string | undefined)[]` (`REGEXP_MATCH_ARRAY_TYPE`, `packages/tsir/src/builtins/regex.ts`; Lean `List (Option JsString)`), `RegExpMatchArray | null` to its option with `null` absent (`isRegExpMatchResultType`). The undefined capture is carried for every producer (a form, a parameter, an opaque external), so the lib's `string` element typing never becomes a model claim: `m[i]` at `string` is the existing narrowing of the joined option (`getDM`, a model failure on `undefined`), and with `noUncheckedIndexedAccess` off it stays the generic `TSL-E246` rule (H-14 clause (e), unchanged). `index`/`input`/`groups`/`indices` reads are refused `TSL-E214` (`MATCH_ARRAY_PROPERTIES`, `expr.ts`). No new TSIR kind, no schema change.
- Did:
  - TSIR (`forms.ts`, `catalogue.ts`, `es/string.ts`, `es/date-regexp.ts`, `regex.ts`): forms `RegExp.exec` (receiver rule of `test`), `String.match:regexp`, `String.search:regexp`, `String.replaceAll:regexp` (only a `RegExp.literal` argument whose flags hold `g`, read from `argExprs`: without `g` JavaScript throws a TypeError); all four in `LASTINDEX_FREE_FORMS`; `REGEX_ARGUMENT_FORM_IDS` / `REGEX_RECEIVER_FORM_IDS` replace the two inline id tests of `selectForm` (same behaviour for the T-P6-07 ids). Catalogue golden regenerated (forms and clause citations only; facts unchanged).
  - Front: `types/structural.ts` maps the two lib types (ES-lib origin only, `isEsLibRegExp`); `expr.ts`: `callShapeFacts` reads the two id sets, the synthesized call site covers match/search/replaceAll (the `Symbol.match`/`Symbol.search` protocol record), `regexSourceAt` (the one source reading, exported); `module-init.ts`: `lastIndexFreeCall` — a called `test`/`exec` whose receiver `regexSourceAt` reads `fresh`/`stateless` writes nothing (Instruction 3: the lowering's function, not a copy).
  - Lean (`lean/TsLean/Regex.lean`): `RegExp.exec`, `JsString.matchRegExp` (without `g` the exec array; with `g` every matched substring, `none` when none), `searchRegExp`, `replaceAllRegExp` (fails `unsupported` without `g`); 11 `#guard`s in `lean/TsLean/Tests/Regex.lean`. Facade rows for the four forms.
  - Not modelled (stay the opaque external): `String.matchAll:regexp` (an iterator; TSIR has no iterator value) and `String.replace:regexp:fn` (the per-match callback protocol is not modelled) → filed T-P6-73.
  - Spec EL-COMP-012 revision 1.10 §6.1 (table rows, the match-array paragraph, the scan sentence); `spec/README.md` 1.336 CCR-EL-335. No new diagnostic code (008 unchanged).
- Acceptance:
  - `npx vitest run packages/front/test/regex-match.test.ts packages/translate/test/regex-match.test.ts` → exit 0, 9 passed (front 6; translate 3: 2864 DRT rows (179 inputs × 16 functions) as `#guard`s through real Lean against fresh Node runs, undefined captures shown in the answers, plus a negative control).
  - zod: the ten format constants (`cuidRegex`, `cuid2Regex`, `ulidRegex`, `uuidRegex`, `nanoidRegex`, `durationRegex`, `emailRegex`, `ipv4Regex`, `ipv6Regex`, `base64Regex`) no longer get a write from their `X.test(…)` calls: an instrumented scan of zod (temporary logging, reverted) lists no write at any of those calls. They still carry `TSL-E244`, from OTHER writes in the reach of the refused class `ZodString` (the scan taints every stateful declaration of a reach that writes anything): `input.data = input.data.trim()` / `toLowerCase()` / `toUpperCase()`, `check.regex.lastIndex = 0`, `check.regex.test(…)` and `regex.test(…)` (a field and a call result, not `const` literals), `emojiRegex = new RegExp(…)`, `ctx.common.issues.push`. See Deviations 2.
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, then `--check` → exit 0. TSL-C3 13.14 % → 13.33 % (69 → 70 of 525; std-semver 29 → 30 end to end). Groups moved: `TSL-E305 the parameter type { [Symbol.match](string` 6 → gone; `TSL-E305 structural flow of argument 1 of es/String#prototype.match` new, 3 (std-semver: a `new RegExp` pattern given to `match`, the opaque external); `TSL-E244 … the function <name>, which is not extracted` 6 → 5; `TSL-E246 an index read whose use needs the element, with <name> off` 4 → 5 and `TSL-E230 a default value in a destructuring declaration` new, 2 (tempo: the match now lowers, and its element reads meet the existing flag-off and destructuring-default rules). Code totals: E305 6 → 3, E244 18 → 17, E246 5 → 6, E230 31 → 33.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no `scripts/**`, `package.json`, lockfile, `schema.ts`; `vitest.config.ts` is a `SPAWNING_TESTS` membership-only change, checked by `npx vitest run tests/vitest-projects.test.ts packages/translate/test/regex-match.test.ts packages/front/test/regex-match.test.ts` → exit 0, 16 passed).
- Pre-review gate (whole suites of the touched packages, then the check-steps, one module per command, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`):
  - `npx vitest run packages/tsir` → exit 0, 33 files, 2079 passed; `npx vitest run packages/front` → exit 0, 173 files, 8876 passed; `npx vitest run packages/translate` → exit 0, 199 files, 3295 passed (load 8–17).
  - steps 83-builtin-ids, 70-front-hygiene, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 88-census-generality-fresh → each exit 0; 71-census-freshness → exit 1 (qadi census stale: DecisionLog.ts 2 → 3 of 19), touches amended (`32d81cf16`), `node --experimental-strip-types scripts/tsl-census.mjs` regenerated `.reports/tsl/census/qadi.json` (92 → 93 of 986: `DecisionLog.ts#CURSOR`, a `const` regex tested by unmodelled code, no longer `TSL-E244`), rerun → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings only); `node scripts/check-plan.mjs --touches-diff T-P6-44` → exit 0 (26 paths inside); `node scripts/check-lean-axioms.mjs TsLean` → exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` then the plain run → exit 0; census `--check` (determinism) → exit 0.
- Hubs: `packages/front/src/lower/expr.ts`: clean (no co-holder); `packages/tsir/src/builtins/forms.ts`: clean (no co-holder); `packages/translate/src/facade.ts`: clean (no co-holder). Edits are local (new forms, rows, a helper, an exported reader; `regexSourceOf` keeps its signature and delegates).
- Tree: `b919c03ee8a90981e2624eeb8ab6b52abbd68406` before this entry; base `main` `32d81cf16`.
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, `mutation → killing test`):
  - selectForm without match/search/replaceAll in `REGEX_ARGUMENT_FORM_IDS` → front `exec, match, search and replaceAll … are the engine's forms`; exec dropped from `REGEX_RECEIVER_FORM_IDS` → same; `LASTINDEX_FREE_FORMS` without the four → same (`written` defined);
  - replaceAll `g` test inverted → same + `a call the forms do not model …`; removed → `a call the forms do not model …` (`replaceAllNoG`); exec result-type test removed → front forms test;
  - structural mapping disabled → 4 front tests; `.index` refusal disabled → `a read of a match array's own property …`; payload-of-option dropped → same;
  - scan `lastIndexFreeCall` always true → `the module-state scan …` (`GLOBAL_TESTED`); always false → forms + scan tests; `global` source admitted → scan test; the called-member check removed → scan test (`DETACHED`, `test` taken as a value); `exec` name dropped → scan test (`EXECUTED`);
  - Lean: `matchRegExp` ignores `g`, an undefined capture as `""`, search miss `0`, empty `g` match `some []` → each `TsLean.Tests.Regex` `#guard` and, Lean tests aside, `regex-match.test.ts` `every row agrees with Node`; `replaceAllRegExp` guard removed → `TsLean.Tests.Regex` (the front never selects a non-`g` literal, so DRT cannot reach it); facade `String.search:regexp` emitting `replaceRegExp` → DRT test.
  - Survivors, justified equivalent on every reachable input: (a) `String.match:regexp`'s own regex-argument test removed: a non-regex argument never has a `regexArgument` source (`regexSourceAt` answers only for a regex literal or a `const` bound to one), so `selectForm`'s source rule rejects it first (kept as the form's own guard); (b) the `isEsLibRegExp` test of the match-array mapping removed: a program type of that name is a declaration ref before `mapObject` (the fixture's `user-match.ts` interface and class both stay `ref` under the mutant); kept for a package type of the same name, as T-P6-07's `RegExp` guard.
- Regenerated artifacts: generality census (above); qadi census (above); catalogue golden; TSIR goldens, Lean corpus and digest unchanged (steps 72, 74, 77 green).
- Flakes: none.
- Deviations:
  1. Instruction 2: `String.matchAll:regexp` and `String.replace:regexp:fn` not built (no iterator value in TSIR; the callback protocol not modelled; the instruction makes the second conditional) → filed T-P6-73 (`f8a8d8da9`).
  2. Acceptance 2 is met as worded (no `TSL-E244` from a `RegExp#test` call on the constants), not in effect: the ten constants stay `TSL-E244` through `ZodString`'s other writes listed above. The scan is reach-coarse by design (EL-COMP-005 §2.1); attributing writes per object is a change of that rule, not of this task. Proposed to the orchestrator as a census-ranked follow-up, not filed (`TSL-E244` is a consequence class in the census rule).
- Open: Deviation 2 for the orchestrator. T-P6-73 waits on this task.
- Next: reviewer — the DRT test is `|spawning|` (Lean through `lake env`); the front test reads `fixtures/regex-match/{input,user-match}.ts`.


### 2026-12-18T00:50Z · wf108-rev-T-P6-44 · review → in-progress (changes requested)
- Reviewed tree `7abd67e2b` (base `main` `32d81cf16`, unmoved). §9 step 1: diff inside `touches` on `main` (`node scripts/check-plan.mjs --touches-diff T-P6-44` → exit 0, 26 paths); tracker diff empty; deviations 1 (matchAll / `replace` fn → T-P6-73) and 2 (acceptance 2 met as worded; the ten zod constants keep `TSL-E244` from other `ZodString` writes) accepted as justified.
- Acceptance re-run: `npx vitest run packages/front/test/regex-match.test.ts packages/translate/test/regex-match.test.ts` → exit 0, 9 passed. `node scripts/tsl-census.mjs --corpus generality` → exit 0, then `--check` → **exit 1** (`census.json is stale`) on the same tree, load 14.
- Cheap gates run: `node scripts/check-plan.mjs` → 0; spec registries/links/ccr → 0; `node scripts/check-front-hygiene.mjs` → 0.
- Reviewer mutations: Lean `matchArray` capture end taken as the string end → killed by translate `every row agrees with Node`; `lastIndexFreeCall` without the callee-identity test (`same(strip(call.expression), access)`) → **survives** (front `regex-match.test.ts` and `module-init*` tests all pass).
- Findings:
  - [ ] **F1 (bounce, determinism / check-step 88):** the regenerated generality census is not deterministic. The new group `TSL-E305 structural flow of argument 1 of es/String#prototype.match` (std-semver `v:semver/parse.ts#parse`) carries an example message naming the anonymous record `Record__@match@<N>-<hash>`, where `<N>` is the TypeScript checker's internal symbol id of the `[Symbol.match]` member (`__@match@<symbolId>`, from `registerAnonymousRecord(ctx, "Record", fields.map((f) => f.name)…)`, `packages/front/src/types/structural.ts:348`). Three generator runs on the unchanged branch wrote `Record__@match@314-5d651697f83a`, `@10-b2a1cb2acb9e` and `@316-966b50b21bf8`; the committed file has `@10-…`, so `--check` (check-step 88) fails on most runs. Make the message stable: e.g. spell a well-known-symbol member as `[Symbol.match]` (not the escaped `__@match@<id>`) in the record's name/`describeType`, or have the call-flow message not name the synthesized record; then regenerate the census and show 3 consecutive `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Check whether any other emitted name (TSIR goldens, Lean corpus) can carry `__@<sym>@<id>` from this path.
  - [ ] **F2 (test gap):** the `module-init.ts` `lastIndexFreeCall` callee-identity guard has no killing test. Add a fixture case where the regex method is passed as a call argument, e.g. `xs.some(DETACHED_ARG.test)` or `use(RE.test)` in a refused function, and assert the constant keeps `TSL-E244`.
- Baseline-only: n/a (no full gate: changes requested before §9 step 5).
