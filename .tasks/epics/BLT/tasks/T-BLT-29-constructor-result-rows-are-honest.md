---
id: T-BLT-29
title: "Make the constructor rows' `result` honest: a constructor that can return an existing reference (`Object`, `Proxy`, a typed-array or `DataView` view of a buffer, a `RegExp` of a `RegExp`) is no longer `fresh`, and a catalogue invariant keeps it so"
phase: BLT
lane: front
status: review
owner: impl-T-BLT-29
claimed_at: 2026-10-08T08:52Z
size: S
priority: normal
depends_on: [T-BLT-14]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.32]
fulfils: []
relates: [T-BLT-05, T-BLT-08, T-BLT-11, T-BLT-24]
---

# T-BLT-29 — Make the constructor rows' `result` honest

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-BLT-11 reviewer report (merged on `main` @ e60d93c4; handoff in `.tasks/epics/BLT/tasks/T-BLT-11-constructor-throw-and-freshness-widening.md`, the two "Open" / "Noted for T-BLT-05/T-BLT-08" lines; `[claude-gapfiller]`). **Checked first (PROTOCOL §6.5):** T-BLT-05 and T-BLT-08 (the two tasks the reviewer named) are `done` and did not change the rule; no open task (T-BLT-12 .. T-BLT-26, T-P3-10) edits the constructor-result derivation of `packages/tsir/src/builtins/catalogue.ts` or asserts a constructor row's `result`. **V8 order:** `depends_on: [T-BLT-14]` (the one open task that shares a file with this one, `packages/tsir/src/builtins/catalogue.ts`: it adds the `at` row, a different region of the file; `check-plan` reports the pair as an unordered overlap without the edge). No other open task touches `catalogue.ts` or `packages/tsir/test/builtins-catalogue.test.ts`. T-BLT-EXIT depends on this task. The same reviewer report's other gaps went to the existing task T-P3-10 (the `pkg:` throws branch of `externalMayThrow`, the spec 007 section 13 rewrite and the throwing-function-value note), not here.

## Goal
No constructor row of the built-in catalogue claims `result: fresh` when the constructor's runtime behaviour can return, or alias, an object that already existed, and a catalogue test fails the day one does.

## Why
`catalogue.ts`'s fact derivation (`factsFor`, the `result` binding, comment "Every constructor allocates the object it returns (`new Map()`, `new Set(xs)`)") gives every row with `placement === "constructor"` the relation `{ k: "fresh" }`. That is true for `Map`, `Set`, `WeakMap`, `WeakSet`, `Date`, `Array`, `Error` and the like. It is false for at least:
- **`x:es/Object#constructor`** (ECMA-262 §20.1.1.1): `new Object(o)` and `Object(o)` return `o` itself when `o` is an object. The relation is `operand arg0` (or opaque), not `fresh`.
- **`x:es/Proxy#constructor`** (§28.2.1): a Proxy wraps its target; a write through the proxy is a write of the target. Not fresh (opaque is the honest relation: an alias of arg0 with a trap that can run user code).
- Suspects the implementer must audit, not assume: the typed-array constructors on a buffer (`new Uint8Array(buffer)` is a view that shares the buffer's storage, §23.2.5.1), `DataView(buffer)` (§25.3.2.1), and `RegExp(re)` called without `new` (§22.2.4.1 returns `re` itself when `re.constructor === RegExp`); `Function`, `Promise` and the wrapper constructors (`Number`, `String`, `Boolean`) allocate, but their call form without `new` returns a primitive, for which `fresh` is harmless (no identity): state the judgement per owner in the test.

Both named rows are **unreachable today** (`new Object(...)` is TSL-E205, `new Proxy(...)` is TSL-E310 upstream, probes pObj and pProxy of the T-BLT-11 review), so nothing is wrong in a verdict now. The rows are wrong before any such constructor gets a form (T-BLT-08 gave `Map` and `Set` theirs; T-BLT-24 and T-BLT-25 extend the constructor forms), and `fresh` is the relation that lets the ownership passes treat the result as a unique temporary: an unreachable lie in a table that is the single source of ownership facts (D-03) is a future silent unsoundness, and the T-BLT-11 handoff says so ("fix the rows before giving them a form").

## Findings addressed
- C03.32 (the constructor rows `x:es/Object#constructor` and `x:es/Proxy#constructor` say `result: fresh` though the runtime returns or wraps an existing reference; no test says a constructor row may only be `fresh` when it allocates): closed in full.

## Decision
No new decision; D-03 "Consequences" (every ownership fact is one catalogue row) stands. Choices this filing makes so the implementer does not re-litigate them:
1. **The rule moves from "every constructor is fresh" to a closed table.** `factsFor` keeps `fresh` as the default of a constructor row, and a small exported-for-test table (a `ReadonlyMap<owner, ResultRelation>`, next to `FRESH_RESULTS`) lists the owners whose constructor result is NOT fresh, each with the relation and a one-line spec citation. `Object` is `operand arg0`; `Proxy` is `opaque`; typed arrays, `DataView` and `RegExp` are decided by the audit (a view of arg0 is `opaque`, since `view` is restricted to a receiver operand; say why in the table).
2. **Conservative direction only.** Changing a row from `fresh` to a weaker relation can only make the ownership passes refuse more, never accept more. The implementer re-runs the corpus and the goldens: since the rows are unreachable, no golden, census or digest may change. If one does, a constructor is reachable that the reports said was not: stop and report it in the handoff, do not edit the golden.
3. **The invariant is a hand-written table, not a derived one.** The test lists every constructor row of the catalogue (every `owner#constructor` the catalogue holds) against an explicit judgement (`allocates` / `may return or alias arg0`) with the ECMA-262 clause; a constructor row absent from the table fails the test, so a new constructor cannot be added without a decision (the same fail-closed shape as `builtins-lib.test.ts`'s classification).

## Read first
- `packages/tsir/src/builtins/catalogue.ts`: `factsFor` (the `result` binding and its comment), `FRESH_RESULTS`, `REFUSED_REALM_ROWS` (the realm-refused `Proxy#constructor`), `ResultRelation`.
- `packages/tsir/src/builtins/es/object.ts:41`, `es/misc.ts:23`, `es/typed-arrays.ts:38,53,59,61`, `es/date-regexp.ts:23,27`: the constructor rows and their `spec` strings.
- `packages/tsir/test/builtins-catalogue.test.ts` (how rows are asserted today, e.g. the "Map/Set constructors" test) and `packages/front/test/builtins-lib.test.ts` (the classification test that lists `Proxy#constructor`).
- The T-BLT-11 handoff (reviewer entry, the soundness argument and the `Object` / `Proxy` note).

## Deliverables
- `packages/tsir/src/builtins/catalogue.ts`: the non-fresh constructor table (Decision 1) and `factsFor` reading it; the stale comment reworded.
- `packages/tsir/test/builtins-catalogue.test.ts`, with these NAMED tests:
  - `constructor rows: only an allocating constructor is fresh`: the table of Decision 3; asserts `builtinRow(ref("x:es/Object#constructor")).facts.result` is not `fresh` (and equals the table's relation), the same for `Proxy`, and for every other constructor row of the catalogue its judged relation; fails for a constructor row missing from the table (plant a synthetic row in a scratch catalogue if the API allows, otherwise assert the table's key set equals the catalogue's constructor owners).
  - `constructor rows: Map, Set, WeakMap, WeakSet, Date, Array and Error stay fresh`: a regression guard so the fix does not demote an allocating constructor (the ownership of `new Map()` / `new Set(xs)` is the T-BLT-11 verdict).
- Mutation report in the handoff: at least 6 fresh mutations of the final state of `catalogue.ts` (restore the unconditional `fresh`; drop `Object` from the table; drop `Proxy`; swap `operand arg0` for `fresh`; demote `Map` to opaque; empty the table), each KILLED by a named test or justified as equivalent.

## Interface
```ts
// packages/tsir/src/builtins/catalogue.ts
// A constructor row's `facts.result` is `{ k: "fresh" }` unless its owner is in the table of constructors that can return
// or alias an existing reference; additions only to the exports (a table export for the test is allowed).
```

## Instructions
1. Write the two named tests first; confirm the first is red on `main` for the right reason (`Object#constructor` and `Proxy#constructor` read `fresh`).
2. Audit every constructor row of `es/*.ts` against its ECMA-262 clause (Decision 1); fill the table; change `factsFor`.
3. Run `pnpm --filter @ts-lean/tsir test` (or `npx vitest run packages/tsir packages/front/test/builtins-lib.test.ts packages/front/test/ownership-params.test.ts`) and the front golden tests: nothing else may change (Decision 2).
4. Mutation-test the final state as listed.

## Tests replaced (deleted / moved)
- **New:** the two named tests above.
- **Kept unchanged:** every existing test of `builtins-catalogue.test.ts`, `builtins-lib.test.ts`, `ownership-params.test.ts` (the `Map` / `Set` constructor freshness tests of T-BLT-11 are the regression guard).
- **Deleted:** none.

## Acceptance criteria
- [x] `npx vitest run packages/tsir/test/builtins-catalogue.test.ts` exit 0, the two named tests among them.
- [x] `x:es/Object#constructor` and `x:es/Proxy#constructor` are not `result: fresh` (cite the test output).
- [x] No golden, digest or census file changes (`git diff --stat` over `fixtures/`, `packages/*/test/golden/`, `.reports/` is empty).
- [x] Mutation of the final state: at least 6 probes, every survivor justified as equivalent.
- [x] `node scripts/check-plan.mjs` exit 0.
- [x] `pnpm check` exits 0 (the diff touches `packages/tsir`).

## Pitfalls
- `fresh` for a constructor that returns a primitive when called without `new` (`Number(x)`, `String(x)`, `Boolean(x)`, `Date()`) is harmless; do not weaken those rows, say in the table that the judgement is about identity.
- `Proxy#constructor` is also in `REFUSED_REALM_ROWS` (`realm: "refused"`): the realm pass refuses it before ownership reads the result. Keep both; the result relation is for the day the realm refusal is lifted.
- A weaker relation can turn a currently accepted corpus function into a refusal only if a constructor of that owner is reachable; the front refuses them all today (TSL-E205 / TSL-E310), so a changed golden means a reachability the reports got wrong.

## Out of scope
- Giving `Object`, `Proxy` or a typed array a constructor form (T-BLT-24 / T-BLT-25 own the forms), or lifting the TSL-E205 / TSL-E310 refusals.
- The `pkg:` throws branch of `externalMayThrow`, the spec 007 section 13 rewrite and the throwing-function-value note: T-P3-10 (amended at the same filing).
- Any change to the `Map` / `Set` constructor forms or their throw rule (T-BLT-11, done).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T11:25Z · impl-T-BLT-29 · in-progress → review
- Did: `packages/tsir/src/builtins/catalogue.ts`: new exported closed table `NON_FRESH_CONSTRUCTOR_RESULTS` (`ReadonlyMap<owner, ResultRelation>`, one spec citation per owner), read by `factsFor` (`NON_FRESH_CONSTRUCTOR_RESULTS.get(owner) ?? fresh`); stale comment reworded. Table: `Object`, `RegExp`, `Proxy`, `DataView` and the 12 typed arrays (`Int8Array` .. `BigUint64Array`) are `opaque`; every other constructor row (Array, Map, Set, WeakMap, WeakSet, String, Number, Boolean, Function, ArrayBuffer, SharedArrayBuffer, Date, FinalizationRegistry) stays `fresh`, and an unseeded constructor (e.g. `Error`) keeps the derived `fresh`. `packages/tsir/test/builtins-catalogue.test.ts`: the two named tests plus a hand-written `CONSTRUCTOR_JUDGEMENTS` table (every constructor row judged `allocates` / `may return or alias an existing reference`, with the ECMA-262 clause; its key set must equal the catalogue's constructor owners, so a new constructor fails until decided). `packages/front/test/receiver-mutation.test.ts`: see deviation 2.
- Audit result per suspect: `Object(o)` returns `o` (§20.1.1.1); `Proxy` wraps its target (§28.2.1.1); `new Uint8Array(buffer)` and `DataView(buffer)` share the buffer's storage (§23.2.5.1.3, §25.3.2.1; the array / typed-array / length overloads copy, but one row serves every overload); `RegExp(re)` without `new` returns `re` (§22.2.4.1); `Function`, `ArrayBuffer`, `SharedArrayBuffer`, `FinalizationRegistry` allocate; `Number`/`String`/`Boolean`/`Date` return a primitive in the call form (no identity), `fresh` kept and said so in the test.
- Acceptance:
  - red first: the first named test failed on the pre-change `catalogue.ts` with `Object: expected { k: 'fresh' } to not deeply equal { k: 'fresh' }`
  - `npx vitest run packages/tsir/test/builtins-catalogue.test.ts` -> exit 0 (18 passed, both named tests among them; the table assertions give `Object#constructor` and `Proxy#constructor` = `{ k: "opaque" }`, `Proxy` still `realm: "refused"`)
  - `npx vitest run packages/tsir packages/front/test/builtins-lib.test.ts packages/front/test/ownership-params.test.ts` -> exit 0 (23 files, 2543 passed)
  - `git diff --stat main...HEAD -- fixtures packages/*/test/golden .reports` -> empty; no golden, digest or census file changed
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (trackers stale on the branch by design); `node scripts/check-builtin-ids.mjs` exit 0
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,loop-examples,lean-grids,lean-tokens}.mjs --check` -> exit 0 each (48 goldens, 129 corpus files byte-identical)
  - spec checks: not run, no file under `spec/` changed; no CCR needed (`ccr: null`)
  - `pnpm check` on the final tree (commit 355ca274, tree aac3ddb5a17d8794a22e4d4c4062b341a10dcd42; later commits add only this task file) -> exit 0, `ratchet: 8889 tests, 0 unexpected failure(s), 3 known failure(s) still failing`, exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential). Load 7.75 at start, 10.82 at end; no timeout in the run. The FIRST full run (before deviation 2) exited 1 with exactly one unexpected failure, `receiver-mutation.test.ts` "accepts each mutating member on an opaque constructor ... of every catalogue owner", which is the lie this task removes; it was fixed and the full check re-run once (two full runs in total, not one).
- Tree: aac3ddb5a17d8794a22e4d4c4062b341a10dcd42 (code commit 355ca274); base commit 29d1d081 (main).
- Baseline-only: no (exit 0, 3 known failures).
- Probes (mutations of the final `catalogue.ts`, vitest on builtins-catalogue + builtins-lib + receiver-mutation tests; all KILLED): M1 restore the unconditional `fresh`; M2 drop `Object`; M3 drop `Proxy`; M4 `Proxy` -> `fresh`; M5 demote `Map` to opaque; M6 empty the table; M8 drop `DataView`; M9 drop `RegExp`; M10 demote `Date` to opaque; M11 drop `Uint8Array` from the typed-array list; M12 `Object` -> `value`. Killers: `constructor rows: only an allocating constructor is fresh` (all), `refuses each mutating member on a constructor that can return or alias an existing reference` (M1-M4, M6, M8, M9, M11), `constructor rows: Map, Set, ... stay fresh` (M5, M10), and the existing receiver-mutation controls for M5. Test-side mutations: deleting the `Function` judgement (key set no longer equals the catalogue's constructor owners) and flipping `Date` to "aliases" are both KILLED by the first named test. Survivors: none. (A mutation dropping all typed arrays at once was not run as one probe; M11 drops one and is killed by the same key-set/relation assertions.)
- Regenerated artifacts: unchanged (every `gen-*.mjs --check` exit 0; digest and census not touched).
- Flakes: none.
- Evidence: commits 0d9e1f58, 355ca274 on `tsl/T-BLT-29-constructor-result-rows`.
- Deviations: (1) `Object` and `RegExp` are `opaque`, not `operand arg0` (Decision 1 allows "(or opaque)"): two existing invariants that the task keeps unchanged forbid `result: operand` on a row with `writes: null` except `valueOf` (`builtins-catalogue.test.ts` "no row has both writes: null and result.k === operand" and `builtins-lib.test.ts` "a writer that returns its operand ..."); `builtins-lib.test.ts` is outside `touches`, and every consumer (`value-sources.ts#resultRelation`) reads `opaque` as "may be, or be part of, any operand", the same refusal. Accepted by this entry; a future task may widen those two invariants and tighten `Object`/`RegExp` to `operand arg0`. (2) `packages/front/test/receiver-mutation.test.ts` was changed and added to `touches` (PROTOCOL 6.3): its test "accepts each mutating member on an opaque constructor (an extCall) of every catalogue owner" asserted that EVERY constructor is a fresh temporary, the premise this task corrects. It now accepts only the constructors the catalogue says are fresh (plus an unlisted owner) and a new test "refuses each mutating member on a constructor that can return or alias an existing reference" requires the refusal for the rest. The path overlapped the open task T-OUT-09 (V8), so a plan commit on main (29d1d081, under the lock, both trackers regenerated, `--check-trackers` exit 0) added T-BLT-29 to T-OUT-09's `depends_on`. (3) `.lake/build` was warmed with `cp -Rc ../effect-lean/.lake/build .lake/build` (a tracked `.lake/config` already existed in the worktree, so the whole-directory copy would have nested); not committed.
- Open: none for this task. Nothing needs filing. Note for T-BLT-24 / T-BLT-25 (constructor forms of `Object`, `Proxy`, typed arrays): the row is `opaque` until the form states which overload it models; a form that models only the allocating overload (`new Uint8Array(length)`) may refine it, with the judgement table updated in the same change.
- Next: the reviewer should rebase onto main, regenerate nothing (no artifact moves), and run the full gate once; `git diff --name-only main...HEAD` must show no tracker.

### 2026-10-08T11:50Z · reviewer-T-BLT-29 · review → done
- Did: independent review of 355ca274 (code) / 89652acb (HEAD); approved. Branch was already on `main` (29d1d081 is the merge base), so no rebase and no regeneration were needed. No tracker file on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty).
- Deviation 1 (`opaque`, not `operand arg0`): ACCEPTED. Two invariant tests forbid `operand` on a row with `writes: null` (`builtins-catalogue.test.ts` "no row has both writes: null and result.k === operand, except valueOf", and `builtins-lib.test.ts` "a writer that returns its operand has result operand ... and only such a writer or valueOf does"); mutation M8 (Object -> operand arg0) is KILLED by exactly those. The only consumer of a built-in `result` kind in `packages/front/src` (rg over `facts.result` / `result.k`) is `resultRelation` in `value-sources.ts`: `fresh` -> fresh container holding its operands; `operand` -> `is` arg0 plus `part` of the other operands; everything else (incl. `opaque`) -> `other` = `part` of ALL operands plus the `opaque` source (`valueRoots.opaque`, read by `ownership/local.ts` `unknown`). `other` is a superset of `operand`, and in `effects.ts` `part` resolves through `reachParams` (is U holds) which contains `isParams`; so `opaque` is at least as refusing as `operand arg0`. The other users of `result.k === "fresh"` (module-init FRESH_NAMES) exclude constructors.
- Deviation 2 (receiver-mutation.test.ts added to touches and edited): ACCEPTED, nothing weakened. The old "accepts each mutating member on an opaque constructor of every catalogue owner" now ranges over the owners whose row is `fresh` (asserts > 10 of them) plus an unlisted owner; the owners that left that set are exactly the aliasing ones, and a NEW test requires exactly 1 refusal for every writer on every non-fresh constructor owner (asserts Object, Proxy, DataView, RegExp, Uint8Array present). Mutation M1/M2/M7 are killed by it; inverting its filter (T6) is killed. The T-BLT-11 `CONSTRUCTOR_FORMS` (Map/Set libCall) test and the controls are untouched.
- Deviation 3 (plan commit 29d1d081, T-OUT-09 depends_on += T-BLT-29): ACCEPTED, minimal (one frontmatter line + regenerated .tasks/TRACKER.md); `check-plan` reports 474 tasks valid.
- Soundness audit against real Node 22.22.0 (script: scratchpad `ctor-probe.mjs`, 70 probes): `new Object(o)===o`, `Object(o)===o` (also for fn, arrays, `Reflect.construct(Object,[o])`) true; `RegExp(re)===re` true, `new RegExp(re)===re` false; proxy writes reach the target; `new Uint8Array(buf)`/`(sab)`, `Float64Array(buf)`, `BigInt64Array(buf)` and `DataView(buf)` share storage (`DataView(buf).buffer===buf`); `new Uint8Array(typedArray|array)` copies; `new Array(arr)`/`Array(arr)` build a new array (hold arr, not alias); `new Map(map)`/`new Set(set)`/`new Date(d)` copy; `Date(d)`/`String(o)`/`Number(o)`/`Boolean(o)` return primitives; `String(wrapper)`/`Number(wrapper)` return a primitive; `new Boolean/Number/String(wrapper)` allocate; `Function(...)`, `new ArrayBuffer(n|buf)`, `new SharedArrayBuffer(n|sab)`, `new FinalizationRegistry`, `new Promise(r=>r(p))`, `new Error(e)`, `Error(e)`, `new AggregateError(errs)` (`.errors!==errs`, elements shared) are fresh objects. `new Error(m,{cause}).cause===cause` and `new WeakRef(o).deref()===o` retain the argument inside a fresh object: that is a CONTAINMENT, which `fresh` already models (`valueShape` of a fresh call is `shape(true, held(operands))`), not an alias of the result. Result: no catalogue owner that stays `fresh` can return an existing reference or share storage with an argument; the 17 table owners are exactly the aliasing ones. Observations, no action: (a) `Error`, `AggregateError`, `Promise`, `WeakRef`, `Intl.*` have NO catalogue constructor row, so `builtinRow` derives `fresh` (fail-open for an unlisted constructor, by T-BLT-11 design: `Unlisted#constructor` is tested as accepted); every such ES constructor allocates in Node 22, but `Intl.NumberFormat.call(legacyObj)`/`Intl.DateTimeFormat.call(legacyObj)` return the existing object (ECMA-402 legacy constructor behaviour), which is a `.call` of a function value (an `indirect` call), not a constructor row; T-BLT-24/T-BLT-25 should re-audit if they give `Intl`/`Promise`/`WeakRef`/`Error` a constructor row. (b) `ArrayBuffer`'s `slice` is a member (not in scope) and `buf.slice(0)` does not alias in Node; `u8.subarray` does alias but is a member.
- Acceptance (reviewer, worktree ../tsl-T-BLT-29): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (stale tracker warning expected on a branch); `node scripts/check-builtin-ids.mjs` exit 0; five `scripts/gen-*.mjs --check` exit 0 (48 goldens / 129 corpus files byte-identical, grids and tokens current, gen-loop-examples clean); `npx vitest run packages/tsir packages/front` exit 0 (91 files, 6334 tests); `git diff --stat main...HEAD -- fixtures packages/*/test/golden .reports` empty; `pnpm check` on this tree (code tree unchanged by this entry) exit 0, 3 KNOWN-FAILURE lines (the evaluate-decision differential), `ratchet: 8889 tests, 0 unexpected failure(s), 3 known failure(s) still failing`; load 7-18; no timeout.
- Probes (21 own mutations, `.tmp/mut.mjs`, run against builtins-catalogue + receiver-mutation + builtins-lib tests): KILLED M1 unconditional fresh, M2 drop Object, M3 drop Proxy, M4 drop RegExp, M5 drop DataView, M6 drop Float32Array from the table, M7 Object -> fresh, M8 Object -> operand arg0 (killed by both invariant tests), M9 lookup by member (empty table), M10 demote Map to opaque, M11 add Error (no row) to the table, M12 Proxy key typo, M13 placement check constructor -> static, M14 fake constructor owner "FakeCtor" added to the catalogue (killed by the named test AND the lib universe tests), M15 factsFor diverges from the table (`value`), T1 judgement table renames Object, T2 Map judged aliasing, T3 Proxy judged allocating, T6 receiver-mutation refusal filter inverted. SURVIVED, justified: T4 (delete `expect(row.facts.result).toEqual(OPAQUE)` in the test) is equivalent while the other assertions hold, and M15 shows the line is the one that kills a facts/table divergence only when the table-side assertion is also removed; T5 (drop Array from the fresh-pin test) is equivalent: the first named test already asserts Array `allocates`/fresh.
- Merged: ff-only from the primary checkout under `.git/tsl-main.lock`; both trackers regenerated and committed by path; `--check-trackers` exit 0 (SHAs in the reviewer report).
- Open: none filed. Risk for T-BLT-24/T-BLT-25: new constructor rows (Intl, Promise, WeakRef, Error) default to `fresh` unless the judgement table here is extended; the new-owner test only covers owners that already have a catalogue row.
