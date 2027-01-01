---
id: T-P6-831
title: "The comparison with Node runs out of 8 GB of memory on 19 calls that qadi's own tests make of `childrenOf`, and then says nothing of any function"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2027-01-01T14:42Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "tests/census-against-node.test.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/report.ts"
  - "packages/drt/test/**"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/pipeline/own-calls.ts"
  - "packages/cli/test/**"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/**"
  - "spec/behaviors/**"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "scripts/lib/census-against-node.mjs"
  - "scripts/tsl-census-against-node.mjs"
  - "spec/components/009-drt-encoding.md"
  - "docs/cli.md"
  - "spec/changes/CCR-EL-844.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: CCR-EL-844
---

# T-P6-831 — drt runs out of memory on calls of a project's own tests

> **Filed 2027-01-01** by obj-O7, on the order of the coordinator. obj-O7 takes it after T-P6-827 and before T-P6-828.

## What was seen
`compareProjectWithNode` on qadi's core (pinned e0365e0d, ts-lean 90a980378) ends with "JavaScript heap out of memory": with 2 GB and 1000 cases, with 10 GB and 200 cases. One function at a time, the others pass and `childrenOf` of `Policy.ts` ends at 8 GB. Without the 19 calls that qadi's tests make of it, its 200 drawn inputs are compared and are equal. So the 19 calls are the trigger. They are the inputs that real users give.

## Not known yet
Where the memory goes: in drt's encoding of the argument (a value that holds itself, or a shared part that is written out again and again), in Node, or in Lean.

## Instructions
1. First only the cause, with a number for each of the three places.
2. If our encoding writes shared parts again and again, it is the kind of fault that T-P6-450 repaired for large tuples: ask a4acaf9379d5cf3d7 before building.
3. Whatever the cause: drt ends with a clear "not compared" for such a call, and never by running out of memory.
4. The number of calls left out stands in the report, by function.
5. Afterwards compare `childrenOf` with its 19 calls, and the whole core of qadi in one run.

## Handoff

- **2027-01-01T14:42Z — obj-O7, the cause (instruction 1).** It is drt's encoding, and no shared part is written twice.
  - **Encoding.** One of the 19 calls (the 14th) gives a `Not` whose child is itself. `encodeAtPath` in `packages/tsir/src/value.ts` walks a value of a declared type and never asks whether it is inside the same object already, so it does not end: 1.2 GB were full after 70 s and 3 GB after 109 s, in `makeCase` alone. The two encoders for untyped values have had that check all along ("a cyclic value has no tsl-value/0 encoding").
  - **Two more calls are large and end:** an `AnyOf` with 250,003 and one with 500,002 objects, 1.25 million parts each. Each takes 2.7 s, 350 MB and a request of 24 MB. The other sixteen have at most 13 parts.
  - **Node and Lean** were never asked: the cases are made before the first request. What the two large calls need there is measured with the repair.
  - It is not the fault of T-P6-450. But a value of 40 levels that each hold the level below twice is written out 2^40 times, so the repair needs a limit for that as well.
  - A call that has no encoding is dropped without a word today (`givenCases` in `packages/drt/src/run.ts`), so instruction 4 is a fault of its own.
- **The repair (obj-O7, branch `tsl/T-P6-831`).**
  - The encoder of a typed value refuses an object inside itself, as the two others do, and every encoder refuses a value of more than 4,000,000 parts (`PART_LIMIT`). Such an argument is no case; such a result of Node is `outside` as `node-size`, and never a difference.
  - Every call that is left out is counted for its function with its reason (`own.left`), also one that could not be copied out of the test, which the recorder dropped without a word.
  - **The whole core of qadi runs in one go** (200 cases per function, seed 0x5eed4050, on T-P6-825 and T-P6-827): 2 minutes, at Node's own limit of 4 GB. Of 147 values 144 are equal, none differs and 3 cannot be run (two regular expressions and a list of functions). 24,557 cases, 23,014 equal, the others outside.
  - `childrenOf`: 214 cases, all equal; 14 are own calls, with both that have 1.25 million parts. Of the calls that could be copied, 1 holds itself, 2 are not of its type, and the others are equal to another case. 71 more could not be copied.
  - What this shows of qadi's tests: 23,784 calls in all are too deep to be copied and 23,004 hold a function or a symbol, most of them calls of `not`, `permitWhen` and `rules` that build chains. They are counted now and not compared.
- **Why the real calls were lost (obj-O7, order of the coordinator).** The numbers of the entry before, "too deep" and "a function or a symbol", named the wrong cause.
  - Of the 46,788 lost calls 36,782 held OUR stand-in for a package: the recorder gave the tests a dummy for `effect`, so an argument made with a schema was no value. 10,000 held a real function, all of one function; 6 were only too deep; no call held a symbol. And what an `it.effect` returns (929 of qadi's tests) was never run.
  - Repaired here: a test gets the project's own `effect` and `fast-check`; an effect is run under effect's test clock; tests run after their file was read; a constant of a module is recorded inside its own module too. Different calls taken: 1,325 of 62 functions before, **6,264 of 113 functions** now, of 121. (That two recordings are the same was not proven then: see the last entry.)
  - **The whole core again, with these calls:** 144 of 147 equal, none differs; 29,202 cases, 27,638 equal; 5,775 own cases, 5,752 equal, the others outside.
  - **No real call compared, though tests make some:** `fieldsClause` (it takes a function), `classifyEnforcementError` (12 calls) and `errorCode` (2), which take error objects: Node's structured clone keeps of an error its message and not its fields. This belongs to the first step of T-P6-828.
  - Seven are called by no test: `isDenyingTrace`, `mergeFirst`, `mergeUnion`, `permissionKey`, `isEqualityLiteral`, `isRequired`, `mayHoldNonFinite`; the last three stand behind `RenderablePredicate.test.ts`, which cannot be loaded to its end. All but `mayHoldNonFinite` are compared on drawn values.
  - **Too deep is Node's limit:** its structured clone writes some 3,700 levels of a `Not` and reads back 2,500. 31,044 of the calls looked at are deeper, in 9 functions, nearly all in four that walk a tree. A copy without recursion brings none back alone, as the arguments pass the same clone once more on their way to the program's thread (1,200 to 2,400 records). (The numbers of this point are corrected in the next entry.)
  - Counted and not looked at: 24.9 million calls after the first 200 different or 10,000 calls of a function.
  - **The three that cannot be run:** `CURSOR` and `SUPPLEMENTARY_PLANE` are regular expressions, `mayHoldNonFinite` gives back a function; none has a written form.
- **The five points of the coordinator (obj-O7, branch head e944c501c).** The numbers of qadi in this entry are replaced by the next one.
  - **One more fault of ours found:** a package that was really loaded (`fast-check`) still got the stand-in for what it needs itself (`pure-rand`), so drawn values in qadi's tests were wrong, many of them without end. Now only a file of the project gets a stand-in. Different calls taken: **10,732 of 116 functions**, of 121; `RenderablePredicate.test.ts` is read to its end.
  - **The whole core again:** 144 of 147 equal, 0 differ, 3 not run; 33,130 cases, 31,395 equal; 9,703 own cases, 9,509 equal, the others outside; 873 more own calls are equal to another case. Left out: 25,619,029 after the cap, 10,721 with a function, 1,420 too deep, 140 not of the type, 18 that hold themselves.
  - **The cap** is in the reason itself: "not looked at, after the first 200 different or 10,000 calls".
  - **Stand-ins per project:** compare-versions and luxon have no test files in the pinned copy, so no own calls. std-semver (24 files) gets one only for `@std/assert`, tempo (70) for `vitest`, zod (58) for `@jest/globals`: the test frameworks. No call in the three holds one, and no verdict of the library census moved. The report names the modules and, per function, the reason of every call left out; a call with a stand-in has a reason of its own. It also says how many functions handed to a framework ended with an error (34, 1, 69; qadi 73): what they would have called later is not known.
  - **Equal on drawn values only**, and named so in the report: `fieldsClause` (every call holds a function), `classifyEnforcementError` (12 calls with an error object, left out as not of the type, since the copy loses the fields of an error), and `isDenyingTrace`, `mergeFirst`, `mergeUnion`, which no test calls. `errorCode` has one own call that was compared and 12 that were not.
  - **The versions** are those of qadi's lock file, also at the pinned commit: `effect` 4.1.2, `fast-check` 4.10.2.
  - **No test writes outside or uses the network.** Node itself now refuses it: the recorder runs with its permission model, which allows reading and one file to write, the result; no program, no worker. A test shows it for a write and for a program that go round the stand-ins. Node refuses connections from version 25 on (tried by hand on 26). On Node 22 only the stand-ins for `fetch`, `WebSocket`, `EventSource` and the network modules stand in the way, and packages that are really loaded are not covered by them; in the two packages only `effect`'s `TestSchema` (`node:assert`) and `httpApiScalar` (`node:fs`) import a module of Node.
- **Open point: deep values (a slice under this objective after T-P6-828, by the word of the coordinator; no task of its own).** 1,420 calls in 5 functions are too deep for Node's structured clone, not 31,044 in 9: the rest came from the fault above. `childrenOf` 1,415 (3,589 to 5,003 levels), `hasAttribute` 2, `flattenPermissions` 1, `roleNames` 1 (100,000 levels), `exceedsJsonDepth` 1 (60,000).
  - **Node answers all 1,420**, and none ends with a stack overflow; so it is worth building. Four of the five functions are given such a depth on purpose by qadi's tests.
  - How: the program's thread gets the arguments as text and reads them with our decoder, which uses no stack. Whether Lean answers at 100,000 levels is not measured.
- **Open point: what the copy of a call loses.** Node's structured clone drops without a word the fields of an error, symbol keys, hidden properties and the class of an object. Both sides then run on the same copy, so the comparison is right, but the input is not exactly the one of the test. First step of T-P6-828.
- **Copies that lose something, and one more fault of ours (obj-O7).** The numbers of qadi here are the valid ones.
  - **The fault:** the recorder told calls apart by the bytes of Node's copy, and Node writes one value in several ways. Equal calls were kept twice, and which ones depended on the run: two recordings gave different calls for `grantsWhole` and `groupByHead`. Now the values tell them apart. Five recordings in a row are the same, and two reports of the whole core are byte-identical.
  - **Not exactly the input:** a call whose copy lost the class of an object, a symbol key, a hidden property, an accessor, the fields of an error, or that an object cannot be changed, is counted and named as "compared on a copy that is not exactly the input" (`own.inexact`), in the first line, for each function and on the page of the census. The repair is the first step of T-P6-828.
  - **qadi:** 10,750 different calls of 116 of 121 functions; 1,129 of them are such copies, so 9,621 are exact. The run compared 9,863 as cases of their own and 761 as equal to another case, 1,109 of them on such a copy. All own calls of `isAllowed` and `encodeDecision` are such copies.
  - **The whole core:** 144 of 147 equal, 0 differ, 3 not run; 33,290 cases, 31,555 equal; 9,863 own cases, 9,669 equal, the others outside.
  - **Left out:** 25,617,128 after the cap, 10,721 with a function, 2,542 too deep, 110 not of the type, 18 that hold themselves.
  - **Too deep:** 2,542 in the same 5 functions, 2,537 of them of `childrenOf` (up to 5,003 levels). Node answers all 2,506 that the recorder itself meets as too deep. The other 36 show only when the copy is read back; Node's answer to them was not measured.
  - **In the libraries:** tempo 301 of 4,277 calls are such copies, zod 8 of 871, std-semver none (counted before the repair of the fault above; the census page has what was compared).
  - **The limit under Node 22:** Node refuses a connection only from version 25 on. Under 22 the stand-ins are the only wall for the network, and they do not cover the packages that are really loaded.
- **A fixed limit for the depth (obj-O7, 8916666b8).** A call was kept as deep as Node's own copy reached, some 2,500 levels. That end moves with the code around the copy (the same tests gave 10,750 calls and 10,749) and with the release of Node. Now a value of more than 1,000 levels is left out and the reason names the number. qadi's recording is now 10,785 different calls of 116 functions, 1,129 of them not exactly the input, and 4,008 left out as too deep or too large. These three numbers replace those of the entry before; its numbers for the whole core are measured again.
- **The two numbers 1,171 and 1,129 (obj-O7).** No call holds two reasons: each is counted under the first one found. 771 objects without a prototype, 257 `Deny`, 143 `Allow` and 12 others, 1,183 in all, are counted when a call is first met. In 54 of them a test makes the same call later with an exact input, and then it counts as exact. At the end: 717, 257, 143 and 12, which is 1,129. All of this is from before the first step of T-P6-828.
- **Design of the slice "deep values" (the open point above), accepted by the coordinator with five conditions.** The call that the test itself makes is the real one for Node, and its answer is taken there. No task file of its own; it comes after T-P6-828.
  1. The input for Lean is written down before the call, the answer right after it. If the arguments look different after the call, the call is not compared; it is counted and named, since the function or its caller changed them.
  2. One copy stays: what Lean gets is still read from the real arguments. Where the reading leaves something out (a class, a missing prototype, a hidden field), the report still says so. Only Node's side becomes exact.
  3. Where Node can also answer from the copy, both answers are compared once. A difference is a finding of its own (the answer depends on what the copy loses, or on time, chance or state) and never counts as equal.
  4. A call that throws, or that ends by a promise, is recorded as such with its error, by the same reader as T-P6-828. A call made while the test had a stand-in for a library is not counted as real.
  5. It is shown that it can fail: one hand mutant in the Lean side or the recorder for class, one for depth, one for a changed argument.
- **Why "too deep" was 2,542 and is 4,008 (obj-O7, measured with a recorder that names the depth of each).** All 4,008 are deeper than 1,000 levels. None is too large with fewer levels, now or before: the reason names both since Node gives one error for both, and in qadi the second never happened.
  - **Before:** 2,507 that Node's copy could not hold, and 35 that it could write and not read back: 2,542.
  - **Now:** the same 2,507, and 1,501 more, all of `childrenOf`.
  - **Where the 1,501 were:** before, 91 calls of `childrenOf` deeper than 1,000 levels were kept (35 of them are those not read back) and took places among its first 200 different calls. So the recorder reached the cap sooner, and the later calls stood under "not looked at, after the first 200 different or 10,000 calls". They were counted there, and nowhere as too deep. Now the recorder looks further, 1,501 fewer calls stand under the cap, and `childrenOf` has 35 more calls that are kept.
- **The review (ab8aa09ce4c03d8c2), five findings, repaired in c1d3c0de7.**
  - Two kinds of different calls were taken for one: texts with a lone half of a surrogate pair, and errors with another `cause`.
  - A read-only or fixed property, a frozen `Map`, an extra property of a typed array or a boxed text, and a view of a larger buffer are counted as not exactly the input. So is a field that the parameter's type does not declare, at any depth.
  - A field that the type does not declare could hold up the run without end. Each walk over a value of Node ends now.
  - An argument that the program does not declare as written and that is too large after the call is a difference, and a change that is certain is told beside a result that is too large.
  - One more of ours, found with them: a thrown value without a type that was too large was called a difference; it is outside (`node-size`).
  - qadi's recording is now 10,790 different calls of 116 functions, 1,134 not exactly the input; the undeclared fields are counted in the run only, not in these 1,134.
  - In the second reading: a list with a further own key, or with a hole, was not counted as a changed copy. Repaired in 39cb15dff, with its rows.
- **Node 22 (the reviewer's wish).** There the recorder has no second wall in front of the network: only the stand-ins for the packages stand before it.
- **Yes of the reviewer (ab8aa09ce4c03d8c2) for 59df13d8e.** Rebased on main: ef85ac3ae, all patches the same by `git range-diff`. The nine quick checks are green on it.
- **Runs.** On 39cb15dff: `packages/drt/test` whole and seven more files, 1,274 green and one red, a row of `not-begun.test.ts` with a limit of 400 ms at a load of 90; its file is green alone, 17 of 17, and the task does not touch it. The census of the outside projects adds "not exactly the input" to `format` of semver (48) and `timeRegexSource` of zod (8), and moves nothing else.
- **qadi core on that source, two runs, the same file:** 144 of 147 equal, 0 differ, 3 not run; 33,325 cases; 9,898 own cases, 9,704 returned equal; 1,120 compared on a copy that is not exactly the input; 4,008 calls too deep.
- **The reviewer's conditions for the landing:** `packages/drt/test`, the suite of `packages/cli` with `libraries-against-node`, the census of the corpus and `static-steps` on the joined head.

### 2027-01-01T20:45Z · obj-O7-rev-421 (reviewer) · review → done (37ec78530)
- **Status:** the head still said `claimed`. The author's note above says that it is built and read, so this entry takes both steps.
- **Read:** the eight commits up to 4eef8174f, without a finding left. In 37ec78530 they are a9f4eaa5a to 4a9de38c4, each the same patch by `git patch-id`.
- **Gate of landing place 2 on 37ec78530** (tree d0b4b4519, 35 commits on main 970348c4a), 2027-01-01, 20:54 to 21:44 local time: green, 35 checks; I read its log. The numbers are those that the landing place reports: front 416 files, 24,249 tests; tsir 64 files, 2,774 tests, kept from a91bf5add, the same patches before the rebase; translate 470 files, 5,930; cli 130 files, 3,198 and 1 skipped; drt 52 files, 1,143 and 1 skipped; features 15 files, 231. Nobody looked up which two tests are skipped.
- **Red on the way, as reported:** four files by their time limit alone, at a load of 77 to 207 (changed-built-in-table, syntax-against-node, another-program, unlinked-names); each green in its repeat.
- **The conditions of my yes are met:** the whole suites of drt and cli, `static-steps` and the census of the outside projects are green in that gate, and the census file is the one that I read.
- **Not run by me:** the whole suites, the gate, types and lint. **Not run by anyone for this landing:** `pnpm check` (the sentinel, §9.2); Stryker.
