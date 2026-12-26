# ADR-EL-021: A class hierarchy is one closed sum with a dispatcher per method, and a method receives the whole object
> **Status:** Proposed
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) decision D3 and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §4.3
> **Change:** CCR-EL-415

## Context

The tool refuses inheritance, overriding, `super.m()` and `instanceof`. The obvious Lean form is a structure that `extends` its base. That form is wrong for JavaScript: Lean passes the base part to an inherited method, so `this.name()` in a base method calls the base `name`, and the override is never seen. The wrong answer is even provable.

TypeScript adds two problems that Java and C# do not have. Class types are structural, so an object literal can have a class type without being an instance. And a program is open: a class outside the project can extend an exported one.

## Decision

**One sum per hierarchy.** A class hierarchy of the project becomes one Lean inductive type with one case for each concrete class. Each case holds all fields, the inherited ones included.

**A dispatcher per method.** `x.m()` calls a small function that chooses the body by the case. Where the exact class is known, or nothing overrides the method, the call goes to the body directly. An abstract method has a dispatcher and no body of its own. `instanceof` is a test of the case.

**A method receives the whole object**, never the base part. This also holds in inherited code: `this.m()` there goes through the dispatcher. `super.m()` calls the base body directly, with the whole object.

**A constructor is data flow.** It fills a partial record in JavaScript's order: base constructor, field initialisers, parameter properties, body. A field that is not set yet reads as `undefined`, also for an override that the base constructor calls.

**When the sum is complete.** It is complete only for a class with a private or protected member, because only an instance can then have the class type. Every other class type gets a case "other" for a non-instance, or the flow of such a value into it is refused.

**The claim is about the classes of the project.** For an exported function that takes a class, the report prints this "closed program" assumption. Its text must be false of a program that extends the class outside the project.

**Classes are accepted member by member.** One unsupported method does not refuse the class. A call of the refused member refuses its caller, or faults when the run gets there. If the refused member can write a field, the other members know nothing about that field. A caller with such a fault has the level "partial" (D6, [D-32](../../.tasks/decisions/D-32-score-of-running-code.md)) and does not count in the score.

Checked on Lean 4.34.0 (the block is one complete file; Node answers `2`):

```lean
-- class Base { name() { return 1 }  describe() { return this.name() } }
-- class Derived extends Base { name() { return 2 } }        new Derived().describe()
structure Base where x : Nat
structure Derived extends Base where y : Nat
def Base.name (_ : Base) : Nat := 1
def Base.describe (b : Base) : Nat := b.name
def Derived.name (_ : Derived) : Nat := 2
example (d : Derived) : d.describe = 1 := rfl                       -- the rejected form: wrong

inductive Obj where
  | base (x : Nat)
  | derived (x y : Nat)
def Obj.name : Obj → Nat | .base _ => 1 | .derived _ _ => 2           -- the dispatcher
def Obj.describe (this : Obj) : Nat := this.name                      -- the whole object
def Obj.isDerived : Obj → Bool | .derived _ _ => true | _ => false    -- `instanceof Derived`
example (x y : Nat) : (Obj.derived x y).describe = 2 := rfl

-- dispatch with recursion through the hierarchy, in one mutual block
inductive Shape where | square (n : Nat) | group (kids : List Shape)
mutual
def Shape.area : Shape → ExceptT String Option Nat
  | .square n => pure (n * n)
  | .group kids => total kids
partial_fixpoint
def total : List Shape → ExceptT String Option Nat
  | [] => pure 0
  | s :: rest => do return (← s.area) + (← total rest)
partial_fixpoint
end
example (n : Nat) : (Shape.square n).area = pure (n * n) := by rw [Shape.area]

-- rejected: a record of closures, when a method takes the same interface
/-- error: (kernel) arg #1 of 'Cmp.mk' has a non positive occurrence of the datatypes being declared -/
#guard_msgs in inductive Cmp where | mk (lessThan : Cmp → Option Bool)
-- rejected: "there is a type with these methods" is one universe too high for the result monad
class HasArea (α : Type) where area : α → Nat
structure Dyn where {self : Type} [inst : HasArea self] (value : self)
example : Type 1 := Dyn
/-- error: Application type mismatch -/
#guard_msgs (substring := true) in example : Type := ExceptT String Option Dyn
```

## Changes to older decisions

This decision changes no clause of an older ADR. The present refusals of inheritance are rules of components and are lifted by T-P9-09 (a call on a known class, P9), T-P12-04 (constructors), T-P12-05 (sums) and T-P12-07 (member by member). Whether an instance is a value or an address, and what `===` says about two instances, is [ADR-EL-020](./020-state-and-heap-by-type.md) and not this decision. The realm assumptions of ADR-EL-012 stay: prototypes that change at run time and `Symbol.hasInstance` are outside the model.

## Alternatives considered

- **Lean `extends` for inheritance.** This lost because it gives a wrong value for an overridden method: `1` where JavaScript gives `2`.
- **A record of closures for each object.** This lost because Lean rejects the type as soon as a method takes the same interface, and because it has no `instanceof`.
- **An object with a hidden type ("there is a type with these methods").** This lost because it lies in a higher universe and does not fit the result monad.
- **Contracts on base methods as the meaning of a call.** Not chosen as the meaning, because the user would have to write them. They can come later as an option on top.
- **An open sum without a statement.** This lost because the claim would be false for a class outside the project, and the reader would not know.
- **Refuse a class for one unsupported member.** This lost because one async method in a base class now refuses every class of zod that extends it.

## Consequences

**Positive**: overriding, abstract methods, `super.m()` and `instanceof` have Node's answer, and direct calls stay as simple as today.

**Negative**: a new class changes the sum and every dispatcher of its hierarchy, so proofs by cases get one case more. Large mutual blocks are slow in Lean. The time for a hierarchy of real size was not measured; T-P12-05 measures one of zod first, after the Lean upgrade.

**Trade-off accepted**: statements about a closed program that say so, in place of statements about every possible subclass.
