---
id: T-P6-20
title: "Relational comparison (`<`, `<=`, `>`, `>=`) on two strings (UTF-16 code-unit order) and on `string | number` operands (the ECMA-262 IsLessThan algorithm)"
phase: P6
lane: front
status: done
owner: wf54-impl-T-P6-20
claimed_at: 2026-12-13T05:17:25Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-08, T-P6-18]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/translate/src/**"
  - "packages/front/test/string-relational-comparison.test.ts"
  - "packages/front/test/fixtures/string-relational-comparison/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/string-relational-comparison.test.ts"
  - "packages/translate/test/fixtures/string-relational-comparison/**"
  - "packages/smt/src/**"
  - "lean/TsLean/**"
  - "scripts/grids/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/012-jsstring-semantics.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/flows.test.ts"
  - "packages/tsir/test/walk.test.ts"
  - "packages/tsir/test/support/positions.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "spec/README.md"
  - "packages/smt/test/string-relational-comparison.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-004, ADR-EL-008, ADR-EL-009]
evidence: []
ccr: CCR-EL-306
---

# T-P6-20 — Relational comparison on two strings and on `string | number` operands

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-08](T-P6-08-primitive-unions.md) (the `string | number` sum), [T-P6-18](T-P6-18-es-global-functions.md) (StringToNumber, for the mixed case)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from a probe of generality library A: `TSL-E212` *relational comparison on non-numeric operands*. Not in the census: it is masked by `TSL-E230` and `TSL-E103` on the same declaration (the census counts a declaration's first refusal).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`a < b` (and `<=`, `>`, `>=`) where both operands are `string` lowers to a TSIR string comparison whose Lean meaning is the lexicographic order of UTF-16 code units (ECMA-262 §7.2.13 IsLessThan, step 3); where an operand is a `string | number` union (T-P6-08) it lowers to a match on the two kinds that applies IsLessThan: both strings compare by code units, otherwise both go through ToNumeric (StringToNumber for a string, T-P6-18) and compare as numbers (NaN makes every comparison `false`).

## Why

`packages/front/src/lower/expr.ts` admits a relational operator only on two numbers (`TSL-E212` "relational comparison on non-numeric operands"). Sorting and comparing strings is ordinary code, and comparators over mixed numeric/string segments (version strings, identifiers) need the mixed case.

Evidence (scratch copy of compare-versions under `.tmp/`, `ts-lean extract --json`):

- Probe `compareStringsP(a: string, b: string)` with `if (ap > bp) return 1; if (ap < bp) return -1` over two `string` locals → `TSL-E212` relational comparison on non-numeric operands. A one-line `(a: string, b: string) => (a < b ? 1 : 0)` → the same.
- `compare-versions@497a7e0` `v:src/utils.ts#compareStrings` compares `ap > bp` and `ap < bp` where `ap`, `bp` are `string | number` (the result of `forceType`, which makes both the same kind at run time but not in the static type). It is the element comparison of `compareSegments`/`compareVersions`.

## Read first

- `packages/front/src/lower/expr.ts` (the relational branch, `TSL-E212`)
- `lean/TsLean/String.lean` (`JsString` as UTF-16 code units), `lean/TsLean/Num.lean` (`JsNum.lt`/`le`: NaN is unordered)
- [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md), [ADR-EL-004](../../../../spec/decisions/004-tsir-versioned-contract.md) (a new TSIR operation is a versioned schema change and needs a CCR)
- [T-P6-08](T-P6-08-primitive-unions.md) (the sum and the `typeof` match this task's mixed case reuses)

## Deliverables

- a TSIR string-comparison operation (or a `str` op family) and its Lean definition (`JsString.lt`, `le`, …) with lemmas the proofs need (irreflexivity of `<`, `a < b ↔ b > a`, totality of the code-unit order)
- the `string | number` lowering through IsLessThan
- an SMT encoding or an explicit "unsupported" for the new op (T-PS rows)
- Node grids over non-BMP strings, lone surrogates, prefixes, and mixed `"10" < 9`-style pairs; the regenerated census and TSIR goldens if they move

## Instructions

1. Add the operation to the TSIR schema under ADR-EL-004 (a new spelling, minor version, consumers' accepted range); reserve the CCR at claim.
2. Define the Lean order on code-unit lists (lexicographic; a proper prefix is less) and prove the lemmas above in the library.
3. For `string | number` operands (after T-P6-08), lower to a match: (string, string) → the string order; any other pair → ToNumeric of each (StringToNumber from T-P6-18; a `bigint` member stays refused) and `JsNum.lt`.
4. Any other operand mix (objects, booleans, `undefined`) keeps `TSL-E212` with its detail.

## Acceptance criteria

- [x] string/string and `string | number` comparisons extract, translate and agree with Node on the grid — `pnpm vitest run packages/front/test/<the new test>` and `pnpm vitest run packages/translate/test/<the new test>` → exit 0
- [x] the Lean lemmas build — `~/.elan/bin/lake build TsLean` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [x] TSIR goldens and digest regenerated per PROTOCOL §8 R1–R3 if they change: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [x] spec checks for the 005/008 change: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- JavaScript compares strings by UTF-16 code units, not code points and not locale: `"\u{1F600}" < "￿"` is `true`.
- In the mixed case `"abc" < 1` and `1 < "abc"` are both `false` (NaN), and `"10" < 9` is `false` while `"10" < "9"` is `true`.
- `localeCompare` is a different operation (locale-dependent): out of scope.

## Out of scope

- `localeCompare`, `Intl.Collator`
- Relational comparison on `bigint`, `Date` or objects (`valueOf`)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/string-relational-comparison.test.ts`, `packages/front/test/fixtures/string-relational-comparison/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/string-relational-comparison.test.ts`, `packages/translate/test/fixtures/string-relational-comparison/**`

### 2026-12-12T13:02Z · wf53-impl-T-P6-20 · claimed → todo (claim released, PROTOCOL §3.4 / §11.1)
- Released right after claiming: not eligible under §3 rule 4. T-P0-79 (owner wf52-impl-T-P0-79, `claimed` on main since 2026-12-12T11:45Z) lists `packages/front/src/**`, `packages/front/test/**`, `packages/translate/src/**`, `packages/translate/test/**`, `spec/components/008-tsl-diagnostics.md` and `fixtures/golden/tsir/**`, which contain this task's `packages/front/src/lower/expr.ts`, `packages/translate/src/**` and its front/translate test paths (check-plan warned "active touch overlap: T-P0-79 and T-P6-20" at the claim; same situation as the T-P2-25 release in a05cfec6f). The CCR-EL-302 reservation is released with the claim. No work was started; no branch or worktree exists.
- Unblocking condition: T-P0-79 leaves claimed/in-progress/review (done, released, or its touches narrowed by a §6.3 plan amendment so they no longer contain `packages/front/src/lower/expr.ts`, `packages/translate/src/**` and the front/translate test paths above).

### 2026-12-13T07:06Z · wf54-impl-T-P6-20 · in-progress → review
- Did: CCR-EL-306, `tsir/0.13`. New TSIR expression `rel` {op: lt|le|gt|ge, l, r}. `packages/tsir/src/schema.ts` has a strict decoder, a version gate (`rel` is refused in a document of tsir/0.12 or older) and `validateRel` (a `rel` whose two operands are both numeric is malformed in every version). `forEachExprNode` is shared with forEachLibCall. `version.ts`: SCHEMA_VERSION is now 0.13. `flows.ts` has the field roles, the child table and OPERAND_REASONS. Front, `lower/expr.ts`: two numbers keep `num`; an operand that is a string, a string literal, a string enum or a `typeofUnion` of string and number members gives `rel`; any other operand stays TSL-E212 with a reason (`relOperandRefusal`, which judges both operands). `rel` is also classified in specs.ts, value-sources.ts and unknown-uses.ts. Translator, `expr.ts` `emitRel`: two strings emit the pure `TsLean.JsString.<op>`; anything else emits one monadic binding `TsLean.JsStrNum.<op>`, with a union operand matched into `JsStrNum.str/num`. Also scoped-names, and the reference run in model-run.ts (ECMA IsLessThan, which refuses a non-integral StringToNumber result like every other reference-run boundary). SMT encode.ts: `rel` is reported unsupported. Lean: `String.lean` adds JsString.gt/ge and gt_iff_lt, ge_iff_le, gt_irrefl, ge_refl, le_eq_not_gt. `Global.lean` adds the inductive JsStrNum (str|num) with toNum, lt/le/gt/ge and lemmas lt_str, le_str, lt_num, le_num, gt_eq_lt, ge_eq_le, lt_irrefl_str. Grid: `scripts/grids/relational.mjs` produces `lean/TsLean/Tests/GridRelational.lean` (4962 guards checked against Node: non-BMP characters, lone surrogates, proper prefixes, numeric strings, NaN, ±Infinity). Spec: 005 rev 1.31 (§6 row `<!-- k:rel -->`, §8.1, §8.2), 012 rev 1.8, 008 rev 1.76 (TSL-E212 narrowed, no new code), register 1.306. New tests: packages/{front,translate,smt}/test/string-relational-comparison.test.ts; the translate test is in SPAWNING_TESTS. Plan commit on main 5d84db420: T-TRK-15 depends_on += T-P6-20 (V10, specs.ts).
- Acceptance: `npx vitest run packages/front/test/string-relational-comparison.test.ts packages/translate/test/string-relational-comparison.test.ts packages/smt/test/string-relational-comparison.test.ts tests/vitest-projects.test.ts` exit 0, 22/22 · `lake build TsLean` exit 0 · `lake build TsLean.Tests.GridRelational` exit 0 (4962 guards) · `node scripts/check-lean-axioms.mjs TsLean` exit 0, clean · `gen-tsir-goldens.mjs --check` exit 0, 52 byte-identical (only manifest.json's schemaVersion changed) · `gen-corpus-lean --check` exit 0, 148 · `gen-lean-grids --check` up to date · `tsl-census.mjs --corpus generality` (no change) then `--check` exit 0 · `check-registries && check-links && check-ccr` exit 0 · `pnpm typecheck:packages` exit 0 · `check-front-hygiene` ok · `check-plan` exit 0. Pre-review gate, whole suites one at a time: tsir 2017/2017; front 8215/8216 (the 1 failure was diagnostics.test ENOSPC in /tmp, passed alone); smt 270/270; translate 3187/3187. `TSL_PARTIAL_OK=1 run-check --step 71-census-freshness` exit 0 after the regen. `pnpm check` exit 0: deferred to §9 step 5 (reviewer).
- Full checks (§7 exception (a): schema.ts and scripts/grids/**), detached, 2 runs. Run 1: 71-census-freshness FAILED; qadi PortKey.ts#byText moved TSL-E212 → TSL-E101 (still refused, count 0/3 unchanged); regenerated and committed. Run 2: every check-step ok except vitest, with 2 unexpected failures plus the 3 known evaluate-decision.differential failures. (a) packages/cli/test/verify.test.ts digest: the report's schemaVersion went tsir/0.12 → tsir/0.13 (same bytes, no claim moved); the report and digest were regenerated with `pnpm ts-lean verify --gate --report … --digest …` (TSL-C3 218/320, 68.13 %, verdict pass) and the test passes alone, 38/38. (b) tests/mutation-ledger.test.ts "stryker.config.mjs mutates exactly fullMutateScope" ("iterate profile has no phase B") passes alone, 36/36: a load or env-stub-order flake, not related to this diff (no stryker or mutation file touched).
- Tree: c18003bf4f65520e8ba122d19e54c99fc524791c (before this handoff commit); base main ff9056d15
- Baseline-only: no in run 2 as it ran (the stale verify digest, now regenerated, plus one flake); I expect yes on the reviewer's run.
- Probes: 37 mutations, all killed in the end. schema M1–M8 (version gate, both-numbers check, the numeric-literal branch, validateRel in module and program, the constants/specs walk, SCHEMA_VERSION) were killed by version.test.ts. Front F1–F13: F5 (the number tag), F6 (the unknown guard), F8 (the right operand only) and F10–F12 (the unknown-use walk) first survived. F5 and F6 were redundant guards (typeofTagOfMember plus the num pre-check; UNKNOWN_TYPE is opaque and falls to the declkind reason), so I removed them. F8 is killed by the new stringLessBoolUnion. F10–F12 are killed by the new castLess/castGreater (TSL-E101). F13 (the specs.ts case) survives: a type-only exhaustiveness line, kept for tsc. V1 (value-sources) killed by value-sources.test. Translator T1–T5: T5 (the typeofUnion guard in isStringOperand) was redundant and removed; the rest were killed by the translate test; T3 by the new number-operand test. Reference run R1–R4: R3 (strict gt) is killed by the new SAME_NOT_ABOVE constant; the others by the constants test. scoped-names N1 is killed by the translate emission test. SMT S1 is killed by the new smt test. Lean L1–L3 (le→lt, gt not swapped, str swapped) break the GridRelational or lemma build.
- Regenerated artifacts: changed. fixtures/golden/tsir/manifest.json (schemaVersion), packages/tsir/test/sample.tsir.json (a `rel` row), .reports/tsl/census/qadi.json (byText code), .reports/tsl/verify/report.json and packages/cli/test/golden/corpus.report.digest.json (report sha only; the claims part of the digest is unchanged). Generality census: unchanged (no declaration moved per library; compare-versions compareStrings is masked by its earlier TSL-E230/TSL-E103 refusals, and the census counts the first refusal).
- Flakes: front diagnostics.test.ts ENOSPC (mkdtemp /tmp; /home at 99 %), passed alone at load 8.0. mutation-ledger wiring test in full check 2, passed alone at load about 16.
- Evidence: branch tsl/T-P6-20-string-relational-comparison; logs in the worktree's .tmp/full-check-1.log and .tmp/full-check.log
- Deviations: (1) Touches amended (§6.3). The new TSIR kind must be classified in every exhaustive switch and table of its consumers: tsir version.ts, flows.ts, the version/flows/walk tests, positions.ts, generate-sample.mjs and sample.tsir.json; front specs.ts, value-sources.ts, unknown-uses.ts and the value-sources/primitive-unions tests; translate tuples/primitive-unions tests (primitive-unions `less` now extracts); spec/README.md (register); the smt test; qadi.json and the verify report/digest (regenerated). (2) The mixed case's match is not a TSIR `cond` that the front synthesizes. It is the Lean `JsStrNum` sum plus one constructor match that the translator emits: each operand is evaluated once and no narrowing is synthesized. The semantics (ECMA IsLessThan) are pinned by the grid and the Node rows. (3) A number operand inside `rel` (number against string|number) is rejected by tsc (TS2365), so no source reaches it. The translator still handles it (`JsStrNum.num`), and a retyped-TSIR test checks it against Node.
- Open: /home is at 99 % (20 GB free), which caused the ENOSPC flake. T-TRK-15 now waits on this task.
- Next: The reviewer runs pnpm check (§9 step 5). The 3 evaluate-decision differentials are the known baseline. vitest.config.ts changes only in membership (SPAWNING_TESTS).

### 2026-12-13T08:40Z · wf54-rev-T-P6-20 · review → in-progress (changes requested)
- Reviewed: tree 581521be1 (base 5d84db420; main ff9056d15 moved by plan commits only). §9 step 1: tracker diff empty; every changed path is in `touches` (vitest.config.ts: SPAWNING_TESTS membership only, §8). Deviations 1–3 accepted: (1) the amended paths are the exhaustive consumers of the new kind; (2) the `JsStrNum` sum is the IsLessThan match by definition, and `lt_str`/`lt_num` plus the grid pin it; (3) confirmed with tsc: `number < string | number`, `string | number < number`, `1|2 < string | number`, `number < "a" | 1` are all TS2365. A §7 exception (a) diff (schema.ts, scripts/grids/**), so this is a solo review, not the train.
- Acceptance re-run (§9 step 2), all as claimed: the 3 new test files + tests/vitest-projects.test.ts → exit 0, 22/22 · `lake build TsLean` exit 0 · `lake build TsLean.Tests.GridRelational` exit 0 · `check-lean-axioms TsLean` clean · `gen-lean-grids --check` up to date (4962) · `gen-tsir-goldens --check` 52 byte-identical · `tsl-census --corpus generality` (no diff) then `--check` exit 0 · check-registries/links/ccr exit 0.
- Probes at the public interface (throwaway, under .tmp/): TS enums (numeric enum refused TSL-E114 before the comparison; string enum → pure `JsString.lt`), `"a" | 1`, an aliased `string | number`, `string | 5`, a template-literal type, and `rel` nested under `===`. All extract and emit as expected, and the probe module compiles in Lean with `#guard`s `mixLit "10" "9" = true` and `mixLit 10 "9" = false`.
- Mutations (§9 step 3, independent): 19 run. Killed: P3 (reference run gt/ge without the swap), P4 (`isMonadic` always pure), P5 (union arms str↔num), P6 (number union member refused), P7 (enum refused), P8 (option message), P11 (version gate at 0.12), P12/P13 (both-numeric check, numeric literal), P14 (`validateRel` dropped in decodeTsirModule), P15 (SMT silently opaque), P17 (value-sources case), P18 (flows reason), Lean L (`JsStrNum.le` uses `JsNum.lt`: GridRelational fails). Equivalent on reachable input: P9 (a number tag refused: tsc rejects every number operand, see (3) above), P10 (an unmapped type admitted: the declaration is refused for the type anyway), P16 (unknown-uses `rel` left operand ADMITTED: no operand that `rel` admits can hold `unknown`). **Survivors: P2 and P2b** (below).
- Cheap gates (§9 step 4): `pnpm typecheck:packages` exit 0 · `check-front-hygiene` ok · `check-plan` exit 0 (only the two stale-tracker warnings a branch always has).
- Findings (changes requested):
  - [ ] **F1, a survivor in the reference run (`packages/translate/src/model-run.ts`, `case "rel"`, the two-strings line `return strict ? a < b : a <= b`).** Replacing it with `return a < b` (P2) or with `return a <= b` (P2b) leaves the whole translate suite green (`packages/translate/test/string-relational-comparison.test.ts` 5/5). No constant compares two equal strings: ORDERED and ASTRAL_FIRST use distinct strings, so `<` and `<=` agree, and SAME_NOT_ABOVE pins strictness only on the number branch. This is reachable and not equivalent. The reference run's verdict decides whether a constant is emitted (`checkConstant`), so a wrong branch value in, for example, `export const C = ("a" <= "a") ? 1 : compareSegments("1.5", 1)` would let a constant whose Lean value fails pass as `completes` (P2), or refuse a constant that completes (P2b). Fix: add fixture constants that compare equal strings, e.g. `SAME_STRING_LE = "a" <= "a"` (true), `SAME_STRING_NOT_LT = "a" < "a"` (false) and ideally the `>=`/`>` pair, to the constants test's `emittedConstants`, and show that P2 and P2b are killed.
  - [ ] **F2, a mis-attributed killing test (evidence accuracy).** The handoff says F10–F12 (the unknown-use walk through `rel`) are killed by castLess/castGreater. They are not. With `sub(e.l, ADMITTED)` castLess is still TSL-E101 with the same message (the operand of the cast is refused at the cast, before the comparison's position matters), and the front suite stays 9/9. The positions are equivalent on reachable input: an operand that `rel` admits is a string, a number or a string|number union and never holds `unknown`. Fix: rename the test at `packages/front/test/string-relational-comparison.test.ts:112` and correct its comment so it no longer claims to check that "the walk visits both operands of `rel`" (it checks that a cast into an operand stays refused), and record F10–F12 as equivalent, with this reason, in the next handoff.
  - [ ] **F3 (nit), an orphaned doc comment** at `packages/front/src/lower/expr.ts:1725`. The new `relOperandRefusal` block was inserted between `holdsTypeofUnion`'s JSDoc ("The type names a union of primitive members …") and its function. `relOperandRefusal` now carries two JSDoc blocks and `holdsTypeofUnion` (line 1749) has none. Move the old line back above `holdsTypeofUnion`.
- Next review: re-run steps 1–4 on the new diff, the P2/P2b mutations, and then the full gate solo (§7 exception (a)).

### 2026-12-13T07:31Z · wf54-impl-T-P6-20 · in-progress → review
- Did (the three findings of wf54-rev-T-P6-20):
  - [x] F1: four constants added to the fixture (`packages/front/test/fixtures/string-relational-comparison/input.ts`, appended after SAME_NOT_ABOVE so FRACTION_SEGMENT's `at 43:7` does not move): `SAME_STRING_LE = "a" <= "a"` (true), `SAME_STRING_NOT_LT = "a" < "a"` (false), `SAME_STRING_GE = "a" >= "a"` (true), `SAME_STRING_NOT_GT = "a" > "a"` (false). They are in `emittedConstants` of the constants test (reference run `completes` with Node's value, `emitted`, a Lean `#guard` each) and their Node values are pinned in the toEqual row.
  - [x] F2: the test at `packages/front/test/string-relational-comparison.test.ts:112` is renamed "an `unknown` value cast into either operand stays refused at the cast (TSL-E101)", with a comment that the cast is the refused unknown use; the fixture comment above castLess says the same. F10–F12 (the unknown-uses `rel` positions) are recorded as **equivalent on reachable input**, not killed: an operand that `rel` admits is a string, a number or a string|number union and never holds `unknown`, and a cast from `unknown` into an operand is refused at the cast (TSL-E101) before the operand position matters. The previous handoff's "F10–F12 are killed by castLess/castGreater" was wrong.
  - [x] F3: the `holdsTypeofUnion` JSDoc is moved back above its function in `packages/front/src/lower/expr.ts`; `relOperandRefusal` has one doc block again.
- Mutations: P2 (`model-run.ts` two-strings line → `return a < b`) killed by the constants test ("SAME_STRING_LE: expected 'false' to be 'true'"); P2b (→ `return a <= b`) killed by the constants test ("SAME_STRING_NOT_LT: expected 'true' to be 'false'"). File restored afterwards (`git diff` empty).
- Acceptance / gates (load 16–22):
  - `npx vitest run packages/front/test/string-relational-comparison.test.ts packages/translate/test/string-relational-comparison.test.ts` → exit 0, 14/14
  - pre-review gate: `npx vitest run packages/front` → exit 0, 8217/8217 · `npx vitest run packages/translate` → exit 0, 3188/3188 · `npx vitest run packages/smt` → exit 0, 271/271 (tsir, cli and lean unchanged by this round)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 52 byte-identical · `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → ok · `node scripts/check-plan.mjs` → exit 0 (only the two stale-tracker warnings a branch always has)
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer, solo: §7 exception (a))
- Tree: 2326f6b6abc441143da13db09cf71c668b4fd8ae + this round's commit; base main ff9056d15. No touches change; all edited paths are in `touches`.
- Open: none. / Next: the reviewer re-runs steps 1–4, P2/P2b, and the full gate solo.

### 2026-12-13T10:05Z · wf54-rev-T-P6-20 · review → done (approved, train: solo)
- Reviewed: tree f70438a20 (base 5d84db420), then rebased onto main ff9056d15 (plan-only commits: T-P4-22/23/24 task files and .plan/TRACKER.md; no code input moves) → 61356cc89. Solo review, not the merge train: a §7 exception (a) diff (`packages/tsir/src/schema.ts`, `scripts/grids/**`), so the reviewer runs the full gate once and merges (§9 step 5).
- §9 step 1: the round's diff (2326f6b6a..f70438a20) is exactly F1–F3: four equal-string constants in the fixture and in `emittedConstants` with their Node values pinned; the castLess/castGreater test renamed and its comments corrected; the `holdsTypeofUnion` JSDoc back above its function (`relOperandRefusal` has one doc block). F10–F12 recorded as equivalent with the reason I gave; accepted. Tracker diff vs main empty; every changed path is in `touches` (vitest.config.ts: SPAWNING_TESTS membership only).
- §9 step 2, acceptance re-run: the 3 new test files + `tests/vitest-projects.test.ts` → exit 0, 22/22 · `check-lean-axioms TsLean` → clean (2626 declarations) · `gen-tsir-goldens --check` → 52 byte-identical · `tsl-census --corpus generality --check` → exit 0 · `check-registries && check-links && check-ccr` → exit 0 · `lake build TsLean` and the GridRelational guards → inside the full gate below (76-lake-proofs / lean steps ok).
- §9 step 3, mutations (independent, `packages/translate/src/model-run.ts` the two-strings line of `case "rel"`): `return a < b` → killed (constants test, "SAME_STRING_LE: expected 'false' to be 'true'"); `return a <= b` → killed ("SAME_STRING_NOT_LT: expected 'true' to be 'false'"); `strict ? a <= b : a < b` (strictness inverted) → killed ("SAME_STRING_LE ..."). File restored, `git diff` empty. F1 closed.
- §9 step 4, cheap gates: `pnpm typecheck:packages` → exit 0 · `check-front-hygiene` → ok · `check-plan` → exit 0 (686 tasks; only the two stale-tracker warnings a branch always has).
- R4 (after the rebase): `gen-tsir-goldens.mjs` → 52 written, no diff; `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, TSL-C3 218/320 (68.13 %), 700/700 PROVEN, no diff. Digest claims part (`verdict, steps, summary, register, theorems`) identical to main; only `report.sha256` differs (the report's schemaVersion tsir/0.13), as the implementer's handoff explains. Lean corpus not listed (unchanged; 74/75 steps pass in the full gate).
- Full gate (§9 step 5, solo, once, detached, load 12–25): `pnpm check` → exit 0, "run-check: all steps passed"; vitest 16112 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only (486 files). baseline-only: yes. Log: worktree `.tmp/rev-full-check.log`. The `fatal: update_ref … mutation-ledger` lines in the log are the mutation-ledger tests' expected negative cases in fixture repositories (those tests pass).
- Verdict: approved; status done; merged by the §9 merge snippet from the primary checkout.
