# VAL exit report

> **Task:** T-VAL-EXIT · **Measured:** 2026-12-01 on the worktree `../tsl-T-VAL-EXIT`, branch `tsl/T-VAL-EXIT-val-exit` cut from `main` at `0ee4cb6d` (the claim commit). The branch diff is this report, `.plan/GLOSSARY.md` and the task file; `packages/`, `scripts/`, `lean/` and every artifact are byte-identical to `main` `0ee4cb6d`. · **Author:** wf31-impl-T-VAL-EXIT
> **Verdict:** the VAL exit gate holds. Every VAL task (T-VAL-01…09) and T-BUG-03 is `done`; the D-04 probes pass in TS and Lean; the deletion checks return nothing in their reconciled form (two literal-pattern notes in section 2, both settled by a `done` reconciliation task); DRT `pr` and one nightly run of 1 000 067 cases show 0 divergences and 0 harness failures; `gen-corpus-lean --check` is byte-identical twice; TSL-E509 stayed at 0 (corpus and census), oracle entries rose, and PROVEN did not drop over the epic (586 at every VAL merge; the later 586 → 582 → 583 on `main` is T-P2-26 and T-P6-27, section 3). The DRT mutation score on today's corpus is 99.69 % with one survivor that is a `pr`-profile generator gap exposed by T-P2-26, killed by the nightly profile and owned by T-RUN-07 (section 3.1, R5); it is not a VAL criterion. The full `pnpm check` is the reviewer's (PROTOCOL §7, §9 step 5: an epic exit is a solo full gate).

All commands ran from the worktree root with `TMPDIR=$PWD/.tmp`, `PATH=$HOME/.elan/bin:$PATH` (Lean 4.34.0), ripgrep 15.2.0; exit codes are unpiped. Machine load during the runs: 1-minute load 17-62 (other waves).

## 1. Commit measured

```text
$ git merge-base HEAD main   0ee4cb6da4ebb0968a6f488b0ad88118cae142dc   (the branch adds only this report, the glossary rows and the task file)
$ git rev-parse main      0ee4cb6da4ebb0968a6f488b0ad88118cae142dc
```

Task status on `main` (`node .tasks/tracker.mjs` on the primary checkout at `d2b0da45`, exit 0, `257 tasks, 266 findings, 14 decisions valid`): T-BUG-03, T-VAL-01, -02, -03, -04, -05, -06, -07, -08, -09 all `done`; findings C04.1 … C04.10 all `closed` (§5 of `.tasks/TRACKER.md`, lines 189-198).

## 2. Acceptance commands, in order

### 2.1 Probes (TS)

```text
$ pnpm vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts
Test Files  3 passed (3)   Tests  143 passed (143)                                   exit=0
```

The D-04 probes, by test name (`--reporter=verbose`):

| D-04 probe | Test |
|---|---|
| `fromJson(toJson(str "NaN")) ≡ str "NaN"` | `value.test.ts` "round-trips strings spelled like the number sentinels (T-P4-12)"; golden cases `str_spelled_nan`, `_pos_inf`, `_neg_inf`, `_nan_in_rec`, `_inf_in_arr`, `_nan_map_key`; P1 "fromJson(toJson(v)) ≡ v" |
| `encode(new Map([["a",1]]), Map<string,number>)` is `{"map":[["a",{"int":"1"}]]}` | `value.codec.test.ts` "probe regressions > a Map encodes as {map}, not {rec: []}" (and "a Set encodes as {set}") |
| `decode({variant:["a",…]}, U \| undefined)` has the tag field `"a"` | "probe regressions > a union inside T \| undefined decodes to the union object, tag field restored" |
| an alias-typed record keeps declaration order | "probe regressions > an alias-typed record keeps declaration order, at the root and under every wrapper" |
| P1, P2, P2′, P3 | `value.property.test.ts`: "P1", "P2", "P2 on arbitrary JSON", "P2': every entry of the shared reject list throws", "decode(encode(x, T), T) deep-equals x, and inhabits(encode(x, T), T) === null" (P3) and its reach test |
| the reject list | `value.test.ts` "rejects every entry of the shared reject list with a TslValueError" (33 entries in `value.golden.json`, 25 cases) |
| committed artifacts | `value.test.ts` "committed tsl-value artifacts decode strictly" (golden cases, `pr.json`, `nightly.json`, `divergences.json`) |

### 2.2 Lean side

```text
$ lake build TsLean.Tests.Value TsLean.Tests.Oracle
✔ [11/11] Built TsLean.Tests.Oracle      Build completed successfully (11 jobs).      exit=0
```

### 2.3 Deletion check

```text
$ rg -n 'SENTINEL_SPELLINGS|unambiguous|retype|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src
exit=0, 11 hits, all the word `retyped` / `acrossRetyping`:
  packages/front/src/value-sources.ts:14,18,21,183,185,187,208,359,364
  packages/front/src/ownership/exact.ts:265,269
$ rg -n 'SENTINEL_SPELLINGS|unambiguous|\bretype\b|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src
exit=1, no match                                                                       PASS
```

The literal pattern's `retype` alternative is a substring match on `retyped`, the D-09 vocabulary of a value source (Glossary "Value source"), which is not a DRT workaround. This is C04.10, closed by T-VAL-09 (`done`): the epic README's exit gate states the alternative as the whole word `\bretype\b` (it targets DRT's deleted `retype` function), and D-04's own wording is left unedited per PROTOCOL §10. With that reconciled pattern the check returns nothing. `SENTINEL_SPELLINGS` (the other half of C04.10) is gone.

```text
$ rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'      exit=1, no match    PASS
$ rg -n '\.utf16' lean/TsLean                                                          exit=1, no match    PASS
```

```text
$ rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src
exit=0, 1 hit:  packages/translate/src/print.ts:147: export function leanStringLiteral(s: string): string {
$ rg -n 'resolveAlias|function numLiteral\b|function leanStr\b' packages/translate/src
exit=1, no match                                                                       PASS
```

The one hit is a prefix match: `leanStringLiteral` is the **printer's** Lean string writer in `print.ts`, the single owner that C04.5 asks the oracle to reuse (C04.5: "`oracle.ts#leanStr` is a second L[ean string writer]"). `oracle.ts#leanStr` and `oracle.ts#numLiteral` are gone (T-VAL-05); with word boundaries the check returns nothing. No task owns a rewording of this pattern; the reviewer may want it spelled `\b` in a future exit text (section 6, R2).

```text
$ rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src
exit=0, 2 hits:
  packages/translate/src/type-decls.ts:132   const aliases = new Map(ordered.filter((d) ... => d.k === "alias") ...)
  packages/translate/src/program.ts:286      const typeParts = (decl) => (decl.k === "record" ? ... : decl.k === "alias" ? decl.target : ...)
```

drt, smt and cli are clean. The two translator hits are exactly the allowlist T-VAL-08 (`done`, C04.9) recorded and its reviewers accepted three times: neither resolves a reference. `type-decls.ts:132` collects the alias **declarations** of the group being emitted (emission as abbreviations, and the expansion of an alias on a `mutual` cycle: a declaration-graph walk, not chain resolution); `program.ts:286` `typeParts` is a kind dispatch naming the parts of the declaration being indexed. Each carries a comment saying why the lens does not apply. Every chain-resolving alias walk on the value path goes through `packages/tsir/src/decls.ts` (`typeTable(...).resolve`, `unaliased`, `resolveDecl`): D-10's "one alias resolver" holds for the value path. The criterion's literal wording ("no match outside `decls.ts`") predates T-VAL-08's finding that these two are kind dispatches; this exit records them as the reconciled allowlist rather than a miss (section 6, R1).

### 2.4 Gates

```text
$ pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"                          exit=0   (48.6 s wall)
drt: 107 functions, 20803 cases: agree 18608 (ok 18422, throw 186), outside the model 2195 {"fail:nonIntegral":1572,"fail:unsafeNumber":623}, divergences 0, flaky 0, harness 0
drt: PASS (seed 1592606800)
```

Totals equal the committed `.reports/tsl/drt/pr.json` totals field for field. 16 "not run" lines, each "not exported: Node cannot call it (reached through the exported functions)".

```text
$ pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"                     exit=0   (36 min 42 s wall at load 20-60)
drt: profile nightly, seed 1592606800 (0x5eed4050), 9616 cases per function, 107 functions, 8 process(es), timeout 5000 ms
drt: 107 functions, 1000067 cases: agree 894198 (ok 885632, throw 8566), outside the model 105869 {"fail:nonIntegral":74770,"fail:unsafeNumber":31099}, divergences 0, flaky 0, harness 0
drt: PASS (seed 1592606800)
```

1 000 067 ≥ 10⁶ cases, 0 divergences, 0 harness. `git status` after both runs: clean (the runs wrote only to their `--out` directories).

```text
$ node --experimental-strip-types scripts/gen-corpus-lean.mjs --check     (run 1)       exit=0   "138 corpus files byte-identical"
$ node --experimental-strip-types scripts/gen-corpus-lean.mjs --check     (run 2)       exit=0   "138 corpus files byte-identical"
$ cmp <run 1 output> <run 2 output>                                                     exit=0   identical
sha256 over the sorted lean/TsLeanCorpus/** + lean/TsLeanCorpus.lean files: 96f906a36c7ba91e3b182966bd92b1730acf4dce3c206cb3bb68672601ce77d1
```

`pnpm check`: the reviewer's single run (PROTOCOL §7 amended 2026-12-01, §9 step 5; an epic exit is a solo full gate). Not run by the implementer.

## 3. Metrics

"Before" is `main` just before the first VAL-story code commit (`1d42f4f5^`, the T-BUG-03 claim, 2026-10-01), read from the committed artifacts at that commit and from the T-VAL-05 handoff baselines. "After" is this measurement.

| Metric | Before | After | Rule | Result |
|---|---|---|---|---|
| TSL-E509 in the Lean corpus (`rg -c TSL-E509 lean/TsLeanCorpus`) | 0 (`git grep` at `1d42f4f5^`; T-VAL-05 handoff 0 → 0) | 0 (exit 1, no match) | drop or stay | stayed |
| Translator refusals in the corpus verify (any code) | 0 | 0 (`277 translated, 0 refused by the translator`) | — | stayed |
| TSL-E509 in the qadi census (`tsl-census --translate`) | 0 (committed `qadi-e2e.json`, qadi `dd4d2479`: translator ranking `TSL-E502 ×5` only) | 0 (qadi pinned `a3ac039a`: translator ranking empty, 0 refused by the translator) | drop or stay | stayed |
| TSL-E509 in the generality census (committed `census.json`) | — (census created after VAL) | 0 | — | 0 |
| Oracle entries (`def entry_` in `lean/TsLeanCorpus/**/Oracle.lean`) | 102 (at `1d42f4f5^`; also at T-VAL-05's claim and merge) | 123 (34 module oracles, 0 refused) | rise or stay | rose (+21, corpus growth since; none lost) |
| PROVEN (`ts-lean verify --gate`) | 586 / 586 | 583 / 583 (`verdict pass`, kernel replay of 1685 declarations ok) | must not drop | see below: no drop attributable to VAL |
| DRT `pr` cases (committed `pr.json`) | 86 functions, 16 603 cases, agree 13 714, 0 div, 0 harness | 107 functions, 20 803 cases, agree 18 608 (throw 186), 0 div, 0 harness | 0 div/harness | pass |
| DRT nightly cases | 86 functions, 1 000 070 cases, agree 825 174, 0 div, 0 harness (committed `nightly.json`) | 107 functions, 1 000 067 cases, agree 894 198 (throw 8 566), 0 div, 0 harness | ≥ 10⁶, 0 div/harness | pass |
| DRT mutation score (`scripts/drt-mutation.mjs`, pr) | 100 % (committed `mutation.json`, T-P4-07: 290 mutants, 234 killed, 8 equivalent, 28 uncompared, 18 outside-only, 2 unreachable; T-VAL-06 before/after: 100 %, 234 killed, 6 equivalent, 28 uncompared, 20 outside-only, 2 unreachable) | 99.69 %: 345 mutants, killed 324, survived 1, equivalent 6, uncompared 11, outside-only 1, unreachable 2 (section 3.1) | recorded (not a VAL criterion) | one non-VAL survivor, owned by T-RUN-07 (R5) |

**PROVEN.** The digest's `summary.proven` at the last commit of each VAL task: T-BUG-03 586, T-VAL-01 586, -02 586, -03 586, -04 586, -05 586, -06 586, -07 586, -09 586 (`git show <commit>:packages/cli/test/golden/corpus.report.digest.json`). T-VAL-08 merged on 2026-12-01 after two non-VAL digest changes and changed no digest itself. The digest history (`git log -- packages/cli/test/golden/corpus.report.digest.json`, `summary.proven/theorems` at each change) is 595 → 589 (T-P2-29) → 586 (T-P2-30, 2026-09-30, before VAL) → **582** (`c6416a4e`, T-P2-26, 2026-12-01: register `h:TsLeanProofs.NumberGuardErasure.Specs` and the four `*_satisfiable` lemmas about the deleted hypotheses removed, the change named in T-P2-26's AC2 and justified in its implementer and reviewer handoffs per §8 R3) → **583** (`797edd69`, T-P6-27). So PROVEN never dropped during VAL, and every theorem of `TsLeanProofs` is PROVEN today (583/583, 0 UNPROVEN). The 586 → 582 change is a removal of theorems with their hypotheses by a `.plan` task, not a theorem leaving PROVEN, and is not a VAL regression.

**Census run.** `node scripts/tsl-census.mjs --translate` (pinned mode, qadi `a3ac039aae19539c82038714fbed16685dc96f84` = `scripts/qadi-pin.json`; the qadi checkout is read-only since T-TRK-16, the build cache is `.tmp/tsl-census-e2e`), exit 0, 1 min 17 s: `51/991 declarations extract, translate and Lean-typecheck (TSL-C1 end to end 5.15 %)`; functions/values 51 extracted → 51 translated (0 refused by the translator) → 51 lean-checked; types 189 type-only → 54 translated → 54 lean-checked; 73/73 Lean modules built. The script rewrote the tracked `.reports/tsl/census/qadi-e2e.json`; it was copied to `.tmp/census-e2e.json` and restored with `git checkout --` (T-VAL-05 owns that file; the task says not to commit it). The committed file is for qadi `dd4d2479`, so its counts are not comparable beyond the E509 row (qadi drift, not a VAL delta).

### 3.1 DRT mutation score, measured

```text
$ node scripts/drt-mutation.mjs --jobs 4 --out .tmp/mutation.json                      exit=1   (53 min 56 s wall, load 23-60)
drt-mutation: 345 mutant(s) (345 enumerated), profile pr, 4 scratch tree(s); post-state targets: synthetic
drt-mutation: 345 mutants: killed 324, survived 1, equivalent 6, uncompared 11, outside-only 1, unreachable 2, stillborn 0, errors 0; score 99.69 %, kill rate 96.14 % (.tmp/mutation.json)
drt-mutation: SURVIVED apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0
(the other six SURVIVED lines are the registered equivalents: isStrictPrefix, compareShapes, joinLabel, meetLabel, covers:const-1:0, model:nat-sub)
```

The report was written to `.tmp/` (the committed `.reports/tsl/drt/mutation.json` is T-RUN-07's, stale since T-OUT-01 by design, and not in this task's touches). Against the T-VAL-06 numbers (290 mutants) the set grew to 345 (the post-state class of T-RUN-11/12 and later corpus growth), and uncompared fell from 28 to 11, mostly because T-P2-26 (2026-12-01) made the `Number.is*` predicates interpreted, so `NumberGuardErasure` is now compared instead of `none:external`.

**The one survivor is not a VAL regression and not an equivalent mutant.** `isBoundedValue:drop-left-and:0` drops `JsNum.isFinite value` from `isFinite value && isFinite bound` in `lean/TsLeanCorpus/Apps/NumberGuardErasure.lean:19`. It is distinguishable: at `value = +Infinity`, `bound` finite, Node answers `false` and the mutant answers `true`. The `pr` profile's 200 cases per function never draw that pair. The same mutant run alone on the nightly profile is killed:

```text
$ node scripts/drt-mutation.mjs --only 'isBoundedValue:drop-left-and' --profile nightly --out .tmp/mut-nightly-one.json      exit=0
drt-mutation: [1/1] apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0: killed (v:apps/number-guard-erasure.ts#isBoundedValue ok/ok, case 315)
  killedBy: 66 divergences in 38 464 cases, minimal input ["+Inf", {"int":"0"}], node "ok false", lean {"ok":true}
```

So it is a `pr`-profile generator-power gap (no `±Infinity` paired with a finite second argument within 200 cases), exposed by T-P2-26 turning an uncompared function into a compared one. It is owned by T-RUN-07 (`todo`, depends on this task), which regenerates the mutation report on the final corpus and must explain or file every status change against the committed report (section 6, R5).

## 4. Test-replacement ledger

Built from the "Tests replaced" sections of T-BUG-03 and T-VAL-01…09, each checked on this tree.

| Task | Deleted (as waste) | Replaced by (interface test) | Checked on this tree |
|---|---|---|---|
| T-BUG-03 | none (the `analyze.test.ts` sentinel cases stayed, as guards of the canonical encoder) | golden cases `str_spelled_*` (both sides), the tsir round-trip `it`, the `compare.test.ts` "canonical {utf16} spelling" block | `value.golden.json:74-106` and `lean/TsLean/Tests/Value.lean` hold the `str_spelled_*` cases. The `encodedFrom` field T-BUG-03 added was removed by T-VAL-02 (`77d27394`, `git log -S encodedFrom`): with one in-memory string the decoded value is the string itself, so a second "encoded from" value is the same value |
| T-VAL-01 | the typed-reading rows (Lean `"NaN"` read as a string at `STR`); the "matching spelling is ambiguous: a harness failure" test; every `compareDetailed(...).ambiguous` assertion | `compare.test.ts` rewrite (`{"utf16":[78,97,78]}` equals Node `"NaN"` at `STR`, unguided, in `{rec}`, `{arr}`, a map key; bare `"NaN"` against a string is a divergence; `classify` at an opaque thrown position is `divergence`); `run.test.ts` `makeCase` rows | `rg -n ambiguous packages/drt/test/compare.test.ts packages/drt/src` exit 1; `utf16` rows: 16 in `compare.test.ts`, 3 in `run.test.ts` |
| T-VAL-02 | the `utf16`-kind assertions in `value.test.ts`, `analyze.test.ts`, `arbitrary.test.ts`; the `compare.test.ts` rows on `unitsOf` equivalence of two spellings | `value.property.test.ts` (P1, P2, P2′); the shared reject list in `value.golden.json` (33 entries) with its Lean mirror guards; the committed-artifact decoding check in `value.test.ts` | `rg -n 'k: "utf16"\|k === "utf16"' packages/*/test` exit 1; the property file and reject list exist and pass (2.1) |
| T-VAL-03 | none | `value.codec.test.ts`: the `form` table, the probe regressions, the ported `inhabits` table, the `encodeAt` failure paths; P3 in `value.property.test.ts` | all present and passing (2.1) |
| T-VAL-04 | `drt/test/arbitrary.test.ts`'s `encodingInhabits`/`inhabits` table; `tsir/test/value.test.ts`'s `encodeKey`/`encodeString` rows | the JS-value `encodeAt` rows and the ported table in `value.codec.test.ts` ("inhabits (ported from drt encodingInhabits, T-P4-10/11)") | `rg -n encodingInhabits packages/*/test packages/*/src` → only the `describe` title at `value.codec.test.ts:342`; `rg -n 'encodeKey\|encodeString' packages/tsir` exit 1 |
| T-VAL-05 | the T-P4-11 key-only test in `oracle.test.ts` (its 40 rows kept inside the conformance test); the `recordListThrower` TSL-E509 expectation | `oracle.test.ts:777` "generated Lean decoders agree with ValueCodec.inhabits (T-P4-11, T-VAL-05)" (run alone: 1 passed, 16 s); record, union and tuple thrown-value rows in `throw-values.test.ts`, compared with Node in real Lean | `rg -n 'key-only\|keyOnly' packages/*/test` exit 1; `throw-values.test.ts:202` now asserts `recordListThrower` is **not** refused and `:203` that it is emitted |
| T-VAL-06 | the tests asserting the generator's private `bigint`/`fn` refusal texts | `arbitrary.test.ts:249` "arbitraryFor refusal parity with the codec over the corpus (T-VAL-06)"; `:274` "map and set keys draw only what their key form admits (T-VAL-06)" | present |
| T-VAL-07 | none (fixture and test comments rewritten) | tuple rows under the opaque carrier in `throw-values.test.ts` (`:58`, `:154`, `:206`) | present |
| T-VAL-08 | none | `packages/translate/test/alias-lens.test.ts` | present |
| T-VAL-09 | none (a rename) | — | — |

The regression guards each task kept (golden corpus, `lean/TsLean/Tests/{Value,Oracle}.lean`, `lone-surrogate-literals.test.ts`, the DRT `pr` gate, `gen-corpus-lean --check`) exist and pass in sections 2.1, 2.2 and 2.4.

## 5. Glossary

Four terms appended to `.plan/GLOSSARY.md` in alphabetical position (plain words, then the precise meaning): **Canonical wire (tsl-value/0)** (after "Canonical sentinel spelling"), **tsl-value version policy** (between "TSL-E###" and "TSL-xN"), **Value form** (before "Value source"), **ValueCodec** (after "Value source").

```text
$ rg -n '^\| \*\*(Canonical wire \(tsl-value/0\)|Value form|ValueCodec|tsl-value version policy)\*\*' .plan/GLOSSARY.md     → 4 matches, exit 0
```

## 6. Residual risks and notes

| # | Note | Owner |
|---|---|---|
| R1 | The alias-walk criterion is met as T-VAL-08's reconciled allowlist (two kind dispatches in the translator, section 2.3), not as the literal "no match". The reviewer decides whether that reading stands; if not, it is a finding to file, not a waiver. | T-VAL-08 (`done`), reviewer |
| R2 | The literal `function leanStr` pattern prefix-matches the printer's `leanStringLiteral`, the intended single owner. With `\b` it is clean. A future citation of the gate should use word boundaries. | none needed (wording only) |
| R3 | The committed `.reports/tsl/census/qadi-e2e.json` is for qadi `dd4d2479`, not the pinned `a3ac039a`; this exit did not regenerate it (not in touches). E509 is 0 under both. | T-VAL-05's note; a pin-bump/census refresh task |
| R4 | `node .tasks/tracker.mjs` exits 1 on this branch only because `.tasks/TRACKER.md` is stale by design on a task branch (PROTOCOL §5); on `main` it exits 0 with C04.1–C04.10 closed. | reviewer re-runs it on the merge result |
| R5 | DRT mutation (pr): one non-equivalent survivor, `apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0` (score 99.69 %, section 3.1), killed by the nightly profile at case 315 with input `(+Inf, 0)`. Not caused by VAL (the function became compared with T-P2-26 on 2026-12-01); the `pr` generator does not reach `±Infinity` with a finite partner in 200 cases. Not a VAL exit criterion (the criteria are E509, oracle entries and PROVEN); recorded, not waived. | T-RUN-07 (regenerates `mutation.json`, explains or files each status change); the reviewer or orchestrator may file a generator-power task if T-RUN-07's scope is judged too narrow |
