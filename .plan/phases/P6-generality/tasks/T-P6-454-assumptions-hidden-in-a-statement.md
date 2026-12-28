---
id: T-P6-454
title: "The report leaves out an assumption on an external when the statement holds it in a definition, in the type of an input or in its conclusion, or calls it a premise"
phase: P6
lane: translate
status: done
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
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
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
- [x] Rows, each red on main or stated as right today: the five forms, a structure, an instance, an inductive predicate, `∃`, `¬`, `let`, a `Subtype` in the result, a hypothesis under two binders, a hypothesis false in itself (`safe 0 = false`).
- [x] What the report says of a hypothesis that is false in itself is written down.
- [x] Each change in what is reported of the corpus is listed (0 expected).
- [x] EL-COMP-013 §3 states the rule.

## Out of scope
Deciding whether a hypothesis is false or contradicts another.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T03:41Z · obj-O9 · ready for review
- Did: the walk over a statement (`introspect.ts`) follows every definition of the generated library, the proof library and `TsLean`, by module. An external counts as assumed at every place except the ones that are certain to be a mention: the way from the conclusion through `∀`, `∃`, `let` and `∧` to the two values of `=`, `≠`, `≤`, `<`. What is not followed is named: "it may be inside C (not followed)". The printed report has a line for each theorem that assumes or mentions an external. EL-COMP-013 §3 has the rule (the task said §5).
- A hypothesis that is false in itself (`safe 0 = false`) is listed as an assumption and the theorem stays PROVEN; that nobody checked whether it can hold is a line under O9 in OBJECTIVES.md.
- A condition written as data (`(!safe n || claim n) = true`) is no assumption in the report; the external is named as mentioned, in the text and in `externals`.
- Found in review and repaired: `∃` that names the answer, `∨`, a predicate of the toolchain over the answer; and two assumptions that Lean prints alike shared one entry of the register, which named the externals of the first. Lean compares the propositions now. The same proposition with other names for its variables still gets two entries.
- Branch: `tsl/T-P6-454`, head d15f32d93407198c2a8821f1bd92a107b403f786.
- Acceptance: `statement-assumptions.test.ts` → 76 passed; red on main first (26 of the first 35 failed). 24 other files, all that read an answer of Lean → 752 passed at d155c394b, whose source is that of this head. `tsc`, `check-ccr`, `check-lean-seam`, `check-front-hygiene` → exit 0. No whole suite: the gate runs them.
- Corpus: 0 changes; the report and the digest are byte for byte those of main (956 theorems, 399 declarations).
- Probes: 44 mutants, 43 killed. Four survived a first run and got a row: `walk-fails` (a statement that exceeds the recursion limit of Lean), `prop-in-value`, `predicate-in-value`, `no-types`. `inside-not-in-key` survives: it hides nothing, an entry only gets a number that it does not need.
- Deviations: c80bbbb16 was approved while four test files crashed on it, because their stand-ins for the answer of Lean lacked the new field. Repaired in 61108dd0c.
- Flakes: none

### 2026-12-28T04:13Z · a4acaf9379d5cf3d7 · review → done
- **Approved** in code at d155c394b and d15f32d93; f0e6b20d5 is the same after the rebase onto 4d8426763. I compared the changed lines of `packages/cli`, `spec` and `vitest.config.ts` on both: only the revision numbers differ (spec 1.462, EL-COMP-013 1.37).
- **Four rounds.** The last found that two different propositions that Lean prints alike (`⋯` below its depth limit, implicit arguments) shared one entry. Since d155c394b Lean compares the propositions, and the second gets ` (2)` in its id.
- **Programs of mine** on d155c394b: 40 theorems with an assumption are named, 9 controls without one are not. 20 more on the comparison are right: `⋯` pairs, implicit arguments, two instances behind `default`, `x : α` beside `x : List α` have two entries each; the same proposition with its variable in another place has one.
- **Mutants**: the author's 44, 43 killed. The survivor `inside-not-in-key` hides no assumption: it can only split one entry into two.
- **Known**: the number of a second entry depends on the order of the theorems. No id of the corpus has one.
- **On f0e6b20d5** (obj-O9): 27 test files, 867 passed; `tsc`, `check-ccr`, `check-lean-seam`, `check-front-hygiene`, `check-translate-imports` exit 0; `verify --gate` pass, with report, digest and the 12 recorded scenarios as committed.
- `pnpm check`: deferred to the sentinel. The gate of PROTOCOL §9.2 runs jointly with T-P6-429 and T-P6-439, led by a1633c41cdf09db76.
