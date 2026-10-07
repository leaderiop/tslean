# SRC exit report

> **Task:** T-SRC-EXIT · **Measured:** 2026-10-07 on branch `tsl/T-SRC-EXIT-src-exit` (base: claim commit `53fc7d46` on `main`, all of T-SRC-01..04 `done`) · **Author:** impl-T-SRC-EXIT
> **Verdict:** the exit gate holds, with two literal deviations from the task's expected output (section 3: one comment hit of the deletion `rg`; section 6: two alias lookups outside the lens that the task's own `rg` patterns do not match). Every check below was run for real on this tree and passes. No SRC finding (C11.1-C11.4, C04.3 single-resolver half) is reopened by a failing check; the residuals R1-R3 of section 6 are gaps against D-10's intent ("one alias resolver") that have **no owning task** and need filing. Nothing was fixed here (task Pitfalls, Out of scope).

All commands run from the worktree `../tsl-T-SRC-EXIT` (code identical to `main` at `53fc7d46`: the diff of this branch is the report, the glossary and the task file), `TMPDIR=$PWD/.tmp`, exit codes unpiped. The task's `rg -nE` form is `--encoding` in ripgrep 15.1.0 (found by T-SRC-02 and T-CLAIM-03/05 too), so the patterns were run with `rg -n -e` (ripgrep regexes are already extended); the pattern text is unchanged.

## 1. Gate results

### 1.1 One primitive-kind set

```text
$ rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/*/src
packages/tsir/src/decls.ts                                    exit=0   (exactly one file)   PASS
```

The literal D-09 grep `grep -rn '"num", "bigint", "str", "bool"' packages/*/src` prints two lines: `packages/tsir/src/decls.ts:78` (`PRIMITIVE_KINDS`) and `packages/tsir/src/schema.ts:89` (the schema's kind list, `...(["num", "bigint", "str", "bool", "undef", "null", "void"] as const).map(...)`, a schema, not a set; the task text says so). The wider sweep `rg -n '"bigint",\s*"str"|"undef",\s*"null",\s*"void"' packages/*/src` adds only `ownership/exact.ts:623` `NIL_KINDS` (`undef`, `null`, `void`: the nil kinds, a different set that T-SRC-02's review already judged).

### 1.2 One alias resolver

```text
$ rg -n -e '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src
packages/tsir/src/decls.ts:89:  export function resolveDecl
packages/tsir/src/decls.ts:96:  export function unaliased
packages/tsir/src/decls.ts:101: export function recordOf
packages/tsir/src/decls.ts:108: export function recordsOf                          exit=0, definitions only in decls.ts   PASS
```

Remaining `depth > 16` hits in `packages/*/src` (`rg -n 'depth\s*>\s*16' packages/*/src`, exit 0, four hits, **none an alias lookup**):

| Hit | Function | What the bound is |
|---|---|---|
| `front/src/types.ts:2333` | `mapSchemaTypeText` | the mapper depth bound of TSL-E118 ("type nesting exceeded the mapper depth bound") |
| `front/src/ownership/exact.ts:223` | `keysWithin` | type-relation recursion over a value's declared type |
| `front/src/ownership/exact.ts:537` | `missingOnWidening` | type-relation recursion (from/to pair), its `unaliased` call is the lens |
| `front/src/ownership/exact.ts:676` | `nonRecordFlow` | type-relation recursion (from/to pair), its `unaliased` call is the lens |

The old `depth > 16` alias cut-off is gone: `decls.ts` walks any chain length with a `seen` set and names a cycle (`unresolved`, `alias-cycle`, `A -> B -> A`). The other depth bounds in `packages/*/src` (for the record: `translate/convert.ts:103` `MAX_DEPTH = 16` for conversion planning, `front/mono.ts:154` `UNIFY_MAX_DEPTH = 16`, `front/lower/call-flows.ts:85` `MAX_DEPTH = 8`, `front/specs.ts:406` `depth > 8`, `drt` 64) are not `> 16` alias walks; one of them, `specs.ts:406`, walks alias chains with its cut-off and is residual R2.

PASS for the two checks as written. Residuals R1 and R2 (section 6) are alias lookups the patterns above cannot see.

### 1.3 Value sources are total, interface tests pass

`TsirExpr` has **22** kinds (`packages/tsir/src/schema.ts`: lit, libConst, var, field, index, call, libCall, extCall, num, strConcat, eq, logic, not, cond, object, spreadUpdate, spreadMerge, array, lambda, typeTest, assumeCast, yieldStar). `packages/front/test/value-sources.test.ts` declares `const table: { readonly [K in TsirExpr["k"]]: readonly Case[] }`; a script reading both files lists 22 schema kinds, 22 table keys, none missing, none extra, 42 `name:` cases (plus the `SWEEP` and `FILLED` tables over the same 22 keys). A missing key is a compile error (T-SRC-03's review planted `dummyKind` in the union and saw `value-sources.ts(175)` "not assignable to never" and the missing table property).

```text
$ pnpm vitest run packages/front/test/value-sources.test.ts packages/tsir/test/decls.test.ts packages/translate/test/fresh-shapes.test.ts
Test Files  3 passed (3)   Tests  179 passed (179)      exit=0
  front/test/value-sources.test.ts      151 passed
  tsir/test/decls.test.ts                21 passed
  translate/test/fresh-shapes.test.ts     7 passed                        PASS
```

### 1.4 Byte-identity held for the preserving tasks, every delta backed

- **T-SRC-02 (preserving), quoted from its handoff and review:** `gen-tsir-goldens --check` "48 goldens byte-identical"; `gen-corpus-lean --check` "129 corpus files byte-identical"; "census: baseline from a `main` worktree (@ a6e72b5d, qadi at `../qadi`) vs the branch, `cmp` -> exit 0 (identical)". No alias chain longer than 16 links exists in the corpora, so the removed cut-off changed nothing.
- **T-SRC-03 (preserving), quoted:** goldens 48 byte-identical, corpus 129 byte-identical, "census: baseline from this branch before any edit vs after, qadi at `../qadi` -> `cmp` exit 0"; reviewer: "census vs clean main worktree @3f2a1403 `cmp` exit 0"; parity probe over 24 638 expressions: 0 effective divergences, raw projections narrowing only.
- **T-SRC-04 (the widening one), quoted:** "census: ... branch and ... a clean main worktree at the SAME qadi checkout (d913a459) -> `cmp` exit 0 (byte-identical); no census delta from this task"; one golden delta (`fixtures/golden/tsir/apps__predicate-tree.tsir.json`: `evalTree` gains `ownedLocals` `l:results`, `l:results#2`, `l:results#3`, results of `self.children.map(...)`, the admitted shape `xs.map(...)`); digest claims part: empty diff, only `report.sha256` moved; DRT reports: only `tsirHash` of `apps/predicate-tree.ts`; `gen-tsir-goldens --report` identical to the claim point (no newly refused fixtures/apps declaration).

Re-measured here, on the current tree:

```text
$ node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check    exit=0  48 goldens byte-identical
$ node --experimental-strip-types scripts/gen-corpus-lean.mjs --check     exit=0  129 corpus files byte-identical
$ node --experimental-strip-types scripts/gen-loop-examples.mjs --check   exit=0
$ node --experimental-strip-types scripts/gen-lean-grids.mjs --check      exit=0  (GridNum 6364 guards, GridNumBoundary 363, GridString 4015, up to date)
$ node --experimental-strip-types scripts/gen-lean-tokens.mjs --check     exit=0  223 identifier-like tokens, matches the toolchain
```

**Census, back to back, the same live `../qadi`.** `../qadi` is a live drifting tree (HEAD `5ab2cc1` plus uncommitted edits of another session), so a committed `qadi.json` cannot be reproduced later (known; T-TRK-29 will pin it). To make the comparison valid the qadi state was fingerprinted before, between and after (`git -C ../qadi rev-parse`, `git diff HEAD | shasum`, untracked-file listing `shasum`): identical all three times (`5ab2cc1`, dirty hash `bbd3c65e2314`, untracked hash `6f513ca6b517`).

```text
$ node scripts/tsl-census.mjs        (branch worktree, 77.7 s wall, load ~40)    exit=0
$ node scripts/tsl-census.mjs        (clean main worktree ../tsl-T-SRC-EXIT-main @ 53fc7d46, 42.0 s)   exit=0
$ cmp .reports/tsl/census/qadi.json (main) .reports/tsl/census/qadi.json (branch)   exit=0   byte-identical
```

The branch and `main` carry the same code, so that first comparison is a control; the informative one is the delta T-SRC-04 introduced, on the same qadi state:

```text
$ node scripts/tsl-census.mjs        (detached worktree at 53f3c47d^ = 37f0fe27, the tree just BEFORE T-SRC-04's code)    exit=0
$ node scripts/tsl-census.mjs        (clean main worktree again)                                                          exit=0
$ cmp census-pre-src04.json census-main.json      exit=0   byte-identical
```

So T-SRC-04's widening moves no declaration of the qadi census (the census extracts, it does not run a TSL-E300/E301/E313 flip on any qadi declaration). The committed `.reports/tsl/census/qadi.json` is for qadi sha `c75220e8` (42 modules, 560 declarations, 31 extracted) and so differs from every fresh run on the current qadi (62 modules, 890 declarations, 46 extracted, 611 refused): that is qadi drift, not an SRC delta, and the fresh files were discarded (`git checkout --` in each worktree; nothing census-related is on the branch).

**Newly refused declarations:** none. The only fixtures/apps change in the programme since SRC-04 is the golden above, which gains owned locals (an acceptance widening). `gen-tsir-goldens --check` (48 byte-identical) and `gen-corpus-lean --check` (129) on this tree are the "no newly refused declaration" proof for the corpora; the census `cmp` is the proof for qadi.

**Writes under `../qadi`** (known T-TRK-16): `node_modules/.cache/tsl-census/` only: the per-module tsconfig files (`<Module>.ts.json`, 62 files newer than my first command, all under that directory) rewritten by the four census runs and by the census e2e step of the full `pnpm check`. `tsl-census-e2e` (Sep 30 14:08) and `tsl-probe` (Sep 28 10:55): no file newer than my first command, top-level mtimes unchanged. The directory's own mtime (Oct 7 17:51) predates my runs, since only existing files were rewritten. Nothing else written by me, nothing removed (other files of `../qadi` change under another session: its HEAD, `pnpm-lock.yaml` and `.changeset/*` moved while I measured, which is why the qadi fingerprints above matter).

### 1.5 DRT on `main`

```text
$ pnpm ts-lean drt --profile pr          exit=0   (8.5 s wall)
drt: 86 functions, 16603 cases: agree 14591 (ok 14591, throw 0), outside the model 2012 {"fail:nonIntegral":1005,"fail:unsafeNumber":207,"none:external":800}, divergences 0, flaky 0, harness 0
drt: PASS (seed 1592606800)
$ pnpm ts-lean drt --profile nightly     exit=0   (7 min 2 s wall, run LAST)
drt: 86 functions, 1000070 cases: agree 878556 (ok 878556, throw 0), outside the model 121514 {...}, divergences 0, flaky 0, harness 0
drt: PASS (seed 1592606800)
```

`git status` after both: the tracked reports `.reports/tsl/drt/{pr,nightly,divergences}.json` are unchanged (the pr run alone flips `divergences.json`'s `profile` label to `pr`; running nightly last restores it, as D-11 prescribes). `v:apps/predicate-tree.ts#evalTree`, the function of the one golden delta, ran 200 cases in pr (191 ok, 9 outside the model, 0 divergences) and 12 049 in nightly (11 475 ok, 574 outside, 0 divergences).

### 1.6 Other gates

```text
$ pnpm typecheck:packages                 exit=0
$ node scripts/check-front-hygiene.mjs    exit=0   "front hygiene: ok"
$ node scripts/check-plan.mjs             exit=0   "check-plan: 463 tasks valid"
$ rg -n "^\| \*\*(Declaration lens|Fresh storage|Uniquely owned|Value source)\*\*" .plan/GLOSSARY.md   → 4 matches   exit=0
```

**The one full `pnpm check`** (the task's acceptance names it; the diff touches no `scripts/**`, `vitest.config.*`, `package.json`, lockfile, lakefile, toolchain or `schema.ts`, so the brief alone would not require it), on the final tree (report, glossary, task file), `TMPDIR=$PWD/.tmp`, started at machine load 47 after a 40-minute wait for load below 50:

```text
$ pnpm check            → exit 0, "run-check: all steps passed"   26 min 4 s wall (load 25-130 from other agents)
Test Files 1 failed | 254 passed (255); Tests 3 failed | 8620 passed (8623)
exactly 3 KNOWN-FAILURE lines, all tests/differential/evaluate-decision.differential.test.ts
  (agrees allow/deny ..., denies by default ..., boundary: level == bound ...)
STEP 10-plan-lint, 80-drt-pr, 80-lake-oracle, 90-report-claims all ok
```

No tracked file was modified by the run (`git status` shows only the glossary edit, the new report and `.tmp/`). No flake needed a rerun.

Informational, not an SRC exit item: D-09's other Verification counts (CHK epic, closed by T-CHK-EXIT, which is `todo`): `grep -rE 'checker\.[a-zA-Z]+\(' packages/front/src --exclude-dir=tsapi | grep -v '^packages/front/src/tsapi.ts'` = 0 lines; `grep -rn 'withScratch' packages/front/src` = 0; `grep -rn 'as unknown as' packages/front/src` outside `tsapi` = 244 lines (module-init.ts 75, expr.ts 52, stmt.ts 29, module.ts 25, ...), which T-CHK-EXIT has to judge against "no API-shape views outside `tsapi`".

## 2. Tasks

| Task | Code commit (on `main`) | Closed | Outcome |
|---|---|---|---|
| T-SRC-01 | `53ca02db`, merge `d49f1cba` (2026-10-01) | `done` | `packages/tsir/src/decls.ts`: `typeTable`/`programTypeTable`/`TypeTable`/`Resolved` plus the lens projections (`PRIMITIVE_KINDS`, `isPrimitiveType`, `resolveDecl`, `unaliased`, `recordOf`, `recordsOf`, `fieldValueType`); one walk with a `seen` set, no depth cut-off, cycles named; `decls.test.ts` 21 tests (3 property tests at seed `0x5ec01`); no consumer migrated. |
| T-SRC-02 | `691619ec`, reviewed `2e72f4d5` (2026-10-04) | `done` | Front ownership passes read the lens: `effects.ts`, `ownership/{local,params,exact}.ts`, `lower/call-flows.ts` delete their primitive sets and `unaliased`/`recordOf`/`recordsOf`/`resolveDecl`/`fieldValue` copies (5 files, +14/-80, no test edited). Goldens, corpus, census byte-identical. |
| T-SRC-03 | `63f82fb5`, reviewed `06b1707e` (2026-10-04) | `done` | `packages/front/src/value-sources.ts`: `valueShape` (exhaustive over the 22 kinds), `valueRoots`, `isFreshStorage`, `isUniquelyOwned`, `identitySources`, one private reader of built-in result facts; `valueFlow`, `contentsOf`, `liveViewRoot`, `resultSharesReceiverSlots` deleted; three conservative clauses kept until SRC-04. Parity probe: 0 effective divergences of 24 638. |
| T-SRC-04 | `53f3c47d`, `34709907`, census restore `d74a07a4`, done `447b27ee`, trackers `52e78016` (2026-10-07) | `done` | `isAllocation`, `isFreshTemporary`, `isFreshAllocation`, `holdsSharedValue`, `chainsFresh` and the three conservative clauses deleted; `isFreshStorage`/`isUniquelyOwned`/`freshnessWitness` decide freshness for TSL-E300/E301/E313 and `exact.ts`; CCR-EL-217, spec 007 revision 1.13; 19 "admits ..." tests, `fresh-shapes.test.ts` (7), one golden delta, DRT 0 divergences. |

`.tasks/TRACKER.md` section 5: C11.1-C11.4 and C04.3 are `closed` (C11.1 by T-FLOW-10, T-SRC-03, T-SRC-04; C11.2 by T-SRC-02; C11.3 by T-SRC-01, T-SRC-02; C11.4 by T-SRC-04; C04.3 by T-VAL-04 and T-SRC-01). The single-resolver half of C04.3 holds as section 1.2 measured it, with R1 and R2 below as gaps the closing tasks did not cover.

## 3. Deletion check

```text
$ rg -n "\b(valueFlow|contentsOf|liveViewRoot|resultSharesReceiverSlots|isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh|PRIMITIVE_RESULT|PRIMITIVE_TYPES|PRIMITIVE_TYPE_KINDS)\b" packages/front/src packages/front/test
packages/front/src/value-sources.ts:118: * as held, as the old shared-contents predicate and `valueFlow` did). */
exit=0
```

**One literal hit, a comment**, not a definition or a use: the doc comment of `spreadMerge`'s `when` handling in `value-sources.ts` names the old `valueFlow` to say the `when` test is no longer a held operand. The task text expects "no match"; the honest result is this one line (rewording it is a code edit, which an EXIT task may not make). Everything else is gone: no `function`/`const` of any listed name, no use in a test.

Beyond the task's scope, the same names over every package, script, test, spec and doc (`rg -n "\b(...)\b" packages scripts tests spec docs --glob '!**/node_modules/**'`), exit 0, five more hits, none a residual of the deleted code:

| Hit | Why it is not a residual |
|---|---|
| `packages/tsir/src/builtins/catalogue.ts:223` `const PRIMITIVE_RESULT` | a different map (`owner -> members whose result is primitive`) in the catalogue, not a primitive-kind set; outside front. |
| `spec/README.md:10`, `spec/components/007-ownership-tier1.md:12` | the CCR-EL-217 Change History rows, which name the three deleted predicates on purpose. |
| `packages/translate/test/fresh-shapes.test.ts:14`, `packages/translate/test/fixtures/fresh-shapes/input.ts:1` | comments that say what the fixture replaced. |

Also gone: `rg -n "kept conservative until T-SRC-04|keptConservativeContents" packages` -> no match (exit 1); `LIVE_VIEW_OWNERS`/`LIVE_VIEW_MEMBERS` live on as `VIEW_OWNERS`/`VIEW_MEMBERS` in `value-sources.ts`.

A planted-violation control was run so the greps are known able to fail: a scratch file `packages/front/src/zz-probe-src-exit.ts` (since removed; `git status` clean of it) with a four-kind `new Set([...])`, `export function unaliased()` and `export function isFreshTemporary()` was hit by all three patterns (primitive-set `rg -l` listed it, the resolver `rg` printed it, the deletion `rg` printed it).

## 4. Test replacement

New interface tests (all present on `main`, all pass, section 1.3):

- `packages/tsir/test/decls.test.ts` (21), `packages/front/test/value-sources.test.ts` (151), `packages/translate/test/fresh-shapes.test.ts` (7; in `SPAWNING_TESTS`, `vitest.config.ts:68`).
- The "admits ..." outcome tests: `pnpm vitest run packages/front/test/{ownership-local,receiver-mutation,ownership-params,value-sources}.test.ts -t admits` -> exit 0, **19 passed** (`ownership-local` 9 for TSL-E300, `ownership-params` 6 for TSL-E301, `receiver-mutation` 4 for TSL-E313), each titled `admits <shape> (T-SRC-04; was TSL-E3xx)`.

Deleted or moved (checked in `git show 53f3c47d -- packages/front/test/receiver-mutation.test.ts` and `git grep`):

- `receiver-mutation.test.ts` no longer imports `isFreshTemporary` and calls it nowhere (`rg -n isFreshTemporary packages/front/test` -> exit 1). Its corpus census ("accounts for every receiver-mutating call of every extracted declaration: each is on a fresh temporary") moved to `value-sources.test.ts:491-515` as "every receiver-mutating call of every extracted corpus declaration is on fresh storage", asserting the same single `fresh` row (`apps/visible-fields.ts#unionFields ... Array#prototype.sort fresh`); the old `isFreshTemporary(ctor("libCall"))` / `(ctor("extCall"))` pair moved to `value-sources.test.ts` rows. What stays in `receiver-mutation.test.ts` is the "finds no receiver mutation left in any extracted declaration" outcome test.
- Kept unchanged as regression guards (no edit to them by SRC-01..03): `ownership-exact`, `ownership-local` (SRC-04 adds cases, deletes none), `ownership-params`, `effects-trust`, `receiver-mutation` (for T-SRC-03, `git diff main...HEAD -- packages/front/test` was only the new file, per its review; T-SRC-02 edited no test), `packages/tsir/test/{value,schema,groups,walk-guard}.test.ts`, `translate/test/widening-flows.test.ts`.

## 5. Admitted shapes

T-SRC-04's list, with the evidence each has. "Node-vs-Lean" means a `#guard` row compared against Node in `packages/translate/test/fresh-shapes.test.ts` (7 tests; rows computed by running `fixtures/fresh-shapes/input.ts` in Node: at least 3 per shape, an empty input among them, more than 250 in all, plus a control proving a wrong expectation is rejected). "Node claim" means the front fixture `packages/front/test/fixtures/fresh-shapes/input.ts` run in Node: an admitted shape writes only storage no other name holds, and the aliases a refused control would corrupt are visible. Production lowering still refuses a mutation of a local or a parameter (TSL-E313/E314, the Lean value semantics has no in-place update, T-P0-47), so a TSL-E300 or TSL-E301 shape has no Lean to compare (recorded limit of D-09, not a new gap; the test asserts "no Lean is emitted for it").

| Code | Admitted shape (was refused) | Node-vs-Lean | Node claim | DRT |
|---|---|---|---|---|
| TSL-E313 | `(xs.slice() \|\| [1]).push(2)` and the facade variants `(xs.slice() \|\| [0]).sort(cmp)` (`logicSortNums`), `(a.slice() \|\| b.slice()).sort()` (`logicSortStrs`), `(xs.slice() && ys.slice()).sort(cmp)` (`logicAndSortNums`), `(a.filter(..) \|\| b.slice()).sort()`, `(a.concat(b) \|\| [0]).sort(cmp)`, `(xs.slice(1) \|\| [0]).sort(cmp)`, `(xs.filter(..) \|\| [0]).sort(cmp)`, `((c ? xs.slice() : ys.slice()) \|\| [0]).sort(cmp)`, `((xs.slice() as number[]) \|\| [0]).sort(cmp)` | yes: `TsLean.Array.sort`/`sortDefaultStr` facade, `#guard` rows, `lean` exit 0 | yes | pr and nightly: 0 divergences on 86 functions |
| TSL-E313 | `(xs.slice() && xs.slice().reverse()).sort()`, and `exact.ts` after a fresh mutation (a function that reflects on an object writes none) | the `&&` row `logicAndSortNums` is guarded; the exact shape `xs.slice() && xs.slice().reverse()` and the `exact.ts` case are front-test only | yes (front test) | as above |
| TSL-E300 | `c ? [] : []`, `xs.slice()`, `[1, 2] as number[]`, `xs.slice() \|\| [1]`, `a.concat(b)`, `xs.map(x => x + 1)`, `[3, 1, 2].sort()`, reassignment through a conditional of allocations, `{...(t ? {a:1} : {})}` (the `when` test is read) | none possible in production (refused at lowering) | yes ("TSL-E300 admissions write only storage no other name holds"; controls `xs`, `c ? xs : []`, `xs as number[]`, `xs || [1]`, `xs.sort()`, `xs.slice()` element write, closure over `a` stay refused and corrupt aliases in Node) | `evalTree` (the golden shape `results = self.children.map(...)`): 200 cases pr (191 ok), 12 049 nightly (11 475 ok), 0 divergences |
| TSL-E301 | `touch(new Map())`, `touch(c ? [0] : [1])`, `touch([1] as number[])`, `touch([3,1].sort() \|\| [0])`, `touch([3,1].sort())`, `touch(new Map().set("a", 1))` | `Map#set`/`Set#add` rows elaborate against `JsMap`/`JsSet` models (`condMapSize`, `chainMapSize`, `condSetSize`), the translated structure is guarded | yes ("TSL-E301 admissions pass nothing the caller holds; the controls that alias corrupt it") | as above |

Controls that stay refused (pinned by tests, never waived, D-09): `touch({ inner: a })`, `c ? xs : []`, `xs as number[]`, `xs || [1]`, `xs.sort()`, `new Map().set(k, a)`, `[].fill(a)`, `[b].concat(a)`, `[1].map(f)` with a reference-returning callback, a closure capturing `a`; `(c ? [] : [1]).push(2)` stays accepted. T-SRC-04 ran 13 mutations (0 survivors) and its reviewer 12 (2 equivalent survivors, justified: the unreachable `view` clause of `isUniquelyOwned`, and the `logic` case of `isValueBuilder` falling back to a more precise-losing `scanChildren`).

Census and golden deltas of T-SRC-04, complete: census none (section 1.4); goldens one (`apps__predicate-tree.tsir.json`, `ownedLocals` of `evalTree`), explained by the `xs.map(...)` / `concat` rows above; digest `report.sha256` only (claims part empty diff, 586 PROVEN unchanged); DRT `tsirHash` of `apps/predicate-tree.ts`; no newly refused declaration (`gen-tsir-goldens.mjs --report` identical to the claim point).

## 6. Honest residuals

"NEEDS FILING" = no task owns it; a filer must file it on `main` (this task may not, and may not fix code).

| # | Residual | Where found | Owner / decision |
|---|---|---|---|
| R1 | **A hand-written alias walk outside the lens.** `packages/front/src/lower/expr.ts:349-358` `declaredHolder` loops `while (current.k === "ref" && !seen.has(current.decl))` to the first non-alias declaration: `resolveDecl` of `decls.ts` in everything but name (it does not report a cycle). Its sibling `primitiveDeclaration` (`:595-603`) walks alias targets with its own `seen`. Neither definition is named in the task's `rg` pattern (`declaredHolder`, `primitiveDeclaration`), so section 1.2 passes while D-10's "one alias resolver (`decls.ts`)" is not literally true in the front. T-SRC-02 migrated only `effects.ts`, `ownership/*`, `lower/call-flows.ts`. | this measurement: `rg -n -U 'while \([^)]*\.k === "ref"'` | **OPEN, NEEDS FILING** (a behaviour-preserving S task: `declaredHolder` -> `resolveDecl` of the lens, `primitiveDeclaration` on `unaliased`; byte-identical goldens/census expected; next C11/C04 finding id). |
| R2 | **An alias walk with a depth cut-off survives**, `packages/front/src/specs.ts:405-436` `renderWrapperType`: `depth > 8` returns `undefined`, and the alias case recurses with `depth + 1` over `module.types.find(...)`, so a chain of 9 aliases (or 9 levels of nesting) renders the wrapper type as `unknown` in the `//@` spec wrapper (`specs.ts:551-552`). The task's pattern is `depth > 16`, so it is not seen. Effect: a looser type in a generated spec wrapper, not an unsound translation. | this measurement: `rg -n 'depth\s*(>\|>=)\s*[0-9]+' packages/*/src` | **OPEN, NEEDS FILING** (same task as R1 can carry it: resolve the alias with the lens, bound only the structural nesting). |
| R3 | `tsir/src/value.ts:531` (`buildRef`) loops over an alias chain to collect the chain ids for its alias-recursion refusal; it resolves through `types.resolve` of the lens first and only re-walks to find the ids. `translate/{convert,shapes,expr,type-decls,oracle}.ts`, `drt/arbitrary.ts`, `front/types.ts`, `tsir/groups.ts` fold over a type's structure and treat `alias` as one case (with `seen`/`stack` sets and no depth cut-off). These are type folds, not lookups; listed so a reviewer can see they were examined. | this measurement | **Decision, no task:** not resolvers; `unaliased`/`recordOf`/`recordsOf` calls in these packages already go through `decls.ts` (`rg` of all call sites: the only definitions are in `decls.ts`). |
| R4 | The deletion `rg` has one literal comment hit (`value-sources.ts:118`, `valueFlow`). | section 3 | **Decision, no task:** a comment; rewording it is a code edit. Optional: fold into R1's task. |
| R5 | **TSL-E300/E301 admissions have no Lean-vs-Node row**, only the TSL-E313 shapes (and the `Map#set`/`Set#add` structure rows) do, because production lowering refuses a mutation of a local or a parameter. | T-SRC-04 handoff gap (i), reviewer deviation (6) | **Decision:** recorded limit of D-09; revisit if a task lets a local or a parameter be mutated in the Lean semantics. No task. |
| R6 | `isUniquelyOwned` stays conservative on primitive-element copies (`touch(xs.slice())`, `touch(Object.keys(o))` remain refused: the copy holds its source's elements as `part`). | T-SRC-04 reviewer gap (ii) | **Decision:** sound direction; a later widening needs a probe per shape (D-09 "SRC-03 widening is unsound somewhere" mitigations). No task. |
| R7 | `tests/vitest-projects.test.ts` `SPAWNING_TESTS` is not alphabetical around `fresh-shapes`. | T-SRC-04 handoff | **Decision:** harmless, no task. |
| R8 | The committed `.reports/tsl/census/qadi.json` is for qadi sha `c75220e8` and the live `../qadi` has moved to `5ab2cc1` plus uncommitted edits, so the committed census cannot be reproduced and every fresh run differs from it. The comparisons that matter (branch vs clean main, pre-SRC-04 vs main) are byte-identical on a fixed qadi state. | section 1.4 | **T-TRK-29** (pin qadi) and **T-TRK-16** (census writes under `../qadi/node_modules/.cache`). |
| R9 | D-09's "Performance" bullet (qadi front-census wall time within 10 % of the pre-CHK baseline) belongs to T-CHK-05's handoff, not to SRC; this measurement saw 77.7 s (branch, load about 40) and 42.0 s (main, run right after) for two runs of the same code, so wall time on this shared machine is not a usable number. | section 1.4 | **T-CHK-EXIT** (not an SRC criterion). |

Findings to file (for a separate filer on `main`): R1 and R2 as one behaviour-preserving C11/C04-class task (next free id), carrying R4. The epic's own findings are closed; R1/R2 are gaps against D-10's stated verification, so if the reviewer judges the epic cannot close with them open, this task goes back to `in-progress` and the filed task becomes its dependency (PROTOCOL section 10).

## Glossary

`.plan/GLOSSARY.md`: four rows appended in alphabetical position: **Declaration lens** (after Census), **Fresh storage** (before Front-end), **Uniquely owned** and **Value source** (after TSL-xN). No existing row duplicated or changed.
