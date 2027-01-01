---
id: T-P6-511
title: "A list that a constant hands to a library function comes back in qadi: `hydrationDropReasons` and `isHydrationDropReason`, by a change of the program or by a statement about the function"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T02:20Z
size: S
priority: normal
depends_on: [T-P6-467]
human_gate: null
ccr: CCR-EL-808
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/module-state-package.test.ts"
  - "docs/getting-started.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/**"
  - "packages/translate/test/recorded/cc5265cfe0edbb4ae5b56ff2de3290656803c3403ee997c883369c896bceed6c.json.gz"
  - "packages/translate/test/recorded/31b73736d0926988889e9818dde05e2f151c29ac252252290f993ce47798f143.json.gz"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-511 — A list that a constant hands to a library function

> **Filed 2026-12-28T13:23Z under PROTOCOL §16** (O6) by obj-O1, on the coordinator's order: the price of T-P6-467 in qadi. Not a part of T-P6-498: neither value is a read under a key.

## Goal
qadi gets `hydrationDropReasons` and `isHydrationDropReason` back, and no statement comes in that nobody has proven or stated.

## Why
`packages/core/src/HydrationMetrics.ts` of qadi:

```ts
export const hydrationDropReasons: ReadonlyArray<HydrationDropReason> = ["ForeignSubject", …]
export const isHydrationDropReason = (word: string): word is HydrationDropReason => hydrationDropReasons.some((one) => one === word)
export const hydrationDroppedTotal = Metric.frequency("…", { …, preregisteredWords: hydrationDropReasons })
```

T-P6-467 refuses the first (TSL-E244): "holds module state that the initializer of hydrationDroppedTotal, which is not extracted, can write". The second reads it (TSL-E217). The type `ReadonlyArray` stops nobody in JavaScript.

## Two ways, and they are not the same
1. **The user's program changes one line.** Nothing new has to be believed, since the library never holds the list.
   - `preregisteredWords: [...hydrationDropReasons]`: the library gets a list of its own. The elements are texts, so there is nothing deeper to share. The program behaves as before, unless the library writes into the list, and then the constant is right only with the copy.
   - `Object.freeze([...])` around the literal: the message of TSL-E244 names this way. A library that does write would throw from then on.
2. **A rule that knows that `Metric.frequency` does not write.** The program stays as it is. That is a claim about code we do not see, for one version of Effect: it is proven, or it is an entry that the report names and that every theorem about the two values carries. Never a silent list of names. Read in one installed build of Effect (`dist/Metric.js`): the constructor keeps the list, and later goes through it with `for … of`. Reading is no proof, and the next version can differ.

The first way is a sentence in the docs and in the message. The second is worth its price only when more programs need it: count them first.

## Not known yet
Neither form of way 1 was tried on qadi. That file alone, with Effect beside it, loses neither value, in the form of today, with the copy and with `Object.freeze` (head ca4e4dc6d): the loss needs the rest of the program. So what else counts as a write there has to be looked at first.

## Acceptance criteria
- [x] qadi as one program, with the copy and with `Object.freeze`: which of the two values come back, and if none does, which other write is the reason
- [x] What way 1 needs from the front end, if anything, with rows; a library that writes into what it was given stays a refusal (the rows of `module-state-package.test.ts`)
- [x] The message names the ways that work, and no other
- [x] How many real projects of the repository and values of qadi way 2 would win beyond these two. It is built only on the coordinator's word, and then with an entry in the report
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T02:20Z · obj-O5 · claimed
- By order of the coordinator on the head of T-P6-537 (0f4803489), which changes `module-init.ts` and is in its last hold.
- First the measurement: qadi as one program with the copy and with `Object.freeze`, and which values come back.

### 2027-01-01T03:05Z · obj-O5 · handoff
- **Result:** a program gets its value back by handing the library a copy. The front end already took that; only the message of `TSL-E244` was wrong. It names the copy now, where the constant holds only primitives (`[...K]`, `{ ...K }`), and no longer `Object.freeze`. No program is accepted or refused another way.
- **Did:** `wayOut` in `lower/module-init.ts`; the rows; a paragraph in `docs/getting-started.md`; 007 §9 and CCR-EL-808.
- **qadi, the whole core as one program (995 declarations), the one line changed in a copy of the pinned sources:**

  | `preregisteredWords` | extracted | the two values |
  | --- | --- | --- |
  | `hydrationDropReasons`, as today | 115 | refused, TSL-E244 and TSL-E217 |
  | `[...hydrationDropReasons]` | 117 | extracted and translated |
  | `hydrationDropReasons.slice()` | 117 | extracted; translation not looked at |
  | the literal under `Object.freeze` | 117 | extracted, then refused by the translator, TSL-E502 and TSL-E507 |
  | left out | 117 | extracted; translation not looked at |

  No other value of qadi changes, and no other write stands in the way: the initializer of `hydrationDroppedTotal` is the only reason.
- **With the copy, Lean against Node:** the same seven reasons. `isHydrationDropReason` is true for each, and false for `""`, `"foreignSubject"`, `"FOREIGNSUBJECT"`, `"MalformedPayload "`, `"Malformed"` and `"x"`. For `Object.freeze` only Node could be asked; it answers the same.
- **`Object.freeze`:** the translator has no form for the call and refused all ten constants that I tried, so today's message led from one refusal to the next. By decision of the coordinator the message leaves it out, and the translation is a slice of O8 (7829ebd69).
- **Way 2, the count. Not built, by decision of the coordinator:** I switched off the refusal of what is only handed on, for every library and not only for `Metric.frequency`. That is the most that any such rule could win. qadi: the same two values. compare-versions (21 declarations), std-semver (114), tempo (220), zod (303): none. luxon could not be counted, since its project is refused.
- **Copies that share an object stay refused:** two rows, a list and an object, each with an inner object that the program changes later; Node gives 1 and then 2. 25 forms of handing on were tried with Node beside them; none that was accepted changed its value.
- **Accepted by the scan only with some copies:** `Object.assign({}, K)`, `structuredClone(K)`, `new Map(K)`, `new Set(K)` and a copy of each inner object are safe and still refused. The message names only `[...K]` and `{ ...K }`.
- **Mutants by hand:** 5 on the committed form of `wayOut`, all red: each of the two copy tests always true and always false, and `handed` left out. Before that, three more on the conditions that read `held` were green: those conditions decided nothing and are gone.
- **Checks on b256d1ae3:** `module-state-package.test.ts` 124 of 124; types of packages and tests; front hygiene; static-steps, documents, guards, source-readers, source-rows and test-lists of the gate. `plan-state` is red there by the touches, since the branch stands on T-P6-537, which main does not have yet; the files that this task changes are all in its touches.
- **Recordings (9a8b0f401):** `record-tsir --check` on b256d1ae3 named two stale ones, of `container-reads` and `module-state-doubt`. Made again; they differ in 11 messages and the content hash, and both translate tests are green (7 of 7). The check itself was not run again.
- **Base:** 0f4803489, the head of T-P6-537. This task lands after it.
- **Open:** the whole suites of front were not run by me; by PROTOCOL §9.2 the gate's run counts. A `Set` of primitives handed over as `[...K]` is accepted, and the message does not say so (the reviewer).

### 2027-01-01T07:23Z · obj-O5 · handoff, after the panic sweep and the review
- **What was wrong:** the sentence about the copy is made after the refusal is decided, and making it could end the extraction. Three cases:
  - `export default { … }` has no name, and the sentence asked for one. Found by obj-O1-rev-430. No copy is named now.
  - A list that is taken apart (`const [K] = …`) has no single name either. No copy is named.
  - A checker that gives no answer for a question of the sentence ended the extraction. `forText` in `lower/module-init.ts` leaves the sentence out then, and takes back what the answer only believed. The other text of the same file that asks the checker, the advice about a member read by a call, goes through it too.
- **No refusal and no code changes by this,** only whether the sentence is there.
- **Rows in `module-state-package.test.ts`:** six default exports without a name, one pattern, and five constants for which each question of the sentence is lost in turn. The outcomes, the codes and the notes stay those of the whole run.
- **Mutants by hand, on 36a5f1b1e:** no catch, the belief kept, and no question about the name are red. One lives: any kind of name taken and not only an identifier. I found no program for it, since the refusal of a pattern has no declaration to name.
- **Checks on 3747c2ce5** (this branch on 17efadb11; the two commits that came below it since are a row in a fixture of `schema-load` and a task file): 13 files, 1991 of 1991. They are `panic-survivors`, the four `lower-panic` files, `changed-built-in`, `a-node-without-an-answer`, `module-state-package`, `small-declarations` and `module-state-doubt` of front, and `module-state-doubt`, `small-declarations` and `container-reads` of `translate`.
- **Recordings:** `record-tsir --check` on c526366d1 named the two of this task and the one of T-P6-802, `schema-tagged-struct`, which the landing place has. The two are made again, with the same bytes as before the move. The check was not run again after that.
- **Base:** 2f8ec9b17, the head of T-P6-802. This task lands after it. The six patches are the ones of 36a5f1b1e, which a472f874521f06b62 read.
- **Not run by me:** the whole suites, `pnpm check`. The gate's run counts (PROTOCOL §9.2).

### 2027-01-01T07:27Z · obj-O9 · review → done (code head d52f0c06d)
- **Read:** the whole change on 36a5f1b1e. The six patches of 785a5c41b..d52f0c06d are the same by `range-diff`; 2f9e5d0ca adds the handoff only.
- **The fault that my first reading did not find:** the first head, 61a22eecc, ended the extraction of the whole program with a `TypeError` where a default export without a name is handed on: `export default { … }`, `export default [1, 2]` or a class without a name, in a module whose value goes to a library. The sentence about the copy asked for a name that is not there. obj-O1-rev-430 found it. Repaired in d6c0f551c; 4ad3e65b7 repairs the same of a checker that gives no answer.
- **Own checks on 2f9e5d0ca:** 18 programs that hand on a default export, a pattern, an enum, a class, a member of a namespace or a `let`, each beside Node but the enum, which Node does not run as it stands: every extraction ends, no value that the program changes later is accepted, and the message names a copy only where the constant has a name.
- **Not run by me:** the test files and mutants of the handoff (1,991 tests on 3747c2ce5, the same commits two steps lower), the whole suites, `pnpm check`. The gate of the landing runs the suites (PROTOCOL §9.2).
- **Open:** the mutant "any kind of name" lives; the handoff says why, and no program of mine tells it apart. Safe copies that stay refused are listed in the first handoff.
