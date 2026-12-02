# OUT exit report

> **Task:** T-OUT-EXIT · **Measured:** 2026-12-02 on a worktree of `main` at `125d7324` (the claim commit; T-OUT-01 to T-OUT-26 all `done`) · **Author:** wf34-impl-T-OUT-EXIT
> **Verdict:** the OUT exit gate holds, with two measured discrepancies in the deletion check (section 2) and one residual against D-05 Decision 6 (section 5). D-05's own test-scoped gate (`fresh: (` in `packages/translate/test`, "0 hits") is **not met literally: 1 hit** (`test/adapter-json.test.ts:29`, a `FacadeLean` stub, not a scope), and the `moduleIdentity` deletion pattern hits an internal function, its tests and a comment. Every hit is classified in section 2; the literal residuals and the two hand-built `DeclarationScope` tests are owned by **T-FLOW-37** (finding C10.24, filed 2026-12-02 in plan commit `fbc92ad3`; FLOW epic, in `T-FLOW-EXIT`'s `depends_on`). Every gate of Instruction 2 passes on `main`. PROVEN is unchanged by every OUT task (586 → 586 across T-OUT-01/02/03; the later 586 → 582 → 583 moves belong to T-P2-26 and T-P6-27, section 7). The `expect(` total over `packages/translate/test` is 3523 against the pre-REF baseline of 891. Every finding OUT closes is `closed` in the tracker. The DRT post-state gap is owned by T-RUN-06, which is `done` (section 6).

Pre-REF base: `74c640d0` (the T-REF-01 claim-time `main`, where its baseline was taken; REF-exit section 3). All commands ran in `../tsl-T-OUT-EXIT`, a worktree of `main` at `125d7324` plus this task's two files (this report and `.plan/GLOSSARY.md`); `packages/`, `scripts/`, `lean/`, `spec/` and `tests/` are identical to `main`.

## 1. Gate table (D-05 Verification; OUT README exit gate)

| # | Check | Target | Measured | Command | Result |
|---|---|---|---|---|---|
| 1a | Behaviour preserved: corpus | byte-identical | `gen-corpus-lean --check: 138 corpus files byte-identical`, exit 0 | `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` | pass |
| 1b | Order and environment independence | byte-identical across two processes | `lean-determinism: 138 generated files (50 source maps) byte-identical across two processes (second pass: other TZ/locale/TMPDIR, reversed module order)`, exit 0 | `node --experimental-strip-types scripts/check-determinism.mjs --lean` | pass |
| 1c | Emitted examples | byte-identical | exit 0 (three expected "Node diverges (killed at 5 s)" notes for `forever`, which the generator prints on every run) | `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` | pass |
| 1d | Source maps | every map round-trips | `50 modules round-trip: 117 functions + 6 constants spanned from TSIR; 154 types (69 with a statement span, 85 synthesized without one); 75 front-end refusals and 0 translator refusals reported`, exit 0 | `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` | pass |
| 1e | Lean corpus builds (check step 75) | build ok, axiom audit clean | `Build completed successfully (74 jobs)`; `TsLeanCorpus: 107 source files; 4857 declarations in 72 modules ... 4750 kernel-replayed ...; clean` | `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 75-lake-corpus` (and the module run alone for its output) | pass |
| 1f | Proofs (check step 76) | build ok, axiom audit clean | `Build completed successfully (84 jobs)`; `TsLeanProofs: 82 source files; 6504 declarations in 82 modules ... 6396 kernel-replayed ...; clean` | `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` | pass |
| 1g | DRT `pr` (check step 80) | 0 divergences | `drt: PASS (seed 1592606800)`, `20803 cases in 31.1 s`, outside pin `107 declaration(s) held ..., 0 rise(s), 0 stale module(s), 0 unpinned` | `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` | pass |
| 1h | PROVEN count | unchanged by OUT | `583 theorems in TsLeanProofs, 583 PROVEN, 0 UNPROVEN; kernel replay of 1706 declarations ok`, verdict pass; the digest written equals the committed one byte for byte (`cmp`); 586 at the pre-REF base and through every OUT merge (section 7) | `pnpm ts-lean verify --gate --report .tmp/verify-report.json --digest .tmp/verify-digest.json` then `cmp .tmp/verify-digest.json packages/cli/test/golden/corpus.report.digest.json` | pass |
| 2 | Outcome completeness | every TSIR declaration has exactly one outcome; `leanLine` holds its site name or refusal code | `translation.test.ts` "has exactly one outcome per TSIR declaration", "places every declaration where its outcome says: the site name, or the refusal comment", "names, for a TSL-E507, a declaration that is refused or absent ..." pass (inside row 6b) | `pnpm vitest run packages/translate/test/translation.test.ts` (inside row 6b) | pass |
| 3 | Single emission | one emitter entry per declaration per `translate()` | `translation.test.ts` "emits each declaration exactly once" (`emissionLog`, reset at each `translate()` call) passes | inside row 6b | pass |
| 4 | No hand-built scope | 0 hits | **6 hits, none a hand-built `EmitContext`** (section 2, row 1); `EmitContext`, `resultName`, `scopeNames` → 0 hits; **D-05's own test-scoped gate (`rg -n "fresh: \(" packages/translate/test`, target 0) has 1 hit** (`test/adapter-json.test.ts:29`, a `FacadeLean` stub); two tests build a `DeclarationScope` by hand (section 5) | `rg -n "EmitContext\|resultName\|scopeNames\|fresh: \(" packages/translate`; `rg -n "fresh: \(" packages/translate/test` | not met literally (also D-05's test-scoped gate: 1 hit); met as classified in section 2; literal residuals owned by T-FLOW-37 (C10.24) |
| 5 | No text parsing | 0 hits | no output, exit 1 | `rg -n "findDeclLine\|REFUSAL_COMMENT" packages/translate/src` | pass |
| 6a | No deep imports (check step 84) | 0 hits | `check-translate-imports: ok (750 source files outside packages/translate)`, exit 0 | `node scripts/check-translate-imports.mjs` | pass |
| 6b | Translator, CLI, census and gate suites | pass | `Test Files 136 passed (136)`, `Tests 2288 passed (2288)`, 511.6 s, exit 0 (load 20 to 34) | `pnpm vitest run packages/translate/test packages/cli/test tests/tsl-census-e2e.test.ts tests/check-translate-imports.test.ts` | pass |
| 7 | Interface | D-05's plus `DEFAULT_LEAN_ROOT`; no `@deprecated transitional` | `@deprecated transitional` → no output, exit 1; the export list (section 2) is D-05's plus `DEFAULT_LEAN_ROOT`, the types D-05's own signatures name, `leanToTs`/`tsToLean` (spec 004's lookups) and `VERSION` | `rg -n "@deprecated transitional" packages/translate/src`; `packages/translate/src/index.ts` | pass, with the extras named in section 2 |
| 8 | Backward mode | rows 1–8 agree with Node in real Lean; rows 9–12 refused with the stated codes; `backward.ts` gone | `backward-mode.test.ts` passes inside row 6b (rows 1–8, 13–15, 23–28, 30, 32 against Node in the real Lean compiler; rows 9–12, 16, 19–21, 28, 29, 31, 33 refused with their codes; the control guard fails Lean); `test ! -e .../backward.ts` exit 0 | `pnpm vitest run packages/translate/test/backward-mode.test.ts` (inside row 6b) | pass |
| 9 | Assertions kept | ≥ the pre-REF baseline | 3523 against 891 | `rg -c "expect\(" packages/translate/test \| awk -F: '{s+=$2} END {print s}'` | pass |
| 10 | DRT post-state gap | owned, status recorded | T-RUN-06, `done` (section 6) | `rg -n 'T-RUN-06' .tasks/reports/OUT-exit.md` | pass |
| 11 | Full gate | exit 0 except the baseline | deferred to the reviewer's single run (PROTOCOL §7 as amended 2026-12-01; §9 step 5 runs it solo for an epic exit) | `pnpm check` | reviewer |

## 2. Deletion check

Run in the worktree; `rg` exit 1 means no match. Each command of Instruction 3, its output, and the expected result.

```text
$ rg -n "EmitContext|resultName|scopeNames|fresh: \(" packages/translate
packages/translate/src/adapters/json.ts:56:const NO_NAMES: FacadeLean = { type: () => "_", field: (name) => name, fresh: (base) => base }
packages/translate/src/facade.ts:46:  readonly fresh: (base: string) => string
packages/translate/src/facade.ts:287:    lean: { type: () => "_", field: (name) => name, fresh: (base) => base },
packages/translate/src/lean-names.ts:289:export function reservingFresh(fresh: (base: string) => string, reserved: ReadonlySet<string> | Reserved, root: string, generated?: Set<string>): (base: string) => string {
packages/translate/src/expr.ts:677:          lean: { type: (type) => tyOf(type, ctx), field: projName, fresh: (base) => ctx.names.fresh(base) },
packages/translate/test/adapter-json.test.ts:29:const LEAN = { type: (t: TsirType) => (t.k === "ref" ? t.decl.slice(t.decl.indexOf("#") + 1) : "?"), field: (name: string) => name, fresh: (base: string) => `${base}_1` }
exit=0        expected: no match. NOT MET literally; see the classification below
$ rg -n "findDeclLine|REFUSAL_COMMENT" packages/translate/src
exit=1        expected: no match. Met
$ rg -n "@deprecated transitional" packages/translate/src
exit=1        expected: no match. Met
$ rg -n "moduleFiles|FunsExternal_Template|translateProgram|translateModules|oracleTable|moduleIdentity|withLeanRoot|currentLeanRoot" packages scripts --glob '!**/node_modules/**'
scripts/check-regeneration.mjs:6:// `FunsExternal_Template.lean`; with the three-file layout gone (T-OUT-01) the
packages/translate/test/names.test.ts:17:  moduleIdentity,
packages/translate/test/names.test.ts:89:    expect(moduleIdentity("apps/ledger-service.ts", "TsLeanCorpus")).toEqual({ lean: "TsLeanCorpus.Apps.LedgerService", file: "TsLeanCorpus/Apps/LedgerService.lean" })
packages/translate/test/names.test.ts:90:    expect(moduleIdentity("input.ts", "MyProj")).toEqual({ lean: "MyProj.Input", file: "MyProj/Input.lean" })
packages/translate/src/lean-names.ts:11: *  - the Lean module and file identity of a TS module ({@link moduleIdentity});
packages/translate/src/lean-names.ts:125:export function moduleIdentity(path: string, root: string): { readonly lean: string; readonly file: string } {
packages/translate/src/lean-names.ts:496:    module: (path) => moduleIdentity(path, root),
exit=0        expected: no match. NOT MET literally; see the classification below
$ rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src
packages/smt/src/names.ts:152:  const colon = text.indexOf(":")
exit=0        expected: only packages/smt/src/names.ts (decodeSymbol, T-OUT-10). Met
$ rg --hidden -n 'ref\.slice\(ref\.indexOf' packages/front/src
exit=1        expected: no match. Met
$ test ! -e packages/translate/src/layout.ts && test ! -e packages/translate/src/backward.ts
exit=0        expected: exit 0. Met
$ rg -n "Object\.values\((view|value)|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src
packages/translate/src/program.ts:176:  JSON.stringify(value, (_key, v: unknown) => {
packages/translate/src/program.ts:320:  JSON.stringify(value, (_key, v: unknown) => {
exit=0        expected: program.ts only. Met
```

**Classification of the `fresh: (` hits** (row 4). D-05 Verification states this gate as "`fresh: (` in `packages/translate/test`: 0 hits (no hand-built scope)"; the task widened the path to the whole package. `EmitContext`, `resultName` and `scopeNames` have 0 hits. None of the six hits builds an emission scope:

| Hit | What it is | Since |
|---|---|---|
| `facade.ts:46` | the `fresh` member of `FacadeLean`, the three-function port a facade row receives for Lean spellings (D-03 facade, T-P5-10) | `9cf5a8f6` T-P5-10, 2026-11-30 |
| `facade.ts:287`, `adapters/json.ts:56` | name-less `FacadeLean` values for a row that needs no binder | same |
| `expr.ts:677` | the production `FacadeLean`, whose `fresh` is the declaration's own supply `ctx.names.fresh` (from `LeanNames.forDeclaration`) | same |
| `lean-names.ts:289` | a parameter named `fresh` of the internal `reservingFresh` (present at T-OUT-01's merge `9a168b0b` too; T-OUT-01's acceptance ran the pattern over `test` only) | T-NAME-01 / T-OUT-22 |
| `test/adapter-json.test.ts:29` | a stub `FacadeLean` for the JSON adapter's encoder rows, not a `DeclarationScope` | T-P5-10 |

At T-OUT-01's merge the test half of the pattern had 0 hits (its handoff: "`rg -n "fresh: \(" packages/translate/test` → none (baseline 21)"). **D-05's own gate is therefore not met literally today: `rg -n "fresh: \(" packages/translate/test` → 1 hit**, the `FacadeLean` stub of `test/adapter-json.test.ts:29` (T-P5-10, after T-OUT-01). It is not a scope, so the gate's stated intent ("no hand-built scope") is not what it catches; the literal residual is owned by **T-FLOW-37** (finding C10.24). The hand-built-scope question D-05 asks is answered separately in section 5 (two test files do build a `DeclarationScope` directly).

**Classification of the `moduleIdentity` / `FunsExternal_Template` hits.** The residual this pattern targets (NAME-exit section 5) is the `moduleIdentity` **export** used by `verify.ts` and `tsl-census-e2e.mjs`. That is gone: `rg -n "moduleIdentity" packages/cli/src scripts packages/translate/src/index.ts` → no output, exit 1. What remains:
- `lean-names.ts:125` is the internal implementation of `LeanNames.module` (line 496), documented "Internal to the translator: a consumer reads `Translation.modules`". It is not in `index.ts`, and the deep-import gate (row 6a) keeps it unreachable from outside the package. D-05 Decision 4 puts "Lean module and file identity of every TS module" in `lean-names.ts`.
- `test/names.test.ts:17,89,90` unit-tests that function from inside the package (two assertions, written by T-NAME-01 as "names the Lean module and its file").
- `scripts/check-regeneration.mjs:6` is a history comment naming the deleted file.

So no transitional view is left; the pattern's literal "no match" is not met because the name survives as an internal function and a comment. PROTOCOL §11.4: an over-broad gate is not ticked as met; it is owned by a task. **Owner: T-FLOW-37** (finding C10.24), whose acceptance makes the literal pattern hold (rename the internal function, keep its assertions, reword the comment) or records the corrected gate wording in a clarifying D-15.

**Interface** (`packages/translate/src/index.ts`, pasted):

```ts
export { translate } from "./translation.ts"
export type { DeclarationOutcome, ModuleOutcome, OracleEntry, ProjectRefusal, TranslateOptions, TranslatorCode, Translation } from "./translation.ts"
export { DEFAULT_LEAN_ROOT, leanRootProblem } from "./lean-names.ts"
export { buildSourceMap, leanToTs, renderSourceMap, summarize, tsToLean, verifySourceMap } from "./sourcemap.ts"
export type { FrontFacts, MapTotals, ModuleSourceMap, RefusedEntry, SourceMapEntry } from "./sourcemap.ts"

export const VERSION = "0.0.0" as const
```

Against D-05's interface sketch (`translate`, `leanRootProblem`, `buildSourceMap`, `renderSourceMap`, `verifySourceMap`, `summarize`, and the types `Translation`, `ModuleOutcome`, `DeclarationOutcome`, `ProjectRefusal`, `OracleEntry`, `TranslatorCode`, with `TranslateOptions` declared `export interface` in the sketch) plus `DEFAULT_LEAN_ROOT`, the extras are:
- `FrontFacts`, `ModuleSourceMap`: the parameter and result types of the sketch's own `buildSourceMap` signature; `SourceMapEntry`, `RefusedEntry`, `MapTotals`: the parts of `ModuleSourceMap` and the result of `summarize`.
- `leanToTs`, `tsToLean`: the forward and reverse lookups spec 004 names (`spec/components/004-source-maps.md:99`), exported before OUT through `export * from "./sourcemap.ts"`, kept by T-OUT-02 and covered by `sourcemap.test.ts`; no consumer outside the package today.
- `VERSION`: the package smoke constant every package exports (`packages/*/src/index.ts`).

T-OUT-02's handoff listed exactly this set and its reviewer accepted it. None of D-05's "stops exporting" names is exported.

## 3. Test replacement

`expect(` count over `packages/translate/test`, at the pre-REF base (`git grep -c 'expect(' 74c640d0 -- packages/translate/test`, summed: lines) and on this tree (`rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'`, lines; `rg -o` counts occurrences and also gives 3523):

| Point | Count | Source |
|---|---|---|
| `74c640d0` (pre-REF) | 891 | REF-exit section 3, re-measured here |
| after T-REF-01 | 953 | REF-exit |
| after T-NAME-01 | 1016 | NAME-exit |
| after T-OUT-01 | 1082 | T-OUT-01 handoff |
| this tree (`125d7324`) | **3523** | measured |

The rise after T-OUT-01 is mostly later tasks' new tests (FLOW, VAL, BLT, CHK and the T-OUT-08 to T-OUT-26 fixes); the end-to-end number is the one the task asks for (Pitfalls: "use the pre-REF baseline").

**T-OUT-01's per-file exceptions** (the only files whose `expect(` count fell in that migration; the reviewer diffed every assertion line of the 46 changed files):

| File | T-OUT-01 | Today | What was removed | Interface test that covers it |
|---|---|---|---|---|
| `program.test.ts` | 68 → 66 | 66 | the `link(…, { closed: false })` fragment-mode expectation (the option is deleted: a program is always closed, D-05 Decision 2); one of three identical `emissionLog` repeats (the `oracleFiles(…) === translation.oracle.files` comparison went with `oracleFiles`) | `translation.test.ts` "emits each declaration exactly once" and "the oracle table has one entry per function and constant, keyed by id" |
| `recursive.test.ts` | 48 → 47 | 48 | a private copy of `lean()` whose `expect(build.status).toBe(0)` is the same line as in `test/support/lean-probe.ts`, which the file now imports (a later task, T-BLT-07, added one) | `test/support/lean-probe.ts` |
| `shapes.test.ts` | 23 → 22 | 22 | the same duplicated `lean()` copy | `test/support/lean-probe.ts` |

**`backward.test.ts` → `backward-mode.test.ts`** (T-OUT-03, `003f4b97` deleted the old file; it had 13 `expect(` lines, the new one has 134):

| Old case (`backward.test.ts`) | New case (`backward-mode.test.ts`) |
|---|---|
| "returns the result paired with the updated parameter" | row 1; "the signature returns the result with the mutated parameters, on the throw channel too; each is rebound `let mut`" |
| "names numbered locals by the forward rule, never by the text after `#`" | "every name of a backward function comes from the one speller (the `LeanNames` site name, qualified for callers)" (locals `l:x#2` spelled by `LeanNames` in every row) |
| "emits the caller's rebinding from the returned pair" | rows 1 and 4: "a caller settles the call, writes each place argument back, and continues with the result", "an argument that is not a place is not written back (a fresh allocation: row 4)" |
| "throws on shapes outside the v0 bare-rebind subset" | rows 9–12 (and 16, 19–21, 28, 29, 31, 33), now registered refusals (TSL-E500/E501/E505), not exceptions |
| "the translated example builds in Lean, and the caller sees the update" | "rows 1-4 and 8: the caller sees the update (results and write-backs) ..." in the real Lean compiler, plus "post-state on the throw path: rows 5, 6, 7, 13, 14 and 15" and the control guard |

**Source-map test changes** (`packages/translate/test/sourcemap.test.ts`, `expect(` lines / `it(` cases):

| Point | Counts | Change |
|---|---|---|
| after T-OUT-01 (`27649cc4`) | 33 / 17 | the builder still re-parsed the Lean text |
| T-OUT-02 (`736ece6c`) | 45 / 25 | maps built from outcomes. Replaced: "an internal error, not a silent omission, when a declaration is not in the Lean text" → "an internal error, not a span-less entry, when a function has no span in the front facts" and "... not an empty map, for a module the translation does not hold"; "reports refusals ... (constant, function and in-body)" → "reports the translator's refusals from the refused outcomes (code, detail, line, span) ..."; "the committed maps are what the builder produces from the committed Lean" → "the outcome-built maps are the committed maps, byte for byte"; "rejects a moved span, a wrong line/column, a wrong Lean line ..." split into "rejects an entry whose line does not hold its name, and a refusal whose line does not hold its code" and "rejects a moved span, a wrong line/column and a missing source". New: "a type takes the front end's statement span ...", "the refusal comments of a module are exactly the lines of its refused outcomes", "the corpus has none ...". The old-vs-new parity assertion was not kept (byte identity of the committed maps covers it; accepted by the T-OUT-02 reviewer) |
| T-OUT-07 (`492070a9`) | 51 / 26 | the TSIR span rides on the outcome: "a function's and a constant's TSIR span is on its outcome (emitted or refused); a type's is not"; the internal-error case now reads the outcome |
| this tree | 51 / 26 | the totals case follows the corpus (117 functions, 6 constants, 154 types, 75 front refusals, no translator refusals: the same numbers as gate row 1d) |

Regression guards: `name-capture.test.ts`, `shadowing.test.ts`, `translation.test.ts` and the corpus byte-identity pass (rows 1a and 6b).

## 4. Findings closure

From `.tasks/TRACKER.md` §5 on `main` (`125d7324`), every row `closed`:

| Finding | Closing tasks (all `done`) | Tracker | Evidence here |
|---|---|---|---|
| C10.1 | T-OUT-01, T-OUT-02, T-OUT-06, T-OUT-07 | `closed` | `translateProgram`/`translateModules`/`moduleFiles`/`FunsExternal_Template` exports gone (section 2, row 4 and its classification); the translator assembles every file (row 1a) |
| C10.2 | T-OUT-02 | `closed` | row 5 (no `findDeclLine`/`REFUSAL_COMMENT`); row 1d |
| C10.3 | T-REF-01, T-OUT-01, T-OUT-04 | `closed` | `translatorRefusals`, `programFacts` gone (section 5 command); spec 008 names `ProgramIndex.link` and `translate()` |
| C10.4 | T-OUT-01 | `closed` | `EmitContext` 0 hits; `DeclarationScope` has 10 required fields (`scope.ts`); see section 5 for the two tests that build one |
| C10.5 | T-OUT-01 | `closed` | the `{fresh}`-only contexts are gone; tests go through `translate()`/`translate-one.ts`, except the two hand-built `DeclarationScope` tests and the 1 `fresh: (` stub hit (sections 2 and 5), owned by T-FLOW-37 (C10.24) |
| C10.6 | T-OUT-02 | `closed` | row 6a (check step 84) |
| C02.5 | T-REF-01, T-OUT-01 | `closed` | row 3 (single emission) |
| C05.3 | T-NAME-01, T-OUT-02, T-OUT-05, T-OUT-09, T-OUT-10 | `closed` | section 2 rows 5–6 (front/smt id parses), section 5 (the NAME id-grammar sites) |
| C05.6 | T-OUT-03 | `closed` | `backward.ts` gone (section 2), row 8 |
| C10.7 – C10.23 | T-OUT-08, T-OUT-11 to T-OUT-26 | `closed` | each task's own acceptance; their tests are in `packages/translate/test` and pass in row 6b |

## 5. Residuals REF, NAME and OUT left

Each residual the REF and NAME exit reports listed, with the command that shows it gone on this tree:

| Residual (source) | Command | Output | Status |
|---|---|---|---|
| `throwingFunctions`, `callGraph`, `mutualGroups`, `programFacts`, `moduleRefusals`, `moduleDependencies`, `oracleFiles`, `renderModuleOracle`, `oracleTable` (REF §6) | `rg -n -e "throwingFunctions\|callGraph\|mutualGroups\|programFacts\|moduleRefusals\|moduleDependencies\|oracleFiles\|renderModuleOracle\|oracleTable" packages/translate/src packages/cli/src packages/drt/src scripts` | only `scripts/drt-mutation.mjs:1044-1047`, a local variable `oracleFiles = corpusOracleFiles(root)` | gone (the hit is an unrelated local name) |
| `ProgramFacts` in `expr.ts`, `indexOfFacts`, `link(…, { closed })` (REF §6) | `rg -n -e "ProgramFacts\|indexOfFacts\|closed:" packages/translate/src` | `program.ts:39,102,430` only: `ProgramFacts` is now the index's own fact record (moved there by T-OUT-01) | gone from the emitter; no fragment path |
| unbounded `emissionLog` in `funs.ts` (REF §6) | `rg -n "emissionLog" packages/translate/src` | `translation.ts:112,114,151`: cleared at the start of each `translate()` (line 114) | moved and bounded |
| spec 008 naming `programFacts` as the TSL-E507/E511 producer (REF §6, T-OUT-04) | `rg -n -e "programFacts" spec/components/008-tsl-diagnostics.md` | only the CCR-EL-195 change-history entry that records the fix; the producer prose (l.398-404) names `ProgramIndex.link` and `translate()` | gone |
| `layout.ts` shim (NAME §5) | `test ! -e packages/translate/src/layout.ts` | exit 0 | gone |
| `scopeNames` and root defaults (NAME §5) | `rg -n -e "scopeNames\|root: string = DEFAULT_LEAN_ROOT\|root = DEFAULT_LEAN_ROOT" packages/translate/src` | no output, exit 1; `namespacePrefix(modulePath, root)` takes a required root (`lean-names.ts:107`) | gone |
| `localName` imported by emitters (NAME §5) | `rg -n "import .*localName" packages/translate/src` | no output, exit 1 | gone |
| `moduleIdentity` export (NAME §5) | `rg -n "moduleIdentity" packages/cli/src scripts packages/translate/src/index.ts` | no output, exit 1 | gone as an export; internal function kept (section 2) |
| `translateProgram` (NAME §5) | the section 2 row 4 command | no hit for `translateProgram` | gone |
| transitional deep imports (NAME §5) | `node scripts/check-translate-imports.mjs` | `ok (750 source files outside packages/translate)` | gone; the remaining `packages/translate/src/` strings in `scripts` are the entry `index.ts` (allowed), `gen-lean-tokens.mjs` writing its generated file, and comments |
| `backward.ts` (NAME §5) | `test ! -e packages/translate/src/backward.ts` | exit 0 | gone |
| id-grammar hand parses (NAME §6: `gen-tsir-goldens.mjs:100,107`, `smt/reify.ts:432,534`, `front/extract.ts:168,174`, `module-init.ts:1027`, `context.ts:212`, `externals.ts:21`) | `rg -n -F -e 'indexOf("#")' -e '[^#]*#' scripts/gen-tsir-goldens.mjs packages/smt/src/reify.ts packages/front/src/extract.ts packages/front/src/lower/module-init.ts packages/front/src/lower/context.ts packages/translate/src/externals.ts`; `rg -n "replace\(/\^l:/" packages/smt/src` | no output, exit 1 (both); plus section 2 rows 5–6 | gone |

**Residual found here: two tests build a `DeclarationScope` by hand.** D-05 Decision 6 says "No test builds a scope by hand: one test helper goes through `translate()`". On this tree:
- `packages/translate/test/convert.test.ts:68-75` (`scope()`, from T-FLOW-05 `566c1b04`, 2026-10-05), the unit table of D-02's one conversion point `convert.ts`;
- `packages/translate/test/alias-lens.test.ts:103-114` (from T-VAL-08 `ba620b95`, 2026-12-01), which pins the outputs of the translator's alias walks.

Both build the scope from a real `indexProgram` and `leanNames(...).forDeclaration(...)` and fill all 10 required fields, so a new field is a type error there, not a silent default. The defect D-05 targeted (C10.4: 12 optional fields with silent defaults; C10.5: tests passing `{fresh}` only) cannot come back through them. They are unit tests of internal seams, which D-05's Rationale allows ("internal seams, which the design vocabulary allows to have their own tests"); the Decision 6 sentence and the Rationale disagree on this point. Decisions bind as written (PROTOCOL §15), so it is **filed: T-FLOW-37** (finding C10.24; plan commit `fbc92ad3`, 2026-12-02, from the T-OUT-EXIT review F1). The FLOW epic is open and owns `convert.test.ts` (T-FLOW-05), and T-FLOW-37 is in `T-FLOW-EXIT`'s `depends_on`, so the residual has an owner without blocking OUT. T-FLOW-37 either routes both tests through an internal scope constructor (no test spells a `DeclarationScope` literal) or records, in a clarifying D-15, that a complete scope built from the index is allowed in internal-seam tests.

## 6. The DRT post-state gap

- **Gap:** after T-OUT-03 the translator emitted backward functions, but the `tsl-oracle` protocol answered no post-state, so DRT could not compare them (finding C06.7, ADR-EL-014: DRT compares the post-state of mutated arguments).
- **Owner:** **T-RUN-06** ("The DRT oracle protocol carries post-state: backward functions are run and compared on result and on every mutated argument, on both the return and the throw path").
- **Status:** **`done`**, merged 2026-10-08 (`564fee63` regenerated the trackers). C06.7 is `closed` in `.tasks/TRACKER.md` §5. Its follow-ups are `done` too: T-RUN-11 (the DRT mutation check seeds post-state bugs) and T-RUN-12 (the gaps of that mutant class).
- **Evidence on this tree:** `backward-mode.test.ts` "the oracle answers a real entry for a backward function: its post-state travels with the answer (T-RUN-06)" passes (row 6b); check step 80 passes (row 1g).
- **Still true:** no corpus declaration is a backward function, because the front end admits no mutated parameter yet (TSL-E313/E314). The `.plan` tasks the OUT README names as the ones that would admit one (T-P3-10 `claimed`, T-P0-48 `done`, T-P2-31 `todo`) now find the DRT channel in place. T-RUN-EXIT (`todo`) is the RUN epic's own exit.

## 7. Theorem count

Measure: the `summary.proven` of the corpus verify digest, the measure T-P2-55 used (`verify --gate --digest`, "PROVEN 586 before and after"), checked by a fresh run (row 1h) and through the committed digest's history (`git log -- packages/cli/test/golden/corpus.report.digest.json`):

| Point | PROVEN / theorems | Note |
|---|---|---|
| `74c640d0` (pre-REF) | 586 / 586 | |
| T-OUT-01, T-OUT-02, T-OUT-03 merged (2026-10-04 to 10-07) | 586 / 586 | each handoff: digest unchanged, no regeneration (T-OUT-01 reviewer: `verify --gate --digest` digest `cmp` identical, 586 PROVEN) |
| T-OUT-16 `0007795d`, T-OUT-26 `73f4d8e9` (the only OUT commits that regenerated the digest) | 586 → 586, 583 → 583 | claims part (`jq -S '{verdict,steps,summary,register,theorems}'`) identical before and after each |
| T-P2-26 `c6416a4e` (not OUT) | 586 → 582 | four `NumberGuardErasure.*_satisfiable` lemmas removed with their hypotheses (its AC2) |
| T-P6-27 `797edd69` (not OUT) | 582 → 583 | `FieldPathShape.some_beq_dec` added |
| this tree | **583 / 583**, 0 UNPROVEN | fresh `verify --gate`, digest byte-identical to the committed one |

The theorem-name diff between `74c640d0` and now is exactly those five changes plus two renames from T-BLT-13 (`99b086a3`, `atIndex_zero`/`atIndex_last` → `getIndex_zero`/`getIndex_last`); every theorem in both sets is PROVEN. **PROVEN before = after for OUT:** no OUT task changed the count or any theorem's status.

Wall time of the corpus emission: T-OUT-01 recorded `gen-corpus-lean.mjs` 0.80 s → 0.34 s (three emissions to one). Today `gen-corpus-lean.mjs --check` takes 0.87 s wall for 138 files (129 then) at load 44; not comparable, recorded for completeness.

## Glossary

Four rows appended to `.plan/GLOSSARY.md` in alphabetical position: Backward mode (after Backward function), Declaration outcome and Declaration scope (after Declaration lens), Translation (`translate()`) (after Tier 1 / Tier 2). No existing row changed: the Deliverables ask that "Backward function" gain a pointer to the new row, but the Pitfalls make the file append-only, so the pointer is in the new row ("See also **Backward function**") and the old row is untouched. `rg -n "Translation \(|Declaration outcome|Declaration scope|Backward mode" .plan/GLOSSARY.md` → 4 matches.
