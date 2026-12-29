---
id: T-P6-498
title: "A read under a key nobody knows is accepted where the run shows that it is no Function: `Object.hasOwn(o, k)`, and a table that the source writes"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-28T13:18Z
size: M
priority: critical-path
depends_on: [T-P6-461, T-P6-497]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/keyed-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/test/recorded/**"
  - "scripts/tsl-census-generality.mjs"
  - "spec/components/013-tsl-report.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/**"
  - "packages/front/src/lower/project-code.ts"
  - "packages/front/test/keyed-reads-of-the-project.test.ts"
  - "packages/front/test/values-of-a-package.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/lower/package-types.ts"
  - "tests/mutation-scope.test.ts"
  - "packages/front/test/fixtures/panic-visible-calls/**"
  - "packages/front/test/fixtures/unchecked-index-names/**"
  - "packages/front/test/fixtures/unchecked-index-names-any-code/**"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/unchecked-index-names.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/**"
  - "packages/translate/test/fixtures/element-of-narrowed-unknown/**"
  - "packages/translate/test/fixtures/function-value-in-place/**"
  - "packages/translate/test/fixtures/literal-at-a-record/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/fixtures/unsound-programs-any-code/**"
  - ".reports/tsl/census/generality/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S1]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-508
---

# T-P6-498 — Reads under a key that can not give Function

> **Filed 2026-12-28T11:20Z under PROTOCOL §16** by obj-O6, on the coordinator's order: the price of T-P6-461 in qadi.

## Goal
Fewer real programs lose their module state to T-P6-461, and no false result comes in. A type is no reason: `op as Op` says anything.

## Why
T-P6-461 refuses the whole module state of a program for one read whose value goes on. In qadi (core, one program, 117 extracted) that takes 14, and **31 reads** cause it, on 29 lines of 19 files. All must go before one of the 14 comes back:

| what is read | reads |
| --- | --- |
| a table that a `const` of the module writes as a literal (`VERDICT_OF[op]`, `FLIP[p]`, `NONE[d.port]`) | 10 |
| a list, by an index (`children[i]`) | 5 |
| an object tested just before by `Object.hasOwn(value, self.field)` | 1 |
| another object or dictionary, under a name | 15 |

With the ways out of today (`.at(i)`, a `Map`) 29 changed lines bring the 14 back. The copy type-checks, but four places need `any`, and two that are extracted today are lost, for they read a `Map` now (`exceedsJsonDepth`, `DECISIVE_EFFECT_BY_COMBINING`).

## What looks sound
1. **`Object.hasOwn(o, k) ? o[k] : …`.** Function comes out of a key by inheritance: `constructor` of a function is found on `Function.prototype`. No other object owns it. Counted in Node: from what syntax makes and from 133 global names (without `Function`, the global object and `process`) 1,445 objects are reached by own data members alone, and none of them owns one of the four function constructors. `Function.prototype` itself does, so whoever can hold it (`Object.getPrototypeOf(f)`, `__proto__`) and the global object stay a matter of the names that are judged already. To decide: `o` and `k` must be the same values in the test and in the read (two `const`, nothing between them), an accessor and a `Proxy` count as they do for `o.name`.
2. **A table that the source writes.** `const T = { … }` of the module gives, under any key, what it holds or a member of `Object.prototype`; `constructor` is `Object` there, not Function. That needs: nobody gives `T` another prototype (`Object.setPrototypeOf`, `__proto__`), and what the table holds is judged where it is written.
3. **An index that was tested**, `typeof i === "number"`: a number names no such member. (A number that the program computes is accepted already.)

None of them alone brings back qadi's 14: together they cover 16 of the 31 reads. The other 15 a user has to write anew, and the first form is a better way out for them than a `Map`.

## Also
The refusal names the first read only. Whoever has 31 finds them one by one: say how many there are, and name the next ones.

## Decided 2026-12-28 by the coordinator: a stated condition for the first slice
The first slice lands together with T-P6-461 and T-P6-497, with step 89 green for all its libraries. A program with such reads is accepted under an entry, and no proof is claimed:

> None of the keyed reads listed here gives the built-in Function, or no code calls it with a text.

- Every place is listed, file and line. Only the claims that need the entry get it, and the report, the census and TSL-C3 count them apart: "proven", and "proven under this condition".
- A filter refuses a program that visibly calls a value out of data. It is a refusal and never a reason for a claim. A program that passes it and is false in Node is a fixture: accepted, with the entry, which names the place that makes it false.
- EL-COMP-007 §9 also says that a package function does not call a value handed to it with a text, in a spec change of its own.
- Boundary: a changed built-in prototype is refused by T-P6-490's rule. The class of T-P6-461 is not closed before T-P6-490 is on main.

What stays for later: shorten the list of places, and win qadi's 14 back.

## Measured, so that nobody has to measure it again
Why "no place can call a value out of data" is no proof: `o.m(…)` with a written `m` is safe only if nothing was stored under that name, and one `o[k] = v` with an unknown `k` makes every name doubtful. Sites of the project config, counted by a throwaway script over the syntax and not checked one by one:

| sites | tempo | qadi |
| --- | --- | --- |
| a method of a value that the source does not show, with free arguments | 43 | 279 |
| the callee is a value out of data | 3 | 195 |
| a parameter is called | 7 | 37 |
| a value that is not shown is stored under an unknown key | 9 | 8 |

The attack of a868d9042a7000864 broke the forms of "What looks sound" as they were drafted:
- **`Object.hasOwn(o, k)`**: `Object.getPrototypeOf(async () => {})` is an object that owns `constructor`; `k` can be an object whose `toString` answers twice; `Object.hasOwn` can be replaced; `delete o[k]` can come between. `Object.keys(o)` and `propertyIsEnumerable` held.
- **A table of the source**: `T[k]` can give `__defineGetter__`, and an accessor on `Object.prototype` then gets `T` as its `this`.
- **A parameter that every call gives a known name**: it is also written by `({ k } = …)`, and its function is imported by `import { "f" as g }`.

## Acceptance criteria
- [x] Each form that is accepted has its attacks as rows and a sweep against Node, with no false result; a form that does not hold is not accepted, and the reason stands here
- MET IN PART, the rest moved to T-P6-585: the refusal names the first read and the first call, not how many there are. It asked: "The refusal says how many reads there are, and names the first form as a way out"
- NOT MET, and moved word for word to T-P6-585 by the coordinator, because a repair of false results is not held back for it: 36 reads refuse, at most 15 were asked; twelve of 115 are lost (`Errors.ts` 8, `HydrationMetrics.ts` 2, `PortSpanEncode.ts` 1, `Signature.ts` 1). It asked: "The measure of success is qadi: 31 reads that refuse, 16 of them of the three forms, 14 of 117 lost. After this task at most 15 reads refuse, and the entry says how many of the 14 a user gets back with how many lines"
- [x] tempo is counted before and after (51 lost in each config, 28 lines bring them back)

## Handoff notes

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T13:18Z · obj-O6 · todo → claimed
- The first slice, a stated condition with a filter for visible calls (CCR-EL-508, CCR-EL-509), is on `tsl/O6-keyed-reads-entry`, on top of T-P6-497 and T-P6-461. They are not done yet; the coordinator ordered that the three land together, with step 89 green. The claim comes late: the work began before it.

### 2026-12-28T23:59Z · obj-O6 · claimed → review
- **Did**: a program with such reads that calls no value out of data in sight is accepted under one stated condition, `a:keyed-reads.<name>.1`, which lists every place and what is assumed of packages, and says too that no read gives code of Node that loads or runs code (CCR-EL-508, CCR-EL-509). What rests on it is counted apart in the report, the census and TSL-C3. An object with a `call`, `apply` or `bind` of its own counts as called.
- **Since the approval of ae3355d20**, by the join with T-P6-467, 468, 522 and 427: (1) af183a398, a mistake of the join: every unit is asked whether it builds code, and the name in `import process from "node:process"` read as a use of the whole object, so twelve harmless rows of T-P6-522 were refused. An import and an `export { … }` are judged by what they take, as on main. (2) aba050744, three conditions about packages in `visible-calls.ts` whose mutants lived: without them no call of the fixtures, tempo, zod or qadi is judged otherwise, so they are gone, with a row for a constant that a package declares as `5` and that holds a text.
- **Probes**: the 71 hand mutants on the final joined text: 70 killed. The one that lives is `declarations.length > 0` in `nameTraced`, accepted by the reviewer: a name without a declaration counts as global before that.
- **The price, against main f74e14900**: tempo 67 extracted before and after, 51 declarations under the condition; zod 18 and 18, none; our fixtures 257 and 257, 9 under it; qadi 115 before and 103 after. The twelve: `Errors.ts` 8, `HydrationMetrics.ts` 2, `PortSpanEncode.ts` 1, `Signature.ts` 1. (On edfa463f3 they were fourteen of 117: main itself has lost two of them since.) Census of the libraries: TSL-C3 stays 26.48 %, 51 declarations under the condition.
- **"At most 15 reads refuse" is NOT met**: in qadi 36 reads go on, at 32 places of 22 files, beside 225 calls of a value that the source does not show. The coordinator set a stated condition for this first slice; a shorter list and qadi's twelve are the next one. The refusal names the first read and the first call only.
- **Two calls that qadi pays for**: `PortSpanEncode.ts:59` `Schema.decodeUnknownSync(schema)(lenient)`, and `Qadi.ts:158` `handler(asked).pipe`.
- **The newsroom of qadi** (counted before the join, on 7e21b1eb6): as it stands it is refused whole (TSL-E007) on every head. With `allowJs` off, in a copy: 30 extracted and 241 refused on d36611994, 28 and 243 with this task; the two are the constants `metadata` (`app/layout.tsx:3`) and `config` (`proxy.ts:41`). 153 calls are not shown, 15 of them because three files (`processGlobal.ts`, `runtime.ts`, Next's `routes.d.ts`) declare something for all; T-P6-537 wins those back.
- **Known gaps**, rows of `GAPS`, false under the condition and accepted with the entry: a store under a key nobody knows; a member that `Object.fromEntries` makes; `apply` taken out of `Reflect`; a function of the library that calls it, by `call`; the name of a method of the program. Of packages, rows of `ASSUMED`: one that hands out a value of the project under the name of its method; a member copied into an object of the project or of the package; one stored under a joined name; a package that makes its object anew from what stands under a key.
- **Tree**: 8d514400be9414600aac2a76e14df25df9943278; base da2c48568 (tsl/O6-joint-1). Baseline-only: no. Branch `tsl/O6-joint-2`, commit dab30bcaf.
- **Evidence, one time for the three tasks, on the joined tree**: step 89 (`run-check.mjs --step 89-generality-proofs 89-unsound-programs`; the partial run passed, exit 3 is what it says of every partial run): SemverProofs 27 of 27 PROVEN, TempoProofs 82 of 82 PROVEN, 20 of them under the condition of the keyed reads; the unsound programs 22 of 22 tests. `compare-outputs` against da2c48568: 31 of 723 programs changed, 17 new, 0 gone. In 30 of the 31 no declaration that both sides have changes its status; what differs is the new entries, rows that moved to a program of their own, the bodies whose rows were rewritten, numbers of entries and one sentence of a message. The 31st is tempo's own `tsconfig.json`, 69 extracted before and 18 after: it takes in the test files, and `ts-lean` refuses that project whole (TSL-E001, no `@types/node`). `record-tsir --check`: 496 recordings are what the front end gives. tsc 0, front hygiene ok.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker (D-21), the whole suites.
- **Open**: the class of T-P6-461 is open until T-P6-490 is on main: a changed built-in prototype, `Object.prototype.toString` too, is its matter.
- **Next**: `done` by the reviewer. Then a shorter list and qadi's twelve; then the cast in a module constant (TSL-E502).

### 2026-12-29T00:07Z · obj-O1-rev-430 · review → done (head 0d21174ae)
- **Did**: read af183a398 and aba050744, the two code commits since my approval of ae3355d20, and judged the joined head.
- **Acceptance**: 1 met, ticked: front tests below, and the unsound programs. 2 met in part, not ticked: the refusal names the first read and the first call, not how many there are (the author's entry says so). 3 NOT met, not ticked: 36 reads go on in qadi where at most 15 were asked, and twelve declarations are lost. It stands in T-P6-585, filed on the coordinator's order, with the twelve by name. 4 met by the author's count (tempo 67 before and after, 51 under the condition); I did not count again. `pnpm check` exits 0: deferred to the sentinel (§9.2).
- **Tree**: 5a162c3143c3dbcdba3bd71c02ed1a2e7052576c, before this entry; base da2c48568.
- **Probes**: (1) a text in what a package declares as `5`, the package typed by `.d.ts`, by `.d.mts`, by its own `.ts` source, and through a `const` of the program: Node changes the state in all four, all four refused; three controls with a literal or an own constant are accepted and Node leaves the state. On af183a398 the four attacks are refused as well. (2) `node:process` imported as default, handed on as `export { process as p }`, `export { default as p } from`, `export * from`, `export * as p from`, and read by a joined name: Node changes the state in all six, all refused; `pid` and `argv` handed on stay accepted. The object only handed out, by name, as a namespace or as the default export, is refused.
- **Commands**: `npx tsc -p packages/tsconfig.json` 0; vitest of values-of-a-package, keyed-reads-of-the-project, node-modules-that-run-code, value-of-a-claimed-literal: 483 of 483; `lake build TsLean` 0; unsound-programs 22 of 22.
- **Touches**: `--touches-diff T-P6-498` is not 0 here, because it compares with main and the branch carries tsl/O6-joint-1 and three tasks. Against da2c48568, by the touches of the three together, only the generated census (`.reports/tsl/census/generality/census.json`, `report.md`) is outside. To be run again after the rebase.
- **Plan**: `node scripts/check-plan.mjs` exits 1 with two errors only: this task is done and depends on T-P6-461 and T-P6-497, which are in review on this head. It is green when their reviewer sets them done.
- **Mutants**: none new by me on this head; the author's 70 of 71, and the one that lives was accepted earlier.
- **Not run by me**: step 89, `compare-outputs`, `record-tsir --check`, the censuses, whole suites, `pnpm check`.
- **Valid for**: this head, and one move of it if range-diff shows only "=". T-P6-461 and T-P6-497 are not judged here.
- **Baseline-only**: no. **Regenerated artifacts**: none by me. **Flakes**: none.
- **Next**: T-P6-585; the class of T-P6-461 stays open until T-P6-490 is on main.

### 2026-12-29T05:24Z · obj-O5 · the qadi census, made again for the landing
- **Did**: `.reports/tsl/census/qadi.json`, 112 → 102 of 986 extracted, 503 → 513 refused. The gate of T-P6-510, T-P6-387, T-P6-461, T-P6-497 and T-P6-498 found it stale (step 71). This census opens each file of qadi as a program of its own, at the pin e0365e0d; the 115 → 103 above is core as one program at a3ac039a.
- **The ten that are lost**, all of `packages/core/src`: TSL-E244 `Errors.ts` `ERROR_CODES`, `ENFORCEMENT_ERROR_CLASSES`, `enforcementErrorTags`, `ENFORCEMENT_ERROR_TAGS`, `enforcementDenialTags`, `ENFORCEMENT_DENIAL_TAGS`; `PortSpanEncode.ts` `sharedQuestionKeys`; `SinkWire.ts` `WIRE_VERSIONS`. TSL-E217 `Errors.ts` `errorCode`, `classifyEnforcementError`.
- **T-P6-585 brings them back**: the same census on its commit 02d22cfac gives the file of main byte for byte, 112 and 503. `WIRE_VERSIONS` is not among the twelve that T-P6-585 names, for in one program it was not counted as lost.
- **Tree**: that of the joined head fccf623c2, on main 075f59029. Only the census and this entry change.
- **Regenerated artifacts**: the census, with `scripts/tsl-census.mjs` against the unchanged pin.

### 2026-12-29T09:25Z · obj-O5 · a row of the gate's table, for the landing
- **Did**: `scripts/lib/gate-rules.mjs`: `packages/front/test/keyed-reads-of-the-project.test.ts` reads the files of tempo, so the row `fixtures/generality/tempo*/` names it. The check `gate-readers` of the landing asked for it. No other code changes since the review; the 48 commits below are "=" in range-diff over the move to main at 7f5ef5d48.
