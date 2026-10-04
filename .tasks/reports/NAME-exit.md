# NAME exit report

> **Task:** T-NAME-EXIT · **Measured:** 2026-10-04 on a worktree of `main` at `15ec0c97` (the claim commit; T-NAME-01 merged as `dc82c65b`, `done`) · **Author:** claude-impl-nameexit
> **Verdict:** the NAME exit gate holds. All seven gate rows pass, every deletion check returns the expected output, the `expect(` count rose from 953 to 1016, and the name-probe guards have no changed assertion. C05.1, C05.2, C05.4 and C05.5 are `closed` in the tracker. C05.3 and C05.6 stay `open` on T-OUT-02 (with the new T-OUT-05) and T-OUT-03. One piece of work no task owned is now filed as T-OUT-05 (section 6), and the DEFAULT_LEAN_ROOT list has more hits than the task text expected (section 2, with owners).

Pre-NAME base: `5c58afec` (the T-NAME-01 claim-time `main`, where its baseline was taken). All commands ran in `../tsl-T-NAME-EXIT`, a worktree of `main` plus this task's files; `packages/` and `scripts/` are identical to `main`.

## 1. Gate table (D-05 Verification, Names row; NAME README exit gate)

| # | Check | Target | Measured | Command | Result |
|---|---|---|---|---|---|
| 1a | Behaviour preserved: corpus | byte-identical | `129 corpus files byte-identical` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` | pass |
| 1b | Order and environment independence | byte-identical across two processes | `129 generated files (47 source maps) byte-identical across two processes (second pass: other TZ/locale/TMPDIR, reversed module order)` | `node --experimental-strip-types scripts/check-determinism.mjs --lean` | pass |
| 1c | Source maps | every map round-trips | `47 modules round-trip: 96 functions + 6 constants spanned from TSIR; 146 types ...; 75 front-end refusals and 0 translator refusals` | `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` | pass |
| 1d | Lean builds | corpus compiles, axiom audit clean | `Build completed successfully (69 jobs)`; `4267 declarations in 67 modules ... clean` (check step 75) | `lake build TsLeanCorpus` + `scripts/check-lean-axioms.mjs TsLeanCorpus` | pass |
| 2 | Name probes | unchanged assertions, passing | 9 files, 84 passed (with `ids`, `lean-names`, `layout-problems`) | `pnpm vitest run packages/tsir/test/ids.test.ts packages/translate/test/lean-names.test.ts packages/translate/test/layout-problems.test.ts packages/translate/test/names.test.ts packages/translate/test/name-capture.test.ts packages/translate/test/shadowing.test.ts packages/translate/test/lean-reserved-names.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` | pass |
| 2b | TSL-E510 and collision guards | passing | 3 files, 32 passed | `pnpm vitest run packages/translate/test/name-collision.test.ts packages/cli/test/verify.test.ts packages/cli/test/extract.test.ts` | pass |
| 3 | No global root | 0 hits | no output, exit 1 | `rg -n -e "let leanRoot\|currentLeanRoot\|withLeanRoot" packages/translate/src packages/cli/src scripts` | pass |
| 4 | Spellers only in `lean-names.ts` | 0 hits elsewhere | no output, exit 1 | the speller `rg` (section 2) | pass |
| 5 | No id-regex copies | 0 hits in the translator and `cli/src/corpus.ts` | no output, exit 1 | the id-regex `rg` (section 2) | pass, but see section 6: the pattern misses `externals.ts:21` |
| 6 | `forDeclaration` order | misuse throws | "asked twice", "out of emission order", "not a function or a constant", per-module order: in `lean-names.test.ts` | `pnpm vitest run packages/translate/test/lean-names.test.ts` (inside row 2) | pass |
| 7 | Residuals named | each has a deleting task | section 5 | this report | pass |
| 8 | Full gate | exit 0 except the baseline | section 7 | `pnpm check`, `scripts/check-steps/*` | pass (baseline only) |

## 2. Deletion check

`rg` exit 1 means no match; `-e` is used wherever the pattern has alternation.

```text
$ rg -n -e "let leanRoot|currentLeanRoot|withLeanRoot" packages/translate/src packages/cli/src scripts
(no output)   exit=1
$ rg -n -e "declLeanName\(|refLeanName\(|valueRef\(|declRef\(|declName\(|moduleOfId\(|namespacePrefix\(|leanModuleSuffix|function leanName|moduleOfDecl|modulePathOf|function declModule|function qualifiedCallee" packages/translate/src packages/cli/src scripts --glob '!packages/translate/src/lean-names.ts'
(no output)   exit=1
$ rg -n -e "\^\[tv\]:\(\[\^#\]\*\)#|\^v:\(\[\^#\]\*\)#|\^v:\[\^#\]\*#|\^t:\[\^#\]\*#" packages/translate/src packages/cli/src/corpus.ts
(no output)   exit=1
$ same, plus -e 'indexOf("#")' (T-NAME-01's acceptance form)
(no output)   exit=1
$ rg -n -e "function |=>" packages/translate/src/layout.ts
(no output)   exit=1      (layout.ts is one export line, marked @deprecated transitional)
```

`DEFAULT_LEAN_ROOT` (`rg -n -e "DEFAULT_LEAN_ROOT" packages/translate/src packages/cli/src`), every hit. The task text expected "the definition, the `layout.ts` shim, `scopeNames` and the CLI `--namespace` default only"; the measured list is longer. All extra hits were already disclosed in T-NAME-01's handoff and review; none is a production default (the reviewer's trap probe never reached them under a non-default root). Each has a deleting or legitimising task:

| Hit | What it is | Owner |
|---|---|---|
| `lean-names.ts:67` | the definition | stays (D-05 interface) |
| `lean-names.ts:179` | `isVocabulary`: `name !== DEFAULT_LEAN_ROOT && EMITTER_VOCABULARY.has(name)` (the literal is vocabulary only under the default root) | stays, tested under two roots |
| `lean-names.ts:523` | `scopeNames`' default root, for hand-built test contexts | T-OUT-01 (Deliverables "Deleted: `scopeNames`' default"; acceptance `rg -e scopeNames` → no match) |
| `lean-names.ts:111` (+ doc `:108`) | `namespacePrefix(modulePath, root = DEFAULT_LEAN_ROOT)`, used only by the shim's tests | T-OUT-01 ("The `root = DEFAULT_LEAN_ROOT` default of `namespacePrefix`") |
| `layout.ts:3` | the re-export shim | T-OUT-01 (file deleted) |
| `index.ts:34` | export of the documented default | stays (D-05 interface; T-OUT-01 and T-OUT-02 keep `DEFAULT_LEAN_ROOT`) |
| `emit.ts:14,41,45` | `translateProgram(program, root = DEFAULT_LEAN_ROOT)`, for tests and `gen-loop-examples.mjs` (which now passes the root) | T-OUT-02 deletes `translateProgram`. **Conflict to note for the T-OUT-01 implementer:** T-OUT-01 keeps `translateProgram(program)` as a transitional view, but its acceptance `rg -n -e "root: string = DEFAULT_LEAN_ROOT" -e "scopeNames" packages/translate/src packages/translate/test` → no match would hit this line. T-OUT-01 must make `root` required here (the loop-example generator already passes one) or the acceptance fails |
| `commands/translate.ts:3,34` | the CLI `--namespace` default | stays (documented default) |
| `commands/drt.ts:11,156` | `oracleTable(modules, DEFAULT_LEAN_ROOT)` for the corpus oracle (the table is root-independent; T-NAME-01 review compared it under two roots) | T-OUT-02 (switches `drt.ts` to `translate()` and deletes `oracleTable`) |

## 3. Test replacement

`expect(` count over `packages/translate/test`, `git grep -h -o 'expect(' <rev> -- packages/translate/test | wc -l` (and `rg -c ... | awk` on the tree gives the same):

| Point | Count |
|---|---|
| `5c58afec` (pre-NAME) | 953 |
| this tree | 1016 (+63) |

Of the +63, T-NAME-01 contributed +61 (T-NAME-01's handoff said 1014) and T-FLOW-04 +2 (`widening-flows.test.ts`, 11 → 13). Per file: `lean-names.test.ts` 0 → 50, `layout-problems.test.ts` 0 → 16, `names.test.ts` 51 → 46. Other packages: `packages/tsir/test` 555 → 616 (`ids.test.ts` and an unrelated T-FLOW rise), `packages/cli/test` 764 → 765.

The five assertions `names.test.ts` lost are all accounted for by what T-NAME-01 said it would remove:
- "produces Types/Funs/FunsExternal_Template per module" (3 `expect`s) and the `moduleFiles("input.ts")` assertion (1): `moduleFiles` is no longer exported; `funs.test.ts` pins the file paths. T-OUT-01 deletes the three-file layout.
- The `withLeanRoot` case: its restore-on-throw and "emit must be synchronous" assertions went with the global (the synchronous-only guard case was to be deleted with it); its content is rewritten as root-option cases ("is a field of the names a translation owns", with a coexistence check) and a new "names the Lean module and its file". Net across the root block and the layout block is -5.

Interface tests: `packages/tsir/test/ids.test.ts` (6 tests), `packages/translate/test/lean-names.test.ts` (spellings, injectivity under two roots, root independence, `forDeclaration` once/order/misuse/per-module order/shared counter), `packages/translate/test/layout-problems.test.ts` (every TSL-E510 case through `translateModules`, including the moved ones: non-identifier component, keyword, reserved modules, case-insensitive clash, root/`TsLean` component, default-root-only component).

Moved TSL-E510 cases: the CLI tests `verify.test.ts`/`extract.test.ts` are unchanged. `cli/test/cross-module-ref.test.ts` had a unit call of the deleted `leanLayoutProblems`; it now goes through `leanCorpusFiles` and `ProjectRefused` with the same expected strings (one `expect` added: `toBeInstanceOf(ProjectRefused)`).

Regression guards: `git diff 5c58afec..HEAD -- packages/translate/test/shadowing.test.ts packages/translate/test/lean-reserved-names.test.ts packages/translate/test/name-capture.test.ts | rg "^[-+]\s*(expect|it\(|test\()"` → no match (exit 1). I also read the full +/- lines of those three files plus `cross-module-ref` (both), `name-collision` and `program` tests: every changed line is an import path or a `{ root }` / names / `scopeNames({}).isVocabulary` argument, except the `cli/test/cross-module-ref.test.ts` unit-call rewrite above. No assertion was changed or removed in a guard.

## 4. Findings closure

Reproductions re-run on this tree (not just the greps):

| Finding | Closing task | Tracker | Evidence |
|---|---|---|---|
| C05.1 | T-NAME-01 | `closed` | The T-P2-55 silent-wrong-constant probes run against the real Lean compiler and Node: `translate/test/cross-module-ref.test.ts` "every answer agrees with Node in the real Lean compiler, where the bare names answered 3 and 2n + 64" and its control ("the probe rejects the answers the bare names gave"), and `cli/test/cross-module-ref.test.ts` "the silent case" (64, 65). All pass. Every `var`, `call`, `narrow` and union reference goes through `LeanNames.ref` (`expr.ts:478-740`); `rg -e "qualifiedCallee\|refLeanName\|valueRef" packages/translate/src` finds only `lean-names.ts` |
| C05.2 | T-NAME-01 | `closed` | Row 3 of section 1 (0 hits); `names.test.ts` "is a field of the names a translation owns: two roots coexist, none is global" and `lean-names.test.ts` "is independent of the root"; `layout-problems.test.ts` and the capture vocabulary under two roots |
| C05.3 | T-NAME-01 (translator, cli) + T-OUT-02 (scripts, census, verify) + now T-OUT-05 | `open` | Closed here: the `oracle.ts:448,470` and `sourcemap.ts:145,154` re-spellings (`rg -e "namespacePrefix" oracle.ts sourcemap.ts` → none), `cli/corpus.ts`'s `leanModuleSuffix`/`pascal` (none), the translator's and `corpus.ts`'s id regexes (row 5). Still open and owned: `scripts/check-corpus-sourcemaps.mjs` deep imports and `verify.ts`/`tsl-census-e2e.mjs` `moduleIdentity` (T-OUT-02), `scripts/gen-tsir-goldens.mjs` `printParity` (T-OUT-02), the front and `externals.ts` hand parses (T-OUT-05, section 6). **Not claimed closed while T-OUT-02 and T-OUT-05 are open** |
| C05.4 | T-NAME-01 | `closed` | `forDeclaration` is the only entry: `funs.ts:102,334`; the three-step sequence (`withEmissionNames` → `declarationNames` → `reservingFresh`) now appears only inside `lean-names.ts` and `backward.ts` (dormant, T-OUT-03); the order guard is tested (row 6). `stmt.ts` `scoped()` still saves and restores `ctx.locals`: D-05 keeps it there on purpose (the declared-type table, `DeclarationScope.locals` "block scoping stays inside stmt.ts"), so it is not a residual of the finding as D-05 closes it |
| C05.5 | T-NAME-01 | `closed` | `types.leanName` is gone (`rg -e "leanName\b" types.ts` → none); `declName` lives only in `lean-names.ts` with the one injective escaping (`lean-names.test.ts` "spells a type by its kind, its name escaped injectively"); `fresh-names.ts` is deleted |
| C05.6 | T-OUT-03 | `open` | Not NAME's: `packages/translate/src/backward.ts` still exists (exports `emitBackwardFunction`, `emitBackwardCall`), still on its own naming scheme apart from one `idName` use and the vocabulary predicate. T-OUT-03 rebuilds backward functions in the main emitter and deletes it (D-10 §9) |

## 5. Transitional residuals (each with its deleting task)

| Residual | Where | Deleted by | Where the task says so |
|---|---|---|---|
| `layout.ts` re-export shim | `packages/translate/src/layout.ts` | T-OUT-01 | Deliverables "`layout.ts` is deleted"; acceptance `test ! -e packages/translate/src/layout.ts` |
| `scopeNames`' default root (and its fallbacks in `types.ts` `leanType`, `emitTypeDecls`) | `lean-names.ts:523` and users | T-OUT-01 | "Deleted: `scopeNames`' default"; acceptance `rg -e scopeNames packages/translate/src packages/translate/test` → no match |
| `namespacePrefix`'s root default | `lean-names.ts:111` | T-OUT-01 | "Leftovers T-NAME-01 deliberately kept" |
| private three-path `moduleFiles` helper | `emit.ts` | T-OUT-01 | same list; acceptance `rg -e moduleFiles ...` → no match |
| `localName` imported by `loops.ts`, `stmt.ts`, `backward.ts` | `lean-names.ts` | T-OUT-01 (decides whether `DeclarationScope` carries it) | same list |
| `moduleIdentity` export | `lean-names.ts`, `index.ts`; users `verify.ts`, `tsl-census-e2e.mjs` | T-OUT-02 (deleted; census and verify read `translate()` outcomes) | Deliverables "Deleted: ... `moduleIdentity`" |
| `translateProgram` and its root default | `emit.ts:45` | T-OUT-02 (T-OUT-01 must still make its root required, section 2) | Deliverables "Deleted: `oracleTable`, `translateProgram`, ..." |
| transitional deep imports | `scripts/check-corpus-sourcemaps.mjs:20-22` (`sourcemap.ts`, `lean-names.ts`, `program.ts`); also `cli/src/commands/drt.ts:12` (`oracle.ts`), `scripts/gen-loop-examples.mjs:31-35`, `scripts/tsl-census-e2e.mjs:362` | T-OUT-02 | C10.6 and acceptance "No deep imports: `node scripts/check-translate-imports.mjs` → exit 0" |
| `backward.ts` (dormant, `scopeNames({}).isVocabulary`, the `localName` import) | `packages/translate/src/backward.ts` | T-OUT-03 | D-10 §9 |

T-OUT-EXIT's `rg -n "@deprecated transitional" packages/translate/src` → no match checks these end to end; at this commit `rg -c "@deprecated" packages/translate/src` lists `layout.ts` 1, `funs.ts` 5, `oracle.ts` 3, `emit.ts` 2, `lean-names.ts` 3, `expr.ts` 1.

## 6. Honest residuals

**Id-grammar leftovers T-NAME-01's reviewer left "to their own epics".** I re-ran an `rg` over all non-test source (`indexOf("#")`, `[^#]`, `#\d`) and checked each site against the task files (`rg` over `.tasks` and `.plan` for the path and for `idModule|idName`):

| Site | Parse | Owner found |
|---|---|---|
| `scripts/gen-tsir-goldens.mjs:100,107` | `r.decl.slice(r.decl.indexOf(":") + 1, r.decl.indexOf("#"))` | T-OUT-02 (Deliverables, added by T-NAME-01's reviewer) |
| `packages/smt/src/reify.ts:432` (`raw.replace(/^l:/, "").replace(/^.*[#/]/, "")`) and `:534` (`isResultRef`) | bare-name fallback and the result regex | T-RUN-05 (Deliverables: `evalExpr` reads `bindings.get(ref)` with no fallback; `isResultRef` compares to `RESULT_LOCAL`), so deleted, not migrated |
| `packages/front/src/extract.ts:168,174` | module and name slices | **none** |
| `packages/front/src/lower/module-init.ts:1027` | `decl.slice(decl.indexOf("#") + 1)` | **none** |
| `packages/front/src/lower/context.ts:212` | `localSourceName`, a copy of `idName`'s `l:` branch | **none** |
| `packages/translate/src/externals.ts:21` | `type.decl.replace(/^[^#]*#/, "")` | **none**; and it is inside the translator, but none of T-NAME-01's deletion patterns matches it (they test `^[tv]:`/`^v:`/`^t:` forms), so the exit gate's row 5 is blind to it |

D-10 §2 says `ids.ts` is the only parser of `v:`/`l:` ids, and T-NAME-EXIT's own text assumed "the owning epics (D-04, D-06, D-08, T-RUN-05)" would adopt it. `.tasks/decisions/D-04`, `D-06`, `D-08` and their tasks do not mention the four unowned sites. **Filed as `T-OUT-05`** (S, `depends_on: [T-NAME-01, T-FLOW-08, T-FLOW-11, T-CHK-05, T-CHK-07, T-CHK-08]`, the last five being the open tasks that share its four files, V8). It is filed under OUT, as T-OUT-04 was for REF, because NAME's exit must not wait for it and the tracker rejects an epic task its exit does not depend on; `T-OUT-EXIT` lists it in `depends_on` (front matter only) and the OUT README task table has its row. Its finding is C05.3, already `open`. Precheck done here: `idName` equals the old `externals.ts` regex on all 765 `ref` types in `fixtures/golden/tsir`. Its acceptance `rg` has two named exclusions (T-OUT-02's and T-RUN-05's sites) and no others.

Not parsing, so deliberately out of that task: about 40 `startsWith("v:"/"l:"/"t:")` kind tests, and `front/src/ownership/exact.ts:186,827` (splits an `x:` library-model id, a different grammar).

**Other honest points.**
- `isVocabulary("TsLeanCorpus")` is false under another root; before, the literal was vocabulary under every root. T-NAME-01's pitfall requires this, the reviewer found 20 synthetic cases that differ and all are this one rename (`def TsLeanCorpus'` only under the default root). Sound, and no committed output has such a local.
- A project the layout refuses is not translated (`translateModules` returns `modules: []` with `projectRefusals`); messages, codes and spans are unchanged.
- The "parity half" of `lean-names.test.ts` (old spellers against new) was not written because the old spellers went in the same change; the committed corpus's source maps are the independent oracle, and the reviewer's old-vs-new comparison (1548 files under 8 roots, 196 synthetic cases) stands in the T-NAME-01 handoff. `check-corpus-sourcemaps.mjs`' second half now compares with `LeanNames.ref` itself, until T-OUT-02 rewrites it.
- `names.test.ts` has five fewer `expect`s; section 3 accounts for each.
- Decision wording check: D-05 Verification's structural gate "`namespacePrefix` ... outside `lean-names.ts`: 0 hits" holds for call sites; the name itself is still *exported* from `lean-names.ts` and re-exported by the `layout.ts` shim.

**Not done here (out of scope).** Deleting the shims (T-OUT-01, T-OUT-02), adopting the id grammar in other packages (T-OUT-05, T-RUN-05), the whole-programme re-review (T-TRK-EXIT).

## 7. Full gate

`pnpm check` in the worktree (log `check-nameexit.log`): exit 1, **only** the known baseline. `Test Files 1 failed | 204 passed (205)`, `Tests 3 failed | 6825 passed (6828)`; the 3 failures are `tests/differential/evaluate-decision.differential.test.ts` (INV-QD-018, `fiber.succeedWith is not a function`; `../qadi` has effect@4.0.0, environment, untouched). The chain aborts at vitest, so `scripts/check-steps/10-14`, `49-53`, `60`, `70-79`, `80-drt-pr`, `80-lake-oracle`, `81`, `82` were each imported and `run()` individually: all 25 exit 0. `node .tasks/tracker.mjs` → exit 0 (88 tasks, 88 findings, 12 decisions valid). `pnpm check` left no tracked file modified.

## Glossary

Three rows appended to `.plan/GLOSSARY.md` in alphabetical position, no existing row changed: Id grammar, Lean name environment (`LeanNames`), Root namespace. `rg -n "Lean name environment|Root namespace|Id grammar" .plan/GLOSSARY.md` → 3 matches.
