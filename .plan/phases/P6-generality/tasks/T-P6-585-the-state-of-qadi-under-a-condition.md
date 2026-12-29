---
id: T-P6-585
title: "qadi's twelve lost declarations come back: a call that depends on callers is a condition in the report, not a refusal, and the list of keyed reads gets shorter"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-29T01:05Z
size: M
priority: critical-path
depends_on: [T-P6-498]
human_gate: null
touches:
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/lower/text-makers.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/front/src/keyed-reads.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/keyed-reads-of-the-project.test.ts"
  - "packages/front/test/keys-that-a-caller-decides.test.ts"
  - "packages/front/test/text-makers.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/front/test/values-of-a-package.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/**"
  - "packages/front/src/lower/text-harmless.ts"
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/fixtures/panic-function-key/**"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/**"
  - "tests/builtin-facts-guard.test.ts"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-S1]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-588
---

# T-P6-585 — The state of qadi, under a condition

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O6 on the coordinator's order. T-P6-498 lands with one criterion not met, because a repair of false results is not held back for it. The criterion stands here now, so nothing is `done` that is not.

## Goal
qadi gets back the declarations that T-P6-461 and T-P6-498 cost it, and no false result comes in without a condition that names it.

## Why
T-P6-498 accepts a program with reads under a key nobody knows under the entry `a:keyed-reads`, unless the program calls a value that the source does not show. qadi (core, one program) has 36 such reads that go on, at 32 places of 22 files, and 225 such calls, so its module state is refused. No single read takes a declaration away: each of the twelve is refused by any read together with any of the calls.

The twelve, extracted on f74e14900 and refused with T-P6-498 (0d21174ae):

| file | declarations |
| --- | --- |
| `Errors.ts` | `ERROR_CODES`, `errorCode`, `ENFORCEMENT_ERROR_CLASSES`, `classifyEnforcementError`, `enforcementErrorTags`, `ENFORCEMENT_ERROR_TAGS`, `enforcementDenialTags`, `ENFORCEMENT_DENIAL_TAGS` |
| `HydrationMetrics.ts` | `MEANINGS`, `hydrationDropMeaning` |
| `PortSpanEncode.ts` | `sharedQuestionKeys` |
| `Signature.ts` | `SIGNATURE_MEANINGS` |

By reading the 225 calls, five call what one of the reads gave: `Compare.ts:172` `VERDICT_OF[op](…)`, `Walk.ts:151` `DENIAL_TEXT[verdict](…)`, `RenderablePredicate.ts:411` `RANGE_UNDER[…][…]({…})`, `PortRemote.ts:183` `leaves[tag]?.(leaf)`, `CustomPredicate.ts:278` `registered(…)`. In each the key or the table comes from a caller. The other 220 call a parameter, a member of one, or what a package made.

## Instructions
1. **A refusal only where the source shows the way** from a keyed read to the call, whoever calls the program. Where the table, the key or the called value comes from callers, it is a condition: the entry says so and names the calls.
2. **One function says what the source shows about a value**: `packages/front/src/lower/shown-value.ts` of T-P6-560. What is missing there is added there.
3. **A read out of a table that the source writes** as a literal, and that nothing touches, gives by one key what stands in it or a member of `Object.prototype`, never Function. It leaves the list. Mind the attacks in T-P6-498 ("Measured"): a called `T[k](…)` can be `__defineGetter__`.
4. The rows of `SEEN_CALLED` and `SEEN_STEPS` in `function-keys.ts` stay refused. A row that turns into a condition is named one by one in the handoff, with its reason, and the reviewer judges it.

## Measured before the work (a throwaway copy of the front end on 0d21174ae; no row and no recording moved)
**Who decides the key of each of the 36 reads of qadi.** In 35 the key comes from a caller, at least in part: a parameter, a member of one, `this`, or what a package decoded. The other is a counter (`Role.ts:187`). So no read of qadi is shown by the source alone to be Function, and none of the twelve needs a refusal.

| kept constant | read, and what decides its key |
| --- | --- |
| `ERROR_CODES` (with `errorCode`) | `Errors.ts:461` `ERROR_CODES[self._tag]`: `self` is the caller's |
| `ENFORCEMENT_ERROR_CLASSES` (with `classifyEnforcementError` and the four lists of tags) | `Errors.ts:549` `ENFORCEMENT_ERROR_CLASSES[self._tag]`: the same |
| `MEANINGS` (with `hydrationDropMeaning`) | `HydrationMetrics.ts:200` `MEANINGS[reason]`: `reason` is the caller's |
| `sharedQuestionKeys`, `SIGNATURE_MEANINGS` | none of its own; they are lost with the rest |

**The rule to build:** a read refuses only where the program itself makes the key (`["con", "structor"].join("")`) and the text is not in sight. A key that a caller decides makes the read a condition. What calls the value is asked for the first kind only, as today.

**Tried on the 457 refused rows of `function-keys.ts`:** 360 are refused by a read together with a call that is not shown. By this rule 8 of them turn into a condition, and Node leaves the state in all 8 (rows of `STILL_REFUSED`). No row that changes the state is let through. The looser rule, "a caller decides it at least in part", lets two through (`Reflect.get`: `parameter` and `twice`), so it is out.

**Not solved by the copy:** five reads of qadi still count as made by the program, because it goes by the names of members and does not follow a function's result: `LAWS[strategy]` (`defaultFieldStrategy("AnyOf")`), `FLIP[ctx.polarity]`, `frame.keys[frame.cursor]`, and `frame.items[index]` and `frame.keys[index]`. The function of T-P6-560 has to follow results and the values of a table.

**The other way was tried and is no good:** to ask of each unshown call whether a keyed read can reach it. Followed by the names of members, 121 of 246 calls of qadi reach one, nearly all by names that only happen to be the same (`cause`, `value`, `length`).

## Prepared
Branch `tsl/T-P6-585`, 851809a01, on the join of T-P6-461, 497 and 498 (cfe8b5d69). The count in the refusal is done. Twelve rows are red until the rule is built: the twelve declarations of qadi in their shapes, the eight rows that turn into a condition, and three programs that say who gives the key. Three more, where the program makes the key, are refused and must stay so.

T-P6-560 leaves to this task, in `shown-value.ts`: whether a caller or the program decides a value that is not shown, the values of a table read under an unknown key, and `isUntouched` for such a read and for an exported `const`. A member of a literal can be an accessor, which gets the object as `this`: a read leaves the table as it was only where the literal has no accessor, no spread and no `__proto__`. The list of what counts as shown stays short.

## Acceptance criteria
- [x] The refusal says how many reads there are, and names the first form as a way out (from T-P6-498, where it is met in part: the refusal names the first read and the first call)
- [x] A row for a key that a caller decides, false in Node when the caller gives "constructor", accepted with the entry that names the read
- [x] The measure of success is qadi: 31 reads that refuse, 16 of them of the three forms, 14 of 117 lost. After this task at most 15 reads refuse, and the entry says how many of the 14 a user gets back with how many lines (word for word from T-P6-498; it stood at 36 reads and twelve lost of 115 when that landed)
- [x] Each of the twelve is named in the handoff: extracted again, or which read and which call refuse it and what the source would have to show
- [x] Each form that is accepted has its attacks as rows and a sweep against Node, with no false result that no entry names
- [x] tempo, zod, our fixtures and qadi are counted before and after
- [x] Step 89 green for both libraries — in the joint gate of 2026-12-29 (`generality-proofs`, on 1e0285aa1, landed as 69c9ff438). Before: on 98c3f0190 A 27 and B 82 theorems PROVEN (a partial run, exit 3); on the landing tree deferred to the gate and the sentinel (§9.2)

## Handoff log
(append-only)

### 2026-12-29T02:19Z · obj-O6 · claimed → review
- Did: head b0dde982f of `tsl/T-P6-585`, on cfe8b5d69. **The rule:** a read under a key gives Function only where the key is the text "constructor". So the reads and the calls in sight refuse the state only where some code of the project can make that text itself, or hands on the global object. Else the reads are the condition `a:keyed-reads.<name>.1`, which now names the calls too. New `packages/front/src/lower/text-makers.ts` asks this of all code of the project at once, by its texts, names and seams; it follows no value. It uses a type for one question only, whether a value turned into a text is a function. `module-init.ts` and `keyed-reads.ts` use it; `visible-calls.ts` gives all calls, not the first. EL-COMP-005 §2.1 "Who gives the key", CCR-EL-588.
- Acceptance:
  - The twelve of qadi, each extracted again under the entry, none refused: `ERROR_CODES`, `errorCode`, `ENFORCEMENT_ERROR_CLASSES`, `classifyEnforcementError`, `enforcementErrorTags`, `ENFORCEMENT_ERROR_TAGS`, `enforcementDenialTags`, `ENFORCEMENT_DENIAL_TAGS`, `MEANINGS`, `hydrationDropMeaning`, `sharedQuestionKeys`, `SIGNATURE_MEANINGS`.
  - qadi (core, one program): 103 → 115 extracted, TSL-E244 20 → 11, reads that refuse 36 → 0 (at most 15 asked), places that make the name 0. A user gets the twelve back with no line changed. The entry lists the 32 places of the 36 reads.
  - tempo 67, zod 18: extracted as before. `node scripts/compare-outputs.mjs --base cfe8b5d69` on fc00849b8, all 723 programs: 3 changed. Two in a message only (tempo with its whole tsconfig, `literal-at-a-record`); `panic-function-key` was accepted under the condition, since a caller gives its key, so the fixture now makes the name itself and is refused again. On b0dde982f the 11 programs of these three and `generality` were compared again: the same three.
  - `text-makers.test.ts` and `keys-that-a-caller-decides.test.ts` with four others: 205 passed. `function-through-a-key`, `keyed-reads-of-the-project`, `values-of-a-package`, `lower-panic-fixtures` and the guards: 1153 passed, 5 failed on 12c8a5826; the 5 are repaired in b0dde982f, and the tests they belong to passed there. The other rows of those files were not run again on b0dde982f.
  - `tsc -p packages/tsconfig.json` exit 0; spec registries, links, ccr and front hygiene ok.
  - `node scripts/run-check.mjs --step 89-generality-proofs` on 12c8a5826: A 27 and B 82 theorems PROVEN (exit 3, a partial run).
- Tree: 9043d257e5b72f96d00b441006a0c5d6a1c2f201; base cfe8b5d69
- Baseline-only: no; no full `pnpm check`
- Probes: by hand, three rounds over `text-makers.ts`, `module-init.ts` and `keyed-reads.ts`, on the two test files of this task. Each survivor got a row, or its code went out, but for these: the cache of states and the bound of the depth in `#repeated` (speed and safety only), the first name of a file left out (a bad mutant), a name without a symbol (counts as a global; no row reaches it), and the sort of the lines in the entry. The mutants of the first round were not run again on the last code. No Stryker.
- Generated programs against Node: 400 in the test, 6000 each for seeds 1 and 2 (on f67a75a72; later changes to the finder: a bound taken out, fewer conditions for a name of a variable, a panic counts as a place). Every function of the ES library is called with parts of the word, and what was called is compared with what TypeScript declares: a new function fails the test. It does not refuse at run time.
- Regenerated artifacts: one recording (`literal-at-a-record`, the message); `record-tsir --check` 496 as recorded on 12c8a5826 with it.
- Flakes: none
- Evidence: commits 851809a01..b0dde982f
- Deviations:
  1. Instruction 2: `shown-value.ts` is not used. Following keys would have needed the heap and callbacks (frames on a stack in qadi). The question to the whole program needs neither.
  2. Instruction 3 is not done: a read out of a table in the source stays in the list. It refuses nothing any more; the list has the 32 places it had.
  3. Rows of `STILL_REFUSED`: all stay refused as they stand, for their program makes the name (`c`). They stand a second time without `c`: "a text with a brand" is refused (it joins two texts with nothing between), the others are the condition, since nothing there makes the name. No row of `SEEN_CALLED` or `SEEN_STEPS` moved.
- Open:
  1. **Not seen, and in the entry:** a text of the engine that is cut in another place than it is made: the source of a function whose type does not show one (`const s = String(x)`, `x` unknown), the message of an error. Both ways to count them cost all twelve (a read of `message` 13 places, a conversion of a value that is not plainly a text 31 places: 115 → 103). Counted are a value whose type is a function, and an unknown value or a message that the same expression cuts. Two rows show what is let through.
  2. For the reviewer: `Object.prototype.toString.call(x)` is known by its spelling, so a program that declares its own `Object` is not seen there.
  3. Found on the way and closed, each with a row: `("uctor, con" + "str").repeat(2)`, `o.constructor = 1` with `Object.keys(o)`, a global such as `URLSearchParams`, `Intl.ListFormat`.
- Next: a868d9042a7000864 reads `text-makers.ts` whole. The weakest places are the list `MAKERS`, `HARMLESS_OF_HOST`, `#isGiven` (a member whose name no code of the program can write) and `isOnlyRead`. The rebase follows that of T-P6-461/497/498.

### 2026-12-29T02:28Z · obj-O6 · review → claimed
- Did: nothing built. a868d9042a7000864 did not approve b0dde982f: 35 programs make "constructor" themselves, are accepted, and Node changes the state. Do not land that head.
- Two statements of the last entry and its code are wrong: that a name of more than 31 letters is "found too early, never missed" (it is missed), and that "no text and no code of the project can make the name", which the report says and which is false for all 35. The generated programs did not find them, since each form in the generator writes the name of the function that makes the text.
- Order of the coordinator: the default is turned round. Harmless is only what the module shows, by the declared symbol; all else can make the name. The 35 become rows.
- Measured on qadi before anything is built (a throwaway script that sorts the calls, the reads and the conversions; no module written, so the list can miss some): with that default none of the twelve comes back, since each of these places alone refuses all twelve:
  - 5 callees under a key that the source does not show: `Compare.ts:172`, `CustomPredicate.ts:278`, `PortRemote.ts:183`, `RenderablePredicate.ts:418`, `Walk.ts:151`;
  - 11 `String(x)` of an unknown value: `CustomPredicate.ts:88`, `DecisionLog.ts:228`, `DecisionSinkForwarding.ts:99,127,189`, `EncodeRefusalReport.ts:43`, `Explanation.ts:459`, `JsonHazard.ts:183`, `PortWireEncode.ts:79,99`, `SinkCodec.ts:386`;
  - 3 `JSON.parse` of a text from outside (`Policy.ts:1029`, `SinkCodec.ts:538,621`), 1 `repeat` of a text of the caller (`Decision.ts:575`), and 2 reads under a key by the library (`Reflect.get`, `JsonHazard.ts:147`; a descriptor, `SinkCodec.ts:454`).
- Runs on b0dde982f, out of date with the repair: 12,000 generated programs without a miss; of 42 hand mutants of the first round 38 are caught (2 of them by an error of the whole file). Left: the cache of states, the first statement of a file, a name without a symbol, the sort of the lines.
- Next: the coordinator decides what the places above become.

### 2026-12-29T05:04Z · obj-O6 · claimed → review
- Did: head 02d22cfac of `tsl/T-P6-585`, on tsl/O6-joint-2 (14cce209a). **The rule, with three answers for each place of the program's code:** the source shows that the place makes the text "constructor": the reads refuse the state. It shows that the place cannot: silent. Everything else is open: the claims rest on `a:keyed-reads.<name>.1`, which names the open places. Open is the default, at run time, for each form of code, member and global in no list. No answer "it cannot" rests on a type. New `lower/text-makers.ts` (rewritten) and `lower/text-harmless.ts` (the lists); `module-init.ts`, `keyed-reads.ts`; `classFieldsDefined` moved to `compiler-options.ts`. EL-COMP-005 §2.1 "Who gives the key", with the reason why a stop in the model cannot do it; CCR-EL-588.
- Acceptance:
  - qadi (core, `packages/core/tsconfig.src.json`): 103 → 115 of 995 extracted, TSL-E244 20 → 11, reads that refuse 36 → 0 (at most 15 asked). No line of qadi has to change. All twelve are back, under the entry: `ERROR_CODES`, `errorCode`, `ENFORCEMENT_ERROR_CLASSES`, `classifyEnforcementError`, `enforcementErrorTags`, `ENFORCEMENT_ERROR_TAGS`, `enforcementDenialTags`, `ENFORCEMENT_DENIAL_TAGS`, `MEANINGS`, `hydrationDropMeaning`, `sharedQuestionKeys`, `SIGNATURE_MEANINGS`. 0 places make the name, 57 are open.
  - The review's programs: 36 in its two scripts, not 35. 13 refused, 23 accepted, and in each of the 23 the entry names the line that makes the text. Each is a row of `text-makers.test.ts`.
  - The example of the order (`run` refused, `read` a claim about `S`): a row in `keys-that-a-caller-decides.test.ts`.
  - tempo 67 extracted with 51 entries and zod 18 with none, as before. `tsl-census.mjs --corpus generality --check` 0. `compare-outputs.mjs --base c4a0f738a --head 98c3f0190`: 3 of 727 programs changed: tempo with its whole tsconfig (51 declarations more under the entry), `literal-at-a-record/tsconfig.any-code.json` (`OPS`, `op`: accepted under the entry; its test says so now), `panic-function-key` (the fixture itself was changed).
  - On 02d22cfac: `tsc` 0; 42 test files, 3921 passed, 0 failed; `gen-tsir-goldens --check` 0, so no golden moves; `record-tsir --check` 0 (500).
  - `run-check.mjs --step 89-generality-proofs` on 98c3f0190: A 27 and B 82 theorems PROVEN (exit 3, a partial run).
  - spec registries, links, ccr, front hygiene, gate readers, lean seam: 0.
- Tree: 21a91d4fd51c46a62bc8a4aba2a819be735069d5; base 14cce209a
- Baseline-only: no; no full `pnpm check`, and the whole front suite did not run on this branch
- Probes: 60 mistakes by hand in the finder and its callers, on the two test files of the task. 24 lived at first: 16 got a row, 7 stood in code that nothing needs, which is gone, and one gives the same program. No Stryker.
- Generated programs against Node: 400 in the test; 6000 each for seeds 3 and 4 on 02d22cfac, 3000 each for seeds 1 and 2 on b87a3616d. Half of them use forms that do not name the function which makes the text. No program made the word without a place found.
- Regenerated artifacts: one recording, of `literal-at-a-record/tsconfig.any-code.json`; the corpus digest was not made again, since no golden moves
- Flakes: none
- Evidence: commits 14cce209a..02d22cfac
- Deviations:
  1. Instructions 2 and 3 as in the first entry: `shown-value.ts` is not used, and a read out of a table in the source stays in the list. It refuses nothing.
  2. Against b0dde982f these refusals became conditions: two parts that a caller gives (`run(a + b, code)`), a message that is cut, globals and modules of the host such as `URLSearchParams`, a class typed `string | object` that is turned into a text, and "a text with a brand" in a program that does not make the name.
  3. The entry names where the text begins (the class, the `catch`), not where it is cut.
- Open: `Object.prototype.toString.call(x)` is known by its spelling, so a program with an `Object` of its own is not told apart there; the source of its functions has a place all the same.
- Next: a868d9042a7000864 reads `text-harmless.ts` first: each name in it is an answer "it cannot". Then the constant evaluator in `text-makers.ts` (`#compute`, `isSure`).

### 2026-12-29T05:04Z · obj-O6 · review (a correction)
- The entry above says 60 mistakes by hand; it was 58, of which 57 are found and one gives the same program.

### 2026-12-29T06:01Z · obj-O6 · review → review (the six gaps of the second review)
- Did: head 62fa78f43 of `tsl/T-P6-585`. Each gap that a868d9042a7000864 found on 02d22cfac is closed by a rule and has a row:
  1. A literal with `__proto__` as a name is not computed.
  2. Whether the compiler writes a constructor into a class is asked of the options for three kinds of member (`movedToAConstructor`): a field below ES2022 or without `useDefineForClassFields`, a private member below ES2022, a decorated member below ESNext.
  3. What was thrown reaches a promise class of the program: `Promise` and `x.constructor` are harmless only where they are made with `new`, compared, or one of their named members is read; `all`, `any`, `race` and `try` only where they are called on the spot.
  4. The method that `console` calls: `Symbol.for` is open where its text has "inspect" in it or is not shown. The coordinator took this in place of a rule by the types of the arguments of `console`. `prepareStackTrace` as a name is open.
  5. and 6. An import of a name that begins with `#`, of `.json`, `.wasm`, `.node`, and with attributes is open.
- Found on the way, the same kind of miss, each closed with a row: a method of the library that the program replaces (`String.prototype.trim = () => ["con"]`) made the evaluator sure of a wrong text, so what a function of the library gives is never sure now; a private or decorated member (see 2); the source of a class of Node (`String(setImmediate(f).constructor)`).
- An object of a caller that already has such a method: no place of the project makes the name, and the entry covers it with "A caller, a package or the host can give one, too." EL-COMP-005 §2.1 says so now, and a row in `keys-that-a-caller-decides.test.ts` runs it in Node.
- Acceptance, all on 62fa78f43:
  - The reviewer's two scripts and one of mine: no program makes the word without a refusal or a named place. (One program in `c` and one in `e` do not type-check.)
  - qadi core: 115 of 995 extracted, 57 open places, 12 entries, 0 places that make the name: all as before the repairs. `tsl-census.mjs` at the pin e0365e0d: 112, byte for byte the file of 075f59029. So the ten that the census lost with T-P6-498 are back, among them `packages/core/src/SinkWire.ts` `WIRE_VERSIONS`, which the list of twelve above does not have. After T-P6-498 is on main, `.reports/tsl/census/qadi.json` says 102 there and goes back to 112 with this branch.
  - tempo: 51 entries, zod: 0 entries and 18 extracted, both as before. Calls of `console`: qadi core 0, tempo 0, zod 19, each with texts or numbers only.
  - `tsc` 0; the test files of the task and its neighbours 3952 passed, 0 failed; the guards before a handoff 559 passed, 0 failed; `gen-tsir-goldens --check` 0; `record-tsir --check` 0 (500); `tsl-census.mjs --corpus generality --check` 0; spec registries, links, ccr, front hygiene, gate readers, lean seam 0.
- Tree: 0c4bc5459d60157a3f7f89c1b8fe3c8b0db00023; base 14cce209a
- Baseline-only: no; no full `pnpm check`, and the whole front suite did not run on this branch
- Probes: 36 mistakes by hand in the changed lines, on the two test files of the task. 6 lived: 3 got a row, 3 stood in code that nothing needed, which is gone. No Stryker.
- Generated programs against Node: 600 in the test, 6000 each for seeds 3 and 4; the generator also writes literals with `__proto__` and promise classes of the program. No program made the word without a place found.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits 02d22cfac..62fa78f43
- Deviations: none
- Open: T-P6-574 builds a reference by id; after both are on main the entries become one `a:keyed-reads` for the program, with the same set of (declaration, entry). Agreed with ae7abec53ee039d37.
- Next: a868d9042a7000864 reads the difference 02d22cfac..62fa78f43. The weakest places: `CLASS_MEMBERS` and `isNoMoreThanAsked` in `text-makers.ts`.

### 2026-12-29T06:47Z · obj-O6 · review → review (three small places of the third review)
- Did: head 2396914a7 of `tsl/T-P6-585`. What a868d9042a7000864 found on 62fa78f43 is closed, each with a row:
  1. `(Error as any)["prepare" + "StackTrace"] = f`: where a program can get the name `prepareStackTrace` from is asked in the same way as for "constructor", with the same rules for sums, templates and functions that put texts together. The answer is never more than "open". So `s + "StackTrace"` is found too, where the source does not show `s`.
  2. A decorated member is a place at target ESNext too, where `useDefineForClassFields` is off.
  3. An import is harmless only where TypeScript finds a file of code of the program, or a package. A `d.d.ts` of the project beside data or JavaScript, a `declare module`, a JSON file under a name of `paths` and a file of which TypeScript knows nothing are open.
- Acceptance:
  - On 8c46d8477: the reviewer's four scripts and one of mine, no program makes the word without a refusal or a named place (two do not type-check). qadi 115 of 995 extracted, 12 entries, 57 open places, the text of the entry as before; census at e0365e0d 112, byte for byte the file of 075f59029; tempo 51 entries, zod 0. 3964 and 559 tests passed, 0 failed; 12,000 generated programs without a miss; goldens, 500 recordings, generality census, spec checks, gate readers, lean seam 0.
  - On 2396914a7, which writes one constant as `2 ** 30` in place of `1 << 30` (front hygiene was red on 8c46d8477): front hygiene 0, `tsc` 0, the two test files of the task 254 passed, 0 failed. The rest was not run again, since the value is the same.
- Tree: cb1ff5b2020248ea44cdc261ff06314e4f883f74; base 14cce209a
- Baseline-only: no; no full `pnpm check`, and the whole front suite did not run on this branch
- Probes: 15 mistakes by hand in the changed lines. 7 lived at first: 5 got a row, 2 stood in code that is gone. No Stryker.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits 62fa78f43..2396914a7
- Deviations: none
- Open: an import only for its effect of a file without exports (`import "./side.ts"`) is named as a place, since TypeScript has no module for it. It refuses nothing.
- Next: a868d9042a7000864 reads 62fa78f43..2396914a7. Then the branch goes onto T-P6-498 (f0772791c), its recordings and reports are made again there, and the whole front suite runs once.

### 2026-12-29T07:25Z · obj-O6 · review → review (on the head of T-P6-498)
- Did: `tsl/T-P6-585` is rebased onto f0772791c (`tsl/O5-joint-498-on-B`), head 7c54b8689. `git range-diff 14cce209a..2396914a7 f0772791c..7c54b8689`: 15 of the 17 commits are equal, commits 3 and 10 differ only in the comment of FRONT_CORE in `tests/mutation-scope.test.ts`. Two commits are new:
  1. 65b472d95, a change of code after the approval: the members of the engine in `text-harmless.ts` were a memo at module level, which `src-memo-order.test.ts` forbids. `membersOfTheRealm()` is now the constant `MEMBERS_OF_THE_REALM`, made when the module loads (4.4 ms); one use in `text-makers.ts`, three in its test. The set is the same.
  2. 7c54b8689: both census files.
- Acceptance:
  - Whole front suite once, on 4adfc5860 (the head before the two new commits): 17263 passed, 2 failed. `src-memo-order.test.ts` is repaired by 65b472d95. `program-config.test.ts` is red from the base: it names `type-order.test.ts` (T-P6-529) and `writes-that-outlive-a-call.test.ts` (T-P6-565), which this branch does not touch; `tsl/O2-G6` has both on `programConfig` (9c71e79df, c52cc8b70). So this test stays red here until the branch has those commits.
  - After 65b472d95: `tsc` 0, front hygiene 0, the five test files of the task and of the guard 1458 passed, 0 failed; eight guard files outside the front end 166 passed, 0 failed. The whole suite was not run a second time.
  - On 7c54b8689: `record-tsir --check` 0 (500), generality census `--check` 0. On 4adfc5860: `gen-tsir-goldens --check` 0, spec registries, links, ccr 0, gate readers and lean seam 0.
  - qadi at e0365e0d, run on 4adfc5860: 112 of 986 extracted, 503 refused, all ten back. A run of f0772791c alone gives 102.
- Tree: ae6d4c44a242995d367eb2f327f0254845caf2e6; base f0772791c
- Baseline-only: no; no full `pnpm check`
- Probes: none new
- Regenerated artifacts: `.reports/tsl/census/qadi.json` (102 to 112) and one message in `.reports/tsl/census/generality/census.json` (the name of a union, `UnionDirtyAbortedValid` to `UnionAbortedDirtyValid`). The two recordings that the branch changes against its base are the ones that were approved.
- Flakes: none
- Evidence: commits 4adfc5860..7c54b8689
- Deviations: none
- Open: the two census files that are tracked on f0772791c are stale there, without this branch. A run of f0772791c alone gives `v:packages/core/src/DecisionLog.ts#presented` TSL-E116 (tracked: TSL-E102) and the same generality census as 7c54b8689. The files of this branch repair both; ae7abec53ee039d37 is told, for his gate.
- Next: a868d9042a7000864 reads the range-diff, 65b472d95 and the census files, and writes his entry.

### 2026-12-29T07:30Z · obj-O6 · review → review (the base moved to 5652d133a)
- Did: `tsl/T-P6-585` is rebased onto 5652d133a (`tsl/O5-joint-498-on-B2`), head 7ebfb1b0a. All 18 commits before the census are equal in `git range-diff f0772791c..65b472d95 5652d133a..1243276ca`. The old head is kept at `refs/tsl/before-take/T-P6-585-on-f0772791c`.
- Acceptance: the trees of 7c54b8689 and 7ebfb1b0a differ in three test files only, all from the base (`type-order`, `writes-that-outlive-a-call`, `tests/test-record`). So the results of the entry above hold, and no census, recording or whole suite was run again. `program-config`, `src-memo-order`, `type-order` and `writes-that-outlive-a-call`: 119 passed, 0 failed; both red tests of the front suite are green now. `tsc` 0.
- Tree: f88710f303531f4d187975f2c59560eb662f6cc8; base 5652d133a
- Baseline-only: no
- Probes: none new
- Regenerated artifacts: `.reports/tsl/census/qadi.json` 102 to 112, the same bytes as in 7c54b8689; the generality census equals the base's now
- Flakes: none
- Evidence: commit 7ebfb1b0a
- Deviations: none
- Open: this replaces the "Open" of the entry above: the new base has both census files made again.
- Next: a868d9042a7000864 reads 7ebfb1b0a in place of 7c54b8689. The branch lands after T-P6-498.

### 2026-12-29T07:31Z · obj-O1-rev-430 · review → done (head 7ebfb1b0a)
- Did: read the whole difference in four rounds (62fa78f43, 2396914a7, 65b472d95, and the moves onto f0772791c and 5652d133a). In the last two rounds nine gaps were found and closed (six, then three), each with a row.
- Acceptance: the refusal counts reads and calls; the key that a caller decides has its row; qadi 36 reads that refuse to 0, the twelve named and back, census 102 to 112 of 986; attacks as rows and generated programs against Node; tempo, zod, fixtures and qadi counted (obj-O6). Step 89 ran on 98c3f0190 only, a partial run; it is left open for the gate.
- Tree: 7ebfb1b0a on 5652d133a. range-diff from 7c54b8689: 18 commits equal, the 19th only the census file; from the approved 2396914a7: 15 of 17 equal, two differ in a comment.
- Recordings: none made by me. The verify report and the goldens do not change, by reading: the text of the entry differs only where the project calls a value that the source does not show.
- Probes: my programs against Node on 7c54b8689 (f.mts, h.mts): no program makes the word without a refusal or a named place; the other five scripts on 2396914a7, the same.
- Mutants: none by me.
- Commands: `tsc` 0 on 7ebfb1b0a; program-config, src-memo-order, type-order, writes-that-outlive-a-call, text-makers green there; on 7c54b8689 eight test files, 887 passed.
- Not run by me: the whole front suite (obj-O6: 17263 passed, 2 failed on 4adfc5860, both green now), recordings, censuses, `pnpm check` (deferred to the sentinel, §9.2).
- Limits: a caller, a package and the host can give the word, and the entry says so always.
- Valid for: this head, and one more move if range-diff shows only "=" and no recording, report or digest changes.
- Baseline-only: no
- Regenerated artifacts: `.reports/tsl/census/qadi.json`, by obj-O6
- Flakes: none

### 2026-12-29T10:32Z · obj-O1-rev-430 · done holds on b021363c5

- The commits are "=" from 5652d133a to 4ff052348 and on to 214a9c092 (my entry has other lines around it). The join with T-P6-560 is in `verdict` of `module-init.ts` and right: a read refuses only where the source shows that the program makes the name.
- My programs c, d, e and f of the review give the same answers as before. 22 new ones that make the name, 21 of them behind a type that lies, are all refused.
- The qadi census is the file of the approved head, 112 of 986 (counted again by obj-O1). Step 89 stays open until the gate has run it.
