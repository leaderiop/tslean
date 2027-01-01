---
id: T-P6-839
title: "The result of `match` and an object with a hidden key have own keys that the model does not hold: `Object.keys`, `values`, `hasOwn`, `in` and a read by key are proven false of Node"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2027-01-01T16:27Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/front/test/own-keys.test.ts"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/fixtures/own-keys/**"
  - "packages/translate/test/recorded/**"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/**"
  - "packages/drt/src/own-keys.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "scripts/lib/drt-goldens.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-not-asked.mjs"
  - "scripts/lib/drt-mutation-key.mjs"
  - "tests/drt-mutation-key.test.ts"
  - ".reports/tsl/drt/mutation.json"
  - "packages/tsir/src/builtins/forms.ts"
  - "fixtures/provenance/packages_front_test_fixtures_own-keys_tsconfig.json_input.ts_other.ts.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/import-layers.test.ts"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/without-runner.ts"
  - "packages/front/src/own-keys.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/translate/test/unknown-prototype.test.ts"
  - "proof/TsLeanProofs/JsonGetByPath.lean"
  - "docs/getting-started.md"
  - "spec/components/009-drt-encoding.md"
  - "packages/drt/test/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-848.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-848
---

# T-P6-839 — Own keys that the model does not hold

> **Filed 2027-01-01** by obj-O7 on the order of the coordinator: a false result on main, found by condition 1 of T-P6-828. Comes before everything else of obj-O7.

## Goal
Nothing that is false in Node for such a value stays PROVEN without an entry that excludes the value. What the program builds itself is refused, what comes from outside is assumed in the report.

## Why
In the model a list has its elements and nothing else, and an object has its enumerable keys. In Node `"a".match(/a/)` has the keys `0`, `index`, `input`, `groups`, and `Object.defineProperty({}, "k", { value: 2 })` has a key that is hidden.

- Without a caller: `keyCount = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)`, `ofMatch = (): number => keyCount("a".match(/a/))`. PROVEN: `ofMatch = 1`. Node: 4. The same for `/a/.exec("a")`, for `matchAll`, and for the match given back as `readonly string[]` first.
- With a caller, each value typed without a cast: see the table.

## The table (tried with `extract`, `translate` and `verify`; open = PROVEN and false in Node)
| Value from outside | Question | Today |
| --- | --- | --- |
| a list `string[]` | `Object.keys`, `values`, `entries`, `hasOwn`, `in`, `for…in`, `{...xs}`, `Object.assign`, `getOwnPropertyNames`, `JSON.stringify` | refused |
| a list `string[]` | handed to an `unknown`, then `Object.keys` | **open**: 1, Node 4 for a match |
| a list `string[]` | `[...xs]` | right |
| a list `string[]` | a method that an own property hides, `Object.assign(["a"], { map: () => [] })`, `xs.map(f).length` | **open**: 1, Node 0 |
| a record with named fields | the same questions, also as an `unknown` | refused (`TSL-E305`, `TSL-E512`, ...) |
| a record with named fields | `{...p}`, `"a" in p` of a union without a tag | accepted, each with its entry `a:realm.6` |
| a dictionary | `Object.keys`, `values`, `entries` | right: Node does not show a hidden key either |
| a dictionary | `Object.hasOwn`, `in`, `for…in`, `{...d}`, `JSON.stringify` | refused |
| a dictionary | `d["k"] ?? 0` with a hidden `k` | **open**: 0, Node 2; `a:prototype` speaks of the prototype only |
| a dictionary | handed to an `unknown`, then `"k" in v` | **open**: false, Node true; the same gap |
| an `unknown` | `Object.values` (and `Object.keys`) of a list | **open**: 1, Node 4 |
| an `unknown` | `Object.hasOwn`, `in` of an object with a hidden key | **open**: false, Node true |
| an `unknown` | `v[k]` of a key that is not in the model | the model stops, nothing is claimed |

## Instructions (the word of the coordinator)
1. **Built by the program.** The result of `match` without `g`, of `exec`, and each element of `matchAll` may not reach a place where its keys can be asked: no crossing into `unknown`, and no widening to a list of texts from which it could get there. Refused with its own reason. Reading by index, `length`, `index`, `input`, `groups` and the methods of lists stay as today. Narrower than that is fine only if it is shown that the widened list cannot reach an `unknown` anywhere, also across functions and modules. Count what the refusal costs in qadi and the outside projects.
2. **Every other operation that gives a list** with extra keys or an object with a hidden key is shown to be refused or to give none: tagged templates, errors, `Object.assign` on a list, `Object.defineProperty`, named groups, the results of a library.
3. **From outside.** A located entry for each `unknown` and each typed list or dictionary that gets to `Object.keys`, `values`, `hasOwn` or `in`. The entry `a:prototype.*` at a read by key and at `in` also says "no hidden own key". The entry stands at each theorem that rests on it, and a strict run counts it as open.
4. **A list with an own property that hides a method** is said once, in `c:callers`. Show first that no accepted program can build one (a subclass of `Array`, a result of a library, a spread over a list).
5. **Rows:** the theorems of the table and the four without a caller, word for word, with Node beside them. drt draws the result of a match and hidden keys.
6. **The sentences** of EL-COMP-007 §10 and EL-COMP-013 §4 that say otherwise are corrected.
7. **Count** how many declarations of our corpus, qadi and the outside projects get the new entry.

## Recorded PROVEN that rest on such a value (measured 2027-01-01)
- **Our corpus:** of 956 theorems, all PROVEN, 50 are about a function that reaches one of these questions of an `unknown`. In 32 of them (`JsonDepthGuard`, `IterativeJsonDepthGuard`) only an object that is no list is asked, for its visible keys: these are right. 18 are about `getByPath` of `json-get-by-path.ts`, which asks `Object.hasOwn`. **4 of the 18 are false in Node for an object with a hidden key:** `getByPathAt_obj_step`, `getByPathAt_obj_miss`, `getByPathAt_no_prototype` and `getByPath_undefined_value_is_miss`. Node: `getByPath({}, "a")` is `undefined`, and `5` when `a` is there and hidden. None is false because of a match.
- No recorded theorem has an entry `a:prototype`, so none rests on a read by key or on `in` of a value from outside.
- **qadi and the outside projects:** no theorem is recorded for them, so none is touched.

## Out of scope
- A carrier that holds such keys: T-P6-840.

## Handoff
- **In work on `tsl/T-P6-839`, base fcbe7f01f (obj-O7).** The narrower way of instruction 1, by word of the coordinator: a match is refused only where it can get to a question, by the whole-program ways of `no-prototype.ts`.
- **More than was asked, for the theorems of `getByPathAt`:** nobody outside can call it, so it had no entry by the rule of `a:prototype`, and three of the four false theorems speak of it directly. The parameters of every function count as values from outside now, for both entries. The four theorems name their entries in `proof/TsLeanProofs/JsonGetByPath.lean`; T-P6-840 takes them away again.
- **The cost of the refusal (instruction 1):** none. No match of qadi's core or of the five outside projects (compare-versions, luxon, std-semver, tempo, zod) can get to such a question.
- **The new entry (instruction 7), number of declarations:** 1 of the 132 extracted of qadi's core (`exceedsJsonDepth`), 0 of the outside projects, 13 of our corpus (8 in `unknown-questions`, 3 in the two depth guards, 2 in `json-get-by-path`).
- **Wider than needed in one place:** the two depth guards get the entry although they ask only an object that `Array.isArray` has sorted out. The flow does not read guards, and T-P6-840 takes the entry away.
- **The `in` of a list needs neither the entry nor the refusal:** the model stops there, so no answer of it is proven, and a theorem that rests on the stop has the boundary `stop-unseen` (EL-COMP-013 §3). Rows `ofIn` and `stops_at_in`. A hidden key of an object at `in` stays with `a:prototype.*`.
- **The comparison with Node on the new TSIR:** 229 of 229 functions, PASS. The report has the same number of declarations at each level as before. Head eec6e216a, rebased on main with T-P6-821, 830 and 816.
- **The drt mutation check.** A run got its goldens without any assumption, so it drew what the new entry assumes away, and the unchanged `getByPath` failed against Node. It now gets the entries that say what no case may hand in, and no others (`assumptionsOfRun`).
- **The 717 results of the mutants are two groups, 435 and 282, and no third.** The 282 are those whose modules changed, each for a true reason: the module has such an entry, or a function that takes an object with any keys, whose cases now have hidden keys too. They ran again on 1 January: 250 caught, 32 survived, each with its written reason, none ended by a time limit, and no status is another than before. The 435 are old by an input alone that all results share; they are kept (D-35, `--scope program`, which step 86 uses). Without `--scope program`, `--check-fresh` stays red on them.
- **After the first pass of place 2:** the sentence on a hidden key named the `in` alone where a value gets to an `in` and to a read by key. It names both now. One recording changed (`unknown-prototype`), no golden and no report, and no key of a mutant: computed on both heads, 717 of 717 alike. `dictionary-prototype.test.ts` and `kept-functions.test.ts` say which function asks itself and which helper has its own entry. `failing` has an entry although it only hands the value on: too many, never too few. Head 36d8481ac.
- **Lands with T-P6-831** at place 2, on top of it.

### 2027-01-01T20:45Z · obj-O7-rev-421 (reviewer) · review → done (37ec78530)
- **Status:** the head still said `claimed`. The author's notes above say that it is built and read, so this entry takes both steps.
- **Read:** the sixteen commits up to 36d8481ac, without a finding left. In 37ec78530 they are b81cf8a83 to 98980e4b7, each the same patch by `git patch-id`.
- **Run by me, on 36d8481ac:** five near test files, 288 green; two hand mutants of the sentence on a hidden key, both red. On earlier heads: the near tests of each, seven hand mutants, all red, and theorems of my own about a stop of the model, each marked as one that may be false in Node. The mutation report compared row by row: 717 mutants, no status is another one.
- **Gate of landing place 2 on 37ec78530** (tree d0b4b4519, 35 commits on main 970348c4a), 2027-01-01, 20:54 to 21:44 local time: green, 35 checks; I read its log. The numbers are those that the landing place reports: front 416 files, 24,249 tests; tsir 64 files, 2,774 tests, kept from a91bf5add, the same patches before the rebase; translate 470 files, 5,930; cli 130 files, 3,198 and 1 skipped; drt 52 files, 1,143 and 1 skipped; features 15 files, 231. Nobody looked up which two tests are skipped.
- **Red on the way, as reported:** four files by their time limit alone, at a load of 77 to 207 (changed-built-in-table, syntax-against-node, another-program, unlinked-names); each green in its repeat.
- **The conditions of my yes are met:** the whole suites of front and tsir are green, and `tests/drt-mutation-real-runs.test.ts` ran on this head, 5 tests green.
- **Not run by me:** the whole suites, the gate, the comparison with Node, the 282 mutants, types and lint. **Not run by anyone for this landing:** `pnpm check` (the sentinel, §9.2); Stryker.
