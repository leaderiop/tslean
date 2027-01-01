# Discriminated unions in TSIR (v0 capability)

> **Document ID:** EL-COMP-018 · **Revision:** 1.23 · **Date:** 2026-12-29
>
> | Property | Value |
> | --- | --- |
> | Status | Active (capability statement) |
> | Registered | CCR-EL-135 (T-P1-15); revision 1.1: CCR-EL-136 (T-P1-16); revision 1.2: CCR-EL-137 (T-P1-17); revision 1.4: CCR-EL-145 (T-P0-29); revision 1.5: CCR-EL-148 (T-P0-37); revision 1.6: CCR-EL-150 (T-P2-22); revision 1.7: CCR-EL-277 (T-P6-14); revision 1.8: CCR-EL-381 (T-P6-109); revision 1.9: CCR-EL-387 (T-P6-160); revision 1.10: CCR-EL-394 (T-P6-178); revision 1.11: CCR-EL-397 (T-P6-154); revision 1.12: CCR-EL-402 (T-P6-226); revision 1.13: CCR-EL-404 (T-P6-208); revision 1.14: CCR-EL-414 (T-P6-212); revision 1.15: CCR-EL-413 (T-P6-295); revision 1.16: CCR-EL-423 (T-P6-337); revision 1.17: CCR-EL-425 (T-P6-279, T-P6-305, T-P6-349), CCR-EL-432 (T-P6-398, T-P6-341); revision 1.18: CCR-EL-456 (T-P6-413); revision 1.19: CCR-EL-451 (T-P6-306); revision 1.20: CCR-EL-572 (T-P6-572); revision 1.21: CCR-EL-515 (T-P6-504); revision 1.22: CCR-EL-529 (T-P6-529); revision 1.23: CCR-EL-576 (T-P6-576) |

## What maps

A type alias whose target is a union maps to a TSIR `union` declaration when
the members have a common discriminant (revision 1.7, T-P6-14): a property that
EVERY member declares, required, with a unit literal type — a string literal or
a boolean literal — the literals pairwise distinct. This is TypeScript's own
narrowing rule (a property of a unit literal type in every member), not a name
convention. When several properties qualify, the first in a stable order is the
discriminant: `_tag`, `kind`, `type` (a union they discriminated before keeps its
form), then every other qualifying property by name (code-unit order). The others are
constants of each variant's type, as the discriminant is (revision 1.17, *The constants of a type*):
no field of the variant's record, and read as the constant of the variant. A number
literal is no tag (the TSIR union form carries strings and booleans), and a
boolean discriminant has at most two members (`tsir/0.8`, EL-COMP-005 §3):

| Shape | v0 behaviour |
| --- | --- |
| `type Issue = { code: "too_small"; minimum: number } \| { code: "custom"; message: string }` | maps; `tagField` is `code` |
| `type SafeParse = { success: true; data: number } \| { success: false; error: string }` | maps; `tagField` is `success`, the variant tags the booleans `true` and `false` |
| `type M = { _tag: "Eq"; … } \| { _tag: "SomeMatch"; matcher: M }` | maps; the self-referencing member fields become the union's own ref (the alias name is pre-registered before member fields map, so recursion terminates) |
| `type V = typeof Schema.Union([Schema.Struct({ _tag: Schema.Literal("A"), … })]).Type` | maps by the members the checker gives the type, under the alias's name (revision 1.11, T-P6-154), as a value of the type does; a tag that is a constant, a spread and a computed field are read as the checker resolves them. Nothing is read from the initializer's syntax (revision 1.14) |
| `Schema.Struct` consts (`const R = Schema.Struct({ … })`, `type R2 = typeof R.Type`) | map to a single record ref, from the type the checker gives them (revision 1.14) |
| string-literal unions | map to an enum decl (member-derived name, T-P0-05) |
| `true \| false` | maps to `bool` |
| `T \| undefined` / `T \| null` | maps to `option` (one absent value; `none` says which) |
| `T \| null \| undefined` | maps to `option` with `none: "both"` (T-P6-56), and so does an optional field `k?: T \| null` (T-P6-766): `null === undefined` is false, so the Lean value (`TsLean.Nilable`) keeps the two apart |

## Revision 1.1 — identifier members and schema wiring (T-P1-16, CCR-EL-136)

*(The reading of an initializer below is removed by revision 1.14. What makes a constant schema wiring is no longer its text: [EL-COMP-011](011-effect-adapter.md) §6, T-P6-288.)*

`Schema.Union` members may be IDENTIFIERS of sibling schema consts: the
member's shape resolves from that const's `Schema.Struct` initializer
(cycle-guarded by a resolving set, depth-bounded). `Schema.*` module
constants themselves lower as SCHEMA WIRING — outcome `typeOnly`, excluded
from refusal accounting (the legacy census's wiring bucket) — instead of
refusing on the opaque library callee.

## Revision 1.2 — residual E103 classification and refusal-detail surfacing (T-P1-17, CCR-EL-137)

The census's residual 69 `TSL-E103` declarations are classified:
- **unknown-typed fields** (`Schema.Unknown`, `Record<string, unknown>`): the
  v0 dialect has no unknown — the refusal names the construct
  (`Schema.Unknown field — the v0 dialect has no unknown`). Standing
  limitation until an opaque/JSON model exists (P2).
- **Match.type<>().pipe bodies**: refuse `TSL-E214` (object literal / lambda
  forms) — Effect semantics stay in P5's lane.
- **annotation-site resolution gap**: at some schema-wrapped sites the
  remote type handle serves no `text`, so the alias/ids resolution misses
  and the union re-expands through checker constituents whose members hide
  their tags — recorded as the follow-up slice; the refusal diagnostics now
  SURFACE with their sharp message (function-level refusal diagnostics were
  previously dropped, leaving census rows unattributable).

## Literals beside a record (revision 1.8, T-P6-109)

String and number literals beside one record (`"full" | "long" | Style`)
map to the `typeofUnion` with a record member of EL-COMP-005 §3, under the rules
of that member: a record that a literal is assignable to stays refused
(`TSL-E103`). The member of a kind is what a union of its literals alone maps to:
string literals are their `enum`, number literals are `num`, one literal is
itself. So the value a `typeof` test leaves has the member's type, and a `switch`
over the string literals is still exhaustive.

`string & {}` is `str`. It is TypeScript's spelling of `string` that keeps the
literals beside it in a union apart, and `{}` excludes no string. String literals
beside it are any string too: `"full" | (string & {})` is `str`, and
`"full" | (string & {}) | Style` is the union of `str` and `Style`. The literals
are lost to a claim, which can only make it weaker.

## Records with no tag (revision 1.9, T-P6-160)

A union of records none of whose fields is a tag maps to ONE record when the
presence of a field tells its members apart: tempo's
`{ date: S; time: S } | { date: S } | { time: S }` is `{ date?: S; time?: S }`,
an open record (`exact: false`, EL-COMP-005 §3). It has every member's fields,
each optional unless every member requires it. Alone it is that record; beside
primitives, literals or a `Date` it is the record member of the `typeofUnion`, so
tempo's `Format` is the union of `str` and it. The conditions:

- of any two members, one requires a field that the other does not declare;
- a field several members declare has one type and one optionality in them. No
  read of a field then narrows the union, and the record's field has the type of
  each member's;
- a field that some member leaves out admits neither `undefined` nor `null` (nor
  is `unknown`) in the others: absent and present with a nil would be one value;
- a member is a plain record: no class, whose prototype supplies members, and no
  array, `Map` or function.

The record is weaker than the union in two ways, and neither lets a false claim
through. It does not say that one of the members holds: it has the value `{}`,
which the union has not. A claim is then about more values than the program has,
so it can only be harder to prove. And a value typed `{ date: S }` may hold a
`time` of any type, which the record's field would call `S`. No consumer reads
such a field unless something says that it is present: outside a generic body
TypeScript itself reads only the fields every member declares until a test, an
assignment or a predicate narrows the value, and EL-COMP-007 §6 (*Records with no
tag*) refuses the flows, the narrowed values and the reads of a generic body's
instance that would (`TSL-E305`).

The presence test `"date" in x` (revision 1.10, T-P6-178) is the presence of the
field in the open record, and `x.date` where TypeScript narrowed `x` is the
present field. The record holds a field that admits no nil, so present and not
`undefined` are one. That the value holds no `date` its member does not declare is
a reliance located at the test and at the read (EL-COMP-007 §6), except over an
exact value. The key is a constant string that at least one member requires, at
least one leaves out, and none declares optional: an optional field may be present
with the value `undefined`, which the record does not tell from absent. Any other
`in` stays `TSL-E201`, as does one whose operand is typed by a type parameter.

TypeScript also infers such a union where the program writes none: `c ? a : b`,
`[a, b]`, `{ ...(c ? a : b) }`. An expression that builds its value so has the
type its context demands, when there is one, and the open record only without
one: returned as `{ x?: S; y?: S }`, each arm is a value of that record. So has an
object, tuple or list literal around such an expression, whose inferred type holds
the open record at some depth: `{ p: c ? a : b }`, `[c ? a : b, 1]`. An object
literal or a merge takes the record of its context only when that record declares
every key it writes; the merge of a cast that drops one keeps its own type.

The other form, an inductive with one constructor per member, says which member
holds. It would need a new TSIR declaration, and at a value with an undeclared
field its constructor would be the static type's choice, not the presence test's:
the same boundary reliance, for a gain that only `in` would use, and the open record answers `in` too.

## The declaration of a union (revision 1.11, T-P6-154)

The members of a union of object types decide its declaration, not the way it is
written. With `type U = A | B` and `type Maybe<T> = T | undefined`, all of these have the
members of `U`, so each is `U`, or an `option` of `U` with the nils the type has:

| Type | TSIR |
| --- | --- |
| `U \| undefined`, `Maybe<U>`, `type M = Maybe<U>`, `NoInfer<U> \| undefined` | `option` of `U`, none `undef` |
| `Maybe<U \| null>`, `M \| null` | `option` of `U`, none `both` |
| `NonNullable<M>`, `Exclude<M, undefined>`, `T extends undefined ? never : T` at `M`, `M & {}` | `U` |
| the union a test leaves, `B \| A` over the same `A` and `B` | `U` |

Members are compared as checker types: two aliases that each spell type literals of one
shape are two unions. When several aliases of the module have the same members, one
declares them, in this order: an alias that spells the members before one that takes them
from another type (`Maybe<U>`, a generic instance `Res<number>`); then one that adds no nil;
then the first in the source. A generic alias, and an alias of a namespace or of another
module, declares no union here. The choice is read from the declarations, so it does not
depend on which alias is mapped first. An alias whose union is refused refuses every type
with its members, with the same code.

Only that alias gives a union a name (revision 1.12, T-P6-226). A union no alias of the module
declares is the declared union with the same variants, when it has one, and else is
named by its tags and a digest of its variants, wherever it is written: a field, a parameter
and a constant give it no name. So `type S = { R: P | Q }` declares nothing under
`R`, whatever alias, interface, enum or class has that name, and the unions at two fields of
one name are two declarations unless they have the same variants. A field of an alias's type
literal is mapped as the field of a value is, so the alias and its values have one record.

## The record of a member (revision 1.13, T-P6-208)

A type is at one record, whether it is read at a parameter, a result, a cast, a field, an alias
or a constant. For a member of a declared union that record is the union's variant. With
`type A = { readonly k: "a"; readonly n: number }` and `type U = A | B`, the result of
`function make(n: number): A` and the value `x as A` are at the variant `UA`, as a parameter
`x: A` is, so `return make(n)` where `U` is expected wraps that record in its constructor.

The declarations decide it, not their order:

- A member of several declared unions is a variant of the first in the source that is not
  refused. The order of the unions decides this, and nothing else. A member is compared as a
  checker type, so a type literal of the same shape in another union does not take it.
- The name of every declared union and the records of its variants are chosen before any alias or
  interface of the module maps. They depend on the alias and the tags alone. So whatever names a
  member or the union refers to that declaration, wherever the union is declared: a list
  (`type Forest = { trees: readonly Tree[] }`), another member
  (`type Fork = { k: "fork"; left: Leaf }` with `type Tree = Fork | Leaf`), an object that a member
  holds, and the member itself (`type A = { k: "a"; next?: A }` is admitted when a declared union
  has the member `A`).
- When two tags of a union spell one name (`"a"` and `"A"`), the first the alias spells keeps the
  readable one; members that one type of the alias brings (`Exclude<U, A>`) come from
  the last tag in code-unit order.
- An object type that no declaration names, with the fields of a variant or of one interface, is
  that declaration, also when it is mapped before it or inside it.

A union that is refused has no variants: its members are at the records they have in a module that
does not declare it (next section), or are
variants of the next declared union that has them. A later use of it is refused with the same cause.

## The order of fields and variants (revision 1.21, T-P6-504)

The order is as the source writes it; where the source writes none, it goes by name. The TypeScript checker has
an order of its own, which changes with its version, with the order of the imports and with the names of the
files. It is not used.

| What | Order |
| --- | --- |
| the variants of a union that an alias of the module declares | as the alias writes them; the members that one type of the alias brings (`Exclude<U, A>`, another alias, `typeof S.Type` of a schema) by name |
| the variants of any other union (at a parameter, a field, an inferred result, in an alias of a namespace) | by name |
| the fields of an interface or a class that extends others | its own first, then those of its bases, in the order `extends` names them |
| the fields of an interface that several declarations of one file give | in the order of the declarations; in two files, by name, also where the declarations only extend other interfaces, and for an interface that extends such a one |
| the fields of `Omit`, `Pick` or another type over members that no `extends` joins | by name; those that a library declares stand before those of the program |
| an object literal with a spread | as its keys are written, those of the spread value at its place; a key computed from anything but a literal at the end |
| a class of `Data.TaggedClass` or `Data.TaggedError` | the given fields, then `_tag`, as the constructor writes them |

A variant's name is the one its tag gives it, a field's name is compared by code units. An intersection that is merged into
one record has its fields by name.

The name of a union that nobody declares begins with its variants in this order: the one of `Charged` and `Stored` is
`UnionChargedStored-<digest>`, however the program writes it.

The fields of a type are mapped in this order. A type with a field keyed by a symbol is refused in any case: that of
`Symbol.iterator` is read first in an iterator (a type with `next`), because it says what the value is, any other last, because
a fault of another field says more. The members of a union are read in the order of their text, `undefined` and `null`
last, or as an alias writes them that writes each one (revision 1.22, T-P6-529). So the sequence of the types in a module,
and which of several faults a refusal names first, follow from the source too. Two types with no name that have the same
fields in two orders (`{ a; b }` and `{ b; a }`) are one record, in the order of the one that is met first.

## The constants of a type (revision 1.17, T-P6-279, T-P6-305, T-P6-349, T-P6-398, T-P6-341)

A module meets types in the order of its source and declares some of its unions only. Neither may
decide what a type is: `A` read before and after a union `A | { k: "b" }`, or in a module that has
not the union, was at two records, and Lean rejected the module.

**The rule.** The type alone decides its record. In an object type that no declaration names (a type
literal, an alias of one, an object literal, an instance of a generic interface), a required property
whose type is one string or one boolean is a *constant* of the type: every value of the type has that
value there. The record leaves every constant out, and its declaration says each, in `constants` (EL-COMP-005
§3), whatever unions have the record as a variant. A consumer that builds, reads, compares or writes a value of the record takes
them from there. A read of the
constant is the literal, and so is what a spread, an element read by a literal key, a default of a
destructuring and `JSON.stringify` of an object literal take, the last in the place that the key has
in the object. An operation that needs the keys of a value it cannot see (`Object.keys`, `in`, a rest
element, `JSON.stringify` of a variable) is refused as for any record. A constant is a key of its value
wherever keys count: at a type that does not name it, it is an excess key (R-Exact, spec 007 §6), and a
library function that takes the property as a record gets the text or the boolean. `Array.from({ length: n, 0: "a" as const }, f)`
calls `f` with it, and a value thrown where no error type is declared is encoded with it (EL-COMP-009 §7.3). A copy of a value that
only a claim says has the constant has it not.

- The constants are part of the record's identity where its name does not say them. So
  `{ k: "a"; n: number }`, `{ k: "A"; n: number }`, `{ kind: "a"; n: number }` and `{ n: number }` are
  four records. The name of a record with no name is `Record<constants>-<digest>`, the constants in the
  order of their names.
- No text of the program is in the name of a declaration, or in its id, as it is. The names of fields, the
  constants, the tags of a union and the members of an enum give their identifier-like words, up to 64
  characters in all: the record of `{ primary: "#ff0000" }` is `RecordFf0000-<digest>`. `#` separates the parts of an id, and a name
  is written at each place that refers to the declaration. The digest is of the whole
  structure. A name that has no digest when it is free (an enum, the variant of a declared union) has one when a
  character was left out.
- A declared interface that is not generic, a class, a data class of Effect and an intersection keep a record with every
  field: the name is the identity (ADR-EL-024 gives equal shapes one Lean type). It is converted where
  another record or a union is expected. In a union, the variant's own record leaves its constants out,
  whatever declares the member.
- An optional property is a field: the value may not have it. So is one of a union of literals,
  one that is `null`, and one that is a number. A number literal is no constant: `const x: { z: 0 } = { z: -0 }`
  is a correct program, and `1 / x.z` is `-Infinity`. The type `0` has two values, and the one of
  the type would be the wrong one.
- A generic function reads the property from its argument: `{ k: K }` has no constant while `K` is
  open, and an instance has the record of the type it is.

**Why every constant, and not one.** A first rule left out the tag by which a union of the program
tells the type apart. A file that nothing imports could then change the record, the Lean name and what
is accepted of a type in another file, by a union of its own. A second one left out one constant that
the type chooses, by the names `_tag`, `kind`, `type`, and else the first by name. It needs no union,
but a union told apart by another property then holds a record that says the wrong tag, so each
crossing rebuilds the record with one tag for the other, and a rename of a property moves the choice.
With every constant left out nothing is chosen. A member of two unions told apart by different
properties is one record in both, and no conversion of a tag is needed.

**What can change what.** The record of a type changes with that type, and with a type it holds.
Another declaration, its order, another module and the files of the project change nothing of it, in
the Lean name or in what is accepted. Two spellings of one type have one record.

**The variants of a union.** A union has the variants it is written with, also where they are some of
the variants of a named union. Two places keep the union a value has: the read of a variable or a
property that a test narrowed to some of the variants is at the union it is declared with, and an
array, a conditional or a `??`, `||` or `&&` of literals written where a wider union is expected is at
that union. The Lean value is one of that union there. In the same way an object literal written where an
interface or a class with a constant is expected, with the same properties, is at the record of that
declaration.

**A union to another.** Each variant goes to the variant of the target that has, for the property that
tells the target apart, the constant of its record. A target that lacks one, or holds a field that
only a check of keys could find, is refused (`TSL-E512`, `TSL-E305`).

A value is of the target only if every constant of its record is one that the variant there has, not only the one that tells the target
apart (revision 1.20, T-P6-572). A cast can claim it of a value that has another: `c as One | Two` of a `{ kind: "1"; code: "3" }`, where
`Two` is `{ kind: "1"; code: "2" }`. Where the value lands by such a claim, the model fails for a variant that contradicts each variant
of the target, also inside a list, a map, an option, a tuple or a field, and where the two unions have one Lean type.

A cast is checked as a predicate that claims the same type is (revision 1.23, T-P6-576). `s as Circle | Square` of a union with a third
variant fails in the model for that one. `e as One | Two`, where a variant claims a constant (`level: "info"`) of a property that is wider in the
value (`"info" | "warn"`), or a present value of an optional one, compares the value of the property, also in a record inside the variant.
A variant of the value may be of one variant of the target only, and must have each property of that one. Any other cast between
unions is refused (`TSL-E512`), and so is the cast of a function, which has no check (`TSL-E500`, `TSL-E512`).

A property that each variant has as a constant is read of the union with no test: the variant says it.

A copy `{ ...u }` of a tagged union is the value. Beside another property the spread is refused
(`TSL-E500`): the variant is not known, so no field of its record can be replaced. The program tests the tag first.

**A constant that is not true.** A cast, a type predicate or `JSON.parse` can give a value whose
property is not the constant. The value given for a property of one string or one boolean is compared
with it where the record is made, whatever unions the program has: another value is a model failure, or
a refusal in a constant of a module, never the constant read as if it were there.

## The type of a Schema constant (revision 1.14, T-P6-212)

`typeof S.Type`, where `S` is a constant built with `Schema`, is the type the checker gives it, at
an alias as at a value. No type is read from the text of an initializer, so:

- A constant says nothing about a type that shares its name. With
  `interface A { readonly n: number }` and `const A = Schema.Struct({ _tag: Schema.Literal("a"), n: Schema.String })`,
  the member `A` of `type U = A | B` has the field `n: number` and no tag. It had the tag and the
  fields of the constant, which no value of the type has.
- A `Schema.Union` of primitives, of literals, of one member, of nested unions or beside a nil maps
  as the same type written out does, and is refused only where that is.
- A constant of the program's own object named `Schema` has the type the program gives it, and is lowered like any other (T-P6-288).

The discriminant and the tag of each member are read once, by the rule of *What maps*, before any
field maps. A member's field that is refused refuses the union: no other tag is tried.

## What refuses

| Shape | Code |
| --- | --- |
| non-discriminated unions (no common literal tag) that are not the records above: the detail names the condition they break, or names each property every member declares with a literal in some member that fails the rule — optional in a member, not a literal in every member, a number literal, a string literal in one member and a boolean in another, or a value repeated in two members | `TSL-E103` |
| unions mixing literal and object members, except string and number literals beside one record, or records with no tag, with or without a `Date` | `TSL-E117` |
| a `Schema.Union` type whose members have no common literal tag, or with a field that does not map | the code of the union or of the field, as for a union written out (revision 1.11; `TSL-E103` before) |
| structurally recursive types beyond the unifier's depth bound during monomorphization | `TSL-E122` |

## Evidence

The qadi census (`.reports/tsl/census/qadi.json`) names `TSL-E103` the top
refusal class; the mapping capability landed here is the precondition for
re-measuring TSL-C1. The residual E103 population decomposes into sibling
classes (schema-const value lowering, object literals against union refs,
`Match.type` pipelines) — each its own capability slice.

## Revision 1.3 — substitution-intersection normalization (T-P1-20, CCR-EL-139)

`mapUnion` normalizes substitution-intersection constituents before member expansion: for `Plan & null` and `T & {}` shapes the type-param member is dropped and the carried side is kept, so recursive discriminated-union instances such as `pickStep__ref(#Plan)` form under the full typeAt contract instead of refusing. The companion ordering change (collect type declarations before lowering) is PROVEN but not landed: it requires runner-process restarts between collection and lowering because the tsgo server hosts checker state across client sessions (P2-16-adjacent infrastructure). The E103 floor of 69 holds until P2's unknown model and the runner isolation arrive; the normalization + ordering + contract trio is reusable the moment the runner isolates phases.

## Revision 1.4 — recursive named types, unions as inductives (T-P0-29, CCR-EL-145)

**Two-phase named types.** `lowerModule` collects the module's named declarations
(interfaces, enums, type aliases) BEFORE any function signature maps: phase one
registers every name (`ids`), phase two maps the bodies against the registered
names. A recursive or mutually recursive family is therefore met as a declaration
reference (`ref`), never re-expanded until the mapper depth bound: `RNode`
(`inherits: ReadonlyArray<RNode>`), `PChain` (`left: PChain | undefined`), the
interface/union pair `Rule`/`Policy` all map. (The ordering T-P1-19/T-P1-20 built
and could not land, "the tsgo server hosts the checker state across sessions", did
not reproduce on `main` 5accb44: the collect-then-lower run of the whole battery,
232 front tests plus the 47-module corpus, introduced no `TSL-E100` and no changed
primitive; the failure it recorded is not observable there.)

A union of object types whose members, without `undefined` and `null`, are those of a type
alias of the module is at the declaration of that alias, however it is written
(revision 1.11, T-P6-154, *The declaration of a union* below), so the group closes by
reference whichever member a signature meets first; a union that fails to map rolls back everything registered while it was
in flight (no dangling reference to a half-built member). A union with exactly the
variants of one named union (`Policy | undefined`, an array literal of variants) IS that union, and
so is what control flow leaves of it where the union is expected or a property is read (revision 1.17, *The
constants of a type*); an object type with a
variant's tag literal, required, and exactly the variant's other fields is the variant's record
(a record `{ _tag?: "A"; … }` is none, revision 1.16: the variant's record holds no tag, so it could
not say that the tag is absent); an
anonymous object type with exactly the fields of one collected interface is that
interface. TSIR itself is unchanged: a group is the strongly connected component of the
declaration reference graph (`declarationGroups`, `@ts-lean/tsir`), derived, not stored.

**Positivity.** A reference that closes a cycle through a `Map`/`Set` value or a
function type is refused, `TSL-E109` (array, option and tuple positions are the
supported ones). Measured on Lean 4.34.0: `structure R where m : JsMap R` is
accepted (the refusal of Map/Set is the ADR-EL-012 policy, not a Lean limit), a
function-typed field returning `JsResult` is rejected (`non valid occurrence`).

**Lean form.** A union is an `inductive` with one constructor per variant, carrying
the variant's record (which has no tag field: the tag IS the constructor; nor its other constants), plus
`Union_X.tsTag` and one `Union_X.tsAs_<Tag> : Union_X → Option <record>` per variant.
A recursive family is emitted at once: a single self-recursive record as a plain
recursive `structure`, anything larger in one `mutual … end` block mixing `structure`
and `inductive` (measured: accepted, including `List`/`Option` nesting). Each is declared once
for the program, in `<Root>.Shapes`, and the module's name of it is an abbreviation (next section).
`deriving` is not requested for a recursive family: Lean 4.34 can derive
`BEq` for it, but a derived `BEq` would make `===` on two objects structural where
JavaScript compares identity.

**Expressions.** A variant record where the union is expected is wrapped in its
constructor (also under `Option` and element-wise under `List`); a record where a
record of another Lean type with the same fields is expected is rebuilt field by field. The tag of a
variant is no field of its record and is known statically, so a field of the target with the name of
the tag takes it as it takes any literal (`_tag?: "A"`, `string | undefined`, `unknown`), and is never
absent; where the field cannot hold it there is no conversion (`TSL-E512`, revision 1.16). A record
lands in the variant of the tag it has in the union's tag field; one whose tag may be absent, or is any
text, names no variant, and its cast to the union is refused. A
union local read at one variant is narrowed with `tsAs_<Tag> … |>.getDM failModel`
(a wrong narrowing is a model failure, never a wrong value); `x._tag` is `tsTag x`;
`tagEq` compares it with the literal. A value-returning body whose end control flow can
reach (an exhaustive `if`/`switch` chain has no final `else`) closes with a model failure. The read-only-array callback methods are interpreted (monadic facade, EL-COMP-014 §6.3) in every function, so a recursive call inside a callback, including mutual recursion that goes only through a callback, has the proven monotone form (T-P2-22).

## One Lean type for a union in a program (revision 1.15, T-P6-295)

TypeScript compares types by structure, and the front end declares a union once in every module
that reads it, under a name of that module. So the declaration in a module is no identity
(ADR-EL-024). The Lean type of a union is `<Root>.Shapes.Union_<tags>_<hash>`, or
`Sum_<kinds>_<hash>` for a union told apart by `typeof`, declared once with its helpers. Two unions
are one type when these agree, whatever their names and the order of their members:

- a tagged union: the name of the tag field, the tags (the text `"true"` is not the boolean
  `true`), and the canonical type of each variant's record;
- a union told apart by `typeof`: the kind of each member and its canonical type.

A record that holds a union has a shape that names the union's. The module declares
`abbrev Union_X := <Root>.Shapes.Union_…` and, in `namespace Union_X`, exports each constructor and
each helper, so `Union_X.<Tag>`, `Union_X.tsTag` and `Union_X.tsAs_<Tag>` are aliases, in a term, in a
pattern and for `simp` and `unfold`. Field notation is not: `u.tsTag` for a `u : Union_X` finds the
alias and does not pass `u` to it. Write `Union_X.tsTag u`, as the emission does.

A type that is not declared has no canonical form. A declaration that reaches one stays in its module
and derives no class.

### A type that reaches itself

*(Revision 1.19, CCR-EL-484.)* TypeScript compares what two recursive types unroll to, and so does the
translator. Two declarations are one Lean type unless something on the way tells them apart: a field, a
tag, a literal that names a variant, the type of a member. Their names, the order of their members, the
module and the number of declarations in the cycle do not. `interface A { next: B | null }` and
`interface B { next: A | null }` are one type with `interface C { next: C | null }`. The hash in the name
is taken from what the type unrolls to. The types that reach each other are one `mutual` block of
`<Root>.Shapes`, or one `structure` for a record alone; they derive no class.

A recursive type has its shape whether or not the program declares an equal one, so the text of a module
does not depend on a module it does not import. The order of the imports decides nothing either.

A cycle has no limit of length, but the time to compare its members grows with the square of their number:
about 2.5 s for one ring of 1,600 records. A type that repeats a part inside a cycle is written out
there, so its text doubles with each level of pairs: 3.7 MB for 16 levels.

Two types of one Lean type are one value only if the functions inside them are called alike (a rest
parameter against a list, T-P6-255). The two are compared side by side to the end, also around a cycle.

**Proofs.** The fields of a shape are in the order of their names, not in the order of the source, and
that order is the translator's to change. Build a generated record by its field names,
`{ name := n, inherits := [] }`, never by position, `⟨n, []⟩`: where two fields have one type, a record
built by position still checks after a change of the order and is another record.

### A type that stays in another module

*(Revision 1.18, CCR-EL-456.)* The type of a use of such a declaration in another module is a reference
to that declaration: `t:<declaring file>#<name>`. The declaration decides, never the way the use names it
(an import, a renamed or default import, `import type`, a namespace, `import("./m").T`, a re-export, or a
type of a third module that holds it). It holds for an interface, a union, a variant of the union, what a
test leaves of the union, an object type that no declaration names, and an instantiation of a generic that
its module declares. No other module declares the type. Two modules that each declare a type of one shape,
under one name or two, have one Lean type (revision 1.19); until then a value of one was no value of the
other (`TSL-E512`).

A module knows these declarations before it maps a type of its own. They are what the declaring module's
own type collection found. Three uses are refused, and each refusal names the declaring module:

- a type that its module refuses has the code of that refusal;
- a recursive type of a module on a cycle of modules whose types name each other is `TSL-E118`;
- an instantiation of a recursive generic that the generic's module does not declare is `TSL-E118`.

## An empty list at a union of kinds (T-P6-306)

*(Revision 1.19, CCR-EL-451.)* `[]` has no type of its own (`never[]`). At a union told apart by `typeof` that has one list among
its members (`string | readonly string[]`), alone or beside `undefined` and `null`, it is the empty list of that member, and is
converted to the union as any value of the member is. A union with no list gives it no type (`TSL-E116`).

## What still refuses (revision 1.4)

| Shape | Code |
| --- | --- |
| recursion that closes a cycle through a Map/Set value or a function type | `TSL-E109` |
| a generic or anonymous recursive type (no non-generic declaration to refer to) | `TSL-E118`, at the first re-entry |
| a recursive type of a module on a cycle of modules whose types name each other | `TSL-E118`, names the module |
| a union member field that does not map (`unknown`, an Effect-typed method) | that field's code, message names union, member, field |
| a function or constant that uses a refused declaration | `TSL-E217` |
