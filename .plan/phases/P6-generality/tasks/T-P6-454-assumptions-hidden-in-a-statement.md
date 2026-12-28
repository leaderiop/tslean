---
id: T-P6-454
title: "The report leaves out an assumption on an external when the statement holds it in a definition, in the type of an input or in its conclusion, or calls it a premise"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2026-12-28T01:11Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/statement-assumptions.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: []
adrs: [ADR-EL-008]
evidence: []
ccr: CCR-EL-481
---

# T-P6-454 — What a theorem assumes of an external, wherever its statement holds it

> **Filed and claimed 2026-12-28T01:11Z under PROTOCOL §16** by obj-O9, on the coordinator's order. Found while testing a suspicion of T-P6-429 (the search by name of `closure`).

## Goal
The report names every opaque constant and external that the statement of a theorem reaches, and every assumption the statement makes about one.

## What is wrong
The theorems are true in Lean. What is false is our statement of what they rest on.

Tried on main (89d978bd9) with a project in which `safe(n)` is `Number.isSafeInteger(n)` and `viaSafe` calls it. `Total` is "for all n, `safe n = pure true`". Every theorem gets verdict pass, a clean audit and PROVEN. The plain `(h : Total)` is reported as an assumption; these are not:

| Form | Reported today |
|---|---|
| `theorem t : Claim`, `Claim := Total → …` | nothing |
| an input `(x : {n // Total})`, or a structure with such a field | nothing |
| `n = n ∧ (Total → …)` | nothing |
| `(h : Total ∧ n = n)` | a premise |
| a hypothesis that reaches an opaque of `TsLean` through a definition of `TsLean` (`==` on `Unknown`, `JsVoid.dropped`) | a premise |

Neither `#print axioms` nor the audit can tell: an `opaque` is no axiom.

Right today: private definitions, predicates and opaques of a proof library. The corpus: 0 of 399 declarations and 0 of 956 theorems differ between the search by name, by module and by constant, and following `TsLean` changes none of its 546 hypotheses. The search by name misses one private opaque (`TslValue.resolveIn`) in 14 of the 4,478 public definitions of the two libraries, all decoders or the oracle.

## Instructions
1. One rule over the whole statement, not a case for each form: every definition of the generated library, the proof library and `TsLean` is followed, by module.
2. An opaque that is only mentioned in what the theorem proves is no assumption, where that is certain. Everywhere else it counts as one: an entry too many is allowed, a missing one is not.
3. A premise is a hypothesis that reaches no opaque.
4. What cannot be followed (an inductive predicate, a structure, an instance) is named as such.
5. `closure` goes by module.

## Acceptance criteria
- [ ] Rows, each red on main or stated as right today: the five forms, a structure, an instance, an inductive predicate, `∃`, `¬`, `let`, a `Subtype` in the result, a hypothesis under two binders, a hypothesis false in itself (`safe 0 = false`).
- [ ] What the report says of a hypothesis that is false in itself is written down.
- [ ] Each change in what is reported of the corpus is listed (0 expected).
- [ ] EL-COMP-013 §5 states the rule.

## Out of scope
Deciding whether a hypothesis is false or contradicts another.
