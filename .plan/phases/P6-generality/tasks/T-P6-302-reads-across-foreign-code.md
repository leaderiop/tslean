---
id: T-P6-302
title: "A mutable place read before and after code the model does not see (an `await`, a callback, another module) is held to be unchanged, and the assumption that covers it says such code is refused"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T03:12Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/object-names.ts"
  - "packages/front/test/object-names.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - ".plan/mutation-scope.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/apps__authorization-service.tsir.json"
  - "fixtures/golden/tsir/apps__evaluator-kernels.tsir.json"
  - "fixtures/golden/tsir/apps__ledger-service.tsir.json"
  - "fixtures/golden/tsir/apps__payment-port.tsir.json"
  - "fixtures/golden/tsir/apps__payment-service.tsir.json"
  - "fixtures/golden/tsir/apps__service-port.tsir.json"
  - "fixtures/golden/tsir/apps__signature-history.tsir.json"
  - "fixtures/golden/tsir/apps__volume-quote.tsir.json"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/foreign-reach.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/test/fixtures/reads-across-foreign-code/**"
  - "packages/front/test/fixtures/ways-out-of-a-program/**"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/front/test/ways-out-of-a-program.test.ts"
  - "packages/translate/test/fixtures/reads-across-foreign-code/input.ts"
  - "packages/translate/test/fixtures/reads-across-foreign-code/tsconfig.json"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/outside/callers.ts"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-436
---

# T-P6-302 — reads across foreign code

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A claim about a mutable place holds for every program that can run between two reads of it, or the report states exactly what is assumed.

## Why
```ts
export async function gap(o: { v: number }): Promise<number> { const a = o.v; await tick(); return o.v - a }     // the caller writes o.v = 5 meanwhile: Node 4, Lean always 0
export function twice(o: { v: number }, f: () => void): number { const a = o.v; f(); return o.v - a }             // f writes o.v = 5: Node 4, Lean always 0
export const cfg: { n: number } = { n: 0 }
export function readCfg(): number { return cfg.n }                                                                  // another module writes cfg.n = 9: Node 9, Lean 0
```

- `a:realm.4.<name>` covers the first, and its text (and `async.ts`) says extraction refuses shared state across an `await`. `async.ts:268` looks at module `let` and `var` only. Arrays, Maps, narrowings and a module `const` object are held the same way.
- `a:function-input.<name>` covers the second. Its text is true of this program, and the claim is still false.
- Nothing covers the third.

## Read first
- `packages/front/src/adapters/async.ts` near line 268, `packages/front/src/external-reads.ts` (T-P6-91)
- EL-COMP-011 §11, EL-COMP-007 §9
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W5, W7, W8

## Instructions
1. Red first: the three programs, then an array, a Map, a narrowing (`if (o.v !== undefined) { await …; use(o.v) }`), a field of `this`, a place read once only (safe), a place typed `readonly` (a caller may still hold a mutable alias), and a local the function owns (safe).
2. One rule: what may another writer reach, and where can it run. Refuse the read after such a point, or read the place again as an unknown value of its type, unless the function owns it. Where refusing costs too much, record one located assumption per place whose text says what must not happen, true for the program and false when the caller writes.
3. An exported mutable module constant is state. Say what happens for one that the program never exports and never writes.
4. Correct every text that calls this impossible. Report how the census moves.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/reads-across-foreign-code.test.ts packages/translate/test/reads-across-foreign-code.test.ts` → exit 0, red before the fix
- [x] Each assumption text of the report is checked by a test that names a program it excludes
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of interleaving.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T03:12Z · obj-O1 · claimed (slice of O1)
- The way: a new pass over the finished TSIR finds, for each declaration, the values it reads after code the program does not show can have run and that other code can write, and records one located assumption for each. Nothing is refused.
- Shared, other sections: `mutation-scope.json`, its test, `vitest.config.ts`, EL-COMP-007 and the READMEs with T-P6-279, T-P6-277, T-P6-299 and T-P6-322. The regenerated artifacts it changes are added when they are known.

### 2026-12-27T13:45Z · obj-O1 · claimed → review
- **The rule.** The model holds an object as the value the declaration got; JavaScript reads it again each time. A value that a declaration reads after a point where code outside the program can have run, and that a name outside the declaration can reach, is one located `external` assumption, `a:unwritten.<declaration>.<n>`: who is read, where, after what, and which write breaks every claim. A module constant that code outside can reach has one entry at the constant, and every reader's claim lists it. Nothing is refused and no Lean text changes: the pass is `packages/front/src/foreign-writes.ts`, over the finished TSIR.
- **Before, false without a word in the report**: `gap` (Lean 0, Node 4 when the caller writes `o.v` during the `await`), `twice` (0 and 4), `readCfg` (0 and 9). `reads-across-foreign-code.test.ts` in `translate` has these and ten more: real Lean proves the statement by `rfl`, Node agrees while the caller writes nothing, Node contradicts it when it writes, and the entry of the report names that write. Four programs that own what they read, or read it before, have the same statement, no entry, and Node agrees whatever the caller does.
- The 29 rows of this task in `expected-failures.json` are gone: each is now under an assumption that its caller breaks. The other rows of the suite are as they were.
- Points: a call of a function the program does not show, also through a function of the program or a library member that calls it, a handler of a port operation, a `yield*`, an `await`, the time after an async function has settled, and the time after a function or a computation was given out. Values with no entry: a primitive, a copy of primitives, what the declaration built and gave to no one, what is read before the point or got at it, a literal frozen all the way down.
- Texts corrected: `async.ts` and `a:realm.4` no longer say that shared state across an `await` is refused (it is for a module `let`); EL-COMP-007 §9 and §10, EL-COMP-011 §11, EL-COMP-013 §3 and §4.
- **How the census moves**: not at all in what is proved (956 theorems of 956, 275 of 335 declarations end to end). The corpus states 9 new assumptions, on 9 of its 399 extracted declarations.
- Acceptance: the two test files → exit 0, 240 and 19 passed. Each kind of entry has a program that breaks it. 123 mutants by hand (`foreign-writes.ts`, `reachedInSource`) → all killed. 63 had survived at first; 42 have a row now (90 new declarations in the fixture, three bodies built by hand for what the front end does not build), the other 21 were in branches that did nothing and are gone.
- Two answers of the pass became more exact on the way: a function that only makes a function or a computation is no point, and a local that only a function literal of the same body answers is not given away.
- Regenerated: 66 recordings and 8 goldens (assumptions, the note of `a:realm.4` and the hash only), the DRT pin (8 `tsirHash`, every count as it was, 27604 cases), the verify report and its digest. The corpus Lean is byte-identical, 158 files.
- Losses: a `readonly` tuple that is exported has an entry it does not need, since the TSIR does not say which tuples are `readonly`.
- Runs on the base 2ea997a47: 21 test files (the two of this task, unsound-programs, false-theorems, the register, port and realm tests, verify) → 1363 passed. `node scripts/compare-outputs.mjs --base 2ea997a47` → `107 of 624 programs changed (outcome 1, TSIR 107, Lean 0); 2 new, 0 gone`: the TSIR gains the entries and the new note of `a:realm.4`; the one outcome is `unsound-programs/outside`, whose call table I edited, and differs in source positions. No program is refused that was accepted.

### 2026-12-27T13:12Z · obj-O1-rev-302 · review → in-progress (changes requested)
Judged at 88dfccf3c, tree a7c317894. The rule, the texts and the treatment in the report are right; the search for the ways out misses some, and each miss is a false theorem with no entry.
1. **A module constant that code outside gets on an indirect way has no entry.** With `const a: C = { v: 0 }`, `export function read(): number { return a.v }` and `w = (c) => { c.v = 9 }`, Lean proves `read = pure (.int 0)` by `rfl`, Node answers 0 before and 9 after the caller, and `read` lists nothing (the entry of the call that hands it over is at another declaration, which `read` does not reach). Run for each:
   - a helper of the program hands it over: `hand(a, f)` with `hand = (c, f) => { f(c) }`; the same with an async `hand`; with `{ in: a }` and `f(n.in)`; with `pass(() => a, f)` and `f(mk())`
   - a function literal of the same body: `const k = (c: C) => { f(c) }; k(a)`
   - a helper throws it: `fail(a)` with `fail = (c) => { throw c }`
   - a library member hands it to the callback: `xs.filter(f)`, `xs.filter((c) => f(c))`, `[1].reduce(f, a)` for `xs`, `a` constants
   - by the extraction only (the Lean probe has no model of the member): `xs.forEach(f)`, `xs.map((c) => f(c))`, `m.forEach(f)`; `return later(a)` with `later = (c) => () => c`
   Cause: `#give` acts on a constant or a local of this body and drops a root that is a parameter (of the declaration or of a literal), so no caller learns that its argument left; and `#libraryCall` gives the operands away only where the member is not a built-in.
2. **The same for a value the declaration built**: `ow1 = () => { const c: C = { v: 1 }; return { get: later(c), now: () => c.v } }` has no entry; Node: `now()` is 9 after `get().v = 9`. (With `wrap(c)` in the place of `later(c)` it has one.)
3. **A test row is missing**: `foreign-writes.ts`, `case "if"`, `return this.#stmts(s.then, after)` in the place of the `join` survives. `onlyElse = (o, b, f) => { if (b) { } else { f() } return o.v }` loses its entry with it.
4. To decide, not a false claim: `const g = () => f(); const c = g(); const a = c.v; g(); return c.v - a` has no entry, `gotTwice` has one. The point is the same place twice, so the value counts as got at it. The entry of `f` excludes a function that keeps state; EL-COMP-007 §9 says "every value read after such a point". Either an entry, or a sentence there.
- Needless entries: 25 of 375 taken at even distance over all programs (the two suites of this task left out): outside code can write the value in all 25. The exported `readonly` tuple is acceptable: rare, and too much rather than too little.
- Mutants of the review: 18, 15 killed; `give` that overwrites changes only which way is named; the one of 3; `#give` with `#answered` for `#given` survives and I found no program that shows it: a row, or the branch goes.
- Green on this tree: the two test files of the task, unsound-programs, false-theorems, the register (302 tests), `gen-corpus-lean --check`, step 80-drt-pr, the verify digest, `record-tsir --check` (409).

### 2026-12-27T15:40Z · obj-O1 · in-progress → review (the findings of 13:12Z answered)
- **The search is turned round (findings 1 and 2).** `packages/front/src/foreign-reach.ts` (new) asks of each object whether every use keeps it, and what no rule names gives it away. Uses are edges between places (a local, what a body answers, a new object, what a parameter becomes, code outside), and an object is given away when a way leads out. What a parameter reaches is found once for each function and used at each call of it, also for function literals, for what a closure answers, and for a function a helper is given (`hand(a, (c) => c.v)` keeps `a`, `hand(a, f)` does not). A module constant and a value the declaration built ask the same question; `#give`, `#leave` and the set of given declarations are gone from `foreign-writes.ts`.
- **One difference from the direction asked for:** the fixpoint does not start with every parameter given away. From there a function that calls itself stays given away for ever, as it is its own reason. It is the least set closed under the rules, where every use that is not on the list leads out: the unknown is given away by the rules, not by the start. A row holds each side (`goneByRecursion`, `keptByRecursion`).
- **The price: none.** Over all recorded programs, the two suites of this task left out: 375 entries before, 375 after, the same ones; one note names another function (`viaClosure`: the call that ran the literal, no longer the call in it).
- **False before, each with an entry now.** The reviewer's `.tmp/rev2/run.ts`: 12 of 12 statements that Lean proves and Node contradicts have one entry. Ten of these ways are rows over real Lean and Node in `packages/translate/test/reads-across-foreign-code.test.ts` (29 tests). `packages/front/test/ways-out-of-a-program.test.ts` (125 tests) has 49 objects that leave, each by another way, 22 that every use keeps, and bodies built by hand for what the front end refuses today: each place an expression can be in, each expression that hands its operand on, and writes through another name.
- Finding 3: `onlyElse` is a row. `#given` against `#answered`: both are gone; `own` and `late` of one answer stand in their place, with a row for each and one for an object with both (`ownBoth`).
- Which way the note names: one with the fewest steps, and the export of the constant itself before any other. EL-COMP-007 §9 says so.
- Finding 4: an entry. A call of a function literal is a point of its own at each call (`gotByLiteral`, over real Lean; Node 4 against 0). EL-COMP-007 §9 has the sentence.
- EL-COMP-007 §9 has *What keeps a value*, the list of uses with the rule for everything else. Same revision and CCR, as neither is on `main`.
- Four notes of the front test changed: three constants say who gives them away and not that a literal does, and `getsMany` names the library call. No row was removed.
- Mutants, by hand: 120 of the new file and of the changed lines, 47 survived the first run. 41 have a row now, 6 were in branches that did nothing and are gone or simplified; all are killed. Not run again: the 123 of the last entry whose lines did not change.
- Regenerated: `record-tsir --all`, the goldens, the verify report and its digest → nothing else changed; the corpus Lean is byte-identical (158 files). The DRT pin does not move, since no `tsirHash` does.
- Evidence, on this tree: 22 test files (those of the last entry and the new one) → 1498 passed. `node scripts/compare-outputs.mjs --base 34231f24f` → `3 of 626 programs changed (outcome 1, TSIR 3, Lean 1); 1 new, 0 gone`: the fixture of the test over Lean, which has new declarations, and the notes named above in two others. `npx tsc -p packages/tsconfig.json` → exit 0. `check-plan --touches-diff T-P6-302` → 111 paths, all inside.
- Filed on `main` (47d032e41): O1, the exported tuple; O6, `{ get: made(o) }` that Lean rejects.
- Next: the same reviewer. On the merge after tsir/0.20 the recordings are made again.

### 2026-12-27T14:20Z · obj-O1-rev-302 · review → in-progress (second look, changes requested)
Judged at bcd13f3d5. The findings of 13:12Z are answered, finding 4 and its sentence in §9 included, and the turned search is right. The least set is right too: with every edge there, a real leak is a finite way. Two edges are missing, each a false claim with no entry (Lean proves it by `rfl`, Node contradicts it).
1. **What a function hands to its function parameter at a position past its own number of parameters.** `x1 = (f: (n: number, c: C) => void) => { f(1, a) }`: `read` is 0 in Lean and 9 in Node once the caller writes `c`. `Reach.#anyone` marks the positions `decl.params.keys()`, which are those of the declaration; the position is one of the call of `f`. The same with a third operand, through a helper (`help(1, f)`, `help4(f)`), inside a callback (`xs.reduce((s, x) => f(s, x, e), 0)`), in a `finally`, for an optional `f`, in a generator (`yield* f(1, a)`). 88dfccf3c had an entry for the direct call.
2. **A value the declaration built and binds with `for..of`.** `p1 = () => { for (const c of [{ v: 1 }]) return { get: () => c, now: () => c.v }; return undefined }` and `p2 = (h, f) => { let t = 0; for (const c of [{ v: 1 }]) { h(() => c); f(); t += c.v } return t }`: 1 in Lean, 9 in Node; also over `mk()`. `#bindAll` gives a home to a `let` only. With the list bound to a name first there is an entry.
3. Test rows: one for each of 1 and 2; and one for a spread that shares its parts (`{ ...n, ...(b ? { in: { v: 1 } } : {}) }` with `n = { in: a }`), as `keep` → `look` for `spreadMerge` survives.
4. Small: `const mk = () => { const c: C = { v: 1 }; return c }; const c2 = mk(); f(); return c2.v` has an entry it does not need, and none when `mk` is a function of the module. Repair it or name it as a loss.
- The next commit of this branch closes 1 and 2 (10 lines); with it every program of the review has the entry it needs and the 365 front tests stay green. It has no rows yet: take it, or write another.
- Programs: 85 ways out and 25 uses that keep, extraction only, 8 statements over real Lean and Node; mutual recursion, recursion through a callback, swapped parameters and a function with no source come out right on both sides. Programs with no code outside have no entry.
- 15 mutants: 11 killed. Survived: the positions of 1; the spread of 3; `#handTo` left out where the position is `null`, and the answer of a callback not added to the result in `#libraryCall` (no program of the review tells them apart: a row, or the branch goes).

### 2026-12-27T15:10Z · obj-O1 · in-progress → review (answers to 14:20Z)
- **1, taken as proposed** (ec508d529): a function parameter that code outside gives is handed over at every position. Rows: `goneAtTwo`, `goneAtThree` (inside `reduce`), `goneAtTwoByHelper`, `goneInFinally` leave, `keptAtTwo` stays; over real Lean `readSecond` (0 in Lean, 9 in Node after the write).
- **2, answered for every binding, not for `for..of` alone.** The question was "does the declaration build this value?", and a form that `valueShape` calls opaque (`xs.reduce(f, init)`) was answered with no, so `const c = [1].reduce<C>((_, n) => ({ v: n }), { v: 0 }); h(() => c); f(); return c.v` was a third false claim with no entry. It is turned round (`Reader.#isNamed`): a local and the variable of a `for..of` are an object of the declaration, unless the value is only what another name holds, a part of it, or the answer of code outside, whose call has its own entry. The other binders: a destructuring is a `let` of the whole value and of its parts; a caught value and a parameter of a literal always have a root; a default is a `let` of a choice. Rows: `builtInLoop`, `…ByCall`, `…Kept`, `…After`, `builtInPart`, `builtInTuple`, `builtInReduce`, `builtInFind`, `builtInMap`, `builtInOr`, `builtByDefault`, `builtLater`, `builtByOne`, `builtForCallback`, `builtToEach`, `gotGone`, `ranGone`. Over real Lean: `builtInLoop`, `leftInLoop`, `builtInReduce`, each 1 in Lean and 9 in Node, each with its entry now. EL-COMP-007 §9 has the paragraph.
- **3**: `goneMerged` is the spread that shares its parts. `#handTo` at the position `null` has a row, `builtToEach`. The answer of a callback in `#libraryCall` is gone: the callback is an operand, what it answers is in it, and each operand is in the result already.
- **4, repaired** (one line): what a literal builds, its caller has as what the call answers, as for a function of the module, unless another body gives it away. `madeByLiteral` has no entry, in the test over Lean too; `madeByLiteralGone`, `madeByLiteralKept` and `madeThenGone` keep theirs.
- Mutants by hand: 17 of the changed lines, all killed by the two front test files. `.some` for `.every` over the sources of a call made no difference (code outside among them has the entry of the call), so the simpler `includes` is there.
- Evidence, on this tree: `npx tsc -p packages/tsconfig.json` → exit 0; the 22 test files of the last entry → 1530 passed; `node scripts/record-tsir.mjs --check` → the recordings are what the front end gives; `node scripts/compare-outputs.mjs --base bcd13f3d5` → `2 of 626 programs changed`, the two fixtures of these tests, which have new declarations. No entry of another program came or went. Programs lost: none.
- Next: the third look, difference bcd13f3d5 to here. After O5 and T-P6-352: rebase, the recordings again.

### 2026-12-27T15:25Z · obj-O1 · rebased, status review
- The ten commits up to 4938d3eac are one commit, rebased onto 7bcc29db7 (O5 slice 3, over T-P6-352 at fcc25970b). No line of source changed in the rebase: the conflicts were the change rows of three specs, the reports and the recordings. `spec/README.md` is 1.440, EL-COMP-007 1.52, EL-COMP-011 1.23, EL-COMP-013 1.30.
- Made again for `tsir/0.20`: `record-tsir --all` → 69 written, 5 dropped; the goldens → the same 8; `ts-lean drt --profile pr` → PASS, 27604 cases, 8 `tsirHash` moved and no count; `ts-lean verify --gate` → pass, the report and its digest. `gen-corpus-lean.mjs --check` → 158 files byte-identical.
- `node scripts/compare-outputs.mjs --base 7bcc29db7` → `109 of 634 programs changed (outcome 1, TSIR 109, Lean 0); 3 new, 0 gone`: the entries and the note of `a:realm.4`; the one outcome is `unsound-programs/outside`, whose call table this task edits. No program is refused that was accepted.
- `npx tsc -p packages/tsconfig.json` → exit 0. 27 test files (the two of this task, the one over Lean, port, realm, externals, async, unsound-programs, false-theorems, construct-coverage, the register, verify, report, the layers) → 1124 passed, 1 failed: `vitest-projects` (d), the two lines of `SPAWNING_TESTS` that come with the last commits of T-P6-352.

### 2026-12-27T15:50Z · obj-O1 · four rules of the repository that the rebased branch broke
- `packages/tsir/test/spread-calls.test.ts` was red: 13 calls of `foreign-writes.ts` spread a list of the size of the program into a call. `join`, `rootsOf` and `union` take a list. `packages/tsir/test/form-migration.test.ts` and `rest-migration.test.ts` were red: the golden of `apps/evaluator-kernels.ts` has the entry `a:unwritten.ERROR_CODES.1`, which the documents from before it cannot have; it is left out there as the seventh and eighth realm assumptions are (`withoutLaterAssumptions`). No test of the first look ran these files.
- `record-tsir.mjs --check` → 420 recordings are what the front end gives: no answer changed. 10 test files, the guards and the two of this task among them → 466 passed; `npx tsc -p packages/tsconfig.json` → exit 0.

### 2026-12-27T15:45Z · obj-O1-rev-302 · the rebased branch: approved at cd7bf23f6
- 460582eb9 changes the same 2825 lines of source, tests, scripts and Lean as 4938d3eac, which was approved. cd7bf23f6 passes lists where it spread them, in the same order, and the two migration tests leave out `a:unwritten.*`.
- Leaving them out is right: the entries are statements of the module, and the older fixtures were written before them. Only that prefix is left out. With a wrong name planted in the golden of `evaluator-kernels` the two tests stay green, and `gen-tsir-goldens.mjs --check` (step 72) fails; `reads-across-foreign-code.test.ts` pins the rule. `check-regeneration.mjs` does not see it, for the Lean text has no entry.
- Evidence: the three files that were red and `reads-across-foreign-code.test.ts` → 321 passed; step 72 passes.
- An entry that is not needed: `const c = ap(() => ({ v: 1 })); f(); return c.v`. What `ap` answers was just built and no code outside holds it. The entry assumes more than it must, and no value is wrong.
- `divergences.json` is not in the commit: the pr run wrote its profile over the nightly one, which is the file that is kept (4edc4afa9).
- Next: the merge after O5, T-P6-352 and slice 3 of O5. The gate then runs the whole suites of front, tsir and translate, since lists of single files missed the three.

### 2026-12-27T18:20Z · obj-O7 · the cost of the walk over calls, and an entry that was missing; status review
- What a function runs and what it keeps is the least answer that agrees with every call, found once for each body (`#foreignOf`, `keeps`). A chain of functions that answer one another no longer needs a stack of its length (`summary`), and the rounds of `Reach` alternate. No answer changed: `compare-outputs --base 6237a273e` → 0 of 638 programs, `record-tsir --check` → equal, random call graphs with cycles old against new → 0 differences.
- A false result, repaired: the parameters a function literal calls are those of the declaration it is in, and were looked up in the operands of the literal's own call. `own = (f) => { const g = (n) => { f() }; g(1) }` was held to run nothing outside. A literal made in the same call has the caller's parameters; one that another call made (`const g = make(f)`) is taken to be given code outside, so `make(nop)` gives an entry that is not needed.
- Tests: `foreign-calls-in-cycles.test.ts`; 15 rows and one without an entry in `packages/translate/test/reads-across-foreign-code.test.ts`, each in Lean against Node.

### 2026-12-27T21:00Z · obj-O1-rev-262 · gate of the train, review → done
- The code was approved by obj-O1-rev-302 at cd7bf23f6. Two rules of the repository were red in the first gate and are repaired here: front hygiene in `packages/front/src/foreign-writes.ts` (a loop's kind is compared by exclusion, one word of a comment), and `ways-out-of-a-program.test.ts` extracted in a `beforeAll` (now `memoInTests`). Neither is meant to change what the front end gives; step 72 and `record-tsir --check` of the gate judge that.
- **Repaired in the train**: the whole front suite showed a cost that grew with the square and the cube of the program (`scale-sweep`) and literals of parameters without an entry. obj-O7 repaired them in three commits (answers inside a call cycle, the literals, one way from a stored value to all names of the object). I read each, probed literals that are missing, made and passed in, and compared the ways out with the old definition on 150,000 random graphs with other seeds than the test's: none is missed. In random graphs the new search can find one way out more than the old one, which can only add an assumption.
- Two empty constants of `foreign-writes.ts` are typed read-only (`src-memo-order`).
- **Gate of the train** (T-P6-344, T-P6-299, T-P6-302, T-P6-262, T-P6-322 in one branch, `node scripts/gate.mjs`) on 83e52ed82: 29 checks green, tree 91362bf10. Suites: front 12421, translate 5022, tsir 2394, cli 1095, drt 759, smt 365 passed. Not run here: the full `pnpm check`, which the sentinel makes after the merge.
