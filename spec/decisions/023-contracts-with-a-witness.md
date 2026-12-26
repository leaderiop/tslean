# ADR-EL-023: External code has a contract with a witness that Lean checks and a test against the real package, or the default "any value or a throw"; `.d.ts` files are never trusted
> **Status:** Proposed
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §4.9
> **Change:** CCR-EL-415

## Context

Most programs call packages whose code the tool does not read. Today such a call is refused, and the message asks for a contract that nobody can write. Only the declaration file describes the package, and declaration files are often wrong: a study found mismatches in 49 of 54 libraries (TSTest, [paper](https://users-cs.au.dk/~amoeller/papers/tstest/paper.pdf)).

A contract is an assumption, and it can fail in two ways. It can **contradict itself**, and then everything is provable; other verifiers had such contracts for years. Or it can be **wrong about the package**, and then the theorems are about another function.

## Decision

**A contract is written in a project file.** It names the function by the origin of its declaration ([ADR-EL-005](./005-recognize-by-declaration-origin.md)). It says what must hold before, what holds after, what the function writes, what it keeps, and what it throws.

**Each contract comes with a witness**: a function that satisfies it. Lean checks this, so a contract that contradicts itself cannot be declared. Proofs see the contract and never the witness. The best witness is a small TypeScript version of the function, because it is also the test oracle.

**Where the Lean text lives.** A person writes the contract, the witness and, if Lean does not find it alone, the proof that the witness satisfies the contract. All of this is in the project file, and the tool never writes there. From it the translator generates the condition (`ClampSpec` in the block below) and the `opaque` constant, whose type carries the condition, into `External.lean`. That file stays generated, as [BEH-EL-019](../behaviors/005-p2-translation.md) says; nobody edits it, and regeneration gives the same text. So no hand-written External file is needed.

**A theorem gets the contract from the type of the constant**, not from a hypothesis of its own. A theorem that states its own hypothesis about an outside function is still valid Lean, but this hypothesis is not a contract. The report lists it as a hypothesis with no witness and no test, and it is never shown as a contract.

**Each contract is tested against the real package** on generated inputs, in the worker of the differential test, with no network. A witness stops contradictions, not mistakes. Each theorem that uses a contract prints it with "tested on n inputs" or "not tested". If a test fails, every such theorem is reported "not valid".

**Code with no contract has a default meaning:** any value or a throw, new at each call.

- The declared type of the result is a claim, so the value is tested at its typed uses ([ADR-EL-018](./018-checked-any.md)).
- The call may write every object it can reach, so a read after it is a new read ([ADR-EL-022](./022-async-yield-points.md) step 1).
- The answers come from a supply that the run threads. A function with such a call has the carrier with state, and so has each of its callers ([ADR-EL-020](./020-state-and-heap-by-type.md) section 1).
- Two calls with equal arguments may differ. `f(x) === f(x)` has no provable answer, also through a wrapper function.
- The report lists each such call. A result that rests on it does not count in the score (D6, [D-32](../../.tasks/decisions/D-32-score-of-running-code.md)).

**Equal arguments give equal results only where the contract says so.** A contract that is stated about a Lean *function* says it silently, as the block below shows. Two things follow. The contract must say whether the result depends on the arguments alone; if not, the result is drawn new at each call and the contract limits it. And an argument may be passed only if its Lean form has lost nothing that the result depends on (T-P6-293).

`console.log` is a no-op with the note "output is not modelled".

Checked on Lean 4.34.0 (the block is one complete file, and no theorem in it uses an axiom beyond `propext`, `Classical.choice` and `Quot.sound`):

```lean
-- the contract of an outside `clamp`, with its witness
def ClampSpec (f : Int → Int) : Prop := ∀ x, 0 ≤ f x ∧ f x ≤ 10
opaque clamp : { f : Int → Int // ClampSpec f } := ⟨fun _ => 0, fun _ => by simp⟩
theorem clamp_le (x : Int) : clamp.1 x ≤ 10 := (clamp.2 x).2

-- a contradictory contract has no witness, and Lean rejects its declaration
def Bad (f : Int → Int) : Prop := ∀ x, f x < 0 ∧ 0 < f x
theorem bad_has_no_witness : ¬ ∃ f, Bad f := fun ⟨_, h⟩ => by have := h 0; omega
/-- error: failed to synthesize 'Inhabited' or 'Nonempty' instance -/
#guard_msgs (substring := true) in opaque bad : { f : Int → Int // Bad f }

-- a contract about a function says "equal arguments, equal results" without saying so
example (x : Int) : clamp.1 x = clamp.1 x := rfl

-- the default: an answer from outside, new at each call
structure World where
  next : Nat
  answers : Nat → Except String Int
def unknownCall : StateT World Option (Except String Int) := fun w =>
  some (w.answers w.next, { w with next := w.next + 1 })
def twoCalls : StateT World Option (Except String Int × Except String Int) := do
  return (← unknownCall, ← unknownCall)
theorem may_differ : ∃ w, (twoCalls w).map (·.1) = some (.ok 1, .error "e") :=
  ⟨⟨0, fun | 0 => .ok 1 | _ => .error "e"⟩, rfl⟩
```

## Changes to older decisions

| Decision | Clause | Change | When |
|---|---|---|---|
| ADR-EL-006 | Clause (c), "A `.d.ts` or `@types` file types only external or ambient boundaries, through the assumption path" | The type of a result from outside is no longer assumed: it is tested at each typed use | T-P11-26 lands |
| ADR-EL-012 | "External contracts declare `modifies` and `captures` clauses" | Kept and extended: before, after, throws, whether the result is fixed by the arguments, and the witness | T-P11-24 lands |
| ADR-EL-012 | "Anything outside these rules is refused or appears as an explicit reported assumption" | A call without a contract has the default meaning and is listed | T-P11-26 lands |
| ADR-EL-013 | External functions' "contracts become theorem hypotheses or explicit assumptions" | The hypothesis form ends. The contract is in the type of the `opaque` constant, with a witness, and the report prints it as an assumption. The text of BEH-EL-019 that rests on this clause ("an external's contract enters a proof as a theorem hypothesis") changes in the same task | T-P11-24 lands |
| ADR-EL-013 | "hand-written External files", which "supply opaque implementations or contract parameters" | The part that a person writes is the project file; `External.lean` is generated from it | T-P11-24 lands |
| ADR-EL-007 | "Translated code lives in `JsResult ε α`" | Not for a function that calls outside code whose result is new at each call, nor for its callers (the row is in ADR-EL-020) | T-P11-26 lands |
| ADR-EL-015 | A theorem over a contract is PROVEN beside an ASSUMED contract | The contract also prints its test status, and after a failed test the theorem is "not valid" and no longer PROVEN | T-P11-25 lands |

Kept from [ADR-EL-013](./013-generated-external-proof-files.md): external functions are `opaque`, generated and library code has no `axiom`, Proof files are separate and hand-written, and regeneration does not touch what a person wrote. Its clause on contracts is not kept (rows above).

## Alternatives considered

- **Trust `.d.ts` files.** This lost because they are often wrong, and nothing would say so.
- **A contract as an `axiom` or a bare hypothesis.** This lost because a contradiction in it proves everything, and nobody sees it.
- **A witness without a test.** This lost because a contract with a witness can still be false of the package.
- **A test without a witness.** This lost because a test tries some inputs, and a contradiction can hide at the others.
- **Unknown code as an opaque function of its arguments.** This lost because equal arguments then prove equal results, which is how the false equalities of S6 arose.
- **Keep refusing unknown code.** This lost because the caller often has properties that do not depend on the call.
- **Record `console.log` as output.** Not taken now: no property of the study needs it.

## Consequences

**Positive**: a package that ships only types can be used, no contract can make everything provable, and the reader sees how far each contract was tested.

**Negative**: users write a witness for each contract. A caller of unknown code can prove little about the result. A tested contract can still be wrong for an input nobody tried.

**Trade-off accepted**: more work for each contract, because a wrong contract makes a theorem worthless without a sign.
