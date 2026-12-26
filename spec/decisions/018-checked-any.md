# ADR-EL-018: `any` and `unknown` are one universal value that is tested at each typed use; a failed test is a fault, never an answer
> **Status:** Proposed
> **Date:** 2026-12-26
> **Extracted-from:** [D-31](../../.tasks/decisions/D-31-coverage-programme.md) decision D5 and the [coverage study](../../.plan/reports/coverage-study-2026-12-26.md) §4.5
> **Change:** CCR-EL-415
> **Will replace:** clause (d) of [ADR-EL-006](./006-type-valid-input-only.md), when P13 lands. Until then the clause holds (see *Changes to older decisions*)

## Context

TypeScript code uses `any`, `unknown`, `JSON.parse` and casts. The type at such a place is a claim that nobody checked: TypeScript erases it, and Node runs no test. A model that answers from the claim proves false results. A text cast to a literal type and then read as that literal is such a result (S2 of the study).

Today a written `any` is refused, and `unknown` is accepted by separate rules for separate forms. Each rule needed its own repairs, and 14 of those repairs were still open tasks when this decision was taken. Without `any`, 60 % coverage cannot be reached, and `JSON.parse` and `catch (e: any)` stay out.

## Decision

**One value.** `any` and `unknown` have one Lean type, with a case for each kind of JavaScript value: `undefined`, `null`, boolean, number, bigint, text, symbol, array, object, function, address. It extends `TsLean.Unknown`; a second universal type is not added. A function is held as the address or name of a known function, because Lean rejects a case that holds a function over the type itself. A mutable object is held by its address ([ADR-EL-020](./020-state-and-heap-by-type.md)), because a copy is out of date after a write through another name.

**A test at each typed use.** A use is typed when it needs more than "some value": an assignment, argument or return at a typed place, `x as T`, an operator that is modelled for one kind only. The test compares the value with the type. If it fails, the run ends in a **model fault**. A model fault is no JavaScript exception, so no translated `catch` sees it.

**JavaScript's own behaviour comes first.** Where the language says what happens, the model says the same: `a.b` of `null` throws a `TypeError` that a `catch` can see, and `typeof a` is an answer. Only the claim of a type is tested.

**A property read looks where JavaScript looks, in the same order:**

1. *Own keys.* For an object these are its fields. A text and an array have own keys too: `length` and their indices. `"abc".length` is 3 and `[null][0]` is `null`.
2. *Inherited names.* For an instance these are the members of its class, then the names of the built-in prototypes: `"abc".at`, `(5).toFixed`, `{}.toString`. If the model has the member, it is the answer. If it does not, the read is a **model fault**.
3. *Otherwise `undefined`*, and only for a name that is known to be absent. This needs the complete list of names of each built-in prototype. The lists are compared with the supported Node version, and the realm assumption of [ADR-EL-012](./012-tier1-ownership.md) says that the program does not change the prototypes. A name about which nothing is known is a model fault.

So `a.foo` of a number is `undefined`, and `a.toFixed` of a number is never `undefined`. The rule holds for each operation that looks up a name: `a[k]`, a call `a.m()`, destructuring, and `k in a` of an object (of a text or a number it throws a `TypeError`). In general, a case that the model does not know ends in a fault and never in a default answer.

**A deep type is tested where it is read**, not all at once. Node reads one field at a time, and a wrong field that nobody reads changes nothing. The claim is then about the value that was read.

**What a theorem says:** if the model returns a value, Node returns the same value; if the model faults, nothing is claimed. A user who wants more proves that the fault cannot happen, or states "the argument fits `T`" as a hypothesis.

**The way in keeps what is known and no more.** A typed record that becomes `any` can have more keys than its type names, in another order. So the conversion is a relation, or a record with an unknown rest: it gives the declared fields, and it never proves the exact list of keys. A fresh literal is exact.

**Levels (D6, [D-32](../../.tasks/decisions/D-32-score-of-running-code.md)).** A declaration with a use that the model cannot run has the level "partial". It is reported, and it never counts in the score.

The shape, checked on Lean 4.34.0 (the block is one complete file):

```lean
inductive Fault where | thrown (e : String) | model
abbrev R (α : Type) := Except Fault α

-- a text is its list of UTF-16 code units, as in JavaScript
inductive Js where
  | undefined | null | bool (b : Bool) | num (n : Int) | str (units : List UInt16)
  | arr (xs : List Js) | obj (fields : List (String × Js)) | ref (address : Nat)
def text (s : String) : Js := .str (s.toList.flatMap fun c =>
  if c.toNat < 0x10000 then [c.toNat.toUInt16]
  else [(0xD7C0 + c.toNat / 0x400).toUInt16, (0xDC00 + c.toNat % 0x400).toUInt16])

-- a typed use is a test
def Js.asNumber : Js → R Int
  | .num n => .ok n
  | _ => .error .model

-- the names of the built-in prototypes (Node 26.13.0): complete lists, compared with the engine
def ofObject := ["constructor", "__defineGetter__", "__defineSetter__", "hasOwnProperty",
  "__lookupGetter__", "__lookupSetter__", "isPrototypeOf", "propertyIsEnumerable", "toString",
  "valueOf", "__proto__", "toLocaleString"]
def ofNumber := ["toExponential", "toFixed", "toPrecision"]
def ofText := ["anchor", "at", "big", "blink", "bold", "charAt", "charCodeAt", "codePointAt",
  "concat", "endsWith", "fontcolor", "fontsize", "fixed", "includes", "indexOf", "isWellFormed",
  "italics", "lastIndexOf", "link", "localeCompare", "match", "matchAll", "normalize", "padEnd",
  "padStart", "repeat", "replace", "replaceAll", "search", "slice", "small", "split", "strike",
  "sub", "substr", "substring", "sup", "startsWith", "toWellFormed", "trim", "trimStart",
  "trimLeft", "trimEnd", "trimRight", "toLocaleLowerCase", "toLocaleUpperCase", "toLowerCase",
  "toUpperCase"]
def ofArray := ["at", "concat", "copyWithin", "fill", "find", "findIndex", "findLast",
  "findLastIndex", "lastIndexOf", "pop", "push", "reverse", "shift", "unshift", "slice", "sort",
  "splice", "includes", "indexOf", "join", "keys", "entries", "values", "forEach", "filter",
  "flat", "flatMap", "map", "every", "some", "reduce", "reduceRight", "toReversed", "toSorted",
  "toSpliced", "with"]

-- `length` and the indices are own keys of a text and of an array
def indexed (xs : List Js) (k : String) : Option Js :=
  if k = "length" then some (.num xs.length)
  else (xs.zipIdx.find? fun (_, i) => toString i = k).map (·.1)

-- not an own key: a built-in name is a model fault here, because this sample has no functions;
-- only a name that is in no list is known to be absent
def inherited (names : List String) (k : String) : R Js :=
  if k ∈ names ++ ofObject then .error .model else .ok .undefined

-- a property read is JavaScript's own operation: own keys first, then the built-in prototypes
def Js.get (k : String) : Js → R Js
  | .undefined | .null => .error (.thrown "TypeError")
  | .bool _ => inherited [] k
  | .num _ => inherited ofNumber k
  | .str units => (indexed (units.map fun u => .str [u]) k).elim (inherited ofText k) .ok
  | .arr xs => (indexed xs k).elim (inherited ofArray k) .ok
  | .obj fields => (fields.lookup k).elim (inherited [] k) .ok
  | .ref _ => .error .model

example : (text "x").asNumber = .error .model := rfl
example (n : Int) : (Js.num n).asNumber = .ok n := rfl
example : Js.get "a" .null = .error (.thrown "TypeError") := rfl
-- own keys. Node: 3, "b", 2, 1, null
example : (text "abc").get "length" = .ok (.num 3) := rfl
example : (text "abc").get "1" = .ok (text "b") := rfl
example : (text "😀").get "length" = .ok (.num 2) := rfl
example : (Js.arr [.null]).get "length" = .ok (.num 1) := rfl
example : (Js.arr [.null]).get "0" = .ok .null := rfl
-- inherited names. Node: a function each time, so `undefined` would be false
example : (text "abc").get "at" = .error .model := rfl
example : (Js.arr []).get "map" = .error .model := rfl
example : (Js.obj []).get "toString" = .error .model := rfl
example (n : Int) : (Js.num n).get "toFixed" = .error .model := rfl
example (b : Bool) : (Js.bool b).get "valueOf" = .error .model := rfl
example : (Js.obj [("toString", .null)]).get "toString" = .ok .null := rfl
-- absent names. Node: `undefined`
example (n : Int) : (Js.num n).get "a" = .ok .undefined := rfl
example (b : Bool) : (Js.bool b).get "a" = .ok .undefined := rfl
example : (text "abc").get "3" = .ok .undefined := rfl
example : (Js.arr [.null]).get "01" = .ok .undefined := rfl
example : (Js.obj []).get "length" = .ok .undefined := rfl

-- a typed record that becomes `any`: the declared field is known, the list of keys is not
-- (`fields` is in JavaScript's key order; the keys of the other kinds are left out here)
structure P where a : Int
def Js.keys : Js → R (List String)
  | .undefined | .null => .error (.thrown "TypeError")
  | .obj fields => .ok (fields.map (·.1))
  | _ => .error .model
def Holds (p : P) (v : Js) : Prop := ∃ fields, v = .obj fields ∧ fields.lookup "a" = some (.num p.a)

theorem declared {p v} (h : Holds p v) : v.get "a" = .ok (.num p.a) := by
  obtain ⟨fields, rfl, h⟩ := h; simp [Js.get, h]
theorem keys_not_fixed (p : P) : ∃ v w, Holds p v ∧ Holds p w ∧ v.keys ≠ w.keys :=
  ⟨.obj [("a", .num p.a)], .obj [("b", .null), ("a", .num p.a)],
    ⟨_, rfl, by simp⟩, ⟨_, rfl, by simp [List.lookup]⟩, by simp [Js.keys]⟩

-- a function cannot be held as a function
/-- error: (kernel) arg #1 of 'Bad.fn' has a non positive occurrence of the datatypes being declared -/
#guard_msgs in inductive Bad where | fn (f : List Bad → Bad)
```

### Stages

| Stage | What is accepted | Task |
|---|---|---|
| A | An `any` that is only stored or passed on, as an opaque value | T-P11-20 (P11) |
| B | A more precise type where the checker or the flow of values has one, for example `new Map()` with a type on the left | T-P6-323 (P6) |
| C | The universal value and the test at each use | T-P13-01, T-P13-02 (P13) |
| — | The special rules for `unknown` are replaced by the same rule and deleted | T-P13-03 (P13) |

## Changes to older decisions

| Decision | Clause | Change | When |
|---|---|---|---|
| ADR-EL-006 | Clause (d), "`any` is never verified, whatever its origin" | Narrowed to the *uses* of `any`. A value that is only stored or passed carries no claim. Every use stays refused with `TSL-E100` | T-P11-20 lands |
| ADR-EL-006 | Clause (d), the rest of that sentence and the origin in `TSL-E100` | Replaced by this decision | T-P13-02 lands |
| ADR-EL-006 | "no dynamic type is added" (last paragraph) | Replaced: this is the dynamic type. "No new trust point is created" stays true, because every claim is tested | T-P13-02 lands |
| ADR-EL-012 | "Reflective operations … require a proven exact static type or an explicit exactness assumption" | A third way: the weaker answer "the declared keys, and possibly others" | T-P11-18 lands |

Not changed: the checker's **error type** stays refused. It is no `any` of the program; it says that the checker failed. Clauses (a), (b) and (e) of ADR-EL-006 stay as they are.

## Alternatives considered

- **Trust the claimed type (`x as T` is true).** This lost because it is the cause of the first family of false results: the model answers from the type and Node from the value. An assumption in the report does not repair a wrong answer.
- **Treat `any` as an integer or an opaque atom with laws.** This lost because two different objects would then obey the laws of integers.
- **Ask users to write `unknown` in place of `any`.** This lost because it was tried at four places of zod and gave 85 type errors ([D-18](../../.tasks/decisions/D-18-zod-row3-waiver.md)).
- **Keep refusing.** This lost because the coverage goal is then impossible, and `JSON.parse` and `catch (e: any)` stay out.
- **Test the whole deep type at the cast.** This lost because it faults for a bad field that Node never reads, and costs a walk of the value at each cast. It is not unsound, only weaker.
- **Repair each special case of `unknown`.** This lost because the cases share one cause; D-31 parks them until the general rule covers them.

## Consequences

**Positive**: one rule covers `any`, `unknown`, casts and parsed data, and a wrong claim can no longer become an answer.

**Negative**: a proof about dynamic code has one case for each test, and theorems hold only for runs that do not fault. The unknown rest of a record has no known precedent, so T-P11-17 tries it first; if the prototype fails, operations that list keys stay refused for such values.

**Trade-off accepted**: weaker statements ("if it returns") in place of a refusal, and never a statement that Node contradicts.
