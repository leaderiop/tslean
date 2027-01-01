# EL-COMP-005 — TypeScript Intermediate Representation v0 (`tsir/0`)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-005 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

This document defines the normative JSON contract exchanged by `@ts-lean/front`,
`@ts-lean/translate`, DRT, and SMT analysis. The executable validator is
`packages/tsir/src/schema.ts`. A document is TSIR v0 only when it decodes with
that schema and obeys the ordering and semantic constraints below.

## 1. Envelope and deterministic encoding

A `TsirProgram` has these required fields:

| Field | Type | Rule |
| --- | --- | --- |
| `schemaVersion` | `"tsir/0.8"` | Producers write `tsir/0.8`. Consumers accept exactly the range of §8 (`tsir/0.8`, `tsir/0.7`, `tsir/0.6`, `tsir/0.5`, `tsir/0.4`, `tsir/0.3`, `tsir/0.2`, `tsir/0.1`, `tsir/0`) and refuse every other version. |
| `project` | `ProjectInfo` | Repository-relative tsconfig, required compiler-option snapshot, and TypeScript version. |
| `dependencies` | string-to-string map | Package versions occur once here; origins never carry versions. |
| `modules` | `TsirModule[]` | Sorted by `path` by the producer. |
| `diagnostics` | `Diagnostic[]` | Located refusals and advisories. |
| `contentHash` | 64 lowercase hex characters | SHA-256 of canonical JSON for the envelope with this field omitted, as the producer wrote it. A decoded document of an older version keeps the producer's value (§8.2). |

Canonical JSON recursively sorts object keys, preserves array order, uses two
spaces for indentation, and ends with exactly one LF. Paths are non-empty,
repository-relative, use `/`, contain no `..` segment, and never encode a host
drive or absolute prefix. Producers MUST NOT encode timestamps or absolute
paths. `dependencies`, compiler-option maps, and all other maps serialize as
ordinary JSON objects and therefore receive the same recursive key sorting.

## 2. Identity, spans, origins, and modules

Type and value identities are disjoint even when TypeScript gives them the
same source spelling:

- `TypeId` is `t:<relative-module>#<name>`.
- `DeclId` is `v:<relative-module>#<name>`.
- `LocalId`, `ExternalId`, and `AssumptionId` begin with `l:`, `x:`, and `a:`.
- `LibModelId` is `<origin-kind>:<package-or-lib>/<module>#<export>[.<member>]`,
  where the origin kind is `lib` or `pkg`.

The reserved local binding `__result` denotes the annotated function's result
inside `//@ ensures` spec expressions (T-PS-02); it is a lowering-context
binding and never a source-level name.

The embedded module in `TypeId` and `DeclId` obeys exactly the `RelPath` rules
from §1: it is non-empty and repository-relative, uses `/`, contains no `..`
segment or backslash, and has no absolute or drive prefix. The `#` separator
occurs exactly once, and its declaration name is non-empty.

An `Origin` is one of local `{ module, name }`, package
`{ pkg, module, export }`, or ES-library `{ name }`. It deliberately contains
no package version. <!-- k:local --> <!-- k:package --> <!-- k:lib -->

A `SourceSpan` is `{ file, start, end, line, column }`. Offsets are UTF-16 code
units; `start` and `end` are non-negative integers; line and column are
one-based positive integers.

From `tsir/0.10`, a type declaration (§3) may carry a `span` (T-P0-27): where it comes from in its module's source,
in the declaring module's own file and never empty. A named type's span is its top-level statement (an interface,
enum or class declaration, or the alias statement of a named union). A type the front end's type mapper synthesizes
(an inline object type, a string-literal union, a variant record, a generic instantiation) has no statement of its
own: its span is the earliest site in source order at which the mapper maps a type to it (the smaller start, then the
smaller end), so the order the mapper meets the sites in never decides it. A site counts whether the mapper registers
the declaration there or answers with it once registered (an instantiation it has expanded, an unnamed union met
again, an alias expansion), and it counts for every synthesized declaration the mapping reaches through it, never
through a named one. The site is the node the mapper was mapping there: the type node where it maps a written type,
otherwise the node whose type it maps (a parameter or variable name, an expression, an enclosing statement). The key is
optional (an older document, a hand-built declaration); the front end writes it on every declaration it emits. A
span is a location: two declarations that differ by their spans alone are the same type.
The `alias` of a type written once (§3) has the span of the first declaration in source order that leads to it.

A module contains `path`, `types`, `functions`, `constants`, `externals`, and
`assumptions`. A function contains an empty `typeParams` tuple in v0,
checker-resolved parameters and result/throw types, an effect summary,
ownership facts or `null`, structured statements, a span, and optional
requires/ensures expressions, and, from `tsir/0.5`, `hoisted: true` when the source declares it with a `function`
declaration (hoisted: it exists from the start of the module; the key is absent for an arrow or function-expression
`const`, which is not initialised before its own place). From `tsir/0.6`, the last parameter of a function or lambda carries `rest: true` when the source
declares it `...xs: T[]`: it is typed by the list, and every call of the function carries ONE `array` argument in that position.
From `tsir/0.11`, a monomorphized instance of a generic function (`<generic>__<key>`, T-P0-19) carries
`instanceOf: { name, default? }`, its link to the generic it was lowered from (T-P4-17): `name` is the generic
declaration's own source name, never derived from the instance's (a plain function may be named `a__b`), and
`default: true` says the module exports the generic as its default export (`export default function f<T>`), absent
otherwise (never `false`). Every other function carries no `instanceOf`. The module exports the generic, never the
instance, and type arguments are erased at run time, so a caller outside the module runs the instance by calling the
generic's export (`default` for a default-exported generic, else `name`) with the instance's arguments
(`exportNameOf`; DRT, EL-COMP-009 §8); the instance's `span` is the generic's node, which spells `name` (the source
map round trip, EL-COMP-004). The instance keeps its generic statement's `exported`, which ownership reads as "unknown
callers" (EL-COMP-007). In every version the name is an identifier and the instance's own name is `name`, `__` and a
non-empty key. The key encodes every field of the mapped type arguments, a `Record<string, V>` as `dict(…)` and a
`Map<string, V>` as `map(…)`, so two instances have one name only if their type arguments are one list of types
(T-P6-442); the name of a generic record's instantiation (`Box__num`) has the same key. An argument that is an
instantiation itself has its whole name in the key, so a key of more than 512 characters is `args(<h>)` instead, with `h`
all 64 hexadecimal digits of the SHA-256 digest of that key (T-P6-665). No type is encoded so and no identifier has a
`(`. Two instantiations of a module that would have one name are refused (`TSL-E108` for a type, `TSL-E122` for a
function). Only a generic that a statement
of the module declares has instances: one inside a namespace, a block or a function would share the id of the module's own
generic of its name, and a call of it is refused. From `tsir/0.12`, a function that is not an instance and whose statement is `export default function
f(..)` carries `defaultExport: true` (T-P4-18), absent otherwise (never `false`): the module exports it as `default`,
never as `f`, so a caller outside the module calls it through `default` (`exportNameOf`; DRT, EL-COMP-009 §8). It keeps
`exported: true`. In every version the mark sits only on an `exported` function that is not an instance (a
default-exported generic's instances carry `instanceOf.default` instead). A member `C.m` of a class whose statement is
`export default class C` carries it too (T-P6-643), and its export is `default.m`: `export { D as C }` may stand beside it. A constant has a value expression. An external
has a stable origin and signature. `externals` lists exactly the external ids
the module's kept declarations call (`extCall`), each with its origin and
checker-resolved signature. Every data field and collection is readonly.

A module-level function declared with **overload signatures** is ONE function, its implementation, the code that runs
whichever overload the checker resolves a call to (T-P6-85). Its parameters, its result, its body and its span are the
implementation's, and its types are read from the signature the implementation writes itself, which is none of those the
checker lists for the function (T-P6-93). As in any other function, a parameter with a default value is
`T | undefined` at the call and a binding pattern is one parameter of the pattern's type, both bound at the head of the
body, and a result without an annotation is the one the checker infers. A call through an overload carries the type the
overload states, so the function is lowered only when the implementation signature states the same: each overload has its
result type, passes arguments it takes, and omits only parameters that take `undefined`, a defaulted one among them. With
one overload the function is also a value of that overload's type, whose parameter types must then be the implementation's
exactly. Types are the same by the checker's identity, except that two function type literals (`(part: Part) => boolean`),
which the checker makes two types, are the same when their parameters (number, types, optionality, rest) and results are:
both map to one `fn` (T-P6-98). Every other set is refused, `TSL-E230` (EL-COMP-008 lists the claims).

From `tsir/0.9`, an external may carry a **contract** (EL-COMP-007 §9 R-External, T-P3-17):
`contract: { modifies, captures }`, two lists of argument places. `modifies` names the places
whose value the external may write during the call, `captures` the places whose value it may
retain beyond the call; a place in neither list is only read. A place is `"receiver"`, the value
a member call is called on (`extCall.receiver`), or the zero-based index of a positional argument
(`extCall.args[i]`; a rest list is one argument). Each list is in place order (`"receiver"` first,
then ascending indices) without repeats, so a contract has one spelling. The key is absent on an
**uncontracted** external: every place may be written and retained. The front end copies the
contract from the external's library registry entry (an `opaque` entry that is no ES built-in:
the catalogue's `writes` fact is exact for those, EL-COMP-007 §4a), never from a declaration file
(`readonly` is not a contract, EL-COMP-007 §2), so every module's record of one external id
carries the same contract.

### 2.1 Module initialization (T-P2-56)

A constant denotes the value its initializer computes, and a function reads a
constant as that value. Extraction guarantees that no other code of the
program writes what a constant holds: every declaration that holds state such
code can reach is refused.

*Unmodelled code* is every part of the program whose effect the TSIR does not
carry: a top-level statement that is not a declaration, the body of a namespace
with values, `export default <expression>` / `export =`, a top-level `using`, a
decorator, the initializer of a module variable that is not extracted (a `let`,
a destructuring, a refused or withheld `const`), and the whole of every function
or class that is not extracted (a client of the module may call it). The code
the TSIR carries — an extracted constant's initializer, an extracted function —
writes no module state (`TSL-E313`, `TSL-E314`, `TSL-E215` refuse such writes).

The *reach* of a unit of unmodelled code is the set of module-level declarations
its code names (through imports, re-exports and `ns.name`), closed under the
code of every declaration it reaches; a namespace import used as a value, a
dynamic `import("./m")` or an `export * from "./m"` reaches every declaration of
the module; code built at run time and a dynamic import of a computed specifier
reach every declaration of the program: a use of the global `eval` (other than a call with a text in the source that names
nothing and calls nothing, `eval("1 + 2")`: one that only reads `M` still hands `M` out) or
`Function` (other than `x instanceof Function`) or of `Proxy` (other than `typeof Proxy`: its handler decides which members
an object shows, so it can show an inherited Function), a definition that can make a hidden member enumerable (below), a member named `eval`,
`Function`, `Proxy` or `constructor` (a function's `constructor` is the Function
constructor; reading only its `name` or comparing it is not a use),
a computed string key of a callable, `any` or `unknown`
value, a pattern that takes `constructor` or a computed string key, `Reflect.get`, `getOwnPropertyDescriptor`,
`getOwnPropertyDescriptors` or `__lookupGetter__` used as a value, or with a key that can be any
string on such a value, and a *root* in a form that is not recognised (below). The reach *writes* when its code holds
an assignment, `++`/`--` or compound assignment whose target is not a local
binding, a `delete`, a call (or a use as a value) of a built-in member that
mutates an operand (EL-COMP-007 §4a's table, by member name, also through a
string-literal-typed computed key; a pattern uses each member it names as a
value, in a declaration, an assignment `({ assign: p } = Object)`, a parameter,
a `for…of` head and a `catch`, and so do `Reflect.get(o, "m")` and
`getOwnPropertyDescriptor(o, "m")`), or a member read through any other computed string key, unless
its value only goes into an operator, a test or a template, or a member of it
other than `call`, `apply` and `bind` is read (`const p = a[k]; xs.forEach(p, K)`
calls it later on another object); except a write one level into an object the same
code allocated and bound to a local `const` (for `Reflect.set`, its receiver argument too; never for `call`, `apply` and `bind`, which write what they are given), or into `this` in a constructor
whose class has no base or a base that allocates. An object the code allocates
is a literal, the result of a built-in member that returns a new container, or
a `new` of a built-in constructor other than `Proxy` and `Object` (which return
the object they are given) or of a program class no constructor of whose chain
returns a value (a package class or a computed constructor may return an
object that exists); or an element of a local container whose initial elements
are such objects (a literal of them, or an empty built-in collection — not
`concat`, `slice`, `Array.from` or a collection built from arguments, whose
elements are the ones they were given), into which only such objects are
stored and which never escapes.

*The roots* (T-P6-457, CCR-EL-483) are `Object`, `Reflect` and the global object (`globalThis`, `window`, `self`, `global`), each by its name
or as a member of the global object with a written name (`globalThis.Reflect`, `globalThis["Reflect"]`, `globalThis.globalThis.Reflect`). Code
reaches every writer and every reader from them, so the list is of the forms that hand on nothing; every other one is any code and a write
of any object. Recognised are:

- a root that is only tested: under `typeof`, in a comparison, an `instanceof`;
- `Object(…)`, `new Object(…)` and `extends Object`;
- a member of the global object with a written name, which is what that name alone is;
- a member of `Object` or `Reflect` with a written name that has a row in the built-in catalogue, where it is called;
- such a member as a value (`xs.map(Object.keys)`), or named in a pattern without a rest (`const { keys } = Object`), when its row says that it
  writes (then the code writes any object), or it is one of those that hand on no member, no prototype and no result of a function;
- `Object.prototype` where it is only tested, or with a member other than `constructor` that has a row.

So `const O = Object`, `[Object]`, `f(Object)`, `{ ...rest } = Object` and `Object[k]`, also with `k` of known names, are any code.

*What a write can change* (T-P6-321, CCR-EL-440). Each write of the reach is one of

- *one member of any object* (T-P6-468): a store under a known name through a property or an element of an object that is not one of the
  exceptions above, by `=`, `+=`, `++`, a pattern or a loop, and `delete` of one. Known is an identifier after a dot, a text written there, and
  a number that the code computes;
- *any object*: the same under any other name, `Object.assign` and the other static members that write their argument, a writing member that is not called where it is read (`xs.push` as a value) or
  whose receiver is of an unknown or a union type, `Object` or `Reflect` as a value;
- *the values of one built-in container*: a call of a member that the ES library declares and that writes its receiver (`Array`, `Map`,
  `Set`, `Date`, `RegExp`, `DataView` and so on; not one of `Object` or `Function`). A member the program itself declares is no write by its name (ADR-EL-005: `cart.add(1)`): its body is
  code of the program and is read where it stands. The type of a receiver can hide a library value (`const s: { push(n: number): number }
  = XS`), so a function-typed member with such a name counts as a write of the containers that have it;
- *one module-level name*: its assignment, `++` or `--` changes what the name holds, and no object;
- *an instance of a class*: a store to a field of `this` in a static member, or in a member of a class whose `this` its own chain makes
  (no base, or a base that allocates as above). A base that returns another object makes `this` that object: a store
  there is one of any object, and so is what the class defines on it, a field or a parameter property.

A method can also run on an object that is no instance. `f.call(K)` counts as a write of any object, and a method read off its object is a
function handed on (below). Any other call can give a function an object as its `this` (`xs.forEach(f, K)`), and an instance written by some
unmodelled code then counts as any object, unless one of these holds: the call gives fewer than two arguments, or no object; the code of the
callee is the program's and is read where it stands; or the callee is known to be a built-in, and its row of the catalogue (`choosesThisAt`)
says that this call does not. A built-in is known where the checker resolves the callee to a member or a global that only the ES library
declares, and a row lists it, or where it is a member of a root, or a local name whose one value is such a member: a `const` that is one or that
a pattern on the root declares without a default, and a `let` whose only write is such a pattern (T-P6-457). A key names the member where every value it can have is a text that the source writes (*A name is known*, below): `const AT = "at"; xs[AT](0)`. Of
two names (`xs[c ? "at" : "indexOf"]`) both have to say the same (T-P6-468). Another alias, another name taken by a pattern, any other computed key, a receiver of type `any` or of a type of the program is not known.
A tag of a template is a callee. `super(…)`, and `new` of a class of the program without a constructor, call the base. A member with the name of one that chooses `this`, read as a value and not
called there, counts too: the library can be who calls it (`m.forEach(Array.from)`).

What a constant holds is read from the literal that makes it, never from its type: a `const` whose initializer is a literal, at any depth,
of primitives, object literals of data properties, lists, regular expressions, other such constants and `Object.freeze` of one holds
lists and expressions only where the literal has them, and an object literal under `Object.freeze` whose values are all primitive or
frozen holds nothing that a write can change. Such a constant is changed by a write of any object, and by one of a container it holds.
Any other state is changed by every write but the assignment of another name.

A write of one member changes a class only where something reads that name of it (T-P6-468): `d[k]!.n = 0` can write `Money.n`, whatever `k` is,
and never `Money.zero`. For a class declared at the top level the names read are
- those that the class and every class it extends declare: a member put on the class hides the one that it inherits, and the base stays as it
  is. A setter is one of them, so one that writes another member counts. Every name is read where a base is not a class of the program (a
  class of a package, an expression), or a member has a name that is computed, a number or a boolean;
- those of any instance in the catalogue of built-ins (`READ_UNDECLARED` in `module-init.ts`): a class inherits the members of
  `Object.prototype` and `Function.prototype`, and a `hasOwnProperty` put on `C.prototype` hides the one that the model calls;
- those that the language reads of an object, whatever the source says, and that no row of the catalogue is called (`READ_BY_THE_LANGUAGE`):
  `__proto__`, `then`, and the members of an iterator, a match, a template and a property descriptor;
- those that a record type of the lowered program can leave out. An instance used at `{ n?: number }` is read under `n`, which its class does
  not declare, and the model says that it is absent; in JavaScript a `C.prototype.n` is found.

A loop over the names of an instance, `"n" in c` and a class as a value are not extracted, and `Object.keys`, a spread and `JSON.stringify` take
own members only. Of any other state a write of one member is a write of any object. A cast, a predicate or an assertion can claim a
name that the class does not declare and that is not optional, `(c as C & { readonly n: number }).n`: the read is extracted, and the translator
refuses each of these claims (`TSL-E500`, `TSL-E507`, `TSL-E512`). Whoever admits one there adds its names here.

*State handed on.* State can also leave the code of a reach, and be written by code that does not reach it. It leaves

- to a function the code is given: a call of a parameter, of a field, of the result of a call, or such a function handed on, can run any
  function of the program, so `go = (f) => f(K)` writes `K` when `go(w)` is called and `w` writes its argument;
- to a place other code reads: a module binding, a member of an object or a container the code did not make (`cur = K`, `kept.push(K)`), a
  field of an instance of a class that a client can name;
- to a client: as a result, a yielded or a thrown value of a function that a client can get: one that is exported, by its declaration, a
  list, a default or a namespace, or one that a declaration a client can get names other than by calling it (`export const api = { get }`).

A function that is only tested, compared or thrown away runs nowhere; the functions and constructors of the ES library and of a package, a
function, a class or a `const` of one that the program declares, and a static method called on the name of its class are known: their code is
read where it stands, or trusted. Of the library only a known built-in, as above, is trusted; a function of the host is not. Not
trusted either: `Proxy`, `apply`, `construct`, `get` and `set` of `Reflect`, `call`, `apply` and `bind`, the test `x instanceof c` of a `c` that is not known (`Symbol.hasInstance`),
and a member whose name a class or an object literal of the program has too (`class Tap extends Set { has(o) { … } }`,
`const fake: Pick<Set<T>, "has"> = { has(o) { … } }`), unless the code itself makes the receiver (a list literal, a `new`): the type of an
object does not say where it comes from. A value that the code makes itself and that holds only such values and primitives (`Object.keys(K)`,
`{ ok: true }`, `new Error("…")`, a copy `{ ...K }` of an object literal of primitives) takes no state with it, and a function read out of a
table (`T[0]`) and not called on it takes the function, not the table.

State with an escaping use in a reach that hands anything on is changed by whatever some unmodelled code of the program writes. The rule
is coarse in two ways: it does not follow which state is handed to which place, nor which code finds it there. An extracted `go` is not
covered: the function a client gives it is code outside the model, and the assumption of EL-COMP-007 §9 names the constant.

*A class* is state too: its own object has static fields, a prototype and methods that code can replace. `new C()`, `extends C`,
`instanceof C`, a called static method and what a member does with its own parameters use the class without handing its object on. An
instance leads to its class by its prototype only (`constructor` builds code, below), so where some unmodelled code of the program reads one
(`Object.getPrototypeOf`, `Object` or `Reflect` as a value, `o.__proto__`), every class in a reach counts as handed on.
A name that the code computes counts as every name: `h[k]`, `const { [k]: p } = h` and `Reflect.get(h, k)` can read `__proto__` or
`constructor`, a member that writes, and out of a function the Function constructor.

*A name is known* by what the source writes, never by its type, which a cast or a caller can claim (`c as "a"`, a parameter `n: number`): a
literal, a `const` that holds a known name, a `const` of a loop over a list written there (`for (const k of ["a", "b"])`), and a conditional of
two known names. A symbol that the global `Symbol` makes or holds is none of these members, and neither is a number that the code computes: a
literal, arithmetic other than `+`, `+` of two numbers, the `length` of a list written in the source (`const xs = [...ys]`), and a variable
that is given only such values. An exported variable of a `namespace` has no known value: it is a member of an object, which other code writes
under another name (`Object.assign(N, { i: c })`). A name that is only stored under (`seen[k] = 1`) reads nothing. What is read under one that
nobody knows can be a writing member wherever it is handed on, and every place hands it on but those known to keep it: the operand of an
operator that makes a number, a text or a truth value (`v + 1`, `!v`, `v === w`; not `instanceof`, where a class says what happens), a
condition, a template without a function before it, a statement that drops it, and where only a member of it is read that does
not give the value back (`valueOf` does). `||`, `&&`, `??` and their assignments give the value itself.
*Refused though right*: the rule does not follow the object, so a method is refused where a number is read out of a table under such a name
(`table[c]`) and an instance is handed on elsewhere in its reach.
*Function out of a key nobody knows.* `h[a][b](code)` calls Function where both names are `constructor` at run time, and a text given to it
can import a module and change what it exports. So a read `d[k]` under a key nobody knows counts as any code as soon as its value is handed
on: called, stored, returned, given to anything. Neither what `d` is, nor the way of the value, nor any type is asked, since a cast, an
overload, `Object.setPrototypeOf`, a library or a callback makes a function look like anything. The read does not count where

- its value ends there: in an operator (`+v`, `!!v`, `v === w`), a condition, or a template without a function before it, or where another
  member is read out of it by a name that is not `constructor`, `call`, `apply` or `bind`. A store into a member, `d[k].m = f`, hands `d[k]` on,
  for `f` gets it as `this`; not where the source writes a number, a text or a test there (`d[k].n = 0`, `d[k].n += 1`); or
- it is the value of a `const` of a block, and each use of that ends so, or stands where `typeof v === "string"` holds, or another kind that is
  no function and no object. That is a fact of the run.

An operator, a template and a named read run a method of the value where the program gave `Function.prototype` or `Object.prototype` one, and that
method gets Function as `this`. A changed built-in prototype is refused by T-P6-490's rule; until that is on main, such a program can still be false.

`Reflect.get(d, k)` is such a read too, and so is a description of a member: `Object.getOwnPropertyDescriptor(d, k)`, that of `Reflect`, and
`Object.getOwnPropertyDescriptors(d)`, which gives all. Whatever is read out of a description hands it on; a comparison of it does not. What
gives own enumerable members alone never gives Function, which is inherited, and where it is an own member is not enumerable:
`Object.values`, `Object.entries`, `Object.assign`, a spread, the rest of a pattern, the functions that `JSON` calls. That holds
for every object whose own enumerable members are those that the source gave it. Two things show others: a handler of `Proxy`, and a
definition of a member, `{ enumerable: true }`, that keeps the value it had. So `Proxy` and `Object.defineProperties` count where they are named, and
`defineProperty` of `Object` and `Reflect` does unless its call writes a description in place with a `value` or a `get`. A proxy that a
package or the host makes is not seen: the realm assumption "no Proxies" (EL-COMP-007 §10) covers it, and every report states it. The table of these is
`packages/front/test/support/members-given.ts`.

*A stated condition (T-P6-498).* Function runs a text only where somebody calls it. So the state of such a program is refused only where the program
also calls, in sight, a value that comes out of data. Otherwise each declaration that these reads alone would refuse is extracted under one `external`
assumption, `a:keyed-reads.<name>.1`: "None of the keyed reads listed here gives the built-in Function, or no code calls it with a text, and
none gives a function or an object of Node that loads or runs code, such as `process`, `getBuiltinModule`, `mainModule`, `_load` or `createHook`." It lists
every such read by file and line. A declaration that such a text could not change has no such entry.

*Who gives the key (T-P6-585).* A read under a key gives Function only where the key is the text "constructor". So with a call in sight the question is
where that text can come from, asked of every place in the code of the project (`packages/front/src/lower/text-makers.ts`). It has three answers:

- *The source shows that the word is made there: the state is refused.* The word stands in a text, an expression or a name, in small or capital letters (not
  in a type, a read of `x.constructor` or the constructor of a class). Or literals, constants and pure functions of the library give it, which the front end
  computes: `["con", "structor"].join("")`, `m[("jo" + "in")]("")`. Or a template, a `+` or a function that puts texts together gives it, where the texts
  that it is not shown are texts that the program writes. Or a function is turned into a text in sight, and one of the program has the word in its source.
- *The source shows that it cannot be made there: nothing is said.* This rests on one fact that each step keeps: no text of the program has the word, and a part
  of such a text has it neither. No value is followed and no type is believed. What is harmless is listed (`text-harmless.ts`): forms of code, members of
  the library by name, whatever object they are read from, and globals. A template or a sum is harmless where the word cannot stand across a seam, for any
  text in it that is not shown: `` `${a}, ${b}` ``, not `` `${a}${b}` ``. So are `join` with such a text between, `repeat` of a text that is shown, and `toString` without a base.
  A text that a function of the library gives is never shown here, since the program can have put a function of its own in its place.
- *Everything else is open: the entry names the place, and the claims rest on it.* A form, a member or a global that is in no list is open, one that a new version brings too. So
  are: a member under a key that the source does not show, for it can be `join`; a function or a class whose source has the word, and
  each class into which the compiler can write a constructor: one with a field where the target is below ES2022 or `useDefineForClassFields` is off, with a private member below ES2022,
  with a decorated member below ESNext or with that option off; `JSON.parse` of a text that is not shown; `import.meta`; an import of a module of Node, of data, with attributes, of a computed name, of a name that
  begins with `#`, which `package.json` gives to any file, or of a name for which the project has only a declaration (`d.d.ts`, `declare module`), which can stand beside data. And wherever a function of the program can get a message of the engine, which can have the word: a `catch` with a variable, `.catch`,
  the second function of `.then`, `allSettled`; `Promise` or `x.constructor` as a value, and `all`, `any`, `race` or `try` that is read and not called, for they hand what was
  thrown to the class that they are called on (`new Promise(…)`, `Promise.all(…)`, a comparison and `x.constructor.name` are harmless); each place that makes the name `prepareStackTrace` or is not shown not to, which is
  asked as for the word, for V8 gives each error to a function that `Error` has under it; and `Symbol.for` of a
  text that has "inspect" in it or is not shown, for `console` calls a method under such a symbol with the `inspect` of Node.

Where no place makes the word, the entry reads: "The read at … gives no member that its object has only from its prototype, such as `constructor`, and nothing of
Node that loads or runs code. It is not known whether these places give it such a key: …". It is one entry for each declaration whose claim rests on such reads, and names all of them. A caller, a package and
the host have no place in the source, and the entry names them always. That holds for what their code does with a value of the project too: an object that a caller
gives can have a method under the symbol of `inspect`, which `console.log(o)` calls, and that method can hand the project the word. It also names the places that call a value the source does not show. An own member of a dictionary that is called
`toString` breaks no condition.

The entry belongs to every declaration whose state such code could change, also where the read stands in a function that is refused. With `S` a constant and `read = () => S.v`,
a refused `run = (k, code) => { h[k]![k](code)() }` makes `read` false under the key "constructor". A stop in the model cannot take the place of this condition. The model of a
keyed read does stop for a name of `Object.prototype` that the object does not own (EL-COMP-007), but that protects claims about the reading function only. `S` is a fixed value in the model, and the model of `read` has no
trace of `run`, which mostly has no model at all. To stop in `read`, each read of module state would need to know which code ran before, and that is this same condition, as a hypothesis of every theorem.

`packages/front/test/text-makers.test.ts` calls the members that are listed as harmless with parts of the word, in Node. None gives the word but `parse`, which is harmless as that of `Date`;
`JSON` is judged as a global. The six that are not called stand there with a reason. A member that the engine has and the list does not
is open. The name `globalThis` is open wherever the state is not refused for it already.

The entry names the place where the text can begin, not each place that cuts it: with `const s = String(x)` and `s.slice(1)` that is the class whose source has the word, and with a
message the `catch`. What a package puts together out of texts that the project gives it is the package's.

*All code of the project (T-P6-498).* These reads, the calls in sight and the code that builds code are looked for in every source file that the
configuration opens or that one of them imports, whoever imports it, in every function and method, whether some code of the project names it or
not, and whichever module is extracted (`packages/front/src/lower/project-code.ts`, one definition for every such search). So for a
module extracted alone: none of its declarations is accepted that the project refuses for these reads or for such code, and one that both accept has the same entry. Alone, more is
refused: a declaration that names one of another module (`TSL-E213`). Not looked at, and named in the entry: the code of
packages, files outside the configuration, and code loaded at run time.

The look for calls in sight (`packages/front/src/lower/visible-calls.ts`) is a refusal and never a reason for a claim: it catches the visible cases and
proves nothing about the others. What stands where something is called must be shown by the source to be a function: the callee of a call, `new`, a
tag, a decorator, the class after `extends`, what `call`, `apply` and `Reflect` run, the callback of a member of the library, and what the language
calls by a name (`toJSON`, `exec`, `then`, `prepareStackTrace`) or a symbol. Shown are a function by its name, a class that extends nothing or something shown, a function
in place, a global, an import, a variable or a parameter that the program gives only such values, and a member `o.m` where all that the program
puts under the name `m` is shown, and `m` is the name of a method of the library or the program, or `o` is a global or an import, or `o` is a parameter or
what `yield*` gives and every declaration of the member stands in the code of the project. A value stored under a
key nobody knows, or put under the name of a method by `Object.fromEntries`, gets past it: `o[k] = d[c]; o.replace(text)`. The entry carries that case.

*Packages (T-P6-498).* A package is what an import resolves to where every declaration of it stands in an installed package: no name of the
project, no module it declares itself, and nothing typed `any`. What a function of a package does with a value it is given is EL-COMP-007 §9's to
say, so `Effect.map(e, f)` calls nothing in sight; `setTimeout` and its kind do, which `node:timers` hands on. What a package gives back is never
shown: the result of a call, a member of one, what `yield*` gives, a parameter of a function in place that it is given, a class that extends one. A
call of such a value is no call in sight only where the source shows that nothing it is given can become the text of a program. No type is asked,
since a cast says `number` of a text. Shown are a number, a truth value, `undefined`, `null`, what an operator gives but `+`, a text in place of
ASCII letters, digits and `_ . / : @ -` without `--`, a `const` of one of these by its name, a function in place, and an object in place without a
name that says its text, a spread and a computed name. A function or an object by its name is not shown: it can have been given another text since.

So is a call of a method (`e.pipe(f)`), whatever it is given, where the packages declare the member as a method. That is asked of what they write,
from the import on: the type of an imported value, of a member of it, of the result that each signature with a place for the arguments writes, through
a `const` without regard to its type. The project has no say, by a cast, a type of its own or a type argument: where the result is a type parameter
(`<A>(v: A) => A`) or a form over one, or the value a parameter or what `yield*` gives, no member is known.

A package can write its results by what the project declares for all files (`typeof globalThis extends { conf: infer C } ? C : Tool`). So the
question is asked twice (T-P6-779, T-P6-537): in the program, and in a second one, which opens the packages with nothing of the project but its
imports of packages, how modules are read (`module`, `allowJs`), the names in `types`, and what says which library there is and what an optional member and `typeof table.key` can be (`target`, `lib`,
`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`). No setting is named that can lead an import elsewhere, and no name that a package asks for. A member is
known only where both programs find it at the same declarations, and a method only where it has the same type in both; else a `declare global`, a `declare module "…"`, an
`export as namespace` or a file that is no module filled something in. One that fills in nothing costs nothing. A type is the same where its
parts are: type arguments, each overload with its `this`, its parameters, its result and what it says of an argument, and what a type
parameter extends and what it is without an argument (not compared where a type parameter stands in that). A name alone is never enough. An interface or a class is compared by its declarations and type arguments, and
its members are not: in `value(x: string): Named` a member of `Named` can have a type that the project decides, and the method counts. A form that waits for a type parameter (a conditional type, `keyof T`, `T["k"]`) is not compared, nor is any mapped type, nor a type that has no end (`type T<A> = { next: T<[A]> }`), and the method is
not known. Where both programs agree, the entry below carries the member, also where the project decides which type of the package stands
there: the package declares the method itself. No member is known at all where the two programs do not have the same packages. Each file of a package must be in both,
and each import must lead to the same files, all of them of packages. A declaration file that is in no installed package
counts as the project's, wherever it stands (`typeRoots`, `/// <reference …>`). An import is of a package only where each step from it to the
declaration stands in a source of the project, which runs as it is written, or in a file of a package: a declaration file of the project that passes
an export on (`export { made as asked } from "pkg"`, `export *`, `export =`) can give it another name than what runs. What a package itself writes is
believed: one that says what is not so, and a type that it writes over `lib` or over an option of the checker (`typeof globalThis extends { document: unknown }`). A property (`r.value(x)`) holds a value and is no method, nor is one read under a key or taken off its object; `call`, `apply`
and `bind` run what they stand on. What `bind` gives is shown where its function is and the `bind` is the library's: the TypeScript library declares it
for the type, and the program puts nothing under that name. The same question says whose `map` it is: a list or a promise that a package made calls its callback as one of the
program does (`pkg.list(x).map(f)`).

A text given to a package that has `constructor` or `__proto__` as a step of a path refuses. The entry names the packages that the project imports a
value from, and says that they are assumed not to call a value they are given with a text and not to hand back Function or another function that
builds code. It says too that a method which a package declares is code of that package: under the name of such a method the package hands on no function
and no object that the project gave it, also where a declaration of the project decides which type of the package stands there. Two cases rest
on that alone: a package that hands out an object of the project under such a name, and one that makes its object anew from what stands in each member
under a key nobody knows, where it writes the type of the result out.

*Not seen*: a member that is copied in from a value the source does not write out (`Object.assign(e, v)`, `{ ...o, ...v }`, `Object.setPrototypeOf(e,
v)`), and one stored under a joined name (`e["a" + "b"] = v`), of an object of the project and of a package alike. The entry stands on such a program,
and its condition is false there.

*Refused though right*: a program that hands on `d[k]`, and calls a value out of data, has its state refused where all that comes out is a text or a number too, and where the
source writes `d` out. The message names the read and three ways out: test the value with `typeof`, read a list with `.at(i)`, keep a
dictionary in a `Map`. tempo calls no such value in sight: its declarations have the entry.

When a write in the reach of a unit can change it, a declaration in that reach that holds state is
*tainted* — except a lookup table no code of the reach can hand to a write
(T-P0-69): a `const` whose initializer is an object literal of data
properties, none of whose values can be a function, every use of which in the
code of the reach is its declared name, `typeof`, the right operand of `in`, the base of a read whose value
is a primitive and which is no write target (an assignment, `++`/`--`,
`delete`, a `for…in`/`for…of` target or an element of a literal), or an
argument of a call whose callee user code cannot substitute (a lib global, or a
lib member of a lib global, such as `Object.hasOwn`, or a package function whose
code was read, below, named directly or as a member of a module namespace object;
never a method looked up on another receiver, a package export object included,
whose members user code may assign, implement or override; a member the program
itself declares on a lib global is user code) that is no mutator, whose other
arguments are surely primitives (a function, or an object holding a method at any
depth, could be called with the table as an argument or as `this`), and that returns a primitive or an array of primitives (a namespace object the
code uses as a value is a use of every declaration of its module that is none
of these). The object is new and is never handed to the code, so no write of it can change
the table; *code built at run time* below says when such code does.

*A type decides nothing here* (T-P6-560), for a cast, an `any`, a type predicate, an overload or a caller can make one up
(`JSON.stringify(T, w as never)`). What a constant gives out is judged by the type of its declaration, never by a cast or a narrowing where it
is used: a constant matters only where it is extracted, and extracted code makes up no type. Of every other value the source has to show that it
is no object: a literal, an operator that makes a number, a text or a truth value, a member of the library called by its own name whose result
the library declares to be none (`String(x)`, and not `Object.freeze<null>(x)`), a variable that is given only such values,
a parameter or a variable that nothing writes after it got its value, where `typeof v === "string"`, or that it is another kind of primitive, came out true on the way (T-P6-574). The library's own is
a function that the program names without a cast, and whose signature stands in a file that TypeScript itself ships for the chosen `lib`: not
`(Object.freeze as typeof isNaN)(x)`, and not an overload that the program or a package adds by `declare global`. What a package declares is a claim
like any other. One module answers what the source shows about a value (`shown-value.ts`), and what it has no answer for is *not shown*. It gives
two answers, and a rule says which one it needs. The first is where a value comes from: a primitive, an object that the program itself makes,
an object or a function that the library shares. The second is whether an object still has the members it was made with. That is shown for one
made in the same expression, and for a name that is not exported and whose every use is on a closed list that puts nothing on it: an element
under a number, a loop, a spread, a comparison, a member of the library whose arguments cannot get at the object. After
`(xs as any).map = f`, `Object.assign(xs, o)` or `f(xs)` it is not shown, and `xs.map` is not known to be the library's. Another argument of a call is free too where the library's member calls none (`Object.hasOwn(T, k)`).
The receiver of `s.replace(R, "")` is a text if the source shows it. If only its type says so, that is assumed (below): the ways by which an
object gets a `replace` of its own cannot be listed.

*A function need not show in a type*: `const g: { length: number } = f` has no cast. Only a text, a number, a list or a dictionary
(`Record<string, T>`) cannot be one without a made-up type, a dictionary only by way of another type. So where one place is enough, no such object is believed: a member that the language
or the library runs by its name (`toJSON`, `valueOf`, `then`, `[Symbol.iterator]`), where a dictionary is not believed either, and the object of
a read under a name that the source does not show (`o[k]`), for a function gives the Function constructor. Everywhere else, and where only a made-up type could hide a function, the
declaration is kept under the assumption `a:unwritten.<name>.<n>`: no value is a function, or an object, where its type does not show one. It names the places
where only a type says what the value is. One function answers for every rule whether a type at a use is believed
(`believe` in `module-init.ts`): also of the value whose member is the library's by its type alone, since `xs.map(f)` gives a new list only
where `xs` is a list that still has the library's `map`. `s.split(x)` gives whatever a `[Symbol.split]` of `x` gives, so `x` has to be a text too. Without the entry it believes a type only in a constant that is extracted, outside any function. The front end asks the question twice, once believing no type, and gives the entry to exactly the
declarations that it would refuse then; a class or the tag of a service has no entry of its own, so those that name it have it. A program in
which such a function writes the state gives another answer in Node than in the model. No look for the places
where a type is made up can take the entry away (T-P6-571). An object is called a text without a cast, an `any`, a type predicate, an overload or
a declaration as well: where a type leaves a member out and another one names it, where a list or a member of texts is also one of more, where a
method that takes a text is used as one that takes more, where a member is written after it was asked, by `Object.assign`, and in other ways.
Each such type is one that TypeScript accepts, and the front end records no assumption of it. So the entry falls away only where the source shows what the value is. What a caller outside the program passes is `c:callers`
(EL-COMP-013 §4). It covers the state too: a theorem about what reads a constant that holds an object rests on the callers of every declaration through which a wrong value comes in.

A declaration that is refused because it reads refused state was modelled in the belief that this state holds what its type says. So its code
is asked again what it can write, until nothing more is refused.

The second exception is a constant regular expression (T-P6-87): a `const`
whose initializer is a regular-expression literal without the flags `g` and
`y`, every use of which in the code of the reach is one of the uses above, the
receiver of a called `test` or `exec`, or the first argument of a call of a
built-in member of a text (`s.match(R)`, `matchAll`, `search`,
`replace`, `replaceAll`, `split`). The realm's matching methods keep no
reference to the expression, hand it to no code (a replacement function gets
strings) and, without those flags, write nothing to it (ECMA-262 §22.2.7.2). A
later match or read can be changed only by a write to the expression itself: an
own `exec`, `flags` or `[Symbol.match]`, `compile` (§B.2.4.1), or a `lastIndex`
that is no number, whose conversion runs under any flags and can throw. Each of
these needs a use that is not in the list, and so does handing the expression
on (an alias, an argument of a program function, a field, a returned value, a
later argument of a string member, which a user `[Symbol.replace]` receives, or
a receiver typed `any`). A lookup table keeps its value under the same list: given
as the pattern it is converted to a string, and it holds no function. Under `g` or `y` a match writes `lastIndex`: such a
constant is state.

The third exception is any other constant whose contents are known, as above, or that is a new list of primitives, a literal or the new
container a member of the library returns (`Object.keys(T)`): it keeps its value when every use of it in the code of the reach is one of
the uses above, the source of a `for…of` or a spread, or a pattern, that gives out primitives only (`for (const [unit, size] of UNITS)`), or the
receiver of a called member of the library that writes nothing and returns a primitive, or, of a list of primitives, a new container; a
callback of such a call is an arrow function of at most two parameters, since the member hands its receiver to a third or a later one. One
that holds a regular expression under `g` or `y` is none.

*Code built at run time* runs in the global scope (the Function constructor, a member of the global object, a module imported by a computed name)
or in the scope it stands in (a direct `eval`, `with`). `typeof window` reads no member of the global object, and a store `o[k] = v`
reads none of `o`. Such code taints every declaration that holds state, except a constant of one of the three kinds above that its module, a
file with an import or an export, does not export, that no code of the program hands on, and that is not in the scope of a direct `eval`: no name leads to it. (Where the project puts
code on a built-in object, a use of the constant beside that built-in hands it on, EL-COMP-007 §10.) The
message of a declaration tainted for this reason names the place that may build code.

*A module of Node that runs a text, loads a file or hands out what another module holds* (T-P6-522) is such code too. The front end has a list with a
decision for each export of Node 22.22.0 and 26.13.0 (`node-exports.ts`). An export or a `node:` module that is not in it counts, so a later Node opens no
hole, and so does any other scheme (`data:`, `https:`). What counts are, among others, `node:vm`, `node:module`, `node:cluster`, `node:diagnostics_channel`, whose subscribers get each module that is loaded, `createHook` of `node:async_hooks` and
`promiseHooks` of `node:v8`, which get the promise of each `import()`, `run`, `snapshot` and `mock.module` of `node:test`, `getBuiltinModule`, `mainModule`,
`kill`, `dlopen` and the bindings of `process`, `setEngine` of `node:crypto` and `loadExtension` of `node:sqlite`. It counts where a file of the program,
extracted or not, imports or re-exports the value, or where code that the model does not run reads the member. A type does not count.

The whole object of each module of Node is followed, for some have such members beside others that programs need, and the loader itself reads the public
object of others: after `fs.readFileSync = …` a plain `import()` gives other code. What an import gives goes by its specifier, for `declare module "*"` and `paths` speak
to the checker only. A `process` that no file declares is the one of Node. The uses that do not count are listed: a question about the object (`typeof`, a comparison),
and a member of the list, written out at the object (`process.env`, `fs.promises.readFile`, `const { pid } = process`). `process.on(…)` and the other functions that return
`process` do not count as a statement whose listener does not read `this`. Every other use counts: the object handed on, stored, returned, re-exported, copied, taken
by `import p = require(…)`, or read under a key that the source does not show; and a member that is written, but for `process.exitCode` and `process.title`.
A function that takes options for a connection (`https.request`, `tls.connect`) can load native code by `clientCertEngine` or `privateKeyEngine`. It does not count where
it is called with an object literal, a function or a text that is written out, and counts in every other use; so do these two names wherever a file writes them as a value or
a key, and `addContext` and `setSecureContext` of a server. Such a name that the source does not show, put into the options of an agent (`Object.assign(agent.options, JSON.parse(t))`), does not count: the first realm assumption (EL-COMP-007 §10) excludes native code that changes a value of the program, whichever way it got in.
`require` used as a value, `require.cache` and what `module` of a CommonJS file holds of other modules count too, and so does a call of `require` with a name that is no
module of Node (T-P6-539): the checker resolves none, so it can be a file of the program, and a package is not told from one. `declare const require` in a file of the program
makes no value, so the name is the one of Node.

*An object that Node gives without an import* (T-P6-533), a class (`TextDecoder`, `URL`, `Buffer`) or another one (`console`, `fetch`), is there for the loader too: with another
`decode` of `TextDecoder.prototype` an `import()` reads another text, and with another `href` of `URL.prototype` another file. Which of them a version of Node asks is no
promise, so a write to any of them counts, of a primitive too, as if the module that is loaded later could be any code. The front end has the list of Node 22.22.0 and
26.13.0, with those that a flag adds (`node-globals.ts`), and what is a write and how the object is followed is said in EL-COMP-007 §10. `process` is judged as the module above.
An object that one of them holds (`crypto.subtle`) is not followed. A module that was loaded before the write is refused with the others, for the source does not show the order.

A constant that no module exports is not kept here. `Worker` and `node:child_process` do not count: what runs there has modules of its own, and that it leaves this
program alone is assumed (*Code that nobody read*, below). `kill` of `process` counts by its signal, for SIGUSR1 opens the debugger. It does not count without a signal, or where
the source shows one, and one only of its values: a text, a number, a `const` of these, a choice between them, or a parameter of a function that no other file has, that is
never a value, whose body does not write the parameter, and of which each call shows the signal, one step and no more. `"SIGUSR1"`, 10 (Linux) and 30 (macOS) refuse the project
`TSL-E248` on every system. A `kill` whose signal is not shown counts, but for that of a child process that the source shows. Known limits: a worker whose file is one of the project is code that was read, and counts all the same; a value of
a type that nobody knows may be `process`, which the condition on keyed reads names (T-P6-498).

*Code that nobody read* (T-P6-521). A package that runs a text needs no name of what it writes: the text loads a module of the project and calls `L.push(3)` on an exported
`readonly` list, or writes a `readonly` field, a tuple, a Map behind `ReadonlyMap`, an `as const`, and no type stops it. What the program hands to the package does
not matter, nor where the text comes from. So the question is whether the program reaches such code at all. `packages/front/src/lower/unread-code.ts` asks what is
harmless, and everything else is such code:

- *An import, a re-export, `import()` and `require` of a text* are harmless where they load a file that was read, or a module of Node that starts no process or thread. What counts is what
  Node keeps: `import {} from "p"`, `import { type T } from "p"` and `export { type T } from "p"` run the package, and only `import type` and `export type` of the whole clause do not. So a
  package counts, one with TypeScript source too, `x.d.ts` beside `x.js`, `declare module "m"`, `node:child_process`, `node:cluster` and `node:worker_threads`. The compiler writes
  imports too: the option `importHelpers` counts, and so does each JSX element.
- *A name* is harmless where a file that was read declares it with its value, or it is one of the language or of Node (`node-globals.ts`). A type or a namespace of the same name says
  nothing of the value. `lib.dom.d.ts` speaks of a host, so `document` and `WebAssembly` count, and so does a global `Worker`. A name in `{ ext }` and in `export { ext }` is asked as well.
- *A member* of an object that the language or Node gives is harmless where the library or `@types/node` declares it, or Node 26.13.0 has it (`node-global-members.ts`): `Math.max`,
  `process.stdout.write`. One that only the project or the types of another package declare was put there by a file that nobody read: `globalThis.ext`, also through a cast, `Math.ext()` and `[1].ext()` after
  `declare global { interface Array<T> { ext(): unknown } }`, `import.meta.ext()`, `const { ext } = Math`. Such an object that is held under another type, or under `any`, counts where that is written.
- *The global object* has every member that a host put there, so it is judged at each place where it starts: its name, `globalThis.globalThis`, and `this` in a file that keeps no
  import and no export when Node takes the types away, unless the function that it belongs to stands in a class, for there it is the global object in a function that is called without an object, and nobody sees every call of one that is given away. Harmless is the
  read of a named global of the language or of Node, a pattern of such names, and a use as the operand of an operator or in a test. Everything else counts, and so does `globalThis.valueOf()`, for
  a member that every object has can give the object back.
- *A text that is run as code*, a file that is loaded while the program runs, a part of Node that can do it, and a timer that is given what is not shown to be a function count.

In doubt a place counts. Known limit: a member that a host has added to a built-in is not named where the source does not show at the read whose member it is: `(Math as any)[k]()`; `m.ext()` of a
parameter `m` that is given `Math`; `const m: { ext?: () => unknown } = Math; m.ext?.()`; another object of the library under a type that was made up; `Reflect.get(Math, "ext")` and `Object.getOwnPropertyDescriptor(Math, "ext")` where the project does not declare `ext`. There a built-in was changed, and
`a:realm.1` assumes of every module that none is. It does not speak of a new global, and therefore the global object has the rule above. Such a
program has two `external` assumptions, and each names every such code with its places:

- `a:unread-code`: none of this code, no text that it runs and no function that it hands back writes state of the project or loads a file of the project,
  for that or for anything else, and no package hands on what the
  project gave it under the name of a method that the package declares. It stands on each declaration that holds or reads
  module state, or a value that is read too early if such code loads a file of the project (*An import cycle*, below), those that fall where the program loads code by a name that is not shown (`refusedForState`), with a short entry of the declaration's own,
  `a:unread-code.<name>.1`. A number and a list that is frozen all the way down are no such state; the order in which the files run matters to them too.
- `a:unread-code.debugger`: none of this code uses the debugger of the host. It stands on every declaration, also in a module that uses no such code: a package with a
  session of `node:inspector` makes `(n) => n + 1` answer 42 for 1. That somebody attaches a debugger from outside is assumed of no program, and said in `docs/getting-started.md`.

*What the program asks for in sight is refused.* A package that is given the text `constructor` as an argument can hand Function back (`pkg.get(C, "constructor")(text)`). So
state is refused `TSL-E244` where the source shows the word in what a function of a package is given: a text, an escape, a step of a path, a member of a list or an object, a `const`, a spread,
a choice, a part of a template; and whichever way the function came from the package: a member taken out of it, another name, a file of the project that hands it on,
`await import(…)`. A word that is joined from parts or comes in by a parameter is not refused; the assumption names the package.

*JavaScript of the project that loads the project* (T-P6-673). Behind a declaration that the project wrote (`x.d.mts`, `x.d.ts`, `declare module`) can stand a JavaScript file that
loads the file which holds the state. Then it has the object in its hands, and no type stops a write. `packages/front/src/lower/loads-the-project.ts` finds the files that such an import can load, reads
them and the JavaScript that they load in turn, and looks for `from "x"`, `import "x"`, `import()` and `require`. The state of each file of the project that is loaded there, and of each file that this one
imports, is refused `TSL-E244` with the place of the load. A package is read in the same way, from file to file and on into other packages (T-P6-847): a workspace can have one that loads the project back. What
`outDir` and `rootDir` make of a file of the project counts as that file, also before it is built. In JavaScript of the project a name that is computed can be any file, so it refuses the state of every file; so does every use of `require`, of
`module` and of the module that was started (`require.main`, `module.parent`, `process.mainModule`) but a few that hand nothing on: a comparison, a test, `module.exports`, `id`, `filename` and the like. So does each use
of Node's `module` that can make a loader, by whatever name the file has it, unless the loader gets the name `require`. The state of other files keeps the assumption. Such a load in a package refuses nothing, for
most packages know nothing of the project; the assumption names the package.

Known limits: the JavaScript is read as words, so these are not seen: a load on one line after a function that is written as a value and divided (`x = function () {} / import(…) / 1`);
a member whose name is joined from parts, but for one of `process` (`globalThis["ev" + "al"]`); the `constructor` of a function that is not called where it is taken (`const F = (() => 0).constructor`);
and `process` or the global object under another name. Seen, as code whose loads nobody knows, are `eval` and `Function` wherever somebody can get them, a call of `.constructor(…)`, and every
import of `node:vm` and `node:repl`. Where no file is found behind the declaration nothing is known. The assumption `a:unread-code` names the code in each of these cases.

*An import cycle* (T-P6-543). A constant also denotes its value only where every read of it comes after its module has run. Of two modules whose imports lead
back to each other, the one that is loaded first runs last, and each module of the program can be the first. So a constant, a class or an `export default` whose
value needs a value of the other one while the modules load is refused `TSL-E249`, and what names it `TSL-E217`. The load runs the code outside functions, and all the code of
what is called there or handed to a call. A function that is called later is free, and so is a function declaration of the other module that reads nothing: it exists
before the code runs, but not under `export default f` or `export = f`, which hand on the value that `f` has when they run. CommonJS gives it only to the module that imports
it directly, so any other way counts where a file of the program is not an ES module.

*What has run is proven, not guessed.* An import can load a file or only seem to: TypeScript drops one that only types or a `const enum` need, and nobody knows whether a `require` in a
function runs. A possible load is enough to make a cycle. Only certain ones show that a file has run before the reader: an import of a value that the code uses as one, one without
names, and any under `verbatimModuleSyntax` or in a JavaScript file. Where all loads of a cycle are certain, the front end follows the order for each file that can be the first. Where one is not, or where a
module waits (a top-level `await`, or a package, whose code nobody read), a file counts as run only if the reader surely loads it by a way that meets no module of the cycle. CommonJS loads
a file where its import stands, so there a value whose import stands below the code comes too late even without a cycle. It also puts what an import gives into a variable of the
importing file, there and then: another file of the cycle can stand at its first import that leads into the cycle, and what it imports there or below has no variable yet, even where the
imported file has run.

*A name goes from file to file.* `export { x } from`, an import that is exported again and `export *` hand a name on, and under CommonJS only once that line has run. So the front end asks each file
between the reader and the declaration, not only the last one: one that may not have come to its line is refused, though the value is there. ES modules know all names before any code runs.
But `export default x` and `import x = A.x` are statements that take a value and keep it, in both kinds of modules. So is `export default k` of a constant of the same file. Before they run there is none, and one that they took too early stays: every later
read by that way is refused as well, in functions too.

*What CommonJS copies.* `export *` copies the names that the other file has at that moment, and `export = v` puts another object in the place of the one that the files of
the cycle may hold already. No later read is right then, so with a file of a cycle that has one of the two, every declaration that names a value by way of it is refused, whenever it runs. A file that names
the variables `module` or `exports` of CommonJS, a `var` of its own with such a name, or `this` outside of functions, can write its exports itself and is taken the same way.

An `import()` is no load, for the module that it asks for runs later.

*Code that is not of the program loads files too* (T-P6-847). There is one graph of who loads whom. In it stand the files of the program, the JavaScript of the project behind a declaration, and the packages, which are read
as words, as above. What such code is seen to load of the program is a possible load of the file that imports it, and the rule for cycles then works as for any other; its message names the import that the way back goes
through. What a package loads can also be a file of the project that is the output of none of its sources: a bundle, or what another tool than TypeScript wrote, also by the name of the project's own
package. It can hold the constants of the project, so it counts as code whose loads nobody sees. For all such code (that, a computed name, a text that is run as code, a binary file, a file that is not found) the front end asks the same rule once more, as if it loaded every
file of the program. A declaration that only this second answer refuses stays, and has `a:unread-code.<name>.1`. Without such code there is no entry: the look has shown that the order of the files does not depend on it.
No result rests on a particular entry file: each file of the program is taken as one that can be loaded first, and the message of `TSL-E249` says with which one the value comes too late.

*The exports of a CommonJS file* (T-P6-609). There `export const x = 5` is a member of an ordinary object, and whoever imports `x` reads that member each time. Code that has the
object can write it, a number too: `Object.assign(r, { x: 7 })` after `import * as r`, `exports.x = 7`, `module.exports = { … }`. So the front end follows each expression that gives such an
object: `exports`, `module.exports` and `this` outside of functions in the file itself; `import * as r`, `export * as r`, `import r = require(…)`, `require(…)` and `import(…)` in any
file; then variables, parameters of the program's functions, the `this` of a called member, and every expression whose type is a module. There are three answers:

- *Written.* A write of a member at the end of such a way refuses the declaration that the export names, `TSL-E244`, and all that names it, `TSL-E217`, in its own file too. A
  replaced `module.exports`, or a name that the source does not show, refuses all exports of the file.
- *Given away.* The object goes to a place that is not followed: a function of a package, a list, a field. The constant is kept under `a:unwritten.<name>.<n>`: no code writes a member of
  the object. The entry names the exports and the places. The same holds
  for a variable with the object that another file can have. A write of a member `x` of any object in the program refuses `x` then, but for `this` in a method of a class that no code takes as a value: it can be that object. A write under a computed
  name does not, and the entry excludes it.
- *Neither.* The uses that only read are listed one by one: a member that is read or called, a test, a copy (`{ ...r }`), a function of the library that keeps nothing and calls nothing.

What a type says is no answer here, for a cast can make any of it. *Which function runs* is asked of the file that exports it: where the program replaces the function, by an assignment to its name
or as a member of the exports, or where the source does not name the object that has it, the exports object is given away. The same holds for a function of the library whose name the program writes on any object. *Calls that no
source shows* count: `${r}`, `r == 1`, `+r`, `o[r]` and `r in o` run a `toString` or `valueOf` that the file exports or that code gives the object, and `await r` and `import(…)` a `then`. *Another object in
`exports`* (`exports = {}`) refuses all exports of the file, for `export const x = 5` is written to that one, and all exports of a file whose object it is; `exports = module.exports` does not. `arguments` outside
of functions holds `exports`, `require` and `module`. Another prototype refuses all exports, unless it is `null`. An ES module and Node's `import(…)` get the object itself as `default` and `"module.exports"` too, and
where an ES module hands it on, it is given away.

What the source shows to lead to the exports of every file refuses them all, a number too: `module` in other uses, `module.children`, `require.cache`, a loader, a `require` of a name that is
computed, an `eval` that sees the variables of the file. Code that is built out of a text and runs in the global scope has no name of them, and the source does not show whether it finds
them: each declaration that is or reads such an export has the entry `a:unwritten`, with the place that may build the code and the exports. But where an object is given away in a program
that builds such code, that code can get it under another name (`new Function("m", "m.exports.x = 7")(module)`), and its exports are refused. Module state is refused beside built code as in
every other file. The comparison with Node (EL-COMP-009) sees such a write where Node runs the file as CommonJS: Node takes a `.ts` file with `import` or `export` for an ES module.

A JavaScript file has no other way
to export: a name that it gives a value once, by a statement of the file, is declared there and not written.

*Which file is a CommonJS module* is read, not guessed, and is what the compiler writes for it: under `Preserve`, which writes each import and export as it stands in the file, one with `import … = require(…)`, `export =` or, in JavaScript by hand, `exports` is (T-P6-842), and of one with both forms nobody can say it. Under every other option `.cts` and `.cjs` are, `.mts` and `.mjs` are not; under `Node16` to `NodeNext` the `type` of the nearest `package.json` says it; else the option
`module` does, where `CommonJS`, `AMD`, `UMD` and `System` count alike. A JavaScript file without `import` and `export` counts as one where its ending does not say otherwise. ES modules have no such object, and nothing is asked of them.
Foreign code that writes the exports of a file is what `a:unwritten` of a constant speaks of (EL-COMP-007 §9), and that for objects only.

*A debugger* changes more than state. A session of `node:inspector` replaces a local or a parameter of a function that is running and a constant that is a
number, and on Node 22.22.0 the code of a function. So a program that takes `node:inspector`, `node:inspector/promises`, `node:repl` or
`node:ffi`, which writes any address, has every function and constant refused `TSL-E248`: by an import or a re-export of a value, or by its name in `import()`, `require` or
`getBuiltinModule`. Built code whose text the program does not show can take one as well, and so can a worker or a child process; and the source can ask for one without
showing its name (`import(["node:insp", "ector"].join(""))`, `getBuiltinModule.call(process, …)`). There the state is refused and the rest is not. A text that has one of these
names in quotes and goes, written out or in a `const`, to `eval`, Function, `node:vm`, a `Worker` or a child process refuses the project as well (T-P6-521). Of code that
nobody read, `a:unread-code.debugger` assumes that it takes none.

A declaration holds state when it is a module variable whose type is not primitive (or which is a `let`,
`var` or `using`), a class, a non-`const` enum, a namespace, a default-exported
value. A tainted declaration is refused `TSL-E244`, located at its statement,
and every declaration whose SOURCE names a tainted one or such a reader —
including a computed key that reads it at compile time and leaves no reference
in the TSIR — is refused `TSL-E217`. The rule does not depend on which module
loads first: every write that can run at any time is counted.

The statement itself is refused `TSL-E242`, located. A `throw` there always ends the loading, as does a read that surely comes before its value,
so it refuses every declaration of its module, and of each module that surely loads it, as well (T-P6-640, T-P6-847, EL-COMP-007 §9). An ambient declaration
(`declare …`, `declare module "m"`, `declare global`) has no run-time code; a
value it declares has no value in the program and is refused `TSL-E243`, its
readers `TSL-E217`.

*Code that nobody shows* (T-P6-467). A package may keep a function of the program and run it on an object it gets later, or give the object
back to code that asks for it: `on((o) => { o.x = 2 })`, then `emit(K)`. It does nothing wrong, and the program has written `K`. So an object
that is an argument of a function, a class, a method or a tag that a package declares is handed to code nobody knows, and so is anything the
code names where it names such a function and does not call it (`[K].forEach(emit)`, a base class). The constant is refused where a write of
the code the model does not run can change it. The same holds of a declaration under `declare`, whose code is no code of the program: a function, a class, a
global, a namespace. A base class of a package can return
any object that a package ever got, from its arguments or from an earlier call (`constructor() { return kept }`). So `this` of a class with such a base never counts
as a new object: the fields of the class and the stores on `this` are writes of any object. Whether the base got the constant is not asked, so a function that names
the constant and builds such a class loses it.

A package function is known only when its code was read: a list in the front end has the function, what it calls, and the SHA-256 of its file for each
version. It has `Record.keys` of Effect, which is `Object.keys(self)`, and `Record.size`, the length of that. The file is the one that Node loads for the import in
that module, found through `node_modules` and the `exports` of the package, and never the one that the type checker reads. For an import of `effect` itself the hash of its index is
asked too. Unknown again, and named in the message, is a function of another version or file, or one for which the files do not say what runs: a condition of
`exports` that depends on how Node is started and names another file, a package that names itself `effect`. A module between that hands the function on is not followed. The list counts for a constant that keeps its value under the exceptions above, which is no proxy and has no getter, so nothing runs when it is read.

Where the code hands on a literal and writes nothing itself, the message names the way out: one under `Object.freeze`, all the way down, cannot be written and is never refused.

Trusted, as in extracted code: a package function does not itself write a
user value handed to it, nor call it with a text (the external-contract model of EL-COMP-007 §9,
`TSL-E309`), the realm's built-ins are unmodified but for the writes that the source shows (EL-COMP-007 §10), and code
outside the program is not program code. When the extraction lowers one module
(the census), all code of the other modules is unmodelled: a full extraction
refuses every function whose code writes what this rule counts, so scanning
them all finds the same writers (a function nothing calls included).

## 3. Type declarations

| `k` | Required payload | Meaning |
| --- | --- | --- |
| `record` | `id`, `name`, `fields`, `exact`, `constants?` | Named record; each field has `name`, `type`, `optional`, `admitsUndefined?`. The `type` of an optional field is that of its value without `undefined` (a reference is written as its option), and the missing key is the one absent value of the model. A field `k?: T \| null` (T-P6-766) is written as the option of `T` with both nils: its value is `TsLean.Nilable`, whose `undef` is the missing key and whose `null` is the value `null`. From `tsir/0.19`, `admitsUndefined: true` on an optional field says that the key may be there and hold `undefined`: `k?: T \| undefined`, and `k?: T` with `exactOptionalPropertyTypes` off; absent (never `false`), a key that is there holds a `T`. It states which values TypeScript lets a caller pass (EL-COMP-009 §8.7) and has no part in the translation. A field typed `unknown` admits `undefined` by its type and carries no marker. `exact` is `false` for an OPEN record only (T-P6-160, CCR-EL-387): the one record that a union of records with no tag maps to (`{ a: S } \| { b: S }`, EL-COMP-018). An optional field of it may be one that a member of the union does not declare, so a value may hold anything under that name, and a consumer does not read the field at its type (EL-COMP-007 §6). <!-- k:record --> |
| `union` | `id`, `name`, `tagField`, `variants` | Discriminated union; each variant maps a tag to a record type id. `tagField` is the property every member declares with its own literal (the discriminant, EL-COMP-018); a variant's `tag` is that literal, a string or (from `tsir/0.8`) a boolean. The tags of one union are pairwise distinct and all strings or all booleans. <!-- k:union --> |
| `enum` | `id`, `name`, `members` | A union of string literals, or a TypeScript string enum. `members` are the strings a value of the type may be, each once: the literals, or the values of the enum's members (`"red"` for `enum Color { Red = "red" }`), never their names. <!-- k:enum --> |
| `alias` | `id`, `name`, `target` | Named alias after checker reduction and monomorphization. <!-- k:alias --> |
| `typeofUnion` | `id`, `name`, `members` | From `tsir/0.7`: a union of members of distinct primitive kinds, discriminated by `typeof` at run time (`string \| number`). Each member is `str`, `num`, `bigint` or `bool`, a `lit` of one of them, or a `ref` to a string `enum` (kind `string`); there are at least two, their `typeof` tags (`string`, `number`, `bigint`, `boolean`) are pairwise distinct and the members are in that tag order. A value is a value of exactly one member, the one its `typeof` names. From `tsir/0.16` (T-P6-22, CCR-EL-347) a member may also be an `array` whose element is of kind `string` (or the `undefined` option of one, the match array's `(string \| undefined)[]`), of tag `object`, last: at most one, so `string[]` and `RegExpMatchArray` in one union are one member, the match array; its value is the one `Array.isArray` holds. From `tsir/0.17` (T-P6-57, CCR-EL-360) the member of tag `object` may instead be the ES-lib `Date` (`opaque` of origin `es/Date`, `string \| Date`); its value is the one `x instanceof Date` holds. From `tsir/0.18` (T-P6-108, CCR-EL-376) one member may be a record, a `ref` to a `record`, last: `string \| Options`, `string \| Date \| Options`, and `Date \| Options`, which has no primitive member. Its `typeof` is `object` like the `Date`'s, and `x instanceof Date` tells the two apart; it is never beside an array. The front end maps the union only when no other member's type is assignable to the record (`TSL-E103` otherwise: a `string` is assignable to `{ readonly length: number }`, so `typeof` does not follow the static type). A record that holds the union is a recursive family with it. A union that also admits `null` or `undefined` is an `option` of it (one nil only, `TSL-E123`); a union of string literals alone is an `enum`. <!-- k:typeofUnion --> |

Every kind may also carry `span` (from `tsir/0.10`, §2).

**Types written once (T-P6-382).** A `tuple`, a `fn` type and a `lib` type with two arguments or more (T-P6-672) have
several parts and no declaration, so a type that mentions another one twice would hold its text twice, and a chain of n of them would have 2^n nodes. A document
therefore writes such a type once. It is the `target` of an `alias` of the module that mentions it, and each mention is
a `ref` to that alias. This holds for exactly the types that

- repeat a part: the same type, itself with parts, stands at two places in it, at any depth and outside a named type; and
- have 16 nodes or more, a part that has a declaration (a `ref`, or a type written once itself) counted as one node.

So whether a type is written once is decided by the type alone, never by the number of its mentions. Its name is
`Tuple-<h>`, `Function-<h>` or `Library-<h>`, with `h` the first 12 hexadecimal digits of the SHA-256 digest of the type's canonical
text, in which each part written once stands by its name with all 64 digits. No TypeScript identifier has a `-`, so it is
the name of no declaration of the user. Two types can have one name, so a name is no proof that they are the same type:
types are compared by the whole digest, a module that would hold two types of one name is refused (`TSL-E108`, as for two
records), and a document that declares such a name twice is refused. These aliases follow the other `types` of the module. Such an alias is no type of its own: a
producer adds them when it writes a document, and a consumer replaces each reference by the target when it reads one
(`closeSharedTypes`, `openSharedTypes`, `packages/tsir/src/shared-types.ts`). One that holds itself is no type, and the
document is refused. The translator accepts only a decoded module.

Declarations may reference each other, cyclically. A record field, an array element,
an option payload or a union variant may name a declaration that (transitively) names the
first: `RNode { inherits: RNode[] }`, or the interface/union pair `Rule { condition: Policy }`
and `Policy = … | { _tag: "Rules", rules: Rule[] }`. No group marker is stored. A recursive
group is the strongly connected component of the graph "record → the declarations its field
types mention; union → its variant records; `typeofUnion` → its enum members and its record member" (`declarationGroups`, `packages/tsir/src/groups.ts`),
derived from the declarations, so a decoder that predates this paragraph reads the same
declarations (it fails only where it emits them, on a name it has not declared: a refusal at
that consumer, never a different well-typed program). A reference that closes a cycle through a
`map`/`set` value or a `fn` type is not produced (front-end refusal `TSL-E109`).

A variant record holds the variant's own fields WITHOUT the union's tag field: the tag is the
union's discriminant. A variant's name is its tag as a string (`variantName`: `"true"` for the
boolean tag `true`); it names the variant's tsl-value/0 `{variant}` and its Lean constructor, and the
tags of one union being of one kind, the names of its variants are distinct. An `object` expression of a variant record lists the tag literal among its
fields (it is the source object literal); a consumer builds the union value from the variant.
From `tsir/0.20`, `constants` of a record lists the constants of its type (EL-COMP-018 revision 1.17):
`{ name, value }` for each property that every value has with this one string or boolean and that the
record leaves out. `value` has its kind: `true` is not `"true"`. The names ascend in code-unit order, none is
a field of the record, and the key is absent when there is none. The tag of a variant is one of them, and the
`tag` of the union has the same value: the list says what a value holds, also where it is read at the record alone, and the union says which
variant it is. A consumer that builds, reads, compares or writes a value of the record takes all of
them, not the tag of the union at hand only. The decoder refuses a list that breaks one of these rules.
From `tsir/0.21`, `noConstruction: true` on the record of a class says that `new C` runs no code that gives a field a value:
neither the class nor a class that it extends has a constructor or an initialiser. The front end writes it where the class
has a field, none of its fields is a `declare` field, no accessor has the name of a field, and no interface merges with the
class or with one that it extends. Absent (never `false`) means "not known", in a document of every version: a consumer MUST NOT read it as "there
is no such code", nor as "there is". It says nothing of other code that can give the fields values, such as a method, a cast or a decoder.
The decoder refuses it on a record without a field or with `constants`, and beside the function `C.constructor` of the class.

## 4. Types

| `k` | Payload | Meaning |
| --- | --- | --- |
| `num` | — | JavaScript number. <!-- k:num --> |
| `bigint` | — | JavaScript bigint. <!-- k:bigint --> |
| `str` | — | String. <!-- k:str --> |
| `bool` | — | Boolean. <!-- k:bool --> |
| `undef` | — | Undefined. <!-- k:undef --> |
| `null` | — | Null. <!-- k:null --> |
| `void` | — | Void result. TypeScript lets a function that gives any value stand where one of result `void` is asked for (`const log: (n: number) => void = (n) => n + 1`), so a `void` MAY be any value: a consumer MUST NOT take it for `undefined`, and may drop it or hand it on as a `void` (T-P6-262). Only the body of a function shows that its `void` is `undefined` (each `return` of it gives nothing, or such a value; an `async` function gives a promise): a declared type, a type predicate and an assertion show nothing. In Lean it is `TsLean.JsVoid`, into which any value converts, which converts into nothing else, and of which no two are provably equal unless they drop one term. `void \| undefined` is `void`, and never an `option` of `void`; `undefined \| undefined` is `undef`. The same holds for `T \| undefined` with `T` bound to `void` or `undefined`. <!-- k:void --> |
| `lit` | `value` | One finite number, string, or boolean literal. <!-- k:lit --> |
| `ref` | `decl: TypeId` | Named type. <!-- k:ref --> |
| `array` | `elem`, `readonly` | Homogeneous array. <!-- k:array --> |
| `tuple` | `elems`, `readonly` | Fixed tuple: every member required. A tuple with an optional, rest or variadic member is refused (`TSL-E115`) and never reaches TSIR; `readonly` is recorded `false` (writes are refused, `TSL-E314`). <!-- k:tuple --> |
| `option` | `some`, `none` | `T` plus undefined or null (`none` says which: `undef`, `null`, or `both` for `T \| null \| undefined`, produced from `tsir/0.15`, T-P6-56, and for an optional field `k?: T \| null`, T-P6-766, whose missing key is the `undefined` of it; the translator carries `both` as `TsLean.Nilable`, the value codec as `nilable`). `some` admits no nil of its own under `both` (TSL-E123). <!-- k:option --> |
| `map` | `key`, `value`, `plain?` | Map whose key is primitive under ADR-EL-012. From `tsir/0.14`, `plain: true` when the value is a string-keyed plain object (`Record<string, V>`, an index signature `{ [k: string]: V }`), whose entries are its own enumerable string keys in [[OwnPropertyKeys]] order and whose key is a string (`str` or a string literal); absent (never `false`) for an ES `Map`. <!-- k:map --> |
| `set` | `elem` | Set. <!-- k:set --> |
| `fn` | `params`, `result`, `throws`, `rest?` | Callable type with explicit thrown type. From `tsir/0.6`, `rest: true` when the LAST parameter is a rest list (an `array` type): a caller passes its trailing arguments packed into that one list. Absent otherwise (never `false`). <!-- k:fn --> |
| `lib` | `model`, `args` | Registered library/adaptor type. |
| `opaque` | `origin` | External shape that downstream code MUST NOT inspect. <!-- k:opaque --> |

The front-end refuses, with a diagnostic and no partial declaration, `any`,
non-discriminated non-literal unions, unrepresentable index signatures
(`Record<string,V>` is the `map` exception), unreduced conditional or mapped
types, `symbol`, class inheritance, and intersections that are not record
merges.

## 5. Statements and places

| `k` | Required payload | Meaning |
| --- | --- | --- |
| `let` | `id`, `name`, `type`, `mutable`, `init` | Local declaration. <!-- k:let --> |
| `assign` | `target`, `value` | Assignment to a place. <!-- k:assign --> |
| `expr` | `expr` | Expression statement. <!-- k:expr --> |
| `if` | `cond`, `then`, `else` | Structured branch. <!-- k:if --> |
| `switch` | `scrutinee`, `cases`, `default` | Non-fall-through switch. <!-- k:switch --> |
| `forOf` | `binding`, `iterable`, `body`, `label` | Structured `for…of`. <!-- k:forOf --> |
| `loop` | `kind`, `init`, `cond`, `update`, `body`, `label` | While, do-while, or classic for loop. <!-- k:loop --> |
| `break` | `label` | Break. <!-- k:break --> |
| `continue` | `label` | Continue. <!-- k:continue --> |
| `return` | `value` | Return, with `null` for no expression. <!-- k:return --> |
| `throw` | `value` | Throw. <!-- k:throw --> |
| `try` | `body`, `catchBinding`, `handler`, `finalizer` | Structured try/catch/finally. <!-- k:try --> |
| `genBlock` | `lib`, `body` | Generator body owned by a registered adapter. <!-- k:genBlock --> |

A place is a local, a field over another place, or an index over another place.
<!-- k:field --> <!-- k:index -->
Switch matches have `k: "literal"` and one or more grouped JSON literal values.
<!-- k:literal --> Fall-through MUST be `false`; non-empty fall-through is
refused. Empty-case grouping is represented by multiple values in one match.
Compound assignment and increment/decrement are desugared to `assign` and a
numeric expression before serialization.

### 5.1 Scoping

Every binding of a declaration (a parameter, a `let`, a `forOf` binding, a catch binding, a
lambda parameter, at any depth) has its own `LocalId`: the first binding of a name in the
declaration is `l:<name>`, a later one `l:<name>#<k>` with the least `k ≥ 2` not yet issued, in
lowering order (a method's receiver `l:self` is issued first). `#` is not an identifier
character, so no source name spells a numbered id; the source name is the `name` field (and the
id without `l:` and the `#<k>` suffix), and a consumer never parses anything else out of an id.
A `tsir/0.2` declaration binds no id twice, in nested and in sibling scopes alike, so an id
names exactly one binding; a document of an earlier spelling (`tsir/0.1`, `tsir/0`: ids were one
per name) may bind an id again, and there an inner binding of an id shadows the outer one for
the rest of its scope, as the rules below state (§8.2); the `requires`/`ensures` expressions
are lowered apart from the body and number their own lambda parameters. A consumer that names
locals (the translator's Lean identifiers) must give two bindings visible at once two names:
a bare block's statements are spliced into the enclosing list, where the block's bindings stay
visible to the rest of the list, but no reference after the block names them. Every local a
function references (`var.ref`, `call.callee`, the root of an `assign` place, a lambda's
`captures`) is bound where it is referenced:

- by the function's parameters, in the whole body (and `requires`/`ensures`, where the
  reserved `l:__result` is bound too);
- by a `let`, in the statements after it in the same list and in everything nested in them,
  but not in its own `init`;
- by a `forOf` binding, in its `body` only (not in the `iterable`);
- by the `init` statements of a `loop`, in its `cond`, `update` and `body`;
- by a `try` catch binding, in its `handler` only;
- by a lambda's `params`, in its body; a lambda's `captures` are bound where the lambda is
  created.

Each branch of an `if`, each `case` body and the `default` of a `switch`, a `forOf` or `loop`
body, and each block of a `try` is its own scope: a `let` in it binds nothing after it. Every
`v:` reference names a function or constant of the program, and every type that a declaration, a type or
an external names is declared by a module of the program (a census worker
lowers one module of a project and judges the types of that module only; every other extraction judges all). So what names a refused type is refused with it (`TSL-E217`), and the message names the type that is the
cause and its code; a synthesized type leaves the program without a message. The front-end resolves a source
reference to a local by the checker's symbol of its binding, never by its spelling (so an in-scope
reference names the binding the checker resolves it to, the only binding of its id), and checks
this rule, one binding per id included, on every extraction (`packages/front/src/tsir-scope.ts`): a violation is a front-end
defect, reported as an internal error, never an extracted declaration. A source reference
outside the scope its lowered binding has (a local read in its own initializer, or from
another `case`) and a reference to an ambient value (declared in a `.d.ts` or with `declare`:
the host provides it, and the program does not hold its value) are refused (`TSL-E213`).

## 6. Expressions

Every expression carries `type: TsirType` from the checker and a `span`.

| `k` | Required payload | Meaning |
| --- | --- | --- |
| `lit` | `value` | JSON literal or `{ bigint: decimalString }`. |
| `libConst` | `model` | Registered constant such as `NaN`. <!-- k:libConst --> |
| `var` | `ref` | Resolved local or value declaration. <!-- k:var --> |
| `field` | `obj`, `name`, `optionalChain` | Field access. |
| `index` | `arr`, `index` | Indexed access. |
| `call` | `callee`, `args` | Resolved user/local call. <!-- k:call --> |
| `libCall` | `model`, `form`, `receiver`, `args` | Registered built-in/adaptor call; `form` is the selected call form, see §6.2. <!-- k:libCall --> |
| `extCall` | `ext`, `args`, optional `receiver` | Opaque external call. A member call (`xs.find(f)`) carries the value it is called on as `receiver`; a call with no receiver omits the key. <!-- k:extCall --> |
| `num` | `op`, `args` | Typed numeric operation. |
| `strConcat` | `parts` | String concatenation/template. <!-- k:strConcat --> |
| `eq` | `strict: true`, `negate`, `l`, `r` | Strict equality on non-numeric primitives. <!-- k:eq --> |
| `rel` | `op`, `l`, `r` | Relational comparison (`lt`, `le`, `gt`, `ge`) on operands that are not both numbers (`tsir/0.13`); see below. <!-- k:rel --> |
| `logic` | `op`, `l`, `r` | Short-circuit `and`, `or`, or `nullish`. <!-- k:logic --> |
| `not` | `arg` | Boolean negation. <!-- k:not --> |
| `cond` | `test`, `then`, `else` | Conditional expression. <!-- k:cond --> |
| `object` | `decl`, `fields` | Record construction, the fields in the order of the literal; see below. <!-- k:object --> |
| `spreadUpdate` | `base`, `fields` | Record update: one spread base, then explicit fields over it. <!-- k:spreadUpdate --> |
| `spreadMerge` | `sources` | Object literal with several sources in JavaScript order; see below. <!-- k:spreadMerge --> |
| `array` | `items` | Array construction. |
| `lambda` | `params`, `body`, `captures` | Resolved lambda. <!-- k:lambda --> |
| `typeTest` | `op`, `arg`, `value` | Type/narrowing test: `typeof` (`value` the compared tag, or `null` for the tag itself), `isArray`, `tagEq`, `isUndef`, `isNull`, and from `tsir/0.17` `instanceof`; see below. <!-- k:typeTest --> |
| `assumeCast` | `arg`, `to`, `assumption` | Cast/non-null assertion linked to an assumption. <!-- k:assumeCast --> |
| `yieldStar` | `arg` | Adapter-owned generator yield. <!-- k:yieldStar --> |

A `typeTest` whose `op` is `instanceof` (`tsir/0.17`) is `x instanceof Date`: its
`value` is the constructor's name, always `"Date"`, the ES-lib constructor by
origin (ADR-EL-005). The operand is typed `Date`, or a `typeofUnion` with a `Date`
member, or an option of either. The test is `false` for a primitive, `undefined`
and `null` (ECMA-262 §7.3.21 step 3) and `true` for the `Date` value: that value has
this realm's %Date.prototype% on its prototype chain by realm assumption 7
(EL-COMP-007 §10), so the declaration carries a located `a:realm.7.<name>.<n>` at
each such test of a value that the program did not make, counted in source order with
those of the other places that ask a `Date`, a `Map` or a `Set`. A `Date` of another realm,
for which Node answers `false`, is an input the assumption excludes. `typeof x === "string"` and `typeof x === "object"` on the same union read
its members' tags and rely on nothing.

On a union with a record member (`tsir/0.18`, §3) the tests answer for the record as
the static type says: `typeof` is `"object"`, `instanceof Date` and `isArray` are
`false`. Node answers for the value, so each of the three relies on the value typed as
the record being an object record (EL-COMP-007 §6, *The record member of a union*): the
declaration carries a located `a:realm.6.<name>.<n>` at each, and `instanceof` its
`a:realm.7.<name>.<n>` too, where the program did not make the value. Every other `instanceof` is refused
(`TSL-E213`: its constructor is no value of the program).

`spreadMerge.sources` is an ordered list of `props` (a group of explicit
`fields`), `spread` (a `value` of a record type) and `when` (the spread of a
conditional: a `test`, and the source lists of the `then` and `else` branches).
<!-- k:props --> <!-- k:when --> The node's type is the record the literal
builds, or a tagged union (CCR-EL-799): then the sources taken on each way through
the conditionals give the tag as a literal, and the node builds the variant with that
tag. A value that claims another tag is a model failure. Every variant with a field
that a `props` group writes has it at one type, its slot. The value of every key is decided left to right, and the later source
wins:

- an explicit property (`props`) always overrides, including a value that is
  `undefined` (the model has no present-but-`undefined` state: an optional field
  is an option, and `none` is what a later read observes either way; of a field with
  both nils it is `undef`, and an explicit `null` overrides as a value, T-P6-766);
- a required key of a `spread` source always overrides;
- an **optional** key of a `spread` source overrides only when present; when it
  is absent the earlier value stays (`{ ...{ k: 1 }, ...({} as { k?: number }) }`
  keeps `k`). This is exact only when the key's declared type does not include
  `undefined`: under `exactOptionalPropertyTypes` a key declared `k?: T |
  undefined` can hold an explicit `undefined` that overrides in JavaScript, and
  an option cannot tell it from absence, so the front-end refuses that source
  (`TSL-E216`);
- `when` selects the source list of one branch at the position where the
  conditional is evaluated (`...(c ? {} : { k })`); the test is evaluated after
  every earlier source and before every later one. The spread of `a && b` is that of
  `a ? b : {}` (CCR-EL-793): a falsy value has no own properties. Where no value of `a`
  in the model is falsy (an object, a function, a literal), it is the spread of `b`. Where
  the type of the literal requires a key that a falsy `a` leaves out, as TypeScript types
  it for an `a` of a type parameter, the translator refuses it (`TSL-E500`);
- a `spread` of an object literal is flattened by the front-end into `props`
  (`{ ...{ a: 1 } }` is `{ a: 1 }`), and a `spread` of a non-record value is
  refused (`TSL-E216`).

The front-end emits `spreadUpdate` when it is exact (one spread, with no
overriding property before it) and `spreadMerge` otherwise.

A list of fields (`object.fields`, `spreadUpdate.fields`, the `fields` of one
`props` group) gives a name once, in every version: a decoder refuses a document
that gives one twice. The order of the fields is the order of their evaluation,
and in an `object` that of the keys too. TypeScript refuses a name written twice in
one literal (TS1117), so a field is given again only by the literals an object
literal spreads (`{ ...{ ...o, b: x }, b: y }`). It then has the last value, in the
place of the first (ECMA-262 §7.3.7 CreateDataPropertyOrThrow), and the front-end
drops the value replaced when evaluating it is unobservable. When that value may
fail, or when the place of the first would move the evaluation of the last one before
another value that may fail, the field is given again in a later `props` group: the
node is a `spreadMerge`, which evaluates both and keeps the last. A value that is
replaced and kept must still convert to the field's type (`TSL-E512`).

Array items are `item` or `spread`. <!-- k:item --> <!-- k:spread -->
Numeric operations are `add`, `sub`, `mul`, `div`, `mod`, `neg`, comparisons,
numeric `eq`/`ne`, and `floorDiv`. Exponentiation `a ** b` has no numeric
operation: on two numbers it is the `Math.pow` libCall (`lib:es/Math#pow`, form
`Math.pow`, no receiver, arguments `[a, b]`), the node `Math.pow(a, b)` lowers
to; on any other operands it is refused (`TSL-E212`). The checker-selected operand types decide
whether `+` becomes numeric `num/add` or `strConcat`; implicit coercion is
refused. A relational comparison (`<`, `<=`, `>`, `>=`) on two numbers is the
numeric comparison of the same name; on two strings (a `string`, a string
literal, a union of string literals) it is `rel`, the lexicographic order of
UTF-16 code units (EL-COMP-012 §2); when an operand is a union of string and
number members (§3 `typeofUnion`) and the other a string or such a union it is
`rel` too, read as ECMA-262 IsLessThan (§7.2.13): two strings by code units,
otherwise ToNumeric of both (StringToNumber for a string) and the number order,
where NaN makes the comparison `false`. Any other operand (a boolean, a bigint,
a union with a `boolean` or `bigint` member, an optional value, an object) is
refused (`TSL-E212`), and a `rel` whose operands are both numbers is a malformed
document. Numeric strict equality uses numeric `eq`/`ne` so JavaScript NaN
semantics remain explicit. General `eq` is limited to non-numeric primitives.
Array indexing produces an option unless a tuple index is a known in-range
literal.

### 6.1 Flow positions

A **flow position** is a place where a value lands in a place of declared
type: a `let` initializer, a `return`, a thrown value, a record field, an array
item, an assignment target, a call argument. The static type of the value can
differ from the declared type (a record with more fields than the declared
one, a value where the slot is optional, a callback taking a narrower
parameter), so what a consumer does at the position (convert the value, check
that it may be widened, relate it to a signature) must be decided at every
position and at no position twice.

**Every flow site either converts to its target or is refused with a located
diagnostic; an opaque site is related at lowering to the checker-resolved
signature.** The shared home of the enumeration is `packages/tsir/src/flows.ts`:
`programFlows`, `functionFlows` and `constantFlows` return, per declaration,
every **flow site** `{ value, to, rule, path, span, checkOnly }`, every
**opaque site** `{ value, callee, index, path }`, and `targetOf(value)`, the
conversion target of a value node. The exactness analysis (EL-COMP-007), the
translator (EL-COMP-008) and the SMT encoder read these sites; none keeps its
own list of positions. This section changes no key, node or kind of TSIR, so
the `tsir/0.2` spelling is kept (§8).

**Which fields.** `FIELD_ROLES` in `packages/tsir/src/flows.ts` classifies
every field of every statement, expression, place, object source, array item,
object field and switch case as `data` (an id, a name, a flag, a type),
`operand` (a child whose value is consumed and lands at no declared type: a
condition, an operand of an operator, the receiver of a member call, a
spread's source, a statement block), or `flow(rule)`. Every `operand` carries a
one-line justification (`OPERAND_REASONS`). A field that holds a container
(`object.fields`, `spreadUpdate.fields`, `spreadMerge.sources`, `array.items`,
`switch.cases`) is an `operand`: the sites are the **element** records' own
`value` fields (`ExprField.value` is the slot, `ArrayItem.value` the element),
so a value is never counted twice. A new field is a compile error until it is
classified, and a classified field that is not enumerated fails the per-field
sweep of the test suite.

**Rules.** The target of a site is computed from its parent and the
enclosing context:

| Rule | Site value | Target (`to`) |
| --- | --- | --- |
| `declared` | `let.init`, when not `null` | `let.type` |
| | a constant's `value` (path `value`) | the constant's `type` |
| `place` | `assign.value` | local place: the local's declared type<br>field place: the record slot of the base place's type; of a union local that is written, the slot of the variant the checker knows it holds there, since the variants can have the field at different types<br>index place: the element of the base place's array type (a map: its value; a tuple: the element at a literal index, or the common element type of a tuple whose elements are all one type; at any other index of a tuple the opaque type)<br>the base of a field or index place is looked through an option (a narrowed `o.opt`) to its payload<br>a property of a value that is no record: an array's or tuple's `length` is `num`; any other (a library or opaque value's property, an element of a string) has the opaque type, a site nothing converts or checks at |
| `result` | `return.value` | the enclosing result |
| | a lambda's expression body | the enclosing result |
| `thrown` | `throw.value` | the enclosing function's declared `throws`; no site when it is `null` |
| `self` | `cond.then`, `cond.else`, `logic.r`, `assumeCast.arg` | the parent's own `type` |
| | `logic.l` | the parent's own `type`; **no site when `op` is `and`** (`a && b` yields `a` only when it is falsy, a primitive) |
| `castTo` | `assumeCast.arg`, when `to` differs from `type` (canonical key, `readonly` ignored) | `to`; the site is `checkOnly`: exactness checks it, no conversion happens there |
| `slot` | `ExprField.value` of `object` | the slot of the record `{ k: "ref", decl }` |
| | `ExprField.value` of `spreadUpdate`, and of the `props` of `spreadMerge` (at any depth of `when`) | the slot of the node's `type` |
| | all of the above | an optional slot's target is `Option T` (`T` when the declared type is already an option), required and optional slots alike; a union's discriminant field is no slot (the variant constructor carries it) |
| `element` | an `item` of an `array` | the element type (a tuple: the element at the item's position); an array literal whose type is no array, or an item past the end of its tuple type, has no element site |
| | a `spread` item of an `array` | the array type |
| `parameter` | `call.args`, callee `v:` | the declared parameter of the program's function (or of a function-valued constant) |
| | `call.args`, callee `l:` | `params[i]` of the local's `fn` type |
| | `call.args`, a local or constant whose declared type is no `fn` | no site: a type predicate can claim that the value is a function, and the translator refuses the call at its function (`TSL-E500`) |
| | `libCall.args` of a port operation (`pkg:effect/Context#Service.op`, EL-COMP-011 §10) | `params[i]` of the `fn` type of the call's `receiver`, the operation called; the arguments from a rest parameter on are one `array`, as in a `call` (T-P6-249), whose items and spreads are its `element` sites; an **opaque site** when there is none |
| | `libCall.args` of `Effect.succeed` and `Effect.fail` (`pkg:effect/Effect#…`, EL-COMP-011 §10) | the success type, or the failure type, of the call (T-P6-342) |
| | the function that `Effect.sync`, `map`, `flatMap`, `catch` or `catchTag` calls | a function type: what the row calls it with, and for `sync` and `map` the success type of the call as its result, for the others the function's own result; the site has `handed`, the computation and the channel the value comes from, where the row gives it one. `catchTag` hands on the variant that its tag names |
| | any other `libCall.args`, `extCall.args` | `LibraryFlowFacts.parameterTypes(call)[i]`; an argument the facts do not type is an **opaque site** |

An argument past the end of a signature (an omitted optional parameter) has no
site. A `spreadMerge` `spread` value, `when` test and the receiver of a call are
operands: only the `props` fields of the node are slots.

**Context.** The walk threads a *result* and a *thrown* type. A function sets
them to its `result` and `throws`. A lambda whose `type` is a `fn` type sets the
result to that type's `result`; a lambda whose type is not a `fn` type keeps
the enclosing result. A `genBlock` statement whose enclosing result is an
Effect type (`lib pkg:effect/Effect#Effect` with three arguments, `A`, `E`, `R`:
the calling type of the zero-parameter lambda the front end builds for
`Effect.gen`, EL-COMP-011 §10) sets the result to `A`, so a `return` inside the
block is a `result` site at the success type the author declared (an explicit
type argument `Effect.gen<never, Len>`, a declared generator return type, or the
checker's inference), related like any other `return`. The error and
requirement channels are no data positions: a yielded effect's channels must
embed into the block's (TSL-E405, EL-COMP-011 §4). A `genBlock` whose enclosing
result is not an Effect type keeps the enclosing result. The thrown type is
always the enclosing function's. A module constant has neither.

**Locals.** The types of locals come from `let.type`, function parameters,
lambda parameters, a `forOf` binding (the element of the iterable's type: an
array or tuple element, a set element, a map entry tuple, `str` for a string)
and a `try` catch binding (the function's thrown type, else `opaque`). All
locals of a declaration are collected before any site is computed, because a
`let` may follow a use in a loop. A local, a callee or a record slot that
no declaration binds is an internal error, never "no site": only a fault of
ts-lean reaches it. A program that the checker accepts never ends the walk.

**Types.** Alias chains are resolved through `packages/tsir/src/decls.ts`
(§3) whenever a rule needs a record or array shape; the `to` of a site keeps the
declared spelling (the unresolved `ref`), so a conversion names the declared
type.

**Library calls.** `LibraryFlowFacts.parameterTypes(call)` supplies, per
argument, the type the model calls it at (a callback argument: its `fn` calling
type), instantiated with the call's receiver, argument and result types. An
argument without a type, and every argument when the call is opaque, is an
opaque site. `NO_LIBRARY_FACTS` makes every library and external call opaque. A port
operation asks no fact: its type is in the program, so its sites are the same;
an external's Lean signature follows the call site, so an `extCall` argument is
never converted.

**Order and paths.** `sites` are in walk order (a field's site precedes the
sites inside its value; fields in `FIELD_ROLES` order). A site's `path` names
its position: `body[i]` for a statement of the function body; `.then[i]`,
`.else[i]`, `.body[i]`, `.default[i]`, `.cases[i].body[j]` for nested blocks;
the field name (`.init`, `.value`, `.l`, `.r`) for an expression field;
`.args[i]`, `.parts[i]` for expression lists; `.fields.<name>` for an object
field; `.items[i]` for an array item; `.sources[i]` for an object source; and
`value` for the root of a constant. Diagnostics name the path.

**One node, one target.** TSIR produced by the front-end is a tree, but
in-process TSIR may share subtrees. A node object reached at two positions
with different targets is an internal error (`TSIR node reached at two flow
positions`); a node at one position with two rules (`self` and `castTo` of an
`assumeCast`) is not.

### 6.2 Call forms (`libCall.form`, `tsir/0.3`)

A `libCall` of an ES built-in is one **call form** of its catalogue row: the row
(`@ts-lean/tsir/builtins`, keyed by the model id `lib:es/<Owner>#<member>`) lists the
forms the facade models for that member, and the front-end selects one, once, from the
row and the lowered types (`selectForm`). The choice is recorded on the node:

| `model` | `form` |
| --- | --- |
| `lib:es/…` (an ES built-in) | a `FormId` that belongs to the model's catalogue row, and `args.length` within the form's argument bounds |
| `pkg:…` (an adapter model) | `null` |

A `tsir/0.3` (or later) document states `form` on every `libCall`; the decoder refuses an ES
`libCall` without one, with a form of another row (or no `FormId` at all), with an
argument count outside the form's bounds, and a non-ES `libCall` whose `form` is not
`null`, with `ts-lean/tsir: libCall <model> at <file>:<line>: …`. The form names a call
**shape**; the forms of the Array rows are EL-COMP-014 §6.3, those of `Map`, `Set` and
`Math` EL-COMP-015 §2–§4. No Effect name is in the catalogue (a `pkg:` call has no
form). `model` stays the origin-exact id (ADR-EL-005); `form` is added beside it.
A consumer reads the recorded form and never re-derives it from the types.

## 7. Effects, assumptions, diagnostics, and models

`EffectSummary` records `throws`, mutated parameter ids, capture mutation,
async execution, and sorted library-effect ids. A parameter is mutated when a place below it
(a field, an element, or the storage a receiver-mutating built-in writes) is written, directly,
through a local alias or through a callee; assigning the parameter itself rebinds the callee's
name only and does not count. `ownership` is `null` only where the producer ran no ownership
analysis; the front-end fills it for every function it emits (EL-COMP-007 §2, §13). An assumption has an id, span,
note, and one of the following kinds: `cast`, `nonNull`, `any`, `tsIgnore`,
`external`, `numberInput`, `realm`, `compilerOption`, or `exact` (`tsir/0.4`: a declared
`//@ exact <param>` boundary, `a:exact.<fn>.<param>`, EL-COMP-007 §6; an unchecked assertion
about an argument's runtime own-key set, a caller obligation, not a cast in the source).
<!-- k:cast --> <!-- k:nonNull --> <!-- k:any --> <!-- k:tsIgnore -->
<!-- k:external --> <!-- k:numberInput --> <!-- k:realm --> <!-- k:compilerOption --> <!-- k:exact -->

A diagnostic is `{ code, category, message, span, hint? }`. Codes match
`TSL-E###`; category is `error` or `advisory`. Unsupported constructs MUST
produce a located diagnostic and MUST cause their enclosing declaration to be
omitted rather than partially represented.

Library model ids are stable registry keys, for example
`lib:es/Array#prototype.map`, `lib:es/Math#floor`, and
`pkg:effect/Effect#gen`. The ES ids and the call forms of a `libCall` (`libCall.form`,
§6.2) are the vocabulary of the built-in catalogue, `@ts-lean/tsir/builtins`
(`builtinRef`, `builtinRow`, `FORM_IDS`); `pkg:` ids are the adapters' own. <!-- k:lib --> Resolution uses declaration origins,
never source spelling alone: a `libConst` (`NaN`, `Infinity`, `undefined`, `Number.NaN`,
`Math.PI`, …) is produced only when the checker's symbol of the global it is read through is
the ES library's own, so a local, a parameter or an import spelled `NaN` or `Math` is that
binding (§5.1).

## 8. Version policy

`tsir/0` identifies this breaking-version family. Backward-compatible additive
changes use a minor spelling such as `tsir/0.1` and require consumers to state
their accepted range. Removing a node, changing the meaning or required shape
of a field, or changing canonical encoding produces `tsir/1` and an explicit
migration or refusal. Consumers never silently reinterpret an unknown version.

The schema, this inventory, and `packages/tsir/test/sample.tsir.json` form one
change unit. The TSIR test suite compares the complete set of `k` literals in
the exhaustive sample with the marker set in this document, so either side
drifting fails the merge gate.

### 8.1 Version history

| Spelling | Adds | Registered |
| --- | --- | --- |
| `tsir/0` | The contract of this document: envelope, identifiers, types, expressions, statements, declarations, canonical encoding; `TsirFunction.specs` filled from `//@ requires` / `//@ ensures`. | CCR-EL-095, CCR-EL-125 |
| `tsir/0.1` | The optional `extCall.receiver` key: a member call carries the value it is called on; a call with no receiver omits the key. | CCR-EL-141 |
| | The `spreadMerge` expression and its source list (`props`, `spread`, `when`), where the front-end used to refuse (`TSL-E214`). | CCR-EL-142 |
| | `TsirFunction.ownership` filled (EL-COMP-007 §2) where it was always `null`, the five `realm` assumptions on every module, and `mutatesParams` narrowed to a write below the parameter. | CCR-EL-152 |
| `tsir/0.2` | One `LocalId` per binding (§5.1): the first binding of a name in a declaration is `l:<name>`, a later one `l:<name>#<k>` (`k ≥ 2`); a declaration binds no id twice. No key, node or kind is new; the spelling of the ids of later bindings is, and a `tsir/0.1` consumer that parsed the text after the last `#` of an id would misread it, so the spelling changes. The ownership facts and `mutatesParams` of a function name bindings, so a parameter and a block-level binding of its name are no longer one entry. | CCR-EL-163 |
| `tsir/0.21` | The mark of a class that `new` gives no values (§3): an optional `noConstruction: true` on a `record`. Refused on a `tsir/0.20` (or older) document; on a record without a field or with `constants`, and beside the constructor of the class, in every version. The goldens differ from their `tsir/0.20` form by the mark and the manifest's `schemaVersion`; no Lean file of the corpus changes. | CCR-EL-648 |
| `tsir/0.20` | The constants of a record (§3): an optional `constants` on a `record`, `{ name, value }` for each property that every value has with one string or boolean and that the record leaves out. Refused on a `tsir/0.19` (or older) document; an empty list, names that do not ascend, a name that is a field too, and a value that is not the `tag` of a union told apart by that name are refused in every version. The goldens differ from their `tsir/0.19` form by the lists of the variants of their unions and the manifest's `schemaVersion`; no Lean file of the corpus changes. | CCR-EL-425 |
| `tsir/0.19` | The marker of an optional field that admits a present `undefined` (§3): an optional `admitsUndefined: true` on a field with `optional: true`. Refused on a `tsir/0.18` (or older) document, and on a required field in every version. Two anonymous object types that differ by it are two records. The goldens differ from their `tsir/0.18` form by the marker, the name of an anonymous record that carries it, and the manifest's `schemaVersion`. | CCR-EL-406 |
| `tsir/0.18` | The record member of a `typeofUnion` (§3): a `ref` to a `record`, last, at most one and never beside an array, where the front end refused `TSL-E103` (`string \| Options`, `string \| Date \| Options`, `Date \| Options`). No key, node or kind is added; the decoder refuses such a member in a `tsir/0.17` (or older) document, and the bump keeps a `tsir/0.17` consumer, whose translator has no record constructor, from reading such a document. A union with a record member has no `tsl-value/0` form (EL-COMP-009). The goldens differ from their `tsir/0.17` form only by the manifest's `schemaVersion`. | CCR-EL-376 |
| `tsir/0.17` | The `Date` member of a `typeofUnion` (§3): the ES-lib `Date`, of tag `object`, in the place of the array member, where the front end refused `TSL-E103` (`string \| Date`); and the `typeTest` operation `instanceof` (§6), `value` `"Date"`. Both are refused in a `tsir/0.16` (or older) document; an `instanceof` test of another constructor is refused in every version. A union with a `Date` member has no `tsl-value/0` form (EL-COMP-009). The goldens differ from their `tsir/0.16` form only by the manifest's `schemaVersion`. | CCR-EL-360 |
| `tsir/0.16` | The array member of a `typeofUnion` (§3): an `array` of `string`-kind elements (or of the `undefined` option of one), of tag `object`, last and at most one, where the front end refused `TSL-E103` (`string \| string[] \| RegExpMatchArray`). No key, node or kind is added; the decoder refuses such a member in a `tsir/0.15` (or older) document, and the bump keeps a `tsir/0.15` consumer, whose translator and value codec have no array member, from reading such a document. The goldens differ from their `tsir/0.15` form only by the manifest's `schemaVersion`. | CCR-EL-347 |
| `tsir/0.15` | The option of both nils (§3): the front end writes `{ k: "option", some, none: "both" }` for `T \| null \| undefined` (an optional parameter `x?: T \| null`), where it refused `TSL-E123`. No key, node or kind is added (`both` reads in every version); the bump keeps a `tsir/0.14` consumer, whose translator refused to emit it, from reading such a document. The goldens differ from their `tsir/0.14` form only by the manifest's `schemaVersion`. | CCR-EL-346 |
| `tsir/0.14` | The plain-object marker of a `map` type (§3): an optional `plain: true` on a `map` whose value is a string-keyed plain object (`Record<string, V>`, an index signature), absent on an ES `Map`; the key of a plain `map` is a string in every version. The value codec decodes and encodes a plain `map` as a plain object (own keys in [[OwnPropertyKeys]] order), and its property reads are modelled own-property reads. Refused on a `tsir/0.13` (or older) document. The goldens differ from their `tsir/0.13` form by the marker on the `Record`-typed types of two corpus modules and the manifest's `schemaVersion`. | CCR-EL-328 |
| `tsir/0.13` | The relational comparison node `rel` (§6): `op` (`lt`, `le`, `gt`, `ge`), `l`, `r`, on two strings (code-unit order) or on a string, a number and a union of string and number members (ECMA-262 IsLessThan), where the front end refused `TSL-E212`. Refused on a `tsir/0.12` (or older) document; a `rel` whose operands are both numbers is refused in every version (two numbers compare with `num`). The goldens differ from their `tsir/0.12` form only by the manifest's `schemaVersion` (no corpus function compares strings). | CCR-EL-306 |
| `tsir/0.12` | The default-export mark (§2): an optional `defaultExport: true` on a function that is not an instance and whose statement is `export default function f(..)`; the module exports it as `default`, never as `f`. Refused on a `tsir/0.11` (or older) document; a mark on a function that is not `exported`, or on an instance, is refused in every version. DRT and the oracle tests call such a function through `default` (EL-COMP-009 §8). The goldens differ from their `tsir/0.11` form only by the manifest's `schemaVersion` (no corpus function is default-exported). | CCR-EL-300 |
| `tsir/0.11` | The instance link (§2): an optional `instanceOf: { name, default? }` on a function that is a monomorphized instance, the generic's source name and whether the module exports the generic as its default export. Refused on a `tsir/0.10` (or older) document; a link whose name is no identifier, or whose instance is not named `<name>__<key>`, is refused in every version. DRT and the oracle tests call the generic's export with an instance's arguments, and the source-map round trip reads the generic's name in an instance's span (EL-COMP-009 §8, EL-COMP-004). The goldens differ from their `tsir/0.10` form only by the manifest's `schemaVersion` (no corpus function is an instance yet). | CCR-EL-297 |
| `tsir/0.10` | The type declaration span (§2, §3): an optional `span` on every `TsirTypeDecl` kind, the statement of a named type or the earliest site of a synthesized one, in the declaring module's file. Refused on a `tsir/0.9` (or older) document; a span outside its module's file, or empty, is refused in every version. The EL-COMP-004 source maps read it (`spanSource: "tsir"` for every entry). The goldens differ from their `tsir/0.9` form by the spans and the manifest's `schemaVersion`. | CCR-EL-293 |
| `tsir/0.9` | The external contract (§2): an optional `contract: { modifies, captures }` on `TsirExternal`, each a list of argument places (`"receiver"` or an argument index) in place order without repeats; absent means uncontracted. Refused on a `tsir/0.8` (or older) document; a contract out of its spelling is refused in every version. R-External reads it (EL-COMP-007 §9). The goldens differ from their `tsir/0.8` form only by the manifest's `schemaVersion`. | CCR-EL-285 |
| `tsir/0.8` | Boolean variant tags (§3): a `union` discriminated by a boolean literal property (`success: true \| false`) carries the booleans as its variants' `tag`. Refused on a `tsir/0.7` (or older) document; in every version a union's tags are pairwise distinct and all strings or all booleans. The goldens differ from their `tsir/0.7` form only by the manifest's `schemaVersion`. | CCR-EL-277 |
| `tsir/0.7` | The declaration kind `typeofUnion` (§3): a union of members of distinct primitive kinds, discriminated by `typeof`. Refused on a `tsir/0.6` (or older) document; an ill-formed one (fewer than two members, a member with no `typeof` tag, tags repeated or out of order) is refused in every version. The goldens differ from their `tsir/0.6` form only by the manifest's `schemaVersion`. | CCR-EL-276 |
| `tsir/0.6` | The rest flag (§2, §3): `rest: true` on the last parameter of a function or lambda and on a `fn` type whose last parameter is the rest list, absent otherwise (never `false`). A call of a rest signature carries one `array` argument in the rest position. Optional, and refused on a `tsir/0.5` (or older) document. The goldens differ from their `tsir/0.5` form only by the manifest's `schemaVersion`. | CCR-EL-239 |
| `tsir/0.5` | The `TsirFunction.hoisted` key (§2): `true` on a function the source declares with a `function` declaration, absent otherwise (never `false`). Optional, and refused on a `tsir/0.4` (or older) document. The translator's declared-after rule for a constant skips a function with `hoisted` and nothing else (EL-COMP-008, `TSL-E502`). The goldens differ from their `tsir/0.4` form only by the manifest's `schemaVersion` (the corpus has no `function` declaration). | CCR-EL-230 |
| `tsir/0.4` | The assumption kind `exact` (§7): a declared `//@ exact <param>` boundary `a:exact.<fn>.<param>` (EL-COMP-007 §6), recorded as a `cast` until then. A `tsir/0.3` (or older) document that carries the kind is refused. The goldens differ from their `tsir/0.3` form only by the manifest's `schemaVersion`. | CCR-EL-235 |
| `tsir/0.3` | The `libCall.form` key (§6.2): the call form the front-end selected for an ES built-in (a `FormId` of the model's catalogue row), `null` for a `pkg:` model. Required on every `tsir/0.3` `libCall`, refused on an older document. The goldens differ from their `tsir/0.2` form only by this key and the manifest's `schemaVersion`. | CCR-EL-203 |

The rules stated since `tsir/0` without a new key, node or kind (the front-end did not
produce `option.none = "both"` before `tsir/0.15`, CCR-EL-148, CCR-EL-346; cyclic declaration groups and variant
records, CCR-EL-145; the scoping rule of §5.1, CCR-EL-160) hold for every accepted
version: they describe what a well-formed document of the family is. So do the
front-end changes that write existing shapes where it used to refuse or write `null`:
block-bodied lambdas in expression position (CCR-EL-146), the Effect adapter's `lib`
types, `libCall`s and `genBlock`s (CCR-EL-156), and `specs` filled on extraction
(CCR-EL-157; the field and its meaning are `tsir/0`'s, CCR-EL-125). The golden
manifest's declaration spans (CCR-EL-143) and the refusal codes added since belong to
the extraction report and EL-COMP-008, not to the TSIR shape. CCR-EL-162 (EL-COMP-007 §6/§10)
adds facts in the existing `assumptions` field with existing kinds and is format-neutral in the same
way: `a:realm.6` is a sixth `realm` assumption on every module (the CCR-EL-152 row's five are now
six), a declaration that relies on it carries a located `realm` assumption
`a:realm.6.<name>.<n>`, and a declared exact boundary is an assumption
`a:exact.<fn>.<param>` (an unchecked assertion about an argument's runtime type). CCR-EL-162
recorded it with the existing kind `cast`; CCR-EL-235 gives it the kind `exact`, a version step
(`tsir/0.4`, below).

### 8.2 Accepted range

Producers write `tsir/0.21`. Every decoder of `@ts-lean/tsir` (`decodeTsirProgram`,
`decodeTsirModule`), and through them the translator (its tests read the corpus goldens with `readTsirGoldens`), the corpus
generator (which also writes the corpus source maps and DRT oracles) and the source-map
gate, accepts exactly `tsir/0.21`, `tsir/0.20`, `tsir/0.19`, `tsir/0.18`, `tsir/0.17`, `tsir/0.16`, `tsir/0.15`, `tsir/0.14`, `tsir/0.13`, `tsir/0.12`, `tsir/0.11`, `tsir/0.10`, `tsir/0.9`, `tsir/0.8`, `tsir/0.7`, `tsir/0.6`, `tsir/0.5`, `tsir/0.4`, `tsir/0.3`, `tsir/0.2`, `tsir/0.1` and `tsir/0`. The versions are spelled in one place,
`packages/tsir/src/version.ts` (`SCHEMA_VERSION`, `ACCEPTED_SCHEMA_VERSIONS`), and every
other producer or consumer names them through it.

- **Unknown versions are refused.** A document whose `schemaVersion` is outside the range
  (including a later minor such as `tsir/0.22`, and a missing one) is refused before its
  shape is decoded, with a message naming the accepted range.
- **Unknown keys are refused.** A key the schema does not declare, at any depth, is a
  decode error, never dropped (the codec runs with `onExcessProperty: "error"`; the open
  maps `project.compilerOptions` and `dependencies` take any key). So a document that
  carries an addition a consumer does not know fails loudly in that consumer even if its
  producer forgot to change the spelling, and an encoder refuses an in-memory value with
  an extra key instead of stripping it.
- **Reading `tsir/0` as `tsir/0.1` is lossless.** `tsir/0.1` only adds: an optional key
  whose absence means what it always meant (a call with no receiver), a node kind that
  never occurs in a `tsir/0` document, and facts in a field that `tsir/0` already had
  with the same meaning (`ownership`, the `realm` kind); the `mutatesParams`
  narrowing only lets a consumer refuse less, never accept what a `tsir/0` reading
  refused. So every `tsir/0` document decodes under the `tsir/0.1` schema to the same
  value, keeps its `schemaVersion`, and re-encodes to the same bytes. A document the
  front-end wrote under the `tsir/0` spelling while the withdrawn carve-outs were in
  force may already carry a receiver, a `spreadMerge` or ownership facts: it is a
  `tsir/0.1` document under the old spelling and reads as such. A document written
  before CCR-EL-141 by a front-end that dropped a member call's receiver reads as the
  receiver-less call it states; that loss happened in its producer, not in the reading.
- **Reading `tsir/0.1` (and `tsir/0`) as `tsir/0.2` is lossless.** The schema is the
  same, so every such document decodes to the same value. Its meaning is kept too: its ids are one per name, and §5.1 gives a repeated id
  the meaning it had (the inner binding shadows the outer one for the rest of its scope);
  a `tsir/0.2` consumer names the two bindings apart (the translator's
  `packages/translate/src/scoped-names.ts`) and every consumer that keys facts by id reads
  the scoped facts as before (the SMT encoder restores a shadowed binding at scope exit).
  A `tsir/0.1` document the front-end wrote for a bare block that shadows an outer local
  states the spliced scope (the block's binding visible to the rest of the list): that
  loss happened in its producer, and the reading keeps what the document states.
- **Reading `tsir/0.20` as `tsir/0.21` is lossless.** The schema differs by one optional key on a `record` (§3). A
  `tsir/0.20` document does not carry it, so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the
  same bytes. It does not say of any class whether `new` gives its fields values, and a consumer reads it so. The decoder
  refuses the key in a document that declares `tsir/0.20` or older.
- **Reading `tsir/0.19` as `tsir/0.20` is lossless.** The schema differs by one optional key on a `record` (§3). A
  `tsir/0.19` document does not carry it, so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the
  same bytes. The one constant that its records leave out is the tag of a variant, which its union says. The decoder
  refuses the key in a document that declares `tsir/0.19` or older.
- **Reading `tsir/0.18` as `tsir/0.19` is lossless.** The schema differs by one optional key on a record field (§3). A
  `tsir/0.18` document does not carry it, so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the
  same bytes. It does not say which of its optional fields admit a present `undefined`; a consumer that generates values
  draws none for them. The decoder refuses the key in a document that declares `tsir/0.18` or older.
- **Reading `tsir/0.17` as `tsir/0.18` is lossless.** The schema is the same; the member rule of `typeofUnion` (§3) admits
  one more member. A `tsir/0.17` document never carries it (its producer refused such a union, `TSL-E103`), so it decodes
  to the same value, keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses a record member in a
  document that declares `tsir/0.17` or older.
- **Reading `tsir/0.16` as `tsir/0.17` is lossless.** The schema differs by one operation of `typeTest` (§6) and one more
  admitted member of `typeofUnion` (§3). A `tsir/0.16` document carries neither (its producer refused such a union,
  `TSL-E103`, and every `instanceof`, `TSL-E213`), so it decodes to the same value, keeps its `schemaVersion` and
  re-encodes to the same bytes. The decoder refuses both in a document that declares `tsir/0.16` or older.
- **Reading `tsir/0.15` as `tsir/0.16` is lossless.** The schema is the same; the member rule of `typeofUnion` (§3) admits
  one more member. A `tsir/0.15` document never carries an array member (its producer refused such a union, `TSL-E103`),
  so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses an
  array member in a document that declares `tsir/0.15` or older.
- **Reading `tsir/0.13` as `tsir/0.14` is lossless.** The schema differs by one optional key on the `map` type (§3). A
  `tsir/0.13` document never carries `plain` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes; each of its maps reads as an ES `Map`, which is how every `tsir/0.13`
  consumer read it (the front end refused every property read of a plain object, `TSL-E214`, T-P2-143). The decoder
  refuses the key in a document that declares `tsir/0.13` or older.
- **Reading `tsir/0.12` as `tsir/0.13` is lossless.** The schema differs by one expression kind (§6). A `tsir/0.12`
  document never carries a `rel` (no producer wrote one: the front end refused every relational comparison whose operands
  were not both numbers, `TSL-E212`), so it decodes to the same value, keeps its `schemaVersion` and re-encodes to the same
  bytes. The decoder refuses the kind in a document that declares `tsir/0.12` or older.
- **Reading `tsir/0.11` as `tsir/0.12` is lossless.** The schema differs by one optional key on `TsirFunction` (§2). A
  `tsir/0.11` document never carries `defaultExport` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes, and a default-exported plain function in it reads as the function
  every `tsir/0.11` consumer took it for (called by its own name). The decoder refuses the key in a document that
  declares `tsir/0.11` or older.
- **Reading `tsir/0.10` as `tsir/0.11` is lossless.** The schema differs by one optional key on `TsirFunction` (§2). A
  `tsir/0.10` document never carries `instanceOf` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes, and every function in it, an instance included, reads as the plain
  function every `tsir/0.10` consumer took it for (called by its own name). The decoder refuses the key in a document
  that declares `tsir/0.10` or older.
- **Reading `tsir/0.9` as `tsir/0.10` is lossless.** The schema differs by one optional key on every type declaration
  (§2, §3). A `tsir/0.9` document never carries a type declaration `span` (no producer wrote one), so it decodes to the
  same value, keeps its `schemaVersion` and re-encodes to the same bytes; a span is a location, so its absence changes no
  declaration's meaning (a source map reports such a type `ts: null`, EL-COMP-004). The decoder refuses the key in a
  document that declares `tsir/0.9` or older.
- **Reading `tsir/0.8` as `tsir/0.9` is lossless.** The schema differs by one optional key on `TsirExternal` (§2). A
  `tsir/0.8` document never carries `contract` (no producer wrote one), so it decodes to the same value, keeps its
  `schemaVersion` and re-encodes to the same bytes, and every external in it is uncontracted, which is how every
  external was judged before `tsir/0.9` (R-External refused every writable hand-off to one). The decoder refuses the key
  in a document that declares `tsir/0.8` or older, so an external is never read with a contract its spelling does not have.
- **Reading `tsir/0.7` as `tsir/0.8` is lossless.** The schema differs by the value domain of a variant's `tag` (§3). A
  `tsir/0.7` document never carries a boolean tag (its producer refused a union discriminated by one, `TSL-E103`), so it
  decodes to the same value, keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses a boolean
  tag in a document that declares `tsir/0.7` or older.
- **Reading `tsir/0.6` as `tsir/0.7` is lossless.** The schema differs by one declaration kind (§3). A `tsir/0.6`
  document never carries `typeofUnion` (its producer refused such a union, `TSL-E103`), so it decodes to the same value,
  keeps its `schemaVersion` and re-encodes to the same bytes. The decoder refuses the kind in a document that declares
  `tsir/0.6` or older. A module decoded on its own (`decodeTsirModule` without the program's declarations) accepts an
  enum member naming a declaration it was not given; a whole program, or a module decoded with its context, requires that
  declaration to be an `enum`.
- **Reading `tsir/0.4` as `tsir/0.5` is lossless.** The schema differs by one optional key (§2). A `tsir/0.4` document never
  carries `hoisted` (its producer did not tell a `function` declaration from an arrow `const`), so it decodes to the same
  value, keeps its `schemaVersion` and re-encodes to the same bytes, and no function in it is hoisted: a consumer that
  needs the fact (the translator's rule for a constant that reaches a function declared below it) takes its absence as
  "not hoisted" and keeps refusing, which is the conservative reading. The decoder refuses the key `hoisted` in a document
  that declares `tsir/0.4` or older, and `hoisted: false` in every version, so a function is never read with a fact its
  spelling does not have.
- **Reading `tsir/0.3` as `tsir/0.4` is lossless.** The schema differs by one member of the assumption kinds (§7). A
  `tsir/0.3` document never carries `exact` (its producer recorded a declared exact boundary as a `cast`), so it decodes
  to the same value, keeps its `schemaVersion` and re-encodes to the same bytes; its `cast` boundary stays a `cast`
  (the id `a:exact.<fn>.<param>` is what identifies a boundary in a report, EL-COMP-013 §4). The decoder refuses the
  kind `exact` in a document that declares `tsir/0.3` or older, so a boundary is never read with a kind its spelling
  does not have.
- **Reading `tsir/0.2` (and older) as `tsir/0.3` is lossless.** A document of version 0.2
  or older never carries `libCall.form` (the decoder refuses the key there, as any key
  its version does not declare), and states every call by model and operand types. The
  decoder derives each `lib:es` `libCall`'s form with `selectForm` over the call's TSIR
  types (alias refs resolved over the declarations of the document, no checker facts)
  and sets it, and sets `null` on every other model, so a decoded document of any
  accepted version satisfies §6.2; it keeps its `schemaVersion`, and re-encodes to the
  same document plus the derived `form` keys (the "re-encodes to the same bytes" of the
  bullets above holds for the document without them). The derivation is the one the front-end's
  checker-assisted selection agrees with on every corpus call (the golden migration test
  strips the forms of every golden and re-derives them). A `libCall` that no form
  accepts (`new Map(m)`, a constructor shape the facade never modelled) fails decoding
  with `ts-lean/tsir: libCall <model> at <file>:<line>: …`: it was never translatable.
- **The golden manifest's schema input domains (T-P5-12).** The `tsir-goldens/1` manifest
  (`packages/tsir/src/goldens.ts`, `GoldenManifest`) has an optional key `schemaDomains`: one row
  `{ decl, param, paramName, schema: { module, name, exported }, span }` for each parameter of an
  extracted function (a function the front end refused has no TSIR and no row) that is declared with
  the decoded type of an Effect schema const (`typeof S.Type`; the Effect adapter's
  `schemaInputDomains`, EL-COMP-011 §6). `decl` is the function's TSIR id, `param` its zero-based
  parameter index and `paramName` its source name; `schema` names the const's module, its name, and
  whether the module exports it (a harness can import only an exported one, EL-COMP-009 §8.7); `span`
  is the parameter's declaration (name and type annotation). The rows are sorted by `decl` (code-unit order), then by `param`;
  the producer (`packages/cli/src/corpus.ts`, for the corpus goldens and `ts-lean extract --out`) writes the key on every manifest, empty when there is no such parameter. The
  manifest is decoded as strictly as the modules: every row and its `schema` must have exactly these
  keys, `param` is a non-negative integer, `exported` a boolean, `span` a source span, and any other key
  is refused; a manifest written before T-P5-12, without the key, reads as one with no schema domain.
  The key is a fact of the manifest, read by DRT (EL-COMP-009 §8.6, §8.7) and `verify` (EL-COMP-013 §4),
  not a TSIR shape: no node, key or kind of a module document changes, so it takes no version step.
- **The golden manifest's receivers (T-P6-469).** The optional key `receivers` lists the ids of the
  extracted functions whose first parameter is the object `this` of a method or an accessor, an
  inherited one included, in code-unit order. The front end makes that parameter and names it `self`;
  a static method or a function whose first parameter the program calls `self` is not listed. The
  producer writes the key on every manifest. A manifest without it is of an earlier version, and a
  reader has the name `self` alone. `verify` reads it (EL-COMP-013 §4, *The caller*); as with
  `schemaDomains`, no version step.
- **The golden manifest's files that are no ES modules (T-P6-626).** The optional key `notEs` lists the
  files of the program that TypeScript takes for CommonJS modules, or of which nobody can say it
  (§2.1, *Which file is a CommonJS module*), in code-unit order, by their paths from the root of the
  project, also those outside the scope of the manifest. The producer leaves the key out when there is
  none. DRT reads it (EL-COMP-009 §8.6); no version step.
- **The golden manifest's class members (T-P6-320).** The optional key `classMembers` lists each class that writes members with
  code, refused or not: `{ decl, members: { id, within? }[] }`, by the path of the file and in the order of the source. `id` is the id that the member has or
  would have as a declaration. `within` names the constructor of the class, for a function that a field holds: its code is there. They
  are the rows of the class in TSL-C3 (EL-COMP-013 §4). Absent: no class has one, or an older manifest.
- **The golden manifest's generic functions (T-P6-320).** The optional key `generics` lists each generic function that has instances,
  `{ decl, instances }`: `decl` is the id that the function itself would have, by its name in the source, and `instances` are the ids of
  all its instances, refused or not, in the order of the outcomes. The function is one row in TSL-C3. Absent: there is none, or an older manifest.
- **The golden manifest's declaration files (T-P6-554).** The optional key `declaredTypes` lists the declaration files whose
  types the program uses, one row `{ package, files }` for each package: `package` is its name and version
  (`effect@4.0.0-rc.117`), or `null` for the files of the program itself, whose row is the first; `files` are paths from the folder
  of the package, or from the root of the repository, in code-unit order. The producer writes the key on every manifest,
  empty when there is none. `verify` puts it in the entry `a:declared-types.1` (EL-COMP-013 §4); no version step.
- **The golden manifest's copies of Effect (T-P6-804).** The optional key `installedEffect`, `[{ version, says }]`, lists the copies of `effect` that
  the results rely on, in the order of their versions. `says`: what is known of its files, in the words that the report puts after the name of the copy (EL-COMP-011 §1). The
  note of the entry `a:installed-effect.1` in each module names no version, so an upgrade changes this key and not that entry. Absent: none, or an older manifest.
- **Envelope-less modules take their container's version.** A module stored on its own
  (the corpus goldens under `fixtures/golden/tsir/`, the per-module files `ts-lean
  extract` writes next to `program.tsir.json`) has no `schemaVersion`; its container
  states it (the golden `manifest.json` key `schemaVersion`, the program index), and a
  reader passes that version to `decodeTsirModule`, which applies the same rules.
- **A migrated document keeps the producer's `contentHash`.** `contentHash` identifies the document as
  its producer wrote it (§1). Decoding a `tsir/0.2` (or older) document adds `libCall.form` to its ES
  calls, so the decoded tree no longer hashes to the stored value: the stored value is the hash of the
  older-spelling content, not a function of the decoded tree. The decoder does not recompute it (a
  recomputed value would give one produced artifact two hashes and leave a `tsir/0.2` report's recorded
  hash unverifiable against its own bytes). A verifier that wants to check it hashes the source document
  before decoding, or compares `contentHash` only on `tsir/0.3` and later documents; nothing in `src/` checks it today.

A further change to the schema is a new superseding decision (§8.1): its version is appended to the range
only if every earlier document reads losslessly under it, otherwise it is a `tsir/1` change.
