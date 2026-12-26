# ADR-EL-024: A TypeScript type has one Lean type in the whole program; a conversion between two copies is not enough
> **Status:** Proposed
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) decision D8 and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §4.1 and §2.2
> **Change:** CCR-EL-415

## Context

The translator names some types where it meets them. An unnamed union such as `string | number` in a field of an exported record was declared once in each module that uses it. Lean then has two types for one TypeScript type and rejects the program. In the study, std-semver was rewritten into supported forms, 77 values were extracted, and the result was 0 of 90, because Lean rejected the project for such errors.

The opposite mistake is worse. Two different things with one name were merged, and a union member got the fields of a constant (S5).

All later work on types is multiplied by the number of copies, so this is decided before P9 to P14.

## Decision

**One identity, one Lean type.** Each TypeScript type of a project has an identity, computed once for the whole project from its structure and its declarations. Each identity has exactly one Lean type, declared in one place, and every module uses it. This holds for unnamed, imported, generic and variant types as for named ones. The instances of a generic at different arguments are different types.

**Two identities never share a name.** A type and a value with the same name, or two declarations with the same name in two modules, stay apart.

**A conversion between two copies is not the final state.** A conversion is right only between types that *are* different TypeScript types, for example from a member to its union. Where T-P6-295 closes a gap with a conversion between two copies of one type, T-P6-333 replaces it with one type.

**A test keeps this.** It lists every generated type with its identity, over the corpus, the generality libraries and a fixture with unnamed, imported, generic and variant types. No identity has two Lean types.

Why a conversion is not enough, checked on Lean 4.34.0 (the block is one complete file):

```lean
-- `string | number`, declared in each of two modules
inductive A.StrOrNum where | str (s : String) | num (n : Int)
inductive B.StrOrNum where | str (s : String) | num (n : Int)

-- Lean rejects the use across modules, also inside a list
def A.count : List A.StrOrNum → Nat := List.length
/-- error: Application type mismatch -/
#guard_msgs (substring := true) in example (xs : List B.StrOrNum) : Nat := A.count xs

-- with a conversion it is accepted, but a heap with one map per type now holds one object twice:
-- a write at one copy is not seen at the other
structure Heap where
  a : Nat → Option A.StrOrNum
  b : Nat → Option B.StrOrNum
def Heap.writeA (h : Heap) (i : Nat) (v : A.StrOrNum) : Heap :=
  { h with a := fun j => if j = i then some v else h.a j }
example (h : Heap) (i : Nat) (v : A.StrOrNum) : (h.writeA i v).b i = h.b i := rfl
```

Beside the lost write, a theorem about one copy says nothing about the other, and each list, function and map between two modules needs its own conversion and a proof about it.

## Changes to older decisions

This decision changes no clause of an older ADR. It states a rule that was never written, and [ADR-EL-020](./020-state-and-heap-by-type.md) (one placement for each type) and [ADR-EL-021](./021-classes-as-closed-sums.md) (one sum for each hierarchy) rest on it. The rule binds the translator when T-P6-333 lands.

## Alternatives considered

- **A conversion at each border between modules.** This lost because of the lost write above, and because the number of conversions grows with the number of pairs of copies.
- **One Lean type for each structure, whatever it is called.** This lost because it merges types with different declarations. A class with a private member is not the same type as a record with equal fields, and theorems about one would speak about the other.
- **One Lean type for each name.** This lost because unnamed types have none, and because a type and a value can share a name (S5).
- **All types of a project in the module that uses them first.** This lost because the place then depends on the order of the files, and a small edit moves a type and its theorems.

## Consequences

**Positive**: modules fit together, a theorem about a type holds everywhere, and an unsupported type is repaired once.

**Negative**: names are chosen for the project and not for one module, so a new declaration can change where a type is declared. Generated text changes when T-P6-333 lands.

**Trade-off accepted**: one pass over the whole project before a module is emitted.
