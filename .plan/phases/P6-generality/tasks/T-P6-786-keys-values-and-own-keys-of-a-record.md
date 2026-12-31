---
id: T-P6-786
title: "`Object.keys`, `Object.values` and `Object.hasOwn` of a `Record` are refused"
phase: P6
lane: front
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T17:14Z
size: M
priority: normal
depends_on: [T-P6-328]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run/library/table.ts"
  - "packages/smt/src/encode.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/test/keys-of-a-record.test.ts"
  - "packages/front/test/fixtures/keys-of-a-record/**"
  - "packages/translate/test/keys-of-a-record.test.ts"
  - "packages/translate/test/fixtures/keys-of-a-record/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "spec/components/015-jscollections-semantics.md"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/tsir/test/forms-site-facts.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/support/opaque-entry-rows.ts"
  - "packages/translate/test/support/hidden-arguments.ts"
  - "packages/translate/test/hidden-arguments-end-to-end.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/front/test/object-entries-records.test.ts"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/016-construct-coverage.md"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/fixtures/dictionary-prototype/input.ts"
  - "spec/changes/CCR-EL-791.md"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-791
---

# T-P6-786 — `Object.keys`, `Object.values` and `Object.hasOwn` of a `Record` are refused

> **Filed 2026-12-31 by obj-O7** on the coordinator's order: it was instruction 1 of T-P6-327, and its files are held by T-P6-328.

## Goal
The three calls over a string-keyed plain object extract as `Object.entries` of the same object does.

## Why
`Object.entries(r)` of a `Record<string, V>` is the call form `Object.entries:record`. `keys`, `values` and `hasOwn` of the same value are refused `TSL-E305`, though the model holds the same keys.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `OBJECT_ENTRIES_RECORD`, the form to follow
- `packages/translate/src/facade.ts`: `"Object.entries:record"`, and `TsLean.JsMap.ownEntries` in `lean/TsLean/Map.lean`
- `packages/front/src/ownership/exact.ts`: where `TSL-E305` leaves `entries` of such an object out
- [T-P6-327](T-P6-327-record-keys-and-index-signatures.md): the interface with an index signature, which is such an object too

## Instructions
1. `keys` and `values` come from the model that `entries` uses, in the same order of the keys.
2. `hasOwn(r, k)`, `k` a string, is accepted only where the model can know that `r` has no key that is not enumerable. Else it stays refused.
3. An object that can have more keys than its type stays refused where `entries` of it is.

## Measured with Node on 2026-12-31
- `keys`, `values` and `entries` give the same keys in the same order: `"0"` and `"4294967294"` first, ascending; `"4294967295"`, `"01"`, `"-1"`, `"1.5"` with the others, as they were made. An own `__proto__` (`JSON.parse`, a computed key, `Object.fromEntries`) is a key like any other; `r["__proto__"] = 5` makes none.
- **`hasOwn` differs for a key that is not enumerable:** after `Object.defineProperty(r, "hid", { value: 9, enumerable: false })`, `Object.hasOwn(r, "hid")` is `true` and `Object.keys(r)` leaves it out. The model holds the enumerable keys only, so it would answer `false`.
- `hasOwn(r, "toString")` is `false`.

## Amendment, 2026-12-31 (obj-O7-rev-421)
Ten paths are added to the touches, allowed by the coordinator:
- `model-run/library/keyed.ts`: the reference rows of the three forms, so that a module constant which one of them makes is checked. Shared with T-P6-328, on which this task stands.
- `forms-site-facts.test.ts`, `catalogue.golden.json` (shared with T-P6-328), `opaque-entries.test.ts`, `support/opaque-entry-rows.ts`, `mutation-model-run-library.test.ts`: they list the forms and their rows.
- `constant-kernel-budget.test.ts`: the depth that the new rows add in the kernel.
- `object-entries-records.test.ts`: its row says that `Object.keys` of a `Record` is refused.
- `vitest.config.ts`: one line of `SPAWNING_TESTS`, for the test that runs Lean.
- `spec/components/007-ownership-tier1.md`: only the sentences of section 6 on the keys and the values of a `Record`. T-P6-312 holds the file, and the handoff names the sentences.

Later the same day, allowed by the coordinator:
- `dictionary-prototype.test.ts` and its `input.ts`: a row says that a loop over `Object.keys(d)` is refused.
- section 10 of `spec/components/007-ownership-tier1.md` and `no-prototype.ts`: an element of `Object.keys(d)` is an own key of `d`, so a read by it asks nothing of the prototype. Rows show each case where that is not so, or is not followed.
- `spec/components/016-construct-coverage.md`: one cell, which lists the calls that have a form.

## Acceptance criteria
- [ ] `keys` and `values` equal Node, also with integer-like keys, `__proto__` and no key at all
- [ ] a row shows `hasOwn` refused where a key that is not enumerable can be there, and one shows it equal to Node where it is accepted
- [ ] `npx vitest run packages/front/test/keys-of-a-record.test.ts packages/translate/test/keys-of-a-record.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- `forms.ts` and `facade.ts` are shared hubs (PROTOCOL §8.1): local additions only, and the claim commit records the share.

## Out of scope
- A `Record` whose key is a union of literals: it is a record with fields.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:40Z · obj-O7-rev-421 · claimed → review
- **Look here first, it takes an assumption out of the report:** `no-prototype.ts`, `ownKeyReads`. A read `d[k]` asks nothing of the prototype of `d` where `k` is an element of `Object.keys(d)`, as it was for the key of an entry of `Object.entries(d)`. Followed only where the `for…of` or the callback stands directly on the call, and neither `d` nor `k` gets another value.
  - Rows in `dictionary-prototype.test.ts` where the assumption stays, 12 of them with a call for which Node breaks the claim: another dictionary, in a loop and in a callback; `d` or `k` with a new value; `k + "x"`, `k.trim()`; a deeper object; a value taken as a key; the key after the loop; keys mapped, concatenated or spread with another text. The assumption also stays, though it is not needed, for `k + ""`, another name of `k`, and keys kept in a variable, sorted, filtered or folded.
  - A key deleted in the loop is refused: directly and through another name (TSL-E214), in a function of the program (TSL-E217); rows in `keys-of-a-record.test.ts`.
  - **A deletion inside a function given from outside rests on another assumption: that nothing writes `d`.** It is in the report of such a program as `a:unwritten.deletedByGiven.1`; the row "a given function that deletes the key breaks another entry" asserts that id and shows that Node answers 5 where the model says 1.
- Did: three call forms, `Object.keys:record`, `Object.values:record`, `Object.hasOwn:record` (`forms.ts`, `es/object.ts`), with their emission (`facade.ts`), their reference rows (`model-run/library/keyed.ts`, `table.ts`) and one `null` line each in `smt/src/encode.ts`. The Lean library is unchanged: `keys` and `values` are the two parts of `JsMap.ownEntries`, `hasOwn` is `JsMap.has`.
- `hasOwn` sees a key that is not enumerable, which the model does not hold. It is accepted only for an object that the program made, by a literal or `Object.fromEntries`, and that is only read: the call itself, or a local or module constant that is used for nothing but a read by key and these four calls (`exact.ts`). An argument, an answer, another name, a part of another value, a constant that is another name: all refused, TSL-E305. A constant that code outside can reach has the entry `a:unwritten.<constant>.1` in the report already, and to define a key on it is to write it: spec 007 §6 names the entry, and rows assert it for the three ways to export one. The emitted Lean names the constant, so a claim about a reader lists the entry. Where the program itself could define the key, the constant is refused (TSL-E244), with a row.
- An object with more keys than its type, which becomes a `Record`: refused for all four calls, `keys`, `values` and `entries` by the translator (TSL-E512), `hasOwn` by the front end (TSL-E305). Rows in `packages/translate/test/keys-of-a-record.test.ts`, with Node's answer beside them.
- Five unsound programs changed their place of refusal, not their verdict: `h10a`, `h10a2`, `h10p`, `h10pD`, `h10m` are extracted now and refused by the translator (TSL-E512, TSL-E507), as `Object.entries` of the same object was before. Their recording is made again.
- Compared with Node, before the rebase and with the same emission: 14 functions and constants equal, 0 differing, 2 outside the model. The two are `isKey` and `keysOf`: they call `includes` and `join` on the list of texts, which are externals without a model; the three forms are not the reason.
- Sentences changed in `spec/components/007-ownership-tier1.md`, which T-P6-312 holds: §6, the end of "A string-keyed plain object (T-P6-46)" (`Object.keys` and `Object.values` … keep the rule) and one new paragraph after it on `hasOwn`; §10, the item "the key is an own key of the same dictionary". Also 015 §5, one cell of 016, CCR-EL-791.
- Acceptance, on 3e3e62795 over b87e53c69:
  - `packages/front/test/keys-of-a-record.test.ts` 38, `packages/translate/test/keys-of-a-record.test.ts` 7 (real Lean), `dictionary-prototype` 88, `unsound-programs` 26, `false-theorems` 11, `lower-panic-fixtures` 272, `nonnull-type-parameter` 2, `vitest-projects` 13, `spec-changes` 60: all exit 0
  - `node scripts/record-tsir.mjs --check` → exit 0, 596 recordings; `node scripts/lean-scenarios.mjs --check` → exit 0, 12 scenarios
  - `typecheck:packages`, `check-test-types`, `check-builtin-ids`, `--touches-diff` → exit 0
- Acceptance, on 4c798142a, before the rebase over T-P6-265: 59 test paths, one at a time, all exit 0, among them `construct-coverage` 9, `lower-panic-fixtures` 274, `lean-scenarios` 31, `unsound-programs` 26, `false-theorems` 11, all of `packages/tsir/test`; `typecheck:packages`, `check-test-types`, `check-builtin-ids`, `check-gate-readers --any` exit 0.
- Red before the change: 27 of the first 29 rows of `packages/front/test/keys-of-a-record.test.ts`.
- Probes: 22 hand mutants of the changed rules. 20 were killed at once; "any constant is kept" and "one walk of the pairs" survived, got a row each, and are killed now.
- The reference rows bound what Lean's kernel takes: the largest module constants that they accept (136 calls of `keys` or `values` in a row, 241 of `hasOwn`, objects of 298 keys) all build in Lean and equal Node.
- Searched for the three names as an example of something refused: two rows held it, `object-entries-records.test.ts` and `dictionary-prototype.test.ts`; both changed.
- Deviations: none. The full `pnpm check` is left to the sentinel (PROTOCOL §9.2).
- Open: an old fault found beside it, a `Record` of only nils that Lean rejects, is T-P6-788.

### 2026-12-31T19:53Z · obj-O7 · review → done (head 95adbb26c)
- **Verdict:** approved. I read the source, the rows and the text of spec 007.
- **`ownKeyReads`:** 10 programs of mine: a closure that runs later, a given function between the list and the read, an `await`, a generator, a member called as a method, another dictionary under the same name, a key of the same name in an inner loop, a sort, a `reduce`, a parameter that hides the dictionary. Each is refused, keeps its entry on the prototype, or has `a:unwritten`. A getter that deletes another key is outside the profile (007: no accessors).
- **`Object.hasOwn`:** 13 programs in functions and 9 with constants: `this` of a member that is called, `__proto__` in four ways, an object given away by refused code, by a class, by a `throw`, by a spread, and a key defined at module level. Each unsafe one is refused.
- **An exported constant:** the entry `a:unwritten.<constant>.1` covers it, as defining a key is a write. Spec and rows say so since 95adbb26c.
- **Run by me, exit 0:** `packages/front/test/keys-of-a-record.test.ts` 42 on 95adbb26c; `dictionary-prototype` 88 and `packages/translate/test/keys-of-a-record.test.ts` 7 (real Lean) on 93f974083, while the author's last edits, which touch neither, came into the worktree.
- **From the author, not run by me:** the 596 recordings, the Lean scenarios, `construct-coverage`, the panic sweep, the 59 test paths and the 22 mutants. I made no mutants. **Run by nobody yet:** the gate (the landing) and `pnpm check` (the sentinel).

### 2026-12-31T20:16Z · landing-2 · touches
- `.reports/tsl/census/qadi.json` and `qadi-e2e.json` (allowed by the coordinator): three functions of qadi stay refused with another first code, found by the gate.

### 2026-12-31T20:16Z · landing-2 · the two qadi censuses, found red by the gate
- `.reports/tsl/census/qadi.json` and `qadi-e2e.json` are those that `71-census-freshness` and `88-qadi-e2e-fresh` made in the gate of the round. Three declarations keep a refusal with another first code: `makeFrame` TSL-E305 → TSL-E102, `projectAt` → TSL-E103, `readAttribute` → TSL-E230. Extracted and refused are as before: 112 and 503 of 986, and 115 and 509 of 995 with the core as one project.
- Read by the author (obj-O7-rev-421): each new code is the next refusal of the function. The `hasOwn` of `projectAt` and `readAttribute` is not accepted: `exact.ts` judges only what lowering kept, and TSL-E305 comes back when the other reason is gone.
- Checked by landing-2 on 5da9b7504 with a program of its own: `Object.hasOwn` of a field of an argument (alone, in a condition, with an early return, through a local) and of an element of a list are all TSL-E305.

### 2026-12-31T20:40Z · obj-O7 · done confirmed (head 151fbdb4a)
- **Question of the gate:** `Object.keys(Object.groupBy(xs, f))` is accepted since this task. That is right. `Object.entries` of it was accepted before, and no accepted form depends on the prototype that the result does not have.
- **Run by me on 59dc434bd,** real Lean against Node, with a definition of `groupBy` of mine, on three lists, one of them empty: `keys`, `values`, `entries`, a callback that reads the index, one with a default second parameter. All equal Node. `g["toString"]` where there is no such group is a model fault, as before this task. `Object.hasOwn` of the result and number keys are refused, TSL-E305.
- **The order of the keys is that of the assumed function:** the model does not sort its result. A definition that keeps the order of insertion gives `["b", "10", …]`, which is not Node's. No text of the report says so; that is T-P6-793, and no condition for this task.
- **151fbdb4a read and run by me:** `packages/translate/test/hidden-arguments-end-to-end.test.ts` 5 of 5. The definition ends in `JsMap.fromEntries`, which orders the keys, and the new row would fail without it: `default` and `optional` use "10" before "9".
- **Not run by me:** the censuses of 59dc434bd, the type checks, and `verify` on such a program.
