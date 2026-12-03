# fixtures/test262 — curated test262 subset (T-P4-06, KPI TSL-S7)

Input/expected pairs taken from [tc39/test262](https://github.com/tc39/test262), the ECMAScript conformance suite,
at the pinned commit **`380d42b73e4b386bdd4364655ca130b03c3ba735`** (main, 2026-11-30). They are run against the Lean
built-in models (`lean/TsLean/String.lean`, `Array.lean`, `Num.lean`) by `node scripts/test262-subset.mjs`.

| File | Holds |
| --- | --- |
| `pairs.json` | the curated pairs, grouped per test262 test file, plus the filter counts and extraction errors (generated, never hand-edited) |
| `LICENSE` | test262's license (BSD-3-Clause, Ecma International), verbatim from the pinned commit |

## Scope

The tests under these test262 directories, all files (`test/built-ins/…`):

- `String/prototype/{slice,substring,indexOf,includes,startsWith,endsWith,split,trim,repeat,padStart}`
- `Array/prototype/{includes,indexOf,slice,concat,join,sort,at}`
- `Number/{isNaN,isFinite,isInteger,isSafeInteger}`

## How a pair is made

Full test262 relies on harness features ts-lean refuses (descriptors, Proxies, realms: review R-11), so the test
files are not run against Lean. Each in-scope file is run **once, at extraction**, in a Node `vm` sandbox with the
test262 harness (`sta.js`, `assert.js` and the file's `includes`), where every in-scope built-in method is wrapped by
a recording Proxy. A recorded call becomes a pair only when all of these hold:

1. the test's own code made the call (calls made by the harness are not recorded);
2. its receiver and arguments are in the typed domain the Lean model takes (the filters below);
3. test262 itself checks its result: the call is the only built-in call inside one `assert.sameValue`, `assert`,
   `assert.compareArray`, `compareArray` or `assert.throws(RangeError, …)` check; or the left operand of a one-line
   legacy `if (<call> !== <literal>)` check; or, for a fresh array result (`split`, Array `slice`, `concat`), its
   `length` and every element are each checked that way.

The **expected value is test262's** (the assertion's expected operand or the legacy literal); the sandbox run, which
must pass, confirms that the engine agrees, and the extractor aborts if a linked result disagrees with it. Identical
pairs within one file (loops) are kept once. Absent-argument conventions follow the translator's facade
(`packages/translate/src/facade.ts`): an absent Array `slice` start is `0` and an absent end the length; an absent or
`undefined` optional argument is the model's `none`.

## Filters (documented, not ad hoc)

Every recorded call outside the curated domain is counted under exactly one reason; `pairs.json` (`filtered`) and the
runner's output carry the counts.

| Reason | Meaning |
| --- | --- |
| `file-flags` | module, async, raw or negative test, or one that needs the `$262` host object (realms, agents): the sandbox runs plain scripts in one realm |
| `file-error` | the test does not pass in the extraction sandbox; listed in `errors`, never silently dropped (at the pin: `Array/prototype/concat/arg-length-near-integer-limit.js`, which Node itself fails: no exception from a poisoned index at length 2^53−1) |
| `receiver` | the receiver is not a string (or an unmodified `String` wrapper, whose `ToString` is its `[[StringData]]`) / a dense, plain array. This is the pitfall of the task: the many tests of `TypeError` on a non-coercible `this` (null, undefined, array-likes, generic objects) are irrelevant to typed TS |
| `coercion` | an argument outside the parameter's type: booleans, null, objects, symbols, a string where a number is expected (and the reverse), `undefined` for a required parameter, a RegExp separator |
| `fraction` | a non-integral number argument or element: `JsNum` abstracts fractions (`frac` carries no value). Only the Number predicates take one, since their result does not depend on its value |
| `not-modeled` | an argument the model's signature does not take: Array `includes`/`indexOf` `fromIndex`, `concat` of several or non-array values, a `sort` comparator, extra arguments |
| `element-type` | an array element type with no model form: `join`/`includes`/`indexOf` over non-numbers, mixed or nested arrays |
| `signed-zero` | the expected value contains `-0`: `JsNum.int 0` carries no sign |
| `thrown` | the call throws something other than a `RangeError` |
| `size` | a string over 4096 code units, an array over 1024 elements, or a `repeat` count over 65536 (the model unfolds `List.replicate count`, so `"".repeat(2 ** 31 - 1)` would run for billions of steps) |
| `unchecked` | the result is not the subject of a single-call test262 check (a later property read, a combined expression, a negation, a loop accumulator) |

## The measure

A test passes when every pair extracted from it passes; **TSL-S7 is the share of passing tests** (target ≥ 98 %,
`.plan/KPI-GATES.md`). The pair rate is printed next to it. A pair fails when the model's result differs from
test262's, or when the model leaves its verified domain (a `ModelError` fault) or diverges; each failure is listed with
its reason.

## Regenerating

```sh
node scripts/test262-subset.mjs --fetch .tmp/test262                      # sparse clone at the pinned commit (network)
node scripts/test262-subset.mjs --extract --source .tmp/test262 > fixtures/test262/pairs.json   # rewrite the pairs
node scripts/test262-subset.mjs --extract --check --source .tmp/test262   # verify the committed pairs are current
node scripts/test262-subset.mjs                                           # run the pairs on the Lean models (offline)
node scripts/test262-subset.mjs --self-test                               # the extractor's own checks (offline)
```

The script never writes inside the repository (extraction prints the document on stdout; the runner works in a
temporary directory). Extraction is deterministic (sorted files, execution order within a file, no clock or randomness) and was run with
Node v26.13.0. To move the pin, change `TEST262_SHA` in the script and the notice in `THIRD_PARTY_NOTICES.md`, then
regenerate.
