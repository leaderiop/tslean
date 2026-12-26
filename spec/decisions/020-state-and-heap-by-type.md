# ADR-EL-020: State is threaded so that it survives a `throw`; a type is a value or an address for the whole program; the identity of unknown objects is a fresh unknown bit
> **Status:** Proposed
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) decisions D1, D2 and D7, and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §4.1 and §4.2
> **Change:** CCR-EL-415
> **Will change:** clauses of ADR-EL-007, 010, 012 and 014, step by step in P10 and P12. Until its step lands, each clause holds (see *Changes to older decisions*)

## Context

The translation is a pure function of values, and [ADR-EL-012](./012-tier1-ownership.md) refuses what that cannot express: module variables that change, objects with two names, and the comparison of objects. Many of the refused declarations of the corpus wait for one of these.

Three choices must be made before any of it is built, because every generated proof rests on them: what a `throw` does to the state, what decides whether an object is a value or lives in a heap, and what `===` answers where the model has no address.

## Decision

### 1. Writes survive a `throw` (D1)

JavaScript keeps the writes made before a `throw`. The state layer is therefore **inside** the exception layer: `ExceptT E (StateM S)`, never `StateT S (Except E)`. With the fault and divergence layers of ADR-EL-007 the carrier is

`ExceptT (JsFault ε) (StateT σ Option) α`.

A `catch` or `finally` starts in the state at the throw. Only a function that reads or writes a cell gets this carrier. A function that uses none stays in `JsResult`, and one lifting lemma takes its theorems along. A theorem about a stateful function speaks about any reachable state, or names the state it starts from, and the report says which.

```lean
inductive Fault (ε : Type) where | thrown (error : ε) | model
abbrev St (σ ε α : Type) := ExceptT (Fault ε) (StateT σ Option) α
def St.throwJs {σ ε α} (e : ε) : St σ ε α := throw (.thrown e)
def St.tryCatch {σ ε α} (m : St σ ε α) (h : ε → St σ ε α) : St σ ε α := fun s =>
  match m s with
  | some (.error (.thrown e), s') => h e s'
  | r => r

-- try { x = 1; throw e } catch { return x }      Node: 1
example : (St.tryCatch (do set 1; St.throwJs "e") (fun _ => get) : St Nat String Nat).run 0
    = some (.ok 1, 1) := rfl
-- the rejected order: with or without the write, the throw is the same
example : (do set 1; throw "e" : StateT Nat (Except String) Unit).run 0
    = (throw "e" : StateT Nat (Except String) Unit).run 0 := rfl

-- `partial_fixpoint` still works over the carrier
def countdown (n : Nat) : St Nat String Unit := do
  if n = 0 then St.throwJs "done" else
    modify (· + 1)
    countdown (n - 1)
partial_fixpoint
example : (countdown 2).run 0 = some (.error (.thrown "done"), 2) := by simp [countdown]; rfl
```

Lean 4.34.0 does not generate `partial_correctness` for this carrier. T-P10-01 supplies the rule for the facade.

### 2. A type is a value or an address, for the whole program (D2)

Each object type is placed once: its objects are **values**, as today, or **addresses** into a heap with one map per class. Types that can be assigned to each other share the placement, because one object can be seen at each of them. If one name of an object were a value and another an address, a write would be lost.

- A type stays a value unless a use needs identity or a shared write. Pure code never sees the heap.
- The report names the source line that moved a type into the heap. One use can move many types, so T-P12-01 counts first. A use that would move more than a tenth of the types gets a conversion at the border or a refusal.
- `readonly` never means "nobody writes". It is no reason to keep a type a value.
- "No two names" is never a silent note. It is checked, or it is an assumption that is printed and that is false of the program that breaks it.
- A generated **border theorem** connects each heap function with its pure version, so that theorems about the pure version apply to heap objects.

The second block below has the border theorem for a flat object. Nested objects were not tried. T-P12-02 tries one nested class and one `Map` of objects first, and stops if that fails.

### 3. `===` on unknown objects gives a fresh unknown bit (D7)

Where the model has no addresses, `a === b` on objects is a Boolean that nothing is known about, **drawn anew at each execution**. It comes from a supply that the run threads, and a theorem holds for every supply. The bit is not a function of the operands, and it is not one constant for each place in the source: a loop or a second call draws again.

- `o === o` on one name with no write between is `true`.
- An object that the function made itself is not an older one, so that comparison is `false`.
- The answer never comes from the types: a `{ x: number }` and a `{ y: number }` can be one object `{ x, y }`.
- For a type in the heap, `===` is equality of addresses, and the bit is not used.

```lean
-- As a function of its operands: `same(o, o)` is `true` and `same(o, { ...o })` is `false` in Node,
-- and Lean proves that the two answers are equal.
structure Point where n : Nat
opaque same : Point → Point → Bool
example (o copy : Point) (h : copy = o) : same o o = same o copy := by rw [h]

-- Drawn at each execution: both results are possible, so neither is provable.
structure Supply where
  next : Nat
  bits : Nat → Bool
def sameObject : StateT Supply Option Bool := fun s =>
  some (s.bits s.next, { s with next := s.next + 1 })
def twice : StateT Supply Option (Bool × Bool) := do return (← sameObject, ← sameObject)
theorem may_differ : ∃ s, (twice.run s).map (·.1) = some (true, false) := ⟨⟨0, (· == 0)⟩, rfl⟩
theorem may_agree : ∃ s, (twice.run s).map (·.1) = some (true, true) := ⟨⟨0, fun _ => true⟩, rfl⟩

-- The border theorem of a flat object: the heap method is the pure one at its address,
-- and every other address is unchanged.
structure Counter where n : Nat
structure Heap where counters : Nat → Option Counter
inductive Err where | dangling
def Counter.inc (k : Nat) (c : Counter) : Counter := { c with n := c.n + k }
def Heap.put (h : Heap) (a : Nat) (c : Counter) : Heap :=
  { h with counters := fun b => if b = a then some c else h.counters b }
def incAt (a k : Nat) : ExceptT Err (StateT Heap Option) Unit := do
  match (← get).counters a with
  | none => throw .dangling
  | some c => modify (·.put a (c.inc k))
theorem border (h : Heap) (a k : Nat) (c : Counter) (held : h.counters a = some c) :
    (incAt a k).run h = some (.ok (), h.put a (c.inc k)) := by
  simp [incAt, held, ExceptT.run, bind, ExceptT.bind, ExceptT.mk, ExceptT.bindCont, StateT.bind,
    get, getThe, MonadStateOf.get, liftM, monadLift, MonadLift.monadLift, ExceptT.lift, StateT.get,
    modify, modifyGet, MonadStateOf.modifyGet, StateT.modifyGet, pure, Functor.map, StateT.map]
```

Both blocks are complete files, checked on Lean 4.34.0. They show that the shapes are possible, not that they scale.

## Changes to older decisions

| Decision | Clause | Change | When |
|---|---|---|---|
| ADR-EL-007 | "Translated code lives in `JsResult ε α`" | A function that uses a cell lives in the carrier with state; every other function stays | T-P10-01 (library), T-P10-02 (translation) |
| ADR-EL-010 | A `try` that calls or sits in a function that writes back to its arguments is refused (`TSL-E505`) | The state at the throw carries the writes, so the reason is gone | T-P10-02 lands |
| ADR-EL-012 | "Object identity is refused" | `===` and `!==` on objects give the unknown bit; `includes`, `indexOf` and objects as `Map` and `Set` keys stay refused | T-P10-05 lands |
| ADR-EL-012 | The same clause, for a type in the heap | Equality of addresses, for all identity operations | T-P12-03 lands |
| ADR-EL-012 | "Aliased, escaped, captured, or shared mutable values are refused" | Module variables and cells that closures share are named cells | T-P10-02, T-P10-03 land |
| ADR-EL-012 | The same clause, for objects | Shared objects live in the heap | T-P12-03 lands |
| ADR-EL-014 | Inputs are trees, because "a runnable declaration cannot observe argument aliasing" | The reason ends for a type in the heap: such a declaration is tested with inputs that share an object (the generator is T-P6-313) | T-P12-03 lands |

Kept from ADR-EL-012: the post-state of a mutated argument on the `throw` path is part of the function, and functional translation under proven uniqueness stays the first choice.

## Alternatives considered

- **`StateT S (Except E)`.** This lost because the state is gone after a throw, and JavaScript keeps it.
- **A heap for all code.** This lost because every pure function would need frame conditions, and the present proofs would be lost.
- **Decide value or heap per function or per module.** This lost because two names of one object could then live in two worlds, and a write through one would be missed by the other.
- **Ask users for ownership annotations.** This lost because TypeScript has no ownership types, and nobody will write them into existing code.
- **Assume "no aliasing" in a note.** This lost because the reader does not see what is assumed; it repeats S10 to S12 of the study.
- **Read `readonly` as "never changes".** This lost because another name can still write the object, and S11 has such a program.
- **Identity as a function of the two values.** This lost because equal copies would give a provable `true` (first example of the second block).
- **One unknown bit for each place in the source.** This lost because a comparison in a loop, or in a function called twice, would answer the same each time.
- **Separation logic from the start.** Put off, not rejected: it is needed only for linked structures, when a user must prove something about them.

## Consequences

**Positive**: module state, caches, shared objects and comparisons of objects become expressible, and code that uses none of them keeps its model and its proofs.

**Negative**: a theorem about a stateful function mentions the state. A theorem that depends on identity is not provable before the heap. The heap can spread through assignable types.

**Trade-off accepted**: two carriers and two placements, in exchange for pure code that stays pure. The way back is the count of T-P12-01 and the prototypes T-P8-02 and T-P12-02, before `main` changes.
