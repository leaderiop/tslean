---
id: T-P6-235
title: "`xs[\"length\"]`, `s[\"length\"]` and `set[\"size\"]` are extracted as index reads at a string: the emitted Lean does not elaborate"
phase: P6
lane: front
status: done
owner: wf190-impl-T-P6-235
claimed_at: 2026-12-26T07:16Z
size: S
priority: normal
depends_on: [T-P6-206, T-P6-214]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/library-member-by-key.test.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/test/fixtures/branded-string-intersection/input.ts"
  - "packages/front/test/error-constructors.test.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/input.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/refused.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/front/test/fixtures/library-member-by-key/**"
  - "packages/translate/test/library-member-by-key.test.ts"
  - "packages/translate/test/fixtures/library-member-by-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-235 — a member of a library value read by a string key

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf180-impl-T-P6-206`: found by the probe of that task. Older than T-P6-206. No wrong meaning is accepted: Lean refuses the emitted module, but no declaration is refused at its line.

## Goal
A member of an array, a tuple, a string or a `Set` read by a string key has the verdict of the same read written with a dot.

## Why
Measured on 9e522757b and on the branch of T-P6-206:

```ts
export function a(x: number[]): number { return x["length"] }     // extracted: TsLean.Array.getIndex x (JsString "length")
export function s(x: string): number { return x["length"] }       // extracted: TsLean.JsString.get x (JsString "length")
export function z(x: Set<string>): number { return x["size"] }    // extracted: TsLean.Array.getIndex x (JsString "size")
```

`lowerElementAccess` turns a literal key into a field read for a record only (`recordElementKey`), and any other receiver is an `index` read. A `Map` is refused TSL-E214 by `refusePlainObjectRead`. Written with a dot, each read is emitted (`TsLean.Array.length x`, `x.size`).

## Read first
- `packages/front/src/lower/expr.ts`: `lowerPropertyAccess`, `lowerElementAccess`, `recordElementKey`, `refusePlainObjectRead`, `refuseAddedMember` (T-P6-206)

## Instructions
1. Red first: each receiver, with a literal key, a `const` key and a key typed as a literal, under `?.` too; and a key that names a method, a member the program adds (`interface Array<T> { isEmpty: boolean }`, refused TSL-E214 with a dot) and an array index written as text (`xs["0"]`).
2. Lower the read by one rule for both spellings, not a second list of members. A form the model does not hold is refused where it stands.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/library-member-by-key.test.ts packages/translate/test/library-member-by-key.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each admitted form
- [x] The goldens and corpus checks exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Keys of a `Map` and of a plain object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T10:55Z · wf190-impl-T-P6-235 · in-progress → review
- Did: took the task over from wf188-impl-T-P6-235 (its wave ended with the reboot of 2026-12-26). The uncommitted edit of `lower/expr.ts` in the worktree was its mutant M19, undone.
- The rule: `lowerPropertyAccess` and `lowerElementAccess` share `lowerMemberRead`. Of a value of the library, a key the program fixes is the text of a number (`xs["0"]` is `xs[0]`, `"-1"`, `"0.5"` too) or the name of a member, which is looked up in the receiver's type and judged as with a dot: same emission, same refusal, same reason. A text the program does not fix (a parameter, a `let`, `"length" | 0`), one whose value is not its type's, and one that names no member (`"NaN"`, `"-0"`) are refused TSL-E214 at the key. `Math["PI"]` and `Number["MAX_SAFE_INTEGER"]` are the constants. Records, plain objects and `unknown` values keep their own rule.
- Changed pins: `error-constructors` (`readName` names the member), `field-added-by-predicate` (the reason is that of the dot), `unknown-element-is-array` (`stringKey`, `t["0"]` of a `[unknown, string]`, was refused TSL-E100 and now reads as `t[0]`; `typedKey` holds the refused form).
- Removed: three `out.lean` files a probe had left in the fixtures.
- Acceptance (final tree, on main 2c707ff22):
  - `npx vitest run packages/front/test/library-member-by-key.test.ts packages/translate/test/library-member-by-key.test.ts` → exit 0, 39 passed; red with `lower/expr.ts` and `origin.ts` of main
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0, no file changed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Affected files: 64 test files (keys, elements, indexes, `lower*`, panics, origins, guards, `mutation-expr-s*`, translate `*key*`, cli `pipeline` and `scale-bound`) → 1765 passed, 1 failed: `tests/vitest-projects.test.ts` (b)+(c) timed out at 30 s under load (loadavg 48 over 5 min); alone → exit 0, 7 passed.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-235` → exit 0; `run-check.mjs --step` 10 11 12 13 60 65 70 71-census-freshness 71-tsir-determinism 73 74 77 79 82 83 84 85 86 → exit 0; 66, 67, 72 → ok on the tree before the last rows.
- Mutations (each applied alone, then undone; killed by `library-member-by-key` of front unless named):
  - constants: no constant by key; key not compared with its type → `claimedGlobal`
  - which receivers: nils kept; a string enum, a union of primitives, a plain object taken for the other kind → the pairs, `either`, `plainAt`; `unknown` as a library value → `lower-expr`, `unknown-*`; a refused type → `anyKey`
  - key as text: none seen, literal union, mixed union, refused type → `typedKey`…, `typedIndexes`, `mixedKey`, `anyIndex`; key returned unchecked → `letKey`; key not compared with its type → `claimedKey`
  - text of a number: `NaN` → `noMember`; any numeric text → `"01"`; left a text; every text a member; union index as written; library index as written; the library's rule for every receiver → the pairs, `plainAt`
  - the member: detached method; no member; added member not looked up; name not used for a `Map`; `resolveOrigin` ignores the member; `?.` dropped; opaque value without the name; read as an element → `method`…, `noMember`, `added`…, "every declaration is admitted" (`mapKey`), `date`, the pairs, `pattern`
  - `tupleMemberType` without the text of an index → `absentKey`, `deepKey`
  - survivor, equivalent: `typeof key !== "object"` dropped in `lowerLibraryIndex`. The compiler needs it for `key.why`; a string key that arrives there has returned as a number, and a number key typed as a text needs `1 as unknown as "0"`, refused TSL-E101 (probed).
- Probed and in parity with the dot: writes (`xs["0"] = v`, `xs["length"] = n`, compound; TSL-E314 for both), guards that mix `x["0"]` and `x[0]`, `typeof`, `!`, `satisfies`, chains, constants of modules. `new WeakSet()["has"]` is refused for its receiver, with a dot for the detached method: both refused.
- hub packages/front/src/lower/expr.ts: clean (against tsl/T-P6-218-literal-of-unknown-values; its conflicts are its own task file and the append-only fixtures/README.md).
- baseline-only: not measured (no full check, §9.2). full-check: deferred.
- Open: a built-in method CALLED by a key (`xs["join"](",")`, `Math["floor"](x)`) stays refused TSL-E213, another path of resolution: filed as T-P6-290.

### 2026-12-26T12:17Z · wf190-rev-T-P6-235 · review → done
- Verdict: approved, merged under §9.2 (D-29).
- Diff: inside the touches (`--touches-diff` exit 0), no tracker edit, one rule for both spellings, no second list of members. The deviations are accepted: `stringKey` now reads as `t[0]`, and `new WeakSet()["has"]` is refused in both spellings.
- Acceptance: `npx vitest run` of the two `library-member-by-key` files → exit 0; with `lower/expr.ts` and `origin.ts` of main → 37 of 47 fail. `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0, no file changed. `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Probes: about 130 throwaway functions in three programs. Every keyed form had the outcome of its dot or index form (generic calls, enum keys, templates, imported keys, chains, `!`, loops, narrowing, `Math?.["PI"]`, a class field); the text emitted for the first program (one file) compiled in Lean without an error.
- Rows added by the review: `claimedIndex`, `shadowed`, and "the refusal is located at the key" (6 rows).
- Mutations (12, independent; the task's tests, then 38 test files of front for the survivors):
  - killed by the rows of the implementer: whole numbers only, no negative number, the origin of a key ignored, the index typed `number`, no constant by key
  - killed by a row of the review: claimed index text not compared with its type → `claimedIndex`; receiver not checked to be the library's global → `shadowed`; refusal of `noMember` or of an unfixed key placed at the read → "located at the key"
  - killed by the query list of `lower-panic`: nils of the receiver kept in `hasOwnKeys`
  - survivors: `presentType` dropped for `unknown` in `hasOwnKeys`, and `tupleMemberType` answering for a key that is not fixed. No output differs on 12 probe functions made for them; taken as equivalent there, not proved.
- Pre-merge gate, on main 1f81af890: suites of `packages/front` (10895 passed, record 65e2179b0f667ee4) and `packages/translate` (4499 passed, record 60a13929d79cf65e) → exit 0; the §9.2 static steps → exit 3 (their pass); 71-census-freshness, 71-tsir-determinism, 72, 73 → exit 0; source guards, the extra list of the wave, the digest of the corpus report, cli `scale-bound` and `pipeline` → exit 0; `typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0.
- Main moved (T-P6-270, `packages/translate/src/stmt.ts`), rebased onto a5e0580ac, tree 69c5c3b857f7632329138f2b81929c1da923bac4: static steps, generators, guards, digest, the two cli files and 41 test files of statements, lists and functions (500 passed) run again → pass. Not run again: the two whole suites.
- Regenerated artifacts: unchanged.
- Flakes: none.
- hub packages/front/src/lower/expr.ts: clean (against T-P6-218 and T-P6-301; `fixtures/README.md`, append-only, conflicts with T-P6-218).
- baseline-only: not measured (no full check, §9.2). full-check: deferred to the sentinel.
