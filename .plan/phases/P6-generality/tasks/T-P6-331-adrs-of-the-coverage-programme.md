---
id: T-P6-331
title: "Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type"
phase: P6
lane: process
status: done
owner: wf194-impl-T-P6-331
claimed_at: 2026-12-26T12:30:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "spec/decisions/018-checked-any.md"
  - "spec/decisions/019-binary64-numbers.md"
  - "spec/decisions/020-state-and-heap-by-type.md"
  - "spec/decisions/021-classes-as-closed-sums.md"
  - "spec/decisions/022-async-yield-points.md"
  - "spec/decisions/023-contracts-with-a-witness.md"
  - "spec/decisions/024-one-lean-type-per-type.md"
  - "spec/decisions/index.yaml"
  - "spec/decisions/006-type-valid-input-only.md"
  - "spec/decisions/007-jsresult-carrier.md"
  - "spec/decisions/008-jsnum-checked-safe-integers.md"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/decisions/012-tier1-ownership.md"
  - "spec/decisions/013-generated-external-proof-files.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "spec/decisions/015-claim-levels-and-untrusted-z3.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-018, ADR-EL-019, ADR-EL-020, ADR-EL-021, ADR-EL-022, ADR-EL-023, ADR-EL-024]
evidence: []
ccr: CCR-EL-415
---

# T-P6-331 — Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The binding decisions D1 to D8 of the study are written as Proposed ADRs, before code depends on them.

## Why
D-31 records what was decided; an ADR says what the code must keep. A late change of any of the eight is expensive: every later definition rests on them.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 to 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. 018 (D5): `any` and `unknown` are one universal value, tested at each typed use; a failed test is a fault, never an answer. It replaces ADR-EL-006 clause (d) when P13 lands; until then the clause holds.
2. 019 (D4): `number` is Lean's `Float` with proved shortcuts for integers. It replaces ADR-EL-008 only if the branch trial of P11 passes; write the stop rule in it.
3. 020 (D1, D2, D7): writes survive a `throw` (`ExceptT E (StateM S)`); a type is a value or an address for the whole program, and the report names the line that caused it; `===` on unknown objects gives a fresh unknown bit for each comparison.
4. 021 (D3): one sum per hierarchy, a dispatcher per method, a method receives the whole object; the claim is about the classes of the project.
5. 022: a guard first, then yield points. 023: a contract comes with a witness and a test against the real package; `.d.ts` files are never trusted.
6. Each ADR lists the rejected options with their reasons (report section 4), and D6 where it applies. 024 is D8: one identity, one Lean type; a conversion between two copies of one type is not enough. Check each cited Lean experiment again on the pinned version.

## Acceptance criteria
- [x] `check-registries` and `check-ccr` pass
- [x] each ADR says which clause of an older one it changes, and when
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:38Z · wf194-impl-T-P6-331 · claimed → in-progress → review
- Did: (branch `tsl/T-P6-331-coverage-adrs`, worktree `/home/yopu/Project/Perso/tsl-T-P6-331`.) The workflow called this a change request, but the task was `todo` with no branch: claimed fresh (CCR-EL-415). Seven ADRs, status Proposed, each with context, decision, a section *Changes to older decisions* (clause, change, task at which it happens), the rejected options with reasons, and consequences. D6 is in 018, 021 and 023. The stop rule of the double trial is in 019. Registered in `index.yaml`; register entry in `spec/README.md`. ADR-EL-006, 007, 008, 010, 012, 014 and 015 got one header line each that points forward; their status and text are unchanged.
- Acceptance:
  - `node spec/scripts/check-registries.mjs` → exit 0, 5 registries; `check-ccr.mjs` → exit 0, 402 registered, 402 cited; `check-links.mjs` → exit 0, 332 links; `check-doc-examples.mjs`, `check-dod-table.mjs` → exit 0
  - each ADR says which clause it changes and when: read; 021 and 024 say that they change none, with the reason
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-331` → exit 0. No generator reads these files. No test file reads `spec/decisions` (searched `tests`, `packages`, `scripts`), so no vitest file is affected.
- Cited Lean experiments, run again on 4.34.0: every `lean` block of the seven ADRs is one complete file (020 has two). Extracted from the text and run with `lean`: 8 of 8 exit 0, no output; `#print axioms` of every theorem and example is within `propext`, `Classical.choice`, `Quot.sound`. The Node side of the examples was run on 26.13.0 and agrees (`describe` 2, `catch` 1, `same` true/false, lost update 1, `-0`, 2^53 + 1, the key orders). Kernel time of 1,000 additions: `Float` 7.6 s user, `Rat` 0.56 s, start-up 0.22 s, load 35.
- Differences from the study and the task texts found by the repeat:
  1. `Float.sqrt` is not opaque in core 4.34.0: it is defined and computes in the kernel. T-P11-02 said the opposite; corrected on `main` (3bb4209df).
  2. `partial_correctness` is not generated for the carrier with state; 020 gives the rule to T-P10-01.
  3. A contract stated about a Lean function proves "equal arguments, equal results" by itself. 023 therefore asks the contract to say whether the arguments fix the result.
- Probes: no guard, branch or refusal is added. Negative controls of the samples, each edit makes Lean reject the file (10/10): 018 a failed test answers 0, the key list is fixed; 019 `0 = -0`, `0.25 = 0.75`; 020 the write is lost at the throw, the bit is not renewed; 021 the base answer in the sum; 022 a segment need not keep the invariant; 023 the witness breaks the contract, the answer is not renewed.
- Tree: base 413c2a36a, content commit 21c7b7390
- Baseline-only: not run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. `touches` widened on `main` before the edit (3bb4209df): ADR-EL-007, 010, 014 and 015, because clauses of these change too.
  2. ADR-EL-006 clause (d): the task says that it holds until P13, but T-P11-20 (P11, D-31) accepts an `any` that is only passed on. 018 says so: narrowed to the uses of `any` at T-P11-20, replaced at T-P13-02. The checker's error type stays refused.
  3. The limits of the stop rule in 019 (10 % of the proofs, 1.5 times the build, 3 times a module) are my judgement, written before any measurement. T-P11-04 now points to them (3bb4209df).
- Open: none.
- Next: a Proposed ADR is no evidence of behaviour; each is accepted at the exit named in `.plan/decisions/README.md`.

### 2026-12-26T12:40Z · wf194-rev-T-P6-331 · review → in-progress (changes requested)
- Verdict: changes requested. The findings are in the text and the samples of the decisions, not missing rows or comments, and finding 4 needs a wider `touches`, so the reviewer does not repair them itself (§9.2 rule 2).
- Findings:
  - [ ] 1. **018: the sample proves answers that Node contradicts.** `Js.get` says "a property read is JavaScript's own operation" and ends with `| _ => .ok .undefined` and `getD .undefined`. Added to the block, all of these close by `rfl`: `(Js.str "abc").get "length"`, `(Js.arr [.null]).get "length"`, `(Js.arr [.null]).get "0"`, `(Js.obj []).get "toString"` and `(Js.num 5).get "toFixed"` are `.ok .undefined`. Node: `3`, `1`, `null`, a function, a function. This is the kind of false result that the decision forbids. Give the rule in the text: own keys first (`length` and the indices of texts and arrays), then the names of the built-in prototypes; a name that the model does not have there is a model fault; `undefined` only for a name known to be absent. Make the sample follow it and keep examples for a text, an array, an inherited name and an absent name. The sentence "`a.b` of a number is `undefined`" needs the same limit.
  - [ ] 2. **019: "each operator equals the integer operator under its range condition … `*` needs one condition more" is false for other operators.** `-(0)`, `0 / -5` and `-4 % 2` are `-0` in Node. Lean 4.34.0 proves `-(Float.ofInt 0) ≠ Float.ofInt (-(0:Int))` and `Float.ofInt 0 / Float.ofInt (-5) ≠ Float.ofInt (Int.tdiv 0 (-5))` with `decide +kernel`. State the general rule: an operator whose result is an integer zero needs the condition that the result is not `-0`, or the lemma is about `==`; then name the operators (`*`, unary `-`, `/`, `%`, and the rounding functions). Put unary minus and `/` in the sample. T-P11-03 instruction 1 repeats the old sentence: correct it on `main` in the same way as T-P11-02.
  - [ ] 3. **020: §1 and §3 disagree on who gets the state carrier.** §1: "Only a function that reads or writes a cell gets this carrier. A function that uses none stays in `JsResult`". §3 threads a supply, and the row for ADR-EL-007 names cells only, with T-P10-01 and T-P10-02. A function that compares two objects and uses no cell cannot stay in `JsResult`: it would be a function of its operands, the form that §3 rejects. Say that drawing a bit (and an unknown external call of 023) needs the carrier, also for every caller, and add T-P10-05 (and T-P11-26) to that row and to the header line of ADR-EL-007.
  - [ ] 4. **023: a changed clause of ADR-EL-013 is listed as kept.** ADR-EL-013: external "contracts become theorem hypotheses or explicit assumptions". 023 rejects "a contract as an `axiom` or a bare hypothesis" and carries the contract in the type of an `opaque` constant with a witness. So the hypothesis form ends when T-P11-24 lands. EL-BEH text (`spec/behaviors/005-p2-translation.md`, "enters a proof as a theorem hypothesis") rests on that clause. Add the row, correct the "Kept from" line, and give ADR-EL-013 its header line (`touches` on `main` first, §6.3). Say also where the contract's Lean text lives, since 013 has hand-written External files and 023 has a project file. This is why the acceptance line on older clauses is unticked.
  - [ ] 5. **020: equality of addresses is not enough with one map per class.** With `counters : Nat → Option Counter` and `points : Nat → Option Point`, two objects of different classes can both have address 0, so `===` answers `true`; Node answers `false` for `new C() === new D()`, also when `C` and `D` have equal shapes and TypeScript allows the comparison. Say that an address is unique in the whole heap: it carries its class, or one counter serves all maps.
  - [ ] 6. **020: the sample does not show the frame that its comment claims.** "Every other address is unchanged" holds by the definition of `Heap.put` only; with `put` changed to write `c` at every address, the block still passes. Add the statement, for example `b ≠ a → (h.put a c).counters b = h.counters b`, so that this edit fails.
- Deviations judged: 1 (`touches` widened first on `main`) accepted. 2 (clause (d) narrowed at T-P11-20) accepted, D-31 orders it so. 3 (limits of the stop rule) accepted: written before a measurement, and only an amendment before the measurement changes them.
- Acceptance re-run: `check-registries` 0, `check-links` 0 (332), `check-ccr` 0 (402/402). Clauses of older decisions: read against ADR-EL-001 to 017, fails by finding 4.
- Samples: extracted again, 8 of 8 exit 0 on 4.34.0; axioms of the named theorems within the standard three. `#print` confirms that `floor`, `ceil`, `round`, `pow` and `toString` are opaque and `sqrt` is a definition.
- Mutations: 9 edits of the samples, 8 rejected by Lean (018 `null` read answers, 019 `NaN == NaN`, 020 write lost at the throw and bit not renewed, 021 base answer, 022 segment need not keep the invariant, 023 witness breaks the contract, 024 write clears the other copy); 1 survivor, finding 6.
- Gates: `pnpm typecheck:packages` 0, `check-front-hygiene` 0, `check-plan` 0, `check-plan --touches-diff T-P6-331` 0; tracker diff empty.
- Pre-merge gate: not run (only for an approval).
- Next: the implementer answers the six points; the other parts (021, 022, 024, the index and the register entry) need no change.

### 2026-12-26T12:46Z · wf194-impl-T-P6-331 · in-progress → review
- Did: all six findings answered in the texts and the samples; branch rebased onto e49e938a9.
  1. 018: a property read has one rule: own keys (`length` and indices of texts and arrays too), then inherited names, where a member the model lacks is a model fault, then `undefined` only for a name known to be absent. The sample carries the complete name lists of the built-in prototypes, and a text is a list of UTF-16 units. Examples for own, inherited, shadowed and absent names. The same fault was in `Js.keys` (it answered `[]` for a text, an array and `null`): it throws or faults now.
  2. 019: the general rule for `-0`, a table of the operators (`*`, unary `-`, `/`, `%`, `trunc`, `ceil`, `round`, `floor`), and the sample for `*`, unary `-` and `/` with both forms of the lemma. It also shows why `==` is not enough under `1 / x`.
  3. 020 section 1: the carrier goes to a function that uses a cell or the heap, draws a bit, makes an outside call with a new result, or calls such a function. ADR-EL-007 row and header line name T-P10-05, T-P11-26 and T-P12-03 too; 023 says the same for outside calls.
  4. 023: two rows for ADR-EL-013 (T-P11-24), one for ADR-EL-007, "Kept from" corrected, header line in ADR-EL-013. The person writes only the project file; `External.lean` stays generated and holds the condition and the `opaque` constant. The text of BEH-EL-019 is true today, so it is not changed here; T-P11-24 now has that file in its `touches` and the instruction.
  5. 020 section 2: an address is unique in the whole heap, by one counter for all maps. The sample proves that allocation and a write keep this and that objects of two classes never share an address.
  6. 020 sample: `put_same`, `put_other` and `put_points` state what a write changes and what it does not.
- Plan commit on `main` (e49e938a9): `touches` +ADR-EL-013. The tasks that repeated an old sentence follow the ADRs: T-P11-03, T-P13-02, T-P10-05, T-P11-24, T-P11-26 (now also after T-P10-01, because it needs the carrier), T-P12-02.
- Acceptance:
  - `node spec/scripts/check-registries.mjs` → exit 0, 5 registries; `check-ccr.mjs` → exit 0, 402/402; `check-links.mjs` → exit 0, 337 links; `check-doc-examples.mjs`, `check-dod-table.mjs` → exit 0
  - each ADR says which clause it changes and when: ADR-EL-013 and the carrier rows added; ticked again
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-331` → exit 0 (18 paths). No generator and no test file reads `spec/decisions`, so no vitest file is affected.
- Samples: 8 of 8 blocks extracted from the texts, `lean` 4.34.0 exit 0; axioms within the standard three. Node 26.13.0: every value of the 018 examples agrees, its name lists equal `Object.getOwnPropertyNames` of the five prototypes with no name missing or extra, each example of the 019 table is `-0`, and `new C() === new D()` is `false`.
- Probes: 16 edits of the samples, 16 rejected by Lean.
  - 018 (7): inherited name answers `undefined`; `length` not own; indices not own; prototype before own keys; absent name faults; Object.prototype left out; code points in place of code units
  - 019 (4): `0 * -5`, `-(0)`, `0 / -5` equal to 0; `==` kept by `1 / x`
  - 020 (5): `put` writes every address (the survivor of the review), writes nothing, clears the other map; allocation does not advance the common counter; allocation at a place of its own
- Tree: base e49e938a9, content commit e78eba4f4, tree cfb583110346cbd1e0efe43d8cf89bc960b644fd
- Baseline-only: not run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. `%` and the rounding functions are in the table of 019 but not in the sample: core has no `%` or `trunc` on `Float`, and the others are opaque there. T-P11-02 defines them.
  2. Limit 2 of the stop rule now names the two forms of the `-0` rule as the allowed correction. No measurement has been made.
- Open: none.
- Next: 021, 022, 024 and `index.yaml` are unchanged since the review.

### 2026-12-26T12:49Z · wf194-rev-T-P6-331 · review → done
- Verdict: approved, merged under §9.2. The six findings of the first review are closed; each was checked again against the text, Lean and Node.
- Acceptance: `check-registries` exit 0 (5); `check-ccr` exit 0 (402/402); `check-links` exit 0 (337); `check-doc-examples`, `check-dod-table` exit 0. Each ADR names the changed clause and the task: read against ADR-EL-007 and 013 and the texts of T-P10-05, T-P11-03, T-P11-24, T-P11-26, T-P12-02, T-P13-02. `pnpm check`: deferred to the sentinel (§9.2).
- Added by the reviewer (§9.2 rule 2):
  1. 019: a comment said that the integer shortcut holds "when the result is not zero". That is false for `7 / 2`. The comment and one sentence of the text now say that the lemma for `/` needs an exact division, with a row for `7 / 2`.
  2. 018: no row covered the names of a Boolean; the edit `.bool _ => .error .model` survived. Two rows (`valueOf`, absent `a`) reject it, and also `.bool _ => .ok .undefined`.
- Samples: 8 of 8 blocks exit 0 on Lean 4.34.0; axioms of the 018 and 020 theorems within the standard three. Node 26.13.0: the name lists of 018 equal the prototypes, none missing or extra; the `-0` table of 019 is right for all pairs of integers from -6 to 6, and `+` and `-` never give `-0` there.
- Probes: 16 edits of the samples (018 seven, 019 two, 020 six, 023 one): 15 rejected, 1 survivor, closed by item 2.
- Pre-merge gate, on the tree rebased onto ebfb1049b: static steps of §9.2 rule 3 exit 3 (their pass, 18 of 18 ok); source guards, the listed cross-package files and `tests/check-plan.test.ts` exit 0 (23 files, 834 tests); `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0; `check-plan` exit 0; `check-plan --touches-diff T-P6-331` exit 0 (18 paths). The diff touches no package, so there is no package suite. Tracker diff empty.
- Tree: 44a98e05ae94f7065fd7831465295a48bd02edf2; base ebfb1049b; content commit 067e15c05
- `main` moved by acf8c2380 (plan files only) before the merge: rebased; `check-plan` and `tests/check-plan.test.ts` run again, exit 0.
- Baseline-only: not run (§9.2)
- Regenerated artifacts: unchanged (none listed, R4 has nothing to do)
- Flakes: none
- Deviations: 1 (`%` and the rounding functions are not in the sample) accepted: core has no such computable operation, and T-P11-02 defines them. 2 (limit 2 names the two forms of the `-0` rule) accepted: changed before any measurement. 3 (T-P11-26 after T-P10-01) accepted: it needs that carrier.
- Open: none.
- Next: the ADRs stay Proposed until the exits named in `.plan/decisions/README.md`.
