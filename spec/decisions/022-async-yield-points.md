# ADR-EL-022: `await` is a yield point: facts about shared state are checked again after it, and until yield points are modelled a guard refuses or states each such read
> **Status:** Proposed
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) (study phase 7) and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §3A
> **Change:** CCR-EL-415
> **Will replace:** the realm assumption "no cross-`await` shared mutable state" of [ADR-EL-012](./012-tier1-ownership.md), when T-P14-04 lands. Until then the assumption stays

## Context

An async function is translated today as if it ran to its end without a pause. Between two reads with an `await` in the middle, other code can write. Lean then proved that `o.v` is unchanged where Node shows another value (S11 of the study). The assumption that covers this says that such code is refused, and it was not.

JavaScript makes the problem smaller than threads do. One job runs at a time and to its end (ECMA-262, *Jobs and Host Operations to Enqueue Jobs*). So a proof between two `await`s stays valid, and only facts about shared state are at risk, and only at an `await`.

## Decision

The work has a fixed order. No later step starts before the earlier one is on `main`.

**1. A guard first (P6, T-P6-302).** A mutable place that is read before and after code that the model does not see is refused, or read again as an unknown value, unless the function owns the object. Where a refusal costs too much, one located assumption for the place says what must not happen. Its text must be false of the program that breaks it.

**2. A test oracle (P14, T-P14-02).** A controlled scheduler runs the real program in many orders, before the model of yield points is written.

**3. Separate parts (P14, T-P14-01).** An async form whose parts touch no shared mutable place is sequential code. The separation is proved from what each part reads and writes.

**4. Yield points (P14, T-P14-03, T-P14-04).** A run is a pool of tasks. Each segment between two `await`s runs whole. After an `await`, a fact about shared state holds only if every other segment keeps it.

- An invariant that each segment keeps holds in every order.
- Other code is any code that keeps the stated invariant. The default invariant is empty, so by default nothing is known after an `await`.
- `await` of a plain value yields too.
- The pool has no order. That allows more orders than Node has, so a safety theorem stays true, and some theorems that depend on the order of promises are not provable.
- The order in which parts start is fixed. The order in which they end is not.
- Nothing is claimed about the end of a program, because that needs a fair event loop and network.

**Reports use four labels for async results**: proved for all runs; proved under a contract for the environment; checked in a bounded model; tested by replay.

**Effect programs differ.** A fiber can yield after a number of operations (2,048 by default), not only at a visible point. "Whole between two `await`s" is therefore not used for a fiber: the adapter of ADR-EL-016 treats every operation as a possible yield, or records the scheduler setting as an assumption.

Checked on Lean 4.34.0 (the block is one complete file):

```lean
inductive Prog (S : Type) where
  | done
  | seg (f : S → S) (k : S → Prog S)      -- one whole segment, then a yield; `k` keeps what it read

def Safe {S} (I : S → Prop) : Prog S → Prop
  | .done => True
  | .seg f k => ∀ s, I s → I (f s) ∧ Safe I (k s)

abbrev Config (S : Type) := S × List (Prog S)
inductive Step {S} : Config S → Config S → Prop
  | run (s f k l r) : Step (s, l ++ .seg f k :: r) (f s, l ++ k s :: r)
inductive Reach {S} : Config S → Config S → Prop
  | refl (c) : Reach c c
  | tail {a b c} : Reach a b → Step b c → Reach a c

-- an invariant that each segment keeps holds in every order, for any number of tasks
theorem yield_inv {S} {I : S → Prop} {c c' : Config S} (h : Reach c c')
    (h0 : I c.1) (hs : ∀ p ∈ c.2, Safe I p) : I c'.1 ∧ ∀ p ∈ c'.2, Safe I p := by
  induction h with
  | refl => exact ⟨h0, hs⟩
  | tail _ step ih =>
    obtain ⟨hi, hp⟩ := ih
    cases step with
    | run s f k l r =>
      have safe := hp (.seg f k) (by simp) s hi
      refine ⟨safe.1, fun p hm => ?_⟩
      simp only [List.mem_append, List.mem_cons] at hm
      rcases hm with hm | rfl | hm
      · exact hp p (by simp [hm])
      · exact safe.2
      · exact hp p (by simp [hm])

-- const a = n; await tick(); n = a + 1        two of them, from 0: Node ends at 1
def inc : Prog Nat := .seg id fun a => .seg (fun _ => a + 1) fun _ => .done
theorem lost_update : Reach (0, [inc, inc]) (1, [.done, .done]) :=
  .tail (.tail (.tail (.tail (.refl _)
    (.run 0 id _ [] [inc])) (.run 0 id _ [_] [])) (.run 0 _ _ [] [_])) (.run 1 _ _ [.done] [])
```

The sketch has no results of promises, no joins, no exceptions and no heap. It shows that the rule is right, not that it scales.

## Changes to older decisions

| Decision | Clause | Change | When |
|---|---|---|---|
| ADR-EL-012 | The realm assumption "no cross-`await` shared mutable state" | Its text stays, but it is no longer the only protection: each read at risk is refused or has its own located assumption | T-P6-302 lands |
| ADR-EL-012 | The same assumption | Removed for translated async code: shared state across `await` is modelled | T-P14-04 lands |
| ADR-EL-015 | "Reports use exactly these five claim levels" | The five levels stay. An async result also prints one of the four labels; "checked in a bounded model" goes with BOUNDED, and "tested by replay" with TESTED | T-P14-02 (replay), T-P14-04 (the others) |

ADR-EL-016 does not change.

## Alternatives considered

- **Keep running an async function through every `await`.** This lost because it proves false statements about shared state.
- **Yield points without a guard first.** This lost because the false results are open now, and the full model needs the heap of P12.
- **Interleave at every statement, as for threads.** This lost because JavaScript runs one job to its end, so proofs would pay for orders that cannot happen.
- **Fix the order of ready tasks as Node does.** Not chosen for the theorems: a proof about all orders is stronger, and Node's timing depends on the host. The replay tests do use real orders.
- **TLA+ or a model checker in place of a semantics.** This lost because it checks a model that somebody wrote and not the code. An export for protocols between services can follow after the yield points (P15).

## Consequences

**Positive**: no theorem depends on a pause that the reader does not see, and sequential proofs stay valid between two `await`s.

**Negative**: after an `await` nothing is known about shared state without an invariant. Exact results, such as "adds exactly 1", need more than an invariant.

**Trade-off accepted**: the guard refuses async programs that are accepted today, because what was proved about them could be false.
