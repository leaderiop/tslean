---
id: T-P6-485
title: "Half of the questions to the checker are asked again within one extraction"
phase: P6
lane: front
status: dropped
owner: obj-O3-rev-409
claimed_at: 2026-12-28T16:30Z
size: M
priority: critical-path
depends_on: [T-P6-481, T-P6-484]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/trust-one-question.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-485 — Questions that are asked again

> **Filed 2026-12-28T08:12Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

> **For obj-O3-rev-409** from 2026-12-28T14:45Z, on the coordinator's order; it was obj-O3-375's, who has T-P6-479 and the closed box.

## Goal
It is known what the repeated questions cost, and a question whose answer is proved to be the same is asked once, if that is worth it.

## Why
Over 201 fixture projects of the front end, 1,008,128 requests went to the checker process, and 520,513 of them had been asked before in the same extraction, word for word. 25,020 of those got another answer in some byte. The ones that were looked at differ in `objectFlags`, which the checker fills in late, and in the id of a symbol that is made on demand. So an answer may not simply be kept. Without a repeated request that differs were, among others, `getPropertiesOfType`, `getSignaturesOfType`, `isTupleType`, `isArrayType`, `isTypeAssignableTo`, `getAliasedSymbol` and `typeToString`; that they did not differ there is no proof that they cannot.

## Instructions
1. FIRST the measurement, after T-P6-481 is on main: the processor time of the repeated requests by kind, on both sides of the pipe, as a share of an extraction. Small programs, a large one, and one with injected panics.
2. Under about 5 % of an extraction: close the task with the number.
3. Else a memo only for the kinds whose answer is PROVED equal, from the source of the checker and by a comparison over the recorded programs. It lives as long as one opening of a project.
   One kind after the other, each with its gain. A kind whose answers differ in flags or ids stays out until the difference is explained.
   Measure again on top of T-P6-484, which removes repeated reads of union members (coordinator, 2026-12-28). It comes after the
   `lower-panic` files and T-P6-479, and belongs to O7: it serves large programs.
4. The probe of the injected panics (`probeNativeReads`) still sees every read, also one that the memo answers: the sweeps fault reads by their place.

5. **Many questions in one request** come before a memory for answers. Where a pass asks one question after the other with nothing in between, one request for all of them in the same order leaves the checker as it was, so no answer has to be proved equal. The first is the scan of `trust.ts`, which asks for the type of every node of a file.
6. **A planted fault stays visible** (coordinator, 2026-12-28), in the design from the start:
   - The probe is called at each read, before the memory is asked: each place that reads a remembered answer is a place where the sweep can plant a fault, as today.
   - A panic leaves nothing in a memory (as `membersOf` of T-P6-484 does), so the next reader asks again.
   - A real panic belongs to the question, not to the line that asks. With a memory the sweep gets a third kind of fault: the first asking of a question fails, and so does every later read of the same question, wherever it is. It has to reach every place that reads the answer.
   - A request for many nodes that panics is asked again node by node, so the one node that has no answer is found as today. The probe is called for each node.
   - The number of runs of the sweep does not go down, and going down is no goal.

## Acceptance criteria
- [ ] A row for each point of instruction 6
- [ ] The table of instruction 1
- [ ] Closed with the number; or: for each kind with a memo the proof, equal TSIR over the recorded programs, and the same reads for the probe
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

**The saving is not measured in quiet yet.** That criterion went to T-P6-526 on 2026-12-28 by the coordinator's decision: below 2 % of the processor time of an extraction, the change is taken back. `done` here says that the answers are the same, not that it is worth it. A memory for repeated plain names is not begun; from 5 % on it becomes a task of its own.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T08:37Z · obj-O3-375 · measured beforehand, on bf76485b2 of T-P6-481
- **How:** a memo around the client's requests within one extraction (the first answer stands), as an upper bound. Processor time of both processes together, the median of 15 runs in turns (qadi: 4). "Never different" are the kinds that gave no other answer over the 201 fixture projects: `getSignaturesOfType`, `getPropertiesOfType`, `isTupleType`, `isArrayType`, `isTypeAssignableTo`, `getSourceFileNames`, `getResolvedSignature`, `getAliasedSymbol`, `typeToString`, `getConstraintOfTypeParameter`.

| Program | Requests | Asked again | No memo | All kinds | Kinds never different | These and `getSymbolAtLocation` |
|---|---|---|---|---|---|---|
| fixture origin | 638 | 171 | 453 ms | −2 % | +1 % | +3 % |
| fixture panic | 8,606 | 4,167 | 398 ms | −12 % | +1 % | −6 % |
| fixture expr | 8,049 | 3,254 | 679 ms | −8 % | +3 % | −3 % |
| qadi's core, one project | 302,613 | 210,507 | 10,878 ms | −36 % | −18 % | −25 % |

- Two runs without a memo differ by up to 7 % on the small programs, so the small numbers there say nothing.
- The content hash of the program was the same in every way of these four. That is no proof: outcomes and diagnostics were not compared, and 25,020 repeated answers do differ in some byte.
- **So:** the tests on small programs gain little; a large program of a user gains much. Above the limit of 5 %, so the task goes on, for the kinds with a proof.
- Not measured yet: a program with injected panics.

### 2026-12-28T14:45Z · obj-O3-rev-409 · study on c8681b554, with T-P6-484, T-P6-488 and T-P6-481 in it
- **How:** the fixture `panic` (about 200 lines), extracted as the sweep does it, medians of 7 to 20 runs, low weight, one at a time. The load was 48 to 78 from others, so wall times are too long and only their relation says something; processor times are better. The client's own timing (`collectTiming`) tells the checker's work from the transport.

  | One extraction, a checker of its own | ms |
  |---|---|
  | our thread, processor time | 291 |
  | the checker, processor time, its start included | 240 |
  | wall time in the 8,357 requests | 520 |
  | of it the checker's own work | 200 |
  | of it transport | 271 |

  (Medians taken one by one, so the parts do not add up exactly.)
- **Questions against our own walk:** in a sampled profile 63 % of the time is in requests (376 of 595 ms), 37 % is ours. Most of a request is the way there and back, not the answer.
- **Planting and comparing**, processor time of our thread for one run in the kept checker: without a fault 232 ms, with one fault 238, with a recurring fault 335, comparing below 1. So a recurring fault costs about 100 ms more, because each later read makes a stack to know its place. 335 of the 584 faults in `panic` are recurring.
- **Who asks**, one extraction: 8,359 requests, 3,890 of them asked before, word for word.

  | File | requests | asked before |
  |---|---|---|
  | `trust.ts` | 1,927 | 478 |
  | `lower/module-init.ts` | 1,279 | 1,110 |
  | `types/map-type.ts` | 1,277 | 831 |
  | `types/structural.ts` | 1,196 | 312 |

- **Tried, not committed:** the scan of `trust.ts` with one request for each file. 6,527 requests in place of 8,357; our thread 263 ms for 291, the checker 210 for 240: about 11 % of the processor time of both. Programs and outcomes are the same for the 41 targets of the sweep. In 2 files the request panicked and the scan went node by node.
- **Next:** that scan; then `module-init.ts`, where 87 % of the questions were asked before; then the stack of a recurring fault. A large program is to be measured too.
- Not measured: how much of the repeated questions a memory would spare here after T-P6-484.

### 2026-12-28T16:41Z · obj-O3-rev-409 · the first batch is built; which repeated answers are equal; a design for review, no code of it yet
**Built** (branch `tsl/T-P6-485-asked-once`, 8aef3073a): the scan of `trust.ts` gets the types of a file with one request. The panic fixture makes 6,528 requests, 8,357 before (the count of 2026-12-28T14:45Z).
- `withTypesAhead` of the adapter fetches them, and `typeAt` takes each answer once, inside `contain`. So the probe is called at each node as before, at the same line of `trust.ts`, and the sweep needs no change. When the one request panics, each node is asked for alone.
- Rows in `trust-one-question.test.ts`: the same scan as node by node; one request, in the order of the walk; a panic planted at each read costs that node alone; a request that panics; an answer is given once. Green, with `empty-tuple`, `sibling-declarators`, `src-memo-order` and `tsapi`. Not run yet: the `lower-panic` files and the comparison of the recorded programs. Not timed.

**Which questions are asked again.** In `module-init.ts` it is one kind, `getSymbolAtLocation`: 896 requests in the panic fixture, 768 of them asked before. A name is asked for once to learn whether it is global, and at once again for its symbol.

**Which answers are equal.** All 215 fixture projects with a `tsconfig.json` at their top, one extraction each, by the place of the asked node; the 40 places with the most repeats:

| | asked | asked before | another answer |
| --- | --- | --- | --- |
| the name of a member (`x.name`) | 29,853 | 23,020 | 24 |
| all other places | 227,246 | 168,115 | 0 |

The three that were looked at differ in the id of the symbol or in its `checkFlags`: the checker makes the symbol of a member on demand. A plain name is looked up in the tables of declarations, which are complete when the project is open. That is the reason why it should be equal; it is **not yet checked against the source of the checker**, and the comparison alone is no proof.

**Design, for review before it is built:**
1. `symbolAt` keeps its answer for an identifier that is an expression of its own or the name of a declaration, by a list of the places that may be kept. The name of a member, of a property in a literal or a pattern, of an import or export, and every place not on the list is asked for each time.
2. It lives as long as one opening of a project. The order inside `contain` is: probe, then memory, then checker. A panic keeps nothing.
3. The third kind of fault of instruction 6: the first asking of a question fails, and so does each later read of the same question, wherever it is. The probe gets the question for that.
4. **Question to the reviewer:** one such fault for each question would add hundreds of runs to a target. I propose one for each place of the code that asks first, as the recurring faults are chosen today, and all questions of that place in one full run by hand before the landing.
5. The gain is measured in the quiet time. Under about 5 % of the processor time of an extraction of a large program the memory is not built in, and the batch lands alone.

### 2026-12-28T16:49Z · obj-O3-rev-409 · the batch is ready for review; the memory after the review of obj-O3-375
**The batch, 8aef3073a.** `lower-panic.test.ts` 145 of 145; `node scripts/record-tsir.mjs --check`: all 463 recordings are what the front end gives; the core package of qadi: the whole result has the same bytes as on main. Not run: `lower-panic-classes` and `lower-panic-fixtures` (in the gate). Not timed.

| requests | main | with the batch | of these, a plain name asked again |
| --- | --- | --- | --- |
| fixture panic | 8,357 | 6,528 | not counted |
| qadi core | 296,636 | 248,359 | 62,827 |

**The memory: the gain comes first** (condition 1). A quarter of the requests left on qadi are such repeats. Their processor time is measured in the quiet time, with a trial patch; under 5 % of an extraction nothing below is built.

**The proof, from the source of the checker** (microsoft/typescript-go, tag `typescript/v7.0.2`, `internal/checker/checker.go`), for an identifier that is an expression of its own:
- `getSymbolAtLocation` goes to `getSymbolOfNameOrPropertyAccessExpression`, and that to `resolveEntityName` with the meaning "value", without errors and with `dontResolveAlias`. The checker does **not** keep this answer at the node, against what was supposed: it walks the tables of declarations again and gives the merged symbol it finds there.
- It makes no type and no symbol on this way, and follows no alias itself. What it marks (the name is used, the alias is for types only), the first asking has marked already. So a repeat changes nothing that a later question sees.
- The name of a member goes another way: the access is checked, and its symbol can be one made on demand. That is where all 24 other answers come from.
- **Still to show, with a row each** (condition 3): a name that means an import, `arguments`, `undefined`, a merged declaration, a `let` whose type is still being found. What cannot be shown stays off the list. So do names of types, of a pattern's properties, of an `export =`, of JSX and of JSDoc: they go other ways in the source.

**Conditions 4 and the faults, taken over:** the list has only places that were compared, and a row goes red when a place is asked that is on neither list. One fault for each different set of places that read a question; I count these sets first. If they are too many: one for each first place, with the question that has the most readers, and the sets not covered in the handoff. The full run by hand is made again at each change of the list. The third kind of fault can also stand alone, without the memory.

### 2026-12-28T18:55Z · obj-O3-rev-409 · the batch, repaired after the review; ready for the last look
- **Commit:** 55de89bdf on `tsl/T-P6-485-asked-once` (two commits on 1a988b9ef). Reviewer: af5dd0310fcfda82d.
- **The rule now:** a request that panics is asked again node by node only when the type was found and could not be written: an infinite literal, or the empty tuple where the stack has `AsTupleType` called by `api.newTypeResponse`. After any other panic none of its nodes has an answer, and nothing is asked again.
- **One real message of each kind**, cut:
  - `panic: api: failed to write response: json: cannot marshal from Go float64 within "/3/value": unsupported value: +Inf`
  - `panic: interface conversion: checker.TypeData is *checker.TypeReference, not *checker.TupleType`, with `(*Type).AsTupleType(...)` called by `api.newTypeResponse` in its stack
- **What the strict rule costs today: nothing.** Counted with a patch that is not committed:

  | | requests that panicked | asked again node by node | without an answer |
  |---|---|---|---|
  | `record-tsir.mjs --check`, 463 recordings | 5 (4 empty tuples, 1 infinite literal), in 5 files | 5 | 0 |
  | `lower-panic.test.ts` | 183, all empty tuples, in 1 file | 183 | 0 |

- **Rows** (`trust-one-question.test.ts`): a nil pointer; the words of the empty tuple without a stack; the same panic from the checker itself; the empty tuple with its real caller; an infinite literal, whose node is no unknown because its type is a number; a node whose own request then panics in another way, which is the only unknown.
- **Runs:** on the text of 55de89bdf, `trust-one-question` and `lower-panic` 157/157; `record-tsir.mjs --check --jobs 2` exit 0, 463 recordings equal.
- **Not done:** the time before and after, in the quiet time; the rebase on main, the quick checks. The memory for repeated plain names is not begun: only if it brings 5 % or more.

### 2026-12-29T02:50Z · obj-O3-rev-409 · measured in the first quiet window: not shown; the rule of the second
- **First window:** `results-0328.tsv`, 8 pairs a program, processor time of one extraction, median: luxon 2.88 → 2.59 s (9.9 % less), tempo 2.95 → 2.78 s (5.6 %), zod 3.11 → 3.09 s (0.6 %). The spread of equal runs is 5 to 19 %. The rule asked for 2 % at the most, so the gain is not shown, and the branch `tsl/T-P6-485-on-main` (454f3ebd9) does not land.
- **The rule of the second window, by the coordinator, written before its numbers exist:**
  1. 30 pairs a program (luxon, tempo, zod), the order turned round in each second pair; the processor time of the whole process tree.
  2. All runs count. No run is made again for `others`: for runs of 2 s this number is an error of counting (it jumps between about +3.5 and -1.5 processors). The 8 pairs of the first window do not count.
  3. The branch lands if the lower end of the 95 % interval of the mean gain over the three programs is above 2 %, and the interval of no single program lies wholly below 0.
  4. Otherwise T-P6-485 is taken back for good.
- **How it is computed, fixed here too:** the gain of a pair is 1 - after / before. The interval of a program is the mean of its 30 gains ± 2.045 standard errors (t, 29 degrees of freedom). The mean over the three programs weighs them equally; its standard error is the root of the sum of the three squared standard errors, divided by 3, and its interval is ± 1.99 of it (t, 87 degrees of freedom).

### 2026-12-29T13:17Z · obj-O3-rev-409 · measured in the second quiet window: taken back for good
- **30 pairs a program**, the order turned round in each second pair, processor time of the process tree, all runs counted, by the rule of the entry above:

| Program | Mean gain | 95 % interval |
|---|---|---|
| luxon | 7.60 % | 5.28 to 9.93 |
| tempo | 2.20 % | -0.20 to 4.60 |
| zod | -1.17 % | -2.87 to 0.53 |
| the three together | 2.88 % | 1.66 to 4.09 |

- **Decision:** the lower end is 1.66 %, not above 2 %. The change does not land, by the rule that was written before the numbers. luxon does get faster; that is one program of three.
- **The window:** 2026-12-29, 14:02 to 14:08 local. No load of others; the whole machine was 6 to 8 % busy, and only in its first two minutes the load average was still falling from 15.
- **Raw numbers:** `results-485b-1402.tsv` and `logs/window-out-1402.txt` in `~/.cache/tslean/t526-quiet`, on the machine of the owner. Compared were 6eb345518 and 0800c3d8f.
- **Kept, not landed:** `tsl/T-P6-485-on-main` (454f3ebd9). Its review holds: the answers are the same. Nothing of it is on main, and no task depends on it.
