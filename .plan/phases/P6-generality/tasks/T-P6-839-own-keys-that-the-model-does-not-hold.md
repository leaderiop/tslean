---
id: T-P6-839
title: "The result of `match` and an object with a hidden key have own keys that the model does not hold: `Object.keys`, `values`, `hasOwn`, `in` and a read by key are proven false of Node"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T16:27Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/front/test/own-keys.test.ts"
  - "packages/front/test/fixtures/own-keys/**"
  - "packages/front/test/fixtures/no-prototype/**"
  - "packages/translate/test/own-keys.test.ts"
  - "packages/translate/test/fixtures/own-keys/**"
  - "packages/translate/test/recorded/**"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/**"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/**"
  - "fixtures/golden/tsir/**"
  - "fixtures/provenance/**"
  - ".reports/tsl/**"
  - "docs/unsupported-features.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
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
