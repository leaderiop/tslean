---
id: D-31
title: "How does ts-lean get from today's subset to all ordinary TypeScript?"
status: decided
decided_by: "human owner, 2026-12-26: \"from the report adapt or create new taks to apply all the improvements and the recommendations\"; written down by the orchestrator"
date: 2026-12-26
epics: [TRK]
adrs: [ADR-EL-006, ADR-EL-008, ADR-EL-012]
reopens: []
human_gate: null
---

# D-31 — Truth first, then seven missing pieces of semantics in a fixed order

## Question

The [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) lists every known gap and recommends a design and an order. What of it is adopted?

## Decision

All of its recommendations. An independent review of the task list (40 findings, 2026-12-26) is worked in.

### Order

| Study phase | Plan phase | Content | What later work waits for |
|---:|---|---|---|
| 0 | P6 | Stop the false proofs | T-P6-316 |
| 1 | P6 | One Lean type per type, false refusals, honest levels | T-P6-332 |
| 2 | P9 | Everyday code | T-P9-26 |
| 3 | P10 | Named state and identity | T-P10-06 |
| 4 | P11 | Numbers, library, types and contracts | T-P11-31 |
| 5 | P12 | Classes and shared objects | T-P12-10 |
| 6 | P13 | Checked any and unknown | T-P13-05 |
| 7 | P14 | Async | T-P14-06 |
| 8 | P15 | The outside world | T-P15-09 |

The edges are in the tasks: P9 and P11 start after the two gates and run beside each other; P10 waits for T-P9-26; P12 for T-P10-06, the heap prototype T-P8-02 and the Lean upgrade; P13 for T-P12-10 and the hidden rest of P11; P14 for T-P12-10, and its 60 % gate also for P13. P15 is on demand (H-21).

**P7 and the mutation runs.** No task of P7 depends on this programme by an edge. But D-21 keeps every mutation run, and with it the phase exits and P7, until all development is done, and P9 to P14 are development. So the cutover comes after P14, unless the owner sets an earlier end for D-21. This is stated here, not changed: D-21 is the owner's own instruction. The on-demand tasks of P15 do not hold it.

### Decisions that bind later work

| # | Decision | Written in |
|---|---|---|
| D1 | State survives a `throw`: `ExceptT E (StateM S)` | ADR-EL-020 |
| D2 | Value or heap is decided per type, for the whole program; the report names the line that caused it | ADR-EL-020 |
| D3 | A method receives the whole object, also in inherited code | ADR-EL-021 |
| D4 | A `number` is Lean's `Float`, with proved shortcuts for integers, if the trial on a branch passes its stop rule | ADR-EL-019 |
| D5 | `any` is one universal value, tested at each typed use; a failed test is a fault | ADR-EL-018 |
| D6 | An unsupported part gives the level "partial" and never counts in the score | D-32 |
| D7 | `===` on unknown objects gives a fresh unknown bit for each comparison | ADR-EL-020 |
| D8 | One Lean type per TypeScript type in the whole project | ADR-EL-024, T-P6-333 |

### Other answers (study section 8.2)

- `bv_decide`: not used by the tool. A user proof that uses it gets its own trust class in the report.
- Mathlib: no.
- Lean upgrade: yes, before P12 (T-P11-01).
- TScert and Ariadne: ideas only, no code and no tests, until their licences are cleared. TScert ("NON-AI MIT") is not run by an agent either.
- Special cases of `unknown` and of unions are no longer fixed one by one: 27 open tasks wait for the general rule that covers them.
- T-P6-230, 236, 249 and 288: the study says they can wait. They stay in P6, because the owner asked on 2026-12-25 not to defer P6 tasks.
- The second corpus (T-P9-22) is chosen by criteria that are committed first; the owner can veto the list.

### Rules for every task of the programme

1. No task of P9 to P15 that widens the accepted code starts before T-P6-316 and T-P6-332. Exceptions: the false refusals of study section 2.3 and the open small P6 tasks run beside the first gate, as study section 5.2 allows, because each accepts a form whose twin is accepted already; T-P6-319 waits for the first gate.
2. A claim is a test or an assumption, never an answer. An external may use a value only if its Lean form lost nothing the result depends on. A read after foreign code is a new read. An assumption text is false of its counterexample. One type has one Lean type.
3. "Nothing is provable" is tested through a wrapper function too: `g(1) === g(1)` with `g = (x) => ext(x)`. An unknown is new at each execution, never one per place in the source.
4. A feature that opens a hole of the unsound suite turns those rows on in the same task.
5. After each phase its measure task publishes numbers and an adversarial study; the exit repeats the study on the final tree.

## Rejected

A heap for all code; ownership annotations; reading `readonly` as "never changes"; Lean `extends` for inheritance; a record of closures per object; trusting a claimed type; `any` as an integer; one thrown type for all functions; rationals as the meaning of numbers; trusting `.d.ts` files. Reasons: study section 4.

## Consequences

- ADR-EL-006 clause (d), ADR-EL-008 and parts of ADR-EL-012 are replaced when P13, P11 and P12 land. Until then they hold.
- The gains in the study are upper bounds, and nothing of the plan was built. The measure tasks correct the plan.
- **Way back:** each of D4, D2 and the hidden rest has a trial with a stop rule before `main` changes (T-P11-04, T-P12-01, T-P11-17).
