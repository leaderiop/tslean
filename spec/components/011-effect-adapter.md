# EL-COMP-011 — Effect adapter semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-011 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

This document defines the Lean meaning of the supported Effect surface. It
implements [ADR-EL-016](../decisions/016-effect-library-adapter.md): Effect is a
library adapter — declaration-origin recognition behind the front-end registry,
Lean semantics under `TsLean.Lib.Effect` — never part of the core. The legacy
pipeline's hard-coded dialect (svc-0, gen-as-identity,
`src/effect-adapter.ts`) is the starting point this spec generalizes; the
recognition matrix and its pin policy ([EL-COMP-001](001-effect-adapter-matrix.md))
govern which versions the adapter accepts.

## 1. Version governance

The adapter is keyed on **declaration origin plus export name** — never import
text or property-name shape (ADR-EL-016). The governed range is Effect
**major 4**, including the `4.0.0-rc.*` line (corpus pin `4.0.0-rc.117`);
minor and patch drift is tolerated by shape matching, a major bump is a
controlled change (new recognition surface, corpus re-verification, matrix row;
E050 otherwise). Because Effect 4 is an RC line, every semantic statement below
is scoped to the pinned range and re-verified by the corpus suite per commit;
a behavioral change in a newer RC is a matrix event, not a silent model update.

**The export name is the one of Effect's module** (T-P6-288). The names that a program gives on the way say
nothing: after `import { fail as succeed } from "effect/Effect"`, a re-export
`export { fail as succeed } from "effect/Effect"` of a project file, a default export or
`import succeed = All.Effect.fail`, a call of `succeed` is the row `Effect.fail`. The adapter
follows the aliases one at a time and takes the first one that stands in the module that
declares the function, or else the declared name: `Effect.catch` is declared `catch_` and
exported `as catch`. A value that is no row is refused with one code and under that name,
read as a member (`Effect.void`) or by an imported name (`void as unit`).

**The installed copy is assumed to behave as the rows say** (T-P6-804,
`packages/front/src/adapters/effect-release.ts`). Recognition reads a name and a
version, never code: with a fork `effect@4.9.9` whose `map` ignores its function,
`Effect.map(Effect.succeed(n), (x) => x + 1)` is modelled as `n + 1`, and Node gives
`n`. A program of which a result uses Effect has one assumption for that,
`a:installed-effect.1`, on each module with a result whose names lead there, through
other modules too. The report says of each copy, with its version,
either that it has the code of the published release that the rows were written for, in
every module that they reach, or that it was compared with the rows on a day (`4.1.2` and `4.2.3`, below), or
that it is not a copy that was compared with them. Nothing is refused for it.

- *What is compared.* `package.json`, and by name and content each file that is no
  declaration and no source map in the folders that hold the code behind `dist/index.js` and
  behind `HttpApiSchema`, the one module with a row that `index.js` does not reach. For
  `4.0.0-rc.117` these are 207 files and the others beside them, for `4.1.2` 266, for `4.2.3` 282. Every module that a
  row can be in is one of them. A file that is missing, added or changed makes it another
  copy. Declarations and the rest of `effect/unstable/…` are not compared, and no row is
  there: a copy that differs from the release only in those is called the same.
- *Which copies.* The one that a declaration was recognised in, in a folder of any name.
  Of two packages with one name and one version TypeScript reads one for both, and the
  program knows nothing of the other. So each import of each loaded file, the declarations
  of packages too, is resolved as Node does it, links followed, and the package that the
  file lies in counts by the name and the version in its `package.json`, never by its
  folder (T-P6-859, `packages/front/src/adapters/effect-copies.ts`): an alias of npm, a
  link and a name that `imports` gives are seen. Declarations can name one copy where the
  code beside them loads another. So for each import whose declarations, as the checker
  finds them, lead to `effect`, the code that Node loads for it is followed through
  everything that it loads, and every copy found there counts, of any version. The
  declarations can lie elsewhere than the code: in `@types/kit`, in a `declare module` of
  the program, in a file that `paths` names.
  They can also have Effect from a name that every file sees (`declare global`, a file that
  is no module, a `declare module` that adds to another, `export as namespace`), and no
  import tells who uses it. Where a package that leads to `effect` declares one, the code of
  every import is followed.
- *What is not seen.* A load whose name the code of a package computes (`require(x)`).
  Nor is it asked whether a package that hands on `Effect` gives the one that it loads:
  its code can export a function of its own under that name.
- *When.* A copy is read once in a process, and only when its version is one that was
  compared and a result uses Effect.

The range is enforced where a declaration is matched to the adapter: every
registry entry of the Effect area (`pkg:effect/…`) carries it as its
`packageRange` (`4.x`; EL-COMP-001's matrix row is its specification; the
registry refuses entries of one package that disagree), and the adapter reads
it from those entries (`packageRangeOf`), never from a constant of its own.
Membership of the `effect` package is decided by the package root, not by a
file layout: every file under an installed package whose `package.json` names
`effect` (the root `resolveOrigin` attributes the file to, an npm alias
included), or under a `node_modules/effect` directory, is a declaration of the
package, whether it ships `dist/<Module>.d.ts` (major 4), `dist/dts/<Module>.d.ts`
(major 3) or `<Module>.d.ts` at its root. The adapter recognises such a
declaration only when the version that `package.json` records is inside the
range (`admitsPackageVersion`: a semantic version of major 4, prereleases
included). A declaration of an `effect` package at any other version, or
whose directory has no `package.json`, whose `package.json` names another
package or records no semantic version, is never an Effect name: no row,
type, port or data class matches it, and each reference to it (a call, the
block owner `Effect.gen` included, a value read, a type) is refused
`TSL-E408` (§9), located at the reference and naming the version found and
the range; the adapter refuses a call before the registry is consulted, so
no un-governed declaration reaches a `pkg:effect/…` entry (the block owner
included) or becomes an `x:effect…` opaque external. Within the governed
range, a row's module is the file `dist/<Module>.d.ts` or `<Module>.d.ts`
under the package root; a declaration in a nested directory of a governed
package (`dist/internal/`, `dist/unstable/`, `dist/testing/`) is no Effect
module's and keeps the generic rules (unchanged by T-P5-15). In the new
pipeline this refusal is the form of the legacy project-level gate E050
(EL-COMP-001).

**What was compared with effect 4.1.2** (T-P6-805). The rows were read from `4.0.0-rc.117`. On
2027-01-01 the code of `4.1.2` was compared with it where a row or a listed function depends on it:

- *Rows of §4, blocks of §3, ports and layers of §5.* Random programs out of these rows, and fixed
  ones for defects, throwing handlers, deep programs, `Layer.succeed` and the classes of `Data`, ran
  on both releases. Each ended as the model says, with the same calls in the same order.
- *Schemas of §6.* Each function that §6 lists was called with hard arguments on both, and random
  schemas were given values: whether it is one, decoded, encoded, and the text of the failure. Where
  one release refuses what the other makes, §6 has the stricter condition.
- *`HttpApiSchema.status`.* `4.1.2` keeps the number in an annotation of the key where `4.0.0-rc.117`
  keeps it in one of the schema. 15 kinds of schema with one and with two numbers were given values
  on both, alone, as a field and below other schemas: no difference but those below.
- *Where they differ.* An Effect from outside that ends with a failure and a defect at once; a limit
  that is not finite; an index signature with an optional value; a key that stands twice, or is an
  enum; `snakeToCamel` of a text that ends in an underscore; the first letter of two code units in
  `capitalize` and `uncapitalize`. The first is ruled out by an assumption of the report, the others
  have a code.
- *What no row reaches.* `Equal`, `Hash` and `Iterable` changed, and no row runs them for an Effect
  that the program builds: V8 counted no call in any of these runs. They run for a cause with several
  reasons, which the same assumption rules out. A call of them, and of a function that compares with
  them such as `Array.contains`, is refused with TSL-E401. `Formatter` writes the texts of schemas,
  and of it only `formatJson` changed, which no row calls. `SchemaRepresentation` is imported by
  nothing but `effect` itself, and `Schema.toRepresentation` is refused.
- *What was not compared.* The rest of `effect/unstable/…`, which lies beside the core modules in
  `4.1.2`, and what two fibers do at once: no row is there.

**What was compared with effect 4.2.3** (T-P6-819), on 2027-01-01, with both releases above. The same
programs ran on it, and fixed ones for ports, layers and the classes of `Data`; the changed files that a
row reaches were read; and the front end gave the same outcome for each program of the fixtures that uses
Effect. Three differences from `4.1.2` were seen, and no row depends on one:

- *Two literals of a key that name one property*, as `1` and `"1"`. It throws, and §6 refuses them for
  every release.
- *A field that an object lacks and has from its prototype*, as `constructor` of `{}`. It no longer takes
  that member for the field. No schema with such a field is accepted.
- *`-0` encoded with `NumberFromString`.* It gives `"-0"`, the others `"0"`. No such encoding is accepted.

`scripts/effect-releases.mjs` makes the comparison of the rows and schemas again for any two
releases, and ends with a fault for a difference that it does not know.

## 2. The carrier

```lean
inductive EffFault (E : Type) where
  | fail (error : E)          -- typed failure
  | die (defect : TslValue)   -- defect

def EffM (R E A : Type) : Type := R → JsResult (EffFault E) A
```

`Effect<A, E, R>` maps to `EffM R E A` (`TsLean.Lib.Effect.EffM`): a function
from the services record to a `JsResult` whose failure type is `EffFault E`.
A run of an `EffM` ends in success, in divergence, or in exactly one of
**three failure channels**, which the model keeps distinct:

- **Typed failures** are `JsFault.thrown (EffFault.fail e)` with `e : E`, a
  value of the mapped error union (`Effect.fail`, §4). They are the only
  channel the catching rows of §4 (`catchTag`, `catch`/*orElse*,
  `result`/*either*, `option`) observe. A translated `try`/`catch` MUST NOT
  catch a typed failure (JavaScript never throws one).
- **Defects** are `JsFault.thrown (EffFault.die d)`; the payload `d` is the
  untyped thrown value as a `TslValue` (`Schema.Defect`-annotated values flow
  here, never into `E`). A defect is observable and propagates unchanged
  through every combinator; no §4 row catches it in v0. In the pinned
  runtime a JavaScript exception raised while an effect runs (inside an
  `Effect.gen` body, a `sync` thunk, a `map`/`flatMap` callback, or a
  `catch`/`catchTag` handler) becomes a defect (`Cause` reason `Die`), never
  a typed failure. A translation MUST route such an exception to
  `EffFault.die` or refuse the form; it MUST NOT route it to `EffFault.fail`.
- **Out-of-model failures** are the core's own `JsFault.model m`
  (`TsLean.failModel`, lifted by `outOfModel`): execution left the verified
  model. They are a third channel of the underlying `JsResult`, not an
  `EffFault` constructor; like defects, no combinator catches them and every
  combinator propagates them.
- **Interruption** (Effect's fourth `Cause` reason, `Interrupt`) is not
  modelled. It is unreachable in the admitted surface: every construct that
  can introduce it (`Effect.interrupt`, fibers, races, timeouts) refuses
  (§7). The pinned runtime's `catch`, `result` and `option` do not capture it
  either, so no admitted row could turn it into a success or a typed failure.

The two `EffFault` constructors are distinct (`EffFault.fail_ne_die`,
`run_throwEffect_ne_die`); no combinator turns a defect into a typed failure
or back.

- **`R`** is the services record: one field per `Context.Service` port the
  function's body dereferences (§5). A function whose body names no port is
  closed: `R` is `Unit` and the emitted carrier is `EffM Unit E A`, which
  applied to `()` is the plain `JsResult (EffFault E) A` (`closed_eq`). The
  record argument is kept, not η-collapsed, so closed and open effects
  compose with the same combinators.

The result type `A` and the error union `E` map through the ordinary TSIR
type mapping ([EL-COMP-005](005-tsir-v0.md)); `Effect<A>` (one type argument)
means `E = never`, whose union is uninhabited — `.error` is unreachable and
the emitted error type is `Empty`. Likewise `R = never` (no requirement) is
emitted as `R = Unit`.

## 3. `Effect.gen` blocks

`Effect.gen(function* () { … })` lowers to a TSIR `genBlock` whose `yield*`
points are binds:

- `const x = yield* eff` — `eff` runs; its success value binds `x`; a typed
  failure short-circuits the block.
- `yield* port.op(args)` — a service-port call: the port value is read from
  `R` (§5) and the operation applies.
- The generator's `return e` is the block's success value; the block itself
  is an `EffM`.

The legacy immediate-yield restriction generalizes: every `yield`/`yield*`
operand MUST be a recognized adapter row (§4–§6) or a `genBlock`-visible
local — an operand of unknown origin refuses with the registry's
unregistered-member diagnostic. `Effect.gen` bodies are sequential: the
delegate list form (`Effect.gen(this, function* () …)`) and `Effect.forEach`-
style lifted iteration refuse in v0 (§9).

## 4. Combinator surface

Each row: the pinned JavaScript spelling (recognized by declaration origin
`pkg:effect/Effect#<export>`, §1), what it models, and the Lean term under
`TsLean.Lib.Effect`. The JavaScript column uses the **data-first** form (the
effect first, then the function: `Effect.map(ea, f)`), which is the form the
v0 adapter admits. The data-last (curried) forms (`Effect.map(f)` applied
later, `pipe(ea, Effect.map(f))`, `ea.pipe(…)`) denote the same rows but are
not admitted in v0: they refuse with a located diagnostic. The Lean column
keeps the model's argument order (`mapM f ea`).

| API (pinned spelling) | Modelled as | Lean term |
| --- | --- | --- |
| `Effect.succeed(a)` | pure lift | `succeed a` (`= fun _ => pure a`) |
| `Effect.fail(e)` | typed failure | `throwEffect e`, also spelled `fail e` (`= fun _ => throwJs (.fail e)`) — `e` flows to the `E` channel |
| `Effect.sync(thunk)` | pure computation lift | `sync f` with `f : R → A` (`= fun r => pure (f r)`) — see **`sync`** below |
| `Effect.map(ea, f)` | functor map | `mapM f ea` |
| `Effect.flatMap(ea, f)` | monadic bind | `flatMapM f ea` |
| `Effect.catchTag(ea, "Tag", handler)` | tagged-failure catch | `catchTag sel handler ea` — see **`catchTag`** below |
| `Effect.catch(ea, h)` | typed-failure catch | `catchFail ea h` with `h : E → EffM R E' A` |
| `Effect.catch(fst, () => snd)` (the *orElse* row) | failure fallback | `orElse fst snd` (`= catchFail fst (fun _ => snd)`) |
| `Effect.result(ea)` (the *either* row) | result embedding | `either ea : EffM R E' (Either E A)` — a typed failure becomes `Either.left e`, success `Either.right a` |
| `Effect.option(ea)` | failure erasure | `option ea : EffM R E' (Option A)` — a typed failure becomes `none`, success `some a` |

In every row a defect or an out-of-model failure of the protected effect
propagates unchanged (the model's `*_die` and `*_outOfModel` lemmas; `mapM`
has no `_outOfModel` lemma, its propagation holds by `rfl`), and a
typed failure short-circuits `map` and `flatMap` (`mapM_throwEffect`,
`flatMapM_throwEffect`).

**Composition widens the channels.** JavaScript unions the error and
requirement channels of composed effects (`Effect.flatMap(ea, f)` has error
type `E | E1` and requirements `R | R1`); an `EffM` has one `E` and one `R`.
Every composed effect is therefore emitted at the enclosing effect's `E` and
`R`: an error type `E1` that is `never` or a sub-union of `E` is embedded by
`catchFail ea (fun e => throwEffect (ι e))`, with `ι : E1 → E` the union
injection (`Empty.elim` for `never`); this changes no run except by
re-tagging the typed failure, and defects and out-of-model failures pass
unchanged (`catchFail_die`, `catchFail_outOfModel`). Where `E1` and `E` are
each one record and two declarations of it (the record of a literal leaves its
constants out, the one of an interface holds them, EL-COMP-018), `ι` is the
conversion of the record. A requirement set `R1`
that is a subset of `R` is embedded by precomposing with the projection
`π : R → R1` of the services record (`fun r => ea (π r)`). A composition
whose channels do not embed this way refuses.

**Names in the pinned version.** Effect 4 renamed two rows of the Effect 3
surface. `Effect.orElse` and `Effect.either` are **not** exports of
`4.0.0-rc.117` (a reference to either is a TypeScript error, so `TSL-E001`
refuses it before any adapter rule applies). The rows are spelled
`Effect.catch`, with a handler that ignores its argument for the *orElse*
row, and `Effect.result`. The Lean names `orElse` and `either` stay the
model's names for those rows.

**`sync`.** In the model `f : R → A` receives the services record. The
JavaScript argument is a zero-argument thunk `() => e`, which the translator
lowers to `sync (fun _ => e)`. A JavaScript thunk cannot read the services
context (a port is reached only through `yield*`, §3, whose result is an
ordinary captured local), so the record argument is unused in every
translated `sync`; the record-taking signature is the model's generality
(`sync_eq_bind_service`). The model's `sync` cannot fail, so the thunk body
MUST lower to a pure, total term: a thunk that may throw (a defect in the
runtime) or that calls a fallible function refuses.

**`catchTag`.** The Lean form is

```lean
catchTag (sel : E → Option T) (handler : T → EffM R E A) (ea : EffM R E A) : EffM R E A
```

`sel` is the tag projection of the mapped error union: it returns the tagged
variant's payload (the variant's record, of type `T`) when the failure's
`_tag` is the literal `"Tag"`, and `none` otherwise. The runtime matches on
the `_tag` field only, so `catchTag` is admitted only when `E` maps to a TSIR
union discriminated by `_tag` that has a `"Tag"` variant; the translator
builds `sel` from that discriminant. The array-of-tags form
(`catchTag(ea, ["A", "B"], h)`) and the optional fourth argument refuse in
v0. The result keeps the error type `E`. JavaScript narrows it to
`E1 | Exclude<E, "Tag">` (`E1` is the handler's error type); the model keeps
the wider `E`, which is sound because a wider error type only adds
unreachable variants. Consequently the handler's JavaScript error type `E1`
MUST be `never` or a sub-union of `E`, and its success type MUST be `A`; any
other handler refuses.

**Free result error type.** `catchFail`, `orElse`, `either` and `option` are
typed `EffM R E' _` for a free `E'`. For `Effect.catch` the handler's error
type fixes `E'` (JavaScript's `E2`), and the handler's success type MUST be
`A`. `Effect.result` and `Effect.option` have JavaScript error type `never`,
so `E' = Empty` at an emitted signature; the model proves that neither
produces a typed failure (`either_no_typed_failure`,
`option_no_typed_failure`).

**`Result` and `Option` types.** The type mapper recognizes Effect's
`Result.Result<A, E>` (origin `pkg:effect/Result#Result`; runtime variants
`_tag: "Success"` with field `success`, and `_tag: "Failure"` with field
`failure`) as `TsLean.Lib.Effect.Either E A`, with `Failure` ↦ `left` and
`Success` ↦ `right`. It recognizes Effect's `Option.Option<A>` (origin
`pkg:effect/Option#Option`; `_tag: "Some"` with field `value`, and
`_tag: "None"`) as Lean's `Option A`. `Either` is defined by the adapter
module (`TsLean.Lib.Effect.Either`); the core has none. The read of `_tag` of either is the tag of the constructor that the Lean
value has, compared with a literal or not, and through `?.` too (T-P6-267). A read of the payload (`value`, `success`,
`failure`) has no emission and is refused (`TSL-E500`), also after a test of the tag.

**Library-internal constructors.** No §4 row introduces a defect or an
out-of-model failure. `die`, `outOfModel`, `service` and `ofJs` are
constructors of the model: `service` is the translation target of the port
reads of §3/§5, and `die`, `outOfModel` and `ofJs` serve tests, proofs and
out-of-model classification. None is a surface row. `Effect.die`,
`Effect.orDie` and every other defect-introducing API are outside the v0
surface and refuse (§9).

Rows marked with no fixture use yet (§8) are part of the supported surface and
carry the same normative force; their negative tests land with their first
corpus use.

### 4.1 `Match` as a `switch`

A `Match` is read where it is exactly a `switch` over a tag or over literals, in each release that was compared (4.0.0-rc.117, 4.1.2, 4.2.3).
It becomes the TSIR `switch` and has no Lean of its own.

**Where.** `Match.type<T>().pipe(…)` as the value of a constant of a module, which is a function of one `T`; and `Match.value(x).pipe(…)`
where its value is returned: after `return`, or as the body of an arrow function, an arm of another `Match` included. `x` is computed once, before
the arms. Code that the model does not run cannot change such a constant, as it cannot change an arrow function.

**Arms.** `Match.tagsExhaustive({ A: f, … })` as the only step, with an arm for each `_tag` of a union whose every member has one that is one text;
or `Match.when(l, f)` and `Match.whenOr(l, …, f)`, with `Match.exhaustive` at the end, where each `l` is a text, a boolean, `null` or an integer
written in place. `whenOr(...names, f)` is read where `names` is a constant written as a list of such literals `as const`. Each `f` is an arrow
function written in place, with at most one parameter, a name without a type of its own.

**What `Match` does**, the same in the three releases, which `scripts/effect-releases-programs.mjs` runs:

- The first arm that fits gives the value, and the later patterns are not asked. The patterns and the functions are made first, in order.
- A literal fits by `===`: `NaN` fits nothing, `-0` fits `0`, and `1` does not fit `"1"`. A tag is read through the prototype too.
- A predicate in `when` fits where it gives exactly `true`, and inside an object pattern where it gives anything but exactly `false`. An absent key
  fits no pattern, `undefined` neither.
- `exhaustive`, `tagsExhaustive` and `valueTags` throw `effect/match/Match/exhaustive: absurd` for a value that no arm fits, and `orElseAbsurd`
  throws `effect/Match/orElseAbsurd: absurd`. The type of the value rules this out; a value from a false claim is a model failure, as in a `switch`.
- In `tags`, the key `1` fits the tag `1` and the tag `"1"`; `{ __proto__: f }` makes no arm, and `{ ["__proto__"]: f }` makes one.

**Where the releases differ**, and no such form is read:

| Form | 4.0.0-rc.117 | 4.1.2 | 4.2.3 |
| --- | --- | --- | --- |
| An array pattern that is longer than the value, its last one `Match.any` | fits | does not | does not |
| A key of an object pattern that is not enumerable | compared | compared | left out |
| An arm in `tags` that is `undefined` | `TypeError` | `TypeError` | goes on |
| Further arguments of a `Match.type` function | reach `when` and `orElse` | reach them | do not |
| The reads of a `_tag` that is a getter, by `tagsExhaustive` with three arms, for the third | 2 | 2 | 3 |

**Refused**, `TSL-E401` with the reason: every other form, such as a function, an object or an array as a pattern, `tags`, `tag`, `orElse`,
`orElseAbsurd`, `not`, `option`, `result`, `withReturnType`, `discriminatorsExhaustive`, `valueTags`, a spread of arms, an arm that is a name or a
method, and a `Match` at any other place. A `_tag` that is a getter is refused as in a `switch` (`TSL-E310`).

### 4.2 `Brand.nominal` as a function

`const make = Brand.nominal<T>()` as a constant of a module is the function `(unbranded) => unbranded`. It has no Lean of its own. The front end
reads a brand on a text as the text (`types/brand.ts`), so its parameter and its result are both `str`. A call, the constant handed to a function,
and a parameter typed `Brand.Constructor<T>` are read as for any function.

**What it does**, the same in 4.0.0-rc.117, 4.1.2 and 4.2.3, which `scripts/effect-releases-programs.mjs` runs: it gives back the value itself, an
object as the same object and `-0` as `-0`, takes no notice of further arguments, and is a new function for each call of `nominal`.

**Refused**, `TSL-E401`: `make.option`, `make.result` and `make.is`; `Brand.make`, `Brand.check` and `Brand.all`, which test the value; a
`Brand.nominal<T>()` at any other place, and one whose constant has a type where the base and the brand are two types here, as a brand on a record
does. A brand on a number, a boolean, a literal or an array has no reading, so its constructor is refused with the reason of its type.

## 5. Services and layers

- **`Context.Service`** declares a service port. The port is a field of the
  `R` record: the declared key is the field name, the declared type is the
  field type, and `yield* port.op(args)` reads the field and applies the
  operation (§3). This generalizes the legacy svc-0 dialect, whose module
  level `Ports` structure is the same record under a fixed name; the legacy
  name **`Context.GenericTag`** is recognized as the same row (the corpus's
  historical spelling).
- **`Layer.succeed(port, value)`** is dependency-injection wiring: it binds a
  concrete value to a port. It is **recognized, never verified** — the
  binding is an ASSUMED contract (the abstract `R` record is instantiated
  with the given value at assembly time, outside every verified function).
  A verified function MUST NOT depend on WHICH value a layer binds; proofs
  quantify over `R`.
- **The port operation contract** (T-P6-72, CCR-EL-331). The binding also
  assumes what `R` cannot say otherwise: a field of `R` is a Lean function of
  the operation's arguments, so the bound handler **neither writes nor
  retains** the arguments of a port operation. A JavaScript handler can (a
  `readonly` parameter is no contract, EL-COMP-007 §2), so this is an ASSUMED
  contract, recorded where it is relied on: at each port operation call that
  hands an operand a writable slot could be in (of the list of a rest parameter,
  which the call makes, that is what its elements are), the TSIR carries an `external`
  assumption at the call's span naming the operation, and R-External
  (EL-COMP-007 §9) accepts the hand-off only at a call that carries it.
  For the same reason the handler is assumed to **answer equal calls equally**
  (T-P6-91): one that reads a clock or counts its calls does not, and a theorem
  about a declaration that calls the operation twice says nothing about it.
  Every port operation call, whatever its operands, carries this as its own
  located `external` assumption, `a:function-input.<name>.<n>`
  (EL-COMP-013 §3).
- **How an Effect from outside ends** (T-P6-804). The model of an Effect ends with a
  value, with one typed failure or with one defect. A cause of Effect can hold more: with
  `Effect.ensuring(Effect.fail("missing"), Effect.sync(() => { throw "closing" }))` it has
  a failure and a defect. No §4 row makes such an Effect, but a Layer, a caller and a
  function that a caller gives can. For one, `4.0.0-rc.117` runs the handler of
  `Effect.catch` and `Effect.catchTag`, and `Effect.result` and `Effect.option` give the
  failure; `4.1.2` leaves a defect. There `Effect.ensuring` itself makes the failure a
  defect, so an Effect that the program only maps ends differently too. So the entry of each Effect that the program runs and
  does not build also assumes that it ends with exactly one of the three, and never with an
  interruption or an empty cause.
- **`Layer.Layer`** and module-qualified `Layer` references are type
  positions: they lower to the opaque assembly type and carry no runtime
  semantics.
- **`Context.GenericTag`** outside its recognized legacy spelling refuses
  (the general `Context.Tag` two-stage class form is T-P1-17's classified
  residual: the VALUE construct refuses with the sharp registered code; the
  class shape is a standing limitation recorded there).

## 6. `Data` and `Schema`

- **`Data.TaggedError(tag)` / `Schema.TaggedError`** — a tagged error class:
  one variant of the module's thrown-type union `E`, discriminated by the
  tag field (the TSIR union mapping; the v0 single-thrown-type rule
  applies per function).
- **`Data.TaggedClass(tag)` / `Data.Class`** — a tagged data class: a record
  variant of the module's data unions, same tag discrimination, no failure
  channel.
- **`Schema.*` constructors** (`Struct`, `TaggedStruct`, `String`, `Number`,
  `Boolean`, `Unknown`, `Literals`, `Union`, `Record`, `Array`, `optional`,
  `suspend`, `brand`) are **type-level definitions**: they declare shapes the
  type mapper consumes and are erased from runtime semantics. A schema value
  used as a VALUE (decoded, validated, serialized) crosses the decode
  boundary: the boundary is ASSUMED unless validated (P5-07's schema-
  validated exactness lane) — the report names the crossing. A function
  parameter declared with a schema's decoded type (`typeof S.Type`) is such a
  domain: the model keeps the decoded type's shape and drops the schema's
  checks. The adapter records it (`schemaInputDomains`), the golden manifest
  carries it (`schemaDomains`, EL-COMP-005 §8.2), DRT draws the parameter from
  the schema when the schema const is exported and records how many drawn
  arguments its validator accepted (`inputDomains`, EL-COMP-009 §8.6, §8.7),
  and `verify` registers an `input-domain` assumption whose `discharge` is
  `validated` only on a passing, fresh DRT run that drew every case from the
  schema and saw `Schema.is` accept each (EL-COMP-013 §4). The register entry
  stays ASSUMED either way: `validated` says the domain was exercised, never
  that a property holds (D-08).
- **A brand on a text** (T-P6-71, T-P6-807): `string & Brand<"Id">`, what `Schema.brand` gives,
  is the text. A member of the intersection is a brand of Effect when each of its properties is
  `~effect/Brand`, declared by a governed release, in whatever folder the package is. The name `Brand` decides nothing: with another property it is a member like one of
  any package, TSL-E108 on a text. A `unique symbol` marks a brand of any other package. An
  intersection with a type, or a member, of a release out of range is refused TSL-E408.
- **A constant that holds a schema is schema wiring** (T-P6-288): its outcome is `typeOnly`,
  with no code, and it has no value in the program. What the constant holds decides, never a
  name: the type of its initializer, and the property `~effect/Schema/Schema` that
  `Schema.isSchema` asks for, are both declared in Effect's `Schema` module. So a renamed
  import, a chain of calls, `Schema.String` itself and a name of another such constant are one
  case. A constant of an object of the program named `Schema` is lowered like any other, and a
  constant that holds a function of the module (`Schema.is(S)`), a decoded value or an object
  with more members is refused with a code at its own line.
- **Making it must run nothing unknown.** The initializer may combine literals, names, objects
  and arrays, call functions of Effect, and call a function of the program that only returns
  one such expression. Anything else is refused with a code: a call of another function, an
  assignment, `new`, a getter, or a name that stands below the initializer, because it may throw
  or write while the module loads. A call of a `Schema` module counts only when that function is
  declared to give a schema, a check, a transformation or a getter for the decoding, or a
  function that gives one of these (`S.brand("x")`). Such a call keeps a function that it is
  given, so its body is not read, except `mapFields`, `mapElements`, `mapMembers` and the other
  functions that run theirs at once. Every other result may come from running what a schema keeps, and is refused: `S.is(X)(v)`,
  `X.makeOption(v)`, `S.toRepresentation(X)`.
- **A function of another module of Effect may run what it is given**, and what a function gives
  that it is given. So these are calls of Effect, functions of Effect, literals, and functions of
  the program that only return one of these: `pipe(S.String, S.brand("x"))`. What the program
  holds under a name is refused there, before the dot too, because it may be an effect, a check
  or an iterator: `program.pipe(Effect.runSync)`, `pipe("x", () => program, Effect.runSync)`.
  A schema of the program may be handed on by its name only to a function that is known to run
  nothing and to hand out no part of a value (T-P6-801). These are listed by function, not by
  module: the method `pipe`, and functions of `Array`, `Function`, `Option`, `Record`, `String`,
  `Struct` and `Tuple` such as `pipe`, `flow`, `map`, `pick`, `omit`, `assign` and `evolve`. Every
  other function of these modules is refused with a code: `Struct.get(X, "make")` hands out a
  function that runs the checks of `X`, and `Function.apply("a")` runs what it is given. `evolve`,
  `evolveKeys` and `evolveEntries` run the functions inside an object or a list, so it has to be
  written at its place: `Struct.evolve(Struct.pick(X, ["make"]))` is refused. A function
  of any other module, as `Config.schema`, is given no schema, by name or written in place.
  A function of a module that is none of these counts by its name only when it gives what a call
  of a `Schema` module may give: `S.optional`, not `S.toRepresentation` nor `Effect.runSync`. The
  modules under `effect/unstable` are not read, so a constant that calls one is refused, but for
  `HttpApiSchema.status`, which keeps its number in an annotation (T-P6-810).
- **A schema that is read from a table needs the table to be made, not to be accepted** (T-P6-810).
  `TABLE.Denied.schema` is wiring where the initializer of `TABLE` is quiet and each schema in it is known to
  be made, though `TABLE` itself, which holds a schema as a value, keeps its code. A function of the program
  that makes an entry may have `const` lines before its `return`: each is read in its order, used or not, and
  has no value above its own line. A key that is not written out, `STATUS[tag]`, is taken where the key is known to
  be a text or a number, whose reading runs no `toString`; the object is read where it is made, and has no getter there.
  `S extends Schema.Top` counts as a schema by its constraint.
- **`Struct.omit(x, [...])` and `Struct.pick(x, [...])` read `x` as `{ ...x }` does** (T-P6-809): they copy
  members and run nothing but a getter. So `x` may be a name of the program, as the parameter of the function
  that `mapFields` is given, where its own initializer shows no getter. The keys have to be a list of texts that are known, in place or held
  by a constant, because Effect calls a method of that list. With only one argument, as
  `mapFields(Struct.omit([...]))`, each was taken before.
- **Effect itself must be known to make the schema** (T-P6-802). Effect throws for some schemas while
  the module loads: `S.Tuple([S.optionalKey(S.String), S.String])`, a check on a `suspend`, a
  template of parts that are no text, a literal that is not finite. So the adapter holds a list of
  the functions of `Schema`, `SchemaAST`, `SchemaGetter` and `SchemaTransformation` that are known
  not to throw, each with the conditions on its arguments: which are optional keys, which are
  encoded in another way, which are a `suspend`, which tags a union has. The list is read from effect
  4.0.0-rc.117 and was compared with 4.1.2: a condition is the stricter one of the two releases, so
  `S.Record(S.String, S.optional(X))`, which only the first makes, is refused. Two literals of the key of
  `S.Record` may not name one property, also where one is a number, `1` and `"1"`, `-0` and `"0"`, `1e21` and
  `"1e+21"`, or where a template or `S.String` stands beside them. `4.0.0-rc.117` throws for one literal twice, and
  `4.2.3` for two that name one property, which both others make (T-P6-805). A constant is followed to
  its initializer, in another file too, and a function of the program to what it returns. A
  function that is on no list, an argument whose facts are not known and a schema that only its
  declared type describes are refused TSL-E401, and the message names the function or the object that
  is the reason. What a `suspend` holds is not read: Effect does
  not run it there, except `toTaggedUnion`, whose members may therefore be no `suspend`.
- **A length, a text and a range must be known where one release refuses them or gives another text**
  (T-P6-806). The limit of `isMinLength`, `isMaxLength`, `isMinSize`, `isMaxSize`, `isMinProperties`,
  `isMaxProperties` and both limits of the forms between two lengths have to be finite numbers that are
  known: 4.1.2 throws for `S.isMaxLength(Infinity)`. `String.snakeToCamel` needs a text that is known,
  with a letter after each underscore: 4.0.0-rc.117 throws for `"a_"`. `Array.range` needs two numbers
  that are known, less than a million apart: both throw for `Array.range(1, Infinity)`. `capitalize`,
  `uncapitalize`, `toUpperCase`, `toLowerCase` and `trim` throw for no text, but TypeScript works out
  their result by itself, and the schema may then take another text than its type says. The releases
  differ for a first letter of two code units, TypeScript and Node for a letter that only one of them
  has in its table, and the type of `trim` leaves a no-break space where it is. So these need a text
  that is known: of no letter above U+017F (for
  `capitalize` and `uncapitalize`: no such first letter), and for `trim` with nothing else at its ends
  than what the type takes away. Anything else is refused with a code,
  also where both releases and the type agree: a text in letters without case or of another script,
  `Str.capitalize("\u65e5\u672c")` and `Str.toUpperCase("\u03b1")`, and a limit that is finite and not read,
  `S.isMaxLength(list.length)` and `S.isMaxLength(Number.MAX_SAFE_INTEGER)`. It is no assumption: a constant that is only
  a schema has no node in the TSIR on which one could stand.
  `scripts/effect-releases.mjs` calls each function that is listed here and compares two releases.
- **What a constant holds is read at its initializer, not at its type** (T-P6-802), so a getter or
  an iterator that the type hides is refused. So is a schema that reads an object or a list which
  the code of a file writes: the file that holds it, or the one that reads it. A use that only reads
  it, or hands it to a function of Effect that writes nothing, is no write; any other use counts as
  one. If a file exports it, its parts are only known where it is written `as const`, with or without `satisfies`. So
  `S.Literals(names)` is refused where `names` is exported with a type instead. A write in a third
  file, or through another name (`Object.assign(X.fields, …)`), is not looked for: the schema constant
  then has no code; in the forms that were tried, the place that writes has one. The members of an enum with two declarations are
  not known.
- **A constant that is not quiet by its own form** (T-P6-802), such as `minutes * 60` or a call of a
  function with a block (`24 * 60`, of literals alone, is quiet), does not refuse the schema that reads it: what becomes of that constant decides. If it
  is accepted, the schema stays wiring, though a condition on its value still needs the value, which
  is computed for the operators of numbers and texts. If it is refused, the schema is refused
  TSL-E217, and the message names that constant and its code.
- **A part that Effect needs has to be known, or the constant is refused TSL-E401** (T-P6-810). Where a
  function of Effect takes a schema, a list, an object or a check, what it is given is followed to where it
  is made. A value that is not known there, and one that is known to be something else, is refused, whatever
  its type says: the type may be asserted, `{ a: S.String, ...p }` has `a: undefined` for a
  `p: { readonly a?: S.Top }` that holds it, and an object may hold more than a wider type shows. The same
  counts for the value before the dot of a method, the list that `...` hands out, the function that is called,
  a parameter that is given nothing (it holds `undefined`) and the value of an `async` function or a generator.
  The type alone is believed only of an expression whose own value the source does not show, as the result of a
  built-in; it is not at a name, a member or a result that leads to where the value is made. A member that an object or
  a list which is known does not have is `undefined`.
  Of a value that Effect made, as a constant of its `Schema` module, and of one that another file may write, no
  more is said than whether it is a schema.
- **A name that only one release exports** (T-P6-810). 4.1.2 has no `isStartsWith`, `isEndsWith`, `isIncludes`,
  `isLengthBetween`, `isSizeBetween` and `isPropertiesLengthBetween`; 4.0.0-rc.117 has no `Port`. They need no
  condition for the other release: the types of the installed one do not have the name, so the project is
  refused `TSL-E001` before any rule of this section. Where the program silences that error
  (`@ts-expect-error`, `@ts-ignore`) or asserts another type, the constant has a code all the same.
- **Refused, though both releases of Effect make them** (T-P6-810). Of the programs of
  `packages/front/test/support/schema-load-programs.ts` these five:
  a table with a getter next to the entry that is read (`tab_sat_get`), because an object with a getter is not
  quiet, whether somebody reads it or not;
  keys for `Struct.pick` that are objects with a `toString`, behind a type assertion (`pick_keys_obj`), for the same reason: they hold a method;
  a field that is there only where an argument is, `...(b === undefined ? {} : { b })` (`opt_par`), because a comparison is none of the
  expressions that may stand there, and because of two different objects it is not known which one is spread;
  and a constant whose type is a union of two schemas, made by `c === undefined ? S.String : S.Number` (`wide_key`) or
  by `{ a: S.String, b: S.Number }[k].pipe(…)` (`rest_first`): such a type is not taken for that of a schema. In a field of a struct it is.
- **An import cycle** (T-P6-802): a schema constant that reads a name of another file before that
  name has a value is refused TSL-E249, and what names it TSL-E217, as any constant is. A function
  that a `Schema` function keeps does not read while the modules load, so a cycle through
  `S.suspend(() => X)` or a filter stays wiring. The function of `mapFields`, `mapElements` and
  `mapMembers` runs at once, as one that `pipe` is given does. In a file whose loading always
  throws, a schema constant is refused TSL-E242 too.
- **`Schema.Defect`** types a defect payload: the value flows to the defect
  channel (§2), never the typed `E` channel.
- **`Schema.isPattern`** is an opaque predicate: it lowers to a boolean-
  valued opaque call on `TslValue`s; no key-set or shape semantics are
  modelled in v0.

## 7. Sequential-only assumption

Every report of a module using this adapter states, verbatim:

> sequential semantics only: no fibers, no concurrency, no `Scope`/resource
> lifetimes, no `Stream`s — a verified function runs its `EffM` to completion
> on one logical thread.

`Effect.forEach`-style concurrent combinators, `Effect.fork*`, `Effect.all`
with concurrency options, `Effect.interrupt`, `Scope`, and `Stream.*` refuse
with the registry's unsupported-row diagnostic. `Effect.all` over a TUPLE of
effects with default (sequential) semantics is the accepted spelling of
parallel-looking syntax and lowers to sequential binds: a left-to-right chain
of `flatMapM` whose last continuation returns the tuple of the bound values,
so the first typed failure (or defect) short-circuits the rest, as in the
pinned runtime. It has no combinator row of its own and none in the model.

**Assumption.** The statement is recorded where it is relied on (T-P5-17,
CCR-EL-341): every declaration that survives extraction and builds or returns
an Effect computation (its type, a parameter or a node of its body holds the
carrier type `pkg:effect/Effect#Effect`) carries one located `realm`
assumption `a:effect.sequential.<name>`, at the declaration's span, whose note
is the statement above verbatim, as every async function carries
`a:realm.4.<name>` (§11). It rides in the module's `assumptions` with an
existing kind (EL-COMP-005 §7), so the verify report's assumption register
lists it on each such declaration, and a declaration that holds no Effect
carries none.

## 8. Fixture API coverage

The census over `fixtures/apps/*.ts` (the task's command, run on this
branch). Every row is modelled, opaque, or refused; "modelled" rows point at
the section above. Counts are fixture usages.

| API | Count | Disposition | Where |
| --- | --- | --- | --- |
| `Schema.String` | 23 | type-level definition | §6 |
| `Effect.Effect` | 14 | the carrier (§2); 1-arg → `E = never` | §2 |
| `Schema.TaggedStruct` | 13 | type-level definition | §6 |
| `Effect.gen` | 11 | gen blocks | §3 |
| `Schema.Unknown` | 8 | type-level definition | §6 |
| `Schema.Union` | 7 | type-level definition | §6 |
| `Context.Service` | 7 | service port → `R` field | §5 |
| `Effect.fail` | 6 | typed failure | §4 |
| `Schema.brand` | 5 | type-level definition | §6 |
| `Schema.Struct` | 5 | type-level definition | §6 |
| `Schema.Record` | 5 | type-level definition | §6 |
| `Layer.succeed` | 4 | DI wiring, ASSUMED binding | §5 |
| `Data.TaggedError` | 4 | thrown-union variant | §6 |
| `Data.TaggedClass` | 4 | data-union variant | §6 |
| `Schema.suspend` | 3 | type-level definition | §6 |
| `Schema.optional` | 3 | type-level definition | §6 |
| `Schema.TaggedError` | 3 | thrown-union variant | §6 |
| `Effect.succeed` | 3 | pure lift | §4 |
| `Data.Class` | 3 | data-union variant | §6 |
| `Schema.isPattern` | 2 | opaque predicate | §6 |
| `Schema.Number` | 2 | type-level definition | §6 |
| `Schema.Literals` | 2 | type-level definition | §6 |
| `Schema.Defect` | 2 | defect-channel typing | §6 |
| `Schema.Boolean` | 2 | type-level definition | §6 |
| `Schema.Array` | 2 | type-level definition | §6 |
| `Layer.Layer` | 2 | opaque assembly type | §5 |
| `Context.GenericTag` | 1 | legacy port spelling | §5 |
| `Layer.ts` | 1 | not an API — module-path text in an import | §1 (recognition is origin-keyed; import text is not a surface row) |

Supported-surface combinators with no fixture use yet (rows required by this
spec regardless): `Effect.sync`, `Effect.map`, `Effect.flatMap`,
`Effect.catchTag`, `Effect.catch` (and its *orElse* instance),
`Effect.result` (the *either* row), `Effect.option` (§4).
Refused on first use (not present in any fixture): fibers and concurrency
(§7), `Scope`/resources (§7), `Stream.*` (§7), schema-decode crossings
without validation (§6).

## 9. Refusal posture

Everything outside §4–§7 refuses with a located, registered diagnostic of the
adapter block ([EL-COMP-008](008-tsl-diagnostics.md), `TSL-E400`–`TSL-E499`);
nothing Effect-originated becomes an opaque external or an approximation:

- `TSL-E401` — an Effect export or type outside the admitted surface: an
  export that is not a §4/§7 row (`Effect.die`, `Effect.orDie`,
  `Effect.interrupt`, `Effect.void`, `Effect.forEach`, …), a data-last or
  `pipe` form (`Effect.map(f)`, `ea.pipe(…)`, `pipe(ea, …)`), `Effect.all`
  with options or over a record, `catchTag` with an array of tags or a fourth
  argument, `Effect.gen(options, …)` or a generator that is not written
  inline, `yield*` of a value that is not an Effect (a yieldable error, an
  `Option`), a data class that declares members, a read of a data class's
  Error/Pipeable member, and a type of the runtime modules (`Exit`, `Cause`,
  `Fiber`, `Scope`, `Stream`, …) other than the ones §2/§4 map;
- `TSL-E402` — Layer wiring (§5): a `Layer.*` call, and a declaration whose
  value or result is a `Layer`;
- `TSL-E403` — a service port outside its shape (§5): a tag used as a value
  outside `yield*`, a tag member other than `use`/`useSync`/a static
  accessor, a requirement that is not a port of the project, two ports with
  one key and different operation records, a service class used as a value
  type, and a service-class member other than a `static readonly` accessor
  function (that member alone refuses — `TSL-E402` when it is a Layer, the
  usual `static readonly layer = Layer.…` — and the port and its accessors
  stand);
- `TSL-E404` — `throw` or `try` inside an `Effect.gen` body (§2: a
  JavaScript exception there is a defect, and `finally` runs on generator
  finalization; v0 lowers neither);
- `TSL-E405` — composed channels that do not embed (§4 "Composition widens
  the channels"): `catchTag` off a `_tag` union with the tag, a handler whose
  success type is not the protected effect's or whose error type does not
  embed;
- `TSL-E408` — a declaration of an `effect` package outside the governed
  version range of §1 (EL-COMP-001): every reference to it, whatever its
  module and export name, before any other rule of this section.

`TSL-E400` is retired (revision 1.8, T-P5-03b): it withheld an ADMITTED Effect
computation (§10) while its Lean emission did not exist. The translator now
emits every admitted computation (§10 *Lean emission*) or refuses it, located,
with `TSL-E500`; the code is no longer emitted and stays reserved.

The Schema rows of §6 keep the type mapper's own refusals (`TSL-E1xx`,
e.g. `TSL-E101` for a `Schema.Unknown` or `Schema.Defect()` field). The matrix
([EL-COMP-001](001-effect-adapter-matrix.md)) remains the version-governance
record; this document is the semantics record. Where the two disagree, the
matrix governs recognition and this document governs meaning.

## 10. TSIR encoding

The front-end lowers every admitted form to the following TSIR
([EL-COMP-005](005-tsir-v0.md)); the model ids are the registry entries of
`packages/front/src/registry/effect.ts` (status `adapter`). Recognition is by
declaration origin (a symbol declared in `<Module>.d.ts` or `dist/<Module>.d.ts`
of the governed `effect` package, §1) and the EXPORT name (`Effect.catch` is declared `catch_` and exported as `catch`).
A data class written without a type argument (`Data.TaggedError("E")`) has
the constructor's default fields `{}`: its record is `_tag` alone.

**Types.**

| TypeScript | TSIR |
| --- | --- |
| `Effect.Effect<A, E, R>` | `{ k: "lib", model: "pkg:effect/Effect#Effect", args: [A, E, R] }` |
| `never` in an Effect channel | `{ k: "lib", model: "lib:ts/never#type", args: [] }` (Lean `Empty`; `Unit` in the `R` position) |
| `R` (a union of port identifiers) | `ref` to a synthesized record `Services<Keys>-<12 hex>` of the module: one field per port KEY (sorted; two tags with one key are one field), typed by the port's operations record. `<Keys>` is the sorted port keys, each with every run of non-alphanumeric characters replaced by `_` and its first letter capitalised, concatenated (`ServicesApp_Clock-<12 hex>` for the one key `app/Clock`); `<12 hex>` is the first 12 hex digits of the SHA-256 of the record's structural key (each field's port key, mapped operations type and optionality, plus exactness), the identity every synthesized anonymous record of the module has. Two ports under one key with different operations records, in different requirement sets, are therefore two records, the name never depends on traversal or declaration order, and two requirement sets with equal keys and equal shapes share one record. One requirement set holding two shapes under one key is `TSL-E403` |
| `Result.Result<A, E>` | `{ k: "lib", model: "pkg:effect/Result#Result", args: [A, E] }` |
| `Option.Option<A>` | `{ k: "lib", model: "pkg:effect/Option#Option", args: [A] }` |
| `Layer.Layer<…>` | `{ k: "lib", model: "pkg:effect/Layer#Layer", args: [] }` (opaque) |
| a tagged data class (§6) | the `record` of its declared data fields, plus `_tag` for the tagged forms (a union of them is a `_tag` union) |

A port's operations record (its Shape) must be a NAMED type (an interface or
alias): it is what identifies a port value in an operation call.

**Expressions.**

| Source | TSIR |
| --- | --- |
| `Effect.gen(function* () { body })` | `libCall pkg:effect/Effect#gen` (type: the Effect), one argument: a zero-parameter `lambda` (type `() => Effect`, captures: the locals the block reads and does not bind) whose body is `[genBlock { lib: "pkg:effect/Effect#gen", body }]` |
| `yield* eff` (inside a `genBlock`) | `yieldStar { arg: eff }` typed by `eff`'s success channel `A`; `eff`'s error and requirement channels embed into the block's (§4) |
| `Effect.<row>(args)` (§4, §7) | `libCall pkg:effect/Effect#<row>`, `receiver: null`, the arguments in JavaScript (data-first) order: `succeed(a)`, `fail(e)`, `sync(thunk)`, `map(ea, f)`, `flatMap(ea, f)`, `catchTag(ea, lit "Tag", handler)`, `catch(ea, handler)`, `result(ea)`, `option(ea)`, `all(array)` (the tuple literal typed as the tuple of its members) |
| `yield* Tag` (a port read) | `libCall pkg:effect/Context#Service` with one argument, the key literal; typed `Effect<Shape, never, Services{key}>` |
| `port.op(args)` (a port operation) | `libCall pkg:effect/Context#Service.op` whose `receiver` is the `field` read of the operation (a function value) and whose arguments are the call's, those from a rest parameter on packed into one list as in a call of a function of the program (T-P6-249): `port.op(a, ...xs)` is given `a` and `[...xs]`, and what such a call refuses is refused here with its code (a spread at a fixed parameter, a spread of a tuple). A static accessor of a service class is called the same way |
| `Tag.use(f)` / `Tag.useSync(f)` | `libCall pkg:effect/Effect#flatMap` / `#map` over the port read and `f` (the runtime's `use(f)` is `f` applied to the read service) |
| `Tag.op(args)` (class-form static accessor) | `call` of the function `v:<module>#Tag.op`, lowered from the accessor's arrow |

**Lean emission** (the translator, `packages/translate/src/effect.ts`; the
model is `lean/TsLean/Lib/Effect.lean`, `TsLean.Lib.Effect` below `Lib.`).
An Effect computation is a pure Lean term: a function that returns one keeps
its own `JsResult` (building the computation evaluates only the row's
JavaScript arguments) and returns the term.

| TSIR | Lean |
| --- | --- |
| `Effect<A, E, R>` | `Lib.EffM R E A`, `never` as `_root_.Empty` (`Unit` as `R`) |
| `never` (a value of it) | `_root_.Empty`; a flow out of it is `Empty.elim` |
| `Result<A, E>` / `Option<A>` | `Lib.Either E A` / `Option A` |
| `Effect.gen` around its `genBlock` | `((fun (r : R) => do body) : EffM R E A)`, the block in `JsResult (EffFault E)` with the services record `r` in scope (`_` when unread) |
| `yieldStar { arg }` | `let y ← (Lib.embed π ι arg) r`: `π` projects `r` onto the yielded effect's requirement record (`fun _ => ()` when it has none), `ι` injects its error type (`Empty.elim` from `never`; the identity for one Lean type) |
| `Context#Service` read (`yield* Tag`) | the field `r.<key>`; not `yield*`ed: `Lib.service (fun o => o.<key>)` |
| `Context#Service.op` | `let op ← Lib.liftJs (receiver args)` (effect scope only); each argument is converted to the parameter it lands at (EL-COMP-005 §6.1, `parameter`) or refused `TSL-E512`; an omitted argument is the absent value of its parameter's type, the list of a rest parameter is an argument like the others, and an operation of no parameter takes `()` |
| `succeed(a)` / `fail(e)` | `Lib.succeed a` / `Lib.fail e`, the argument converted to the type of the channel (`A`, `E`) at its flow site (T-P6-342): a variant record into its `_tag` union, as in `Effect.fail<Fault>({ … })`, a record into one with a further optional field |
| `sync(thunk)` | `Lib.sync (fun _ => t)` when the thunk's body lowers to a term `t`; a body with bindings (arithmetic, a narrowing read: each fails only with a model error) is the effect lambda `fun _ => do bindings; pure t`, run on each run; a result of another type than the row's success is converted under `Lib.mapM`, at the flow site of the thunk; a thunk that calls a function that throws (a `liftJs`) is refused, since the model's `sync` cannot fail |
| `map(ea, f)` / `flatMap(ea, f)` | `Lib.mapM f ea'` (a pure `f`) or `Lib.flatMapM f ea'`, `ea'` the embedded `ea`; `f` a function written in the call, or a function of the program by its name (`(x) => f(x)`, CCR-EL-794), emitted in an effect scope of the row's channels (`() => b` ignores the value; a block is run for the value it returns: `let m ← (do …); m r` where that is an Effect); the result of `map`'s callback is converted to the row's success type under a further `Lib.mapM`, at the flow site of the callback; what the computation of `flatMap`'s callback succeeds with is brought to that type too (`never` by `Lib.mapM Empty.elim`), which is no flow site: a conversion that fills a field with `none` is refused `TSL-E512` |
| `catch(ea, h)` | `Lib.catchFail ea' h` (`ea'` keeps its error type); `h` may ignore the failure (`() => snd`, the *orElse* spelling); a side whose success is `never` (`(e) => Effect.fail(…)`) is mapped by `Lib.mapM Empty.elim` to the row's success type; any other success is converted to it as for `flatMap` (the front end keeps one success type, `TSL-E405`) |
| `catchTag(ea, "T", h)` | `Lib.catchTag Union.tsAs_T h ea'` when the result's error type is the protected effect's; `h` is given the `T` variant's record; refused (v0): a catch that narrows the error type |
| the parameter of a row's callback (`map`, `flatMap`, `catch`, `catchTag`) | `fun (x : T) => b` when the value the row hands over is of the parameter's Lean type `T`; else `fun (p : S) => let x : T := c p; b`, `S` the type of the value and `c` its conversion to `T` (the conversion of a flow site); a rest parameter is the list of the one value; a further parameter is absent (`none`, or `[]` for a rest), and is refused `TSL-E500` for `flatMap`, which hands its fiber to a function whose `length` is 1. The callback is at a flow site (T-P6-342): a conversion that fills a field with `none` is refused `TSL-E305` unless each value on that channel of the computation is exact (EL-COMP-007, *What a row of `Effect` hands over*). Refused `TSL-E512`: a value with no conversion |
| `result(ea)` / `option(ea)` | `Lib.either ea'` / `Lib.option ea'` |
| `all([e1, …, en])` | `fun r => do let a1 ← e1' r; …; pure (a1, …, an)`, left to right |
| an Effect value at a wider Effect type | `Lib.embed π ι`, its success value converted by the flow-site conversion (`mapM`); a gen block whose inferred success type is a union of object literals rebuilds each variant as the declared record |

The **effect scope** (a gen block, a row callback, and the lambdas inside
them) runs in `JsResult (EffFault E)`, where a JavaScript exception is a
defect (§2), never a typed failure: a call of a function that throws an
opaque value (`TsLean.TslValue`) is `Lib.liftJs (f args)` (its exception
becomes `EffFault.die`); a function that never throws is generic in its error
type and applied as it is. A function that a module constant holds is called by
the same two rules: the constant is generic in its error type, or has the
opaque one. Every other way an exception could reach the scope
is refused `TSL-E500`: a `throw` or `try` (`TSL-E404` at the front end inside
a gen body), a call of a function with a declared thrown type, of a function
value that a local holds, of an external, of a backward function, and a scope
inside a backward function.

**The DRT oracle (T-P5-14, CCR-EL-338).** An Effect value is no
`tsl-value/0` value, but an Effect function's result is answered: the oracle
entry of a function whose result is `Effect<A, E, R>`, and of a module
constant of that type, runs the Effect under a services script that builds a
pure `R` and answers the run's success, typed failure or defect, or an
unscripted port call. The request and answer forms, and the two decisions they
rest on (a port operation answers one reply per argument list, not a reply
sequence; the oracle keeps no port-call log, the arguments being checked
through the script), are normative in [EL-COMP-009 §7.6](009-drt-encoding.md#76-effect-functions)
and are not restated here. The oracle and the record codecs refuse, with a
reason, every Effect position §7.6 does not answer: an Effect value anywhere
but the result of the function or constant (a parameter, a record field, an
element, a constant whose type holds an Effect inside another type); an Effect
`Option`/`Result` inside another value on a channel, or on a port operation's
channel; a requirement `R` or port shape EL-COMP-009 §7.6 does not admit; and
a backward-mode Effect function.

**v0 limits of the emission** (each refused, located, never emitted as a term
Lean rejects): the `catchTag` narrowing case above; a callback parameter that
would gain an optional field; a value conversion into a channel of
`succeed`/`fail`; a union injection of an
error channel (`E1` into `E1 | E2` as distinct carriers); a row callback that is
the value of a local or of an expression, since nothing says what it throws.

**Ownership of a row's operands (T-P5-13, CCR-EL-327).** Every row the adapter
lowers to a `libCall`, and `Effect.gen`, carries an R-External contract
(EL-COMP-007 §9, *The Effect rows*; `EffectRow.contract` in
`packages/front/src/registry/effect.ts`): it captures every argument place and
modifies none. The capture is modelled: the Effect value the row returns holds
the operand, and so does its Lean term, so a record handed to
`Effect.fail`/`Effect.succeed` that another name reaches (a parameter, a local,
a call's result) is accepted (`rows.ts#failRow`, `#genRow` are extracted). A
write to the operand after the hand-off is refused by the write rules
(`TSL-E314`, `TSL-E313`), and an Effect value whose success or error channel
can hold a writable slot is a writable operand when it is handed to code whose
body is not in the program (`TSL-E309`). The port forms are not rows and stay
uncontracted.

**Declarations.** A const-form `Context.Service` declaration and a class-form
service class are ports (census `typeOnly`); each `static readonly op = (…) =>
…` of a class-form service is the function `Tag.op`. A tagged data class with
an empty body is a record (`typeOnly`). `new` of a data class stays refused
(`TSL-E205`): a `Schema.TaggedError` constructor decodes its input and throws
on an invalid one (a decode boundary, §6).

## 11. Promise and `async` (sequential semantics)

The Promise/async adapter (T-P5-05) is the second library adapter of
ADR-EL-016. Its library is the ES `Promise`, so it is keyed on the resolved
origin of the ES library's own declarations (ADR-EL-005), never on spelling,
except for the host scheduling globals no ES library declares (below). It is a
front-end adapter only: `packages/front/src/adapters/async.ts`.

**Semantics.** An `async` function is the function its body computes, under
sequential semantics:

- `await f(args)` is bind: the awaited call lowers to the `call` itself,
  typed by the awaited type, so the translator emits it as the ordinary bind
  of a `JsResult` computation; a rejection of the awaited promise is a throw
  on the model's channel, caught by an enclosing `try` as in JavaScript;
- the function's TSIR `result` is the awaited type `T` of its `Promise<T>`
  (annotated or inferred), its `return e` returns `e : T`, and its
  `effects.async` is `true`. The DRT runner awaits the call of such a
  function and captures its rejection as the throw (an `async` function never
  throws synchronously);
- `await Promise.all([f(a), g(b)])` lowers to the TSIR `array` of the calls in
  element order, typed by the awaited tuple. Each element is a call of an
  async function of the program whose body has no `await`: such a call runs to
  completion (resolved or rejected) before the next element is called, so the
  rejection `Promise.all` reports (the first in time) is the first in order,
  the one the sequential model throws. The arguments of every element after
  the first are locals, parameters or literals, which neither throw nor await:
  JavaScript calls every element before `Promise.all` runs, so an earlier
  element's rejection is deferred, while a synchronous throw or a rejected
  `await` in a later element's arguments would escape first; the sequential
  model binds the elements in order and would throw the earlier element's
  error. (The first element's arguments are evaluated before any element is
  called, in JavaScript and in the model alike, so they are not restricted.)

**Admission (refusals).** The semantics above is exact only when nothing can
run between the creation of a promise and its `await`, and nothing the function
reads can change across an `await`. The adapter secures the first and refuses,
located:

| Construct | Code |
| --- | --- |
| a call of an async function that is not the operand of `await` (an expression statement, a binding, `return f(x)`, an argument): its callee would run concurrently with what follows | `TSL-E406` |
| `await` of anything but a call of an async function of the program (a plain value, a stored promise, an external's promise) | `TSL-E406` |
| a `Promise.all` that is not awaited, whose argument is not one array literal, whose elements are not calls of async functions that do not await, or one of whose elements after the first has an argument that is not a local, a parameter or a literal (it could throw or await before an earlier element's rejection) | `TSL-E406` |
| a function that returns a Promise without being `async` | `TSL-E406` |
| an `async` function given to a constant of the program whose declared type does not say that a promise comes back (`const f: () => void = async () => {…}`; also `Cb \| undefined`, `unknown`, an overloaded type): who calls it sees no promise (T-P6-262) | `TSL-E406` |
| an async lambda, an async method (its receiver is shared state), an async generator, `for await`, a top-level `await` | `TSL-E406` |
| a `Promise` static other than `all` (`race`, `any`, `allSettled`, `resolve`, `reject`, `withResolvers`, `try`), `new Promise`, `then`/`catch`/`finally` | `TSL-E407` |
| `setTimeout`, `setInterval`, `setImmediate`, `queueMicrotask`, `requestAnimationFrame`, `requestIdleCallback` (a global that is no local and no declaration of the program), `addEventListener`/`removeEventListener`/`dispatchEvent` | `TSL-E407` |
| in a program where an async function can give back an object that is not made for that `return`: an object, a class or a dictionary with a member `then` that can be called, and a value whose type shows one (EL-COMP-007 §10, *A hidden `then`*, T-P6-844) | `TSL-E407` |
| a function that awaits and reads or writes a module-level `let`/`var` (realm assumption 4 of EL-COMP-007 §10, enforced) | `TSL-E308` |

The second is not secured by refusals. The program writes no value that another
name holds (`TSL-E300`, `TSL-E313`, `TSL-E314`), and a module-level `let`/`var`
is itself refused (`TSL-E231`); but code outside the program can hold the object
a parameter is, or the one of a module constant, and write it while the function
waits. Each value the function reads after an `await` and that such code can
write is an assumption of its own, `a:unwritten.<name>.<n>` (EL-COMP-007 §9,
*A value read after code outside*).

> Example. For `gap = async (o: { v: number }) => { const a = o.v; await tick(); return o.v - a }`
> Lean proves that the answer is 0. `const p = gap(o); o.v = 5; await p` is 4 for `{ v: 1 }`: this
> caller breaks `a:unwritten.gap.1`.

**Assumption.** Every async function that survives extraction carries one
located `realm` assumption `a:realm.4.<name>` (the realm assumption "no
cross-`await` shared mutable state", located at the function), whose note
states that no concurrent interleaving is modelled: ECMAScript runs the
continuation of an `await` in a later job (the PromiseReactionJob of the
awaited promise), and other jobs may run in between; the verified function is
the sequential one, which is the function JavaScript computes whenever those
jobs write nothing it reads afterwards: the refusals above guarantee it for the
code of the program, and the `a:unwritten.<name>.<n>` entries name the values
of which it is assumed for any other code. Concurrency is out of scope (P8+).

**Lean and translator.** Nothing is added: the lowered body is the sequential
one, and the translator's `JsResult` bind is `await`. A module constant whose
initializer calls an async function is refused by the front end (`TSL-E406`:
the promise is not awaited), and the translator keeps its own guard
(`TSL-E502`, "it calls …, which is asynchronous").

## 12. JSON (`JSON.stringify` modelled, `JSON.parse` a guarded or cast boundary)

The JSON adapter (T-P5-06) is the third library adapter of ADR-EL-016. Its
library is the ES `JSON` object, keyed on the resolved origin of the ES
library's declarations (ADR-EL-005). Because `JSON.stringify` is an ES
built-in, its admission is a call form of the built-in catalogue
(`packages/tsir/src/builtins`, D-03: one row per built-in, read by the
lowering, the ownership passes and the translator), not a front-end adapter
module: the form `JSON.stringify` (`forms.ts#jsonStringifyRejection`), the
translator's facade row (`packages/translate/src/adapters/json.ts`) and the
Lean meaning `TsLean.Json` (`lean/TsLean/Lib/Json.lean`).

**Admission.** `JSON.stringify(v)` with one argument (no replacer, no indent)
is the modelled form when the static type of `v` is built from `number`,
`string`, `boolean`, their literals, string enums, `null`, arrays, tuples,
`T | null`, a union of such values that `typeof` tells apart (`string | number`,
T-P6-339: each kind has its own encoder) and records built by object literals (below);
inside an array or tuple an element may also be `undefined` or
`T | undefined`. R-Exact (EL-COMP-007 §6) refuses a value that is not exact
(`TSL-E305`, deep), whether or not the call is the form. Every other call whose
result is never `undefined` stays the opaque external `x:es/JSON#stringify`
(never a different program): a replacer or an indent, a `bigint` (a `TypeError`), a `Map` or `Set`,
and a union told apart by a tag. Aliases are followed, and a string enum (a string-literal union or
a string `enum`, carried as `JsString`) serializes as a string.

**A result that may be `undefined` (T-P6-94).** SerializeJSONProperty
(ECMA-262 §25.5.2.2) answers `undefined`, not a string, for `undefined`, a
function and a symbol, while the ES library declares the result `string`. A
call no form models whose result may be `undefined` is therefore refused,
located at the argument that decides it, and never becomes the external (typed
`TsLean.JsString`, it made `JSON.stringify(v) === undefined` the constant
`false`):

| Argument | Code |
| --- | --- |
| `undefined`; the result of a `void` function; `T \| undefined`, `T \| null \| undefined`, an optional parameter or field, a union with `undefined`, an index read (`noUncheckedIndexedAccess` on or off) | `TSL-E214` |
| a function, or `null` or a function | `TSL-E214` |
| an instance of a class with a `toJSON`, method or getter (step 2 serializes what it returns; the class's record does not hold the method) | `TSL-E214` |
| a record that holds a `toJSON` function (not exact) | `TSL-E305` |
| a value of a type the model holds only by name (a `Date`, a library type) | `TSL-E214` |
| a symbol; `unknown`; `any`; a function as a union member | `TSL-E102`; `TSL-E101`; `TSL-E100`; `TSL-E103` |
| a replacer function whose result is one of these (step 3 calls it on the whole value too) | `TSL-E214`, at the replacer |

The rule for the first argument is the same with a replacer or an indent, even
where the replacer would answer a string for the absent value. A replacer that is
`null`, `undefined` or a list of keys never changes whether there is a text. An
array or tuple element, or a record field, that may be `undefined` is not this
case: the text of the array or the record is a string.

**A type the library only claims (T-P6-301).** A call of an ES library member no
form models is an external whose Lean type is the one TypeScript gives the
call, so a test that type decides is a constant. The type is a fact only where
an argument carries a value of it. A signature says more in two ways: a type
parameter of its own that no argument carries a value of
(`from<T>(arrayLike: ArrayLike<T>): T[]`), and an `any` it hands to a callback,
whose parameter then has the type the program writes. Every member with such a
signature has an answer in one table (`packages/front/src/lower/claimed-results.ts`,
which a test compares with the library's declarations), and a member without
one is refused. A call that breaks the claim is refused `TSL-E214`, located at
the argument that decides it:

| Member | The claim is a fact when |
| --- | --- |
| `Array.from(items, f?)` | `items` is a list, a tuple, a set, a map or a text; or an object literal that gives each element below its own `length`; or the element type of the result (with `f`, each parameter `f` reads) takes `undefined`, which stands in the place of an element the object does not have |
| `Object.values(o)`, `Object.entries(o)` | the value of every key of `o` has the declared type, that of `length` too |
| `Object.assign(t, ...s)` | the declared type of each key takes what the last object that has the key gives: `undefined` for `k?: T \| undefined` |
| `xs.flat(d)`, `xs.flat()` | the type parameter `D` the result counts is `number` (the union of every depth), or the program writes `d` and `D` takes it: a literal, a member of a `const` object literal, a `const` or a local `let` that nothing writes again given one, a conditional of such, or an `&&`, `\|\|` or `??` of such, which is evaluated. Each is a whole number of 0 to 21, the depths `FlatArray` counts. The literal type of `d` is no depth: `n() as 1` and a parameter `d: 1` are claims. Where `d` is left out or `undefined`, which flattens one level, `D` takes `1`: `xs.flat<A, 1>()` is a fact, `xs.flat<A, 2>()` is not. This holds for the modelled `xs.flat()` too, whose form reads no type argument |
| `xs.find(p)`, `xs.findLast(p)`, `xs.filter(p)` with a type predicate `p` | `p` claims the element's own type, or that type with more fields (a read of one is `TSL-E500`); or TypeScript inferred the predicate from the tests of a function that calls nothing but `Array.isArray` |
| `s.replace(t, f)`, `s.replaceAll(t, f)` with a text `t` | each parameter `f` reads takes what is given in its place: the match, its position, the whole text, then `undefined`. A union of texts (`"a" \| "b"`) is a text. With any other `t` (a regular expression, where no form takes the call) only the match is known: each later parameter `f` reads must take every value |
| `JSON.stringify(v, f)` | `v` and what `f` answers are scalars (a union of scalars and a union of texts are) and the second parameter of `f` takes `v`; otherwise the replacer also sees the values inside them, and it must not read that parameter |

A parameter the function never reads says nothing of what it is given:
`Array.from<number, number>({ length: n }, (_, i) => i)` is accepted.

**Records (T-P5-10).** A record's JSON follows the RUNTIME key ORDER of the
object (`OrdinaryOwnPropertyKeys`: the array index keys in ascending numeric
order, then the other keys in insertion order), which neither the TSIR record
type nor its Lean structure carries: R-Exact fixes the key SET, not the order
(`{ y: 1, x: 2 }` typed `{ x, y }` prints `y` first). A record is therefore
modelled only where its order is known, from the expression that built the
value (the catalogue judgement `jsonStringifyShape` reads the argument
expressions, `FormCall.argExprs`, and the declared fields,
`TypeResolver.fields`):

- the value is an **object literal** (`object` in TSIR: no spread), at every
  nesting level where a record sits: its members are its keys in spelling
  order, array index keys moved first in ascending numeric order; a key spelled
  twice, a key the record does not declare, or a key holding a lone surrogate
  is not modelled;
- an array of records is an array literal whose items are object literals that
  list their keys in one order (one encoder serializes every element); a tuple
  literal is judged member by member;
- a value that is `null` or `undefined` at a record type, and an empty array
  literal of records, is never serialized, so its encoder takes the
  declaration order (a recursive record is not modelled there);
- a field that is optional, or of type `T | undefined`, omits its member when
  the value is absent or `undefined` (`SerializeJSONObject` step 8.b; the Lean
  value is `none` for both); a `T | null` field prints `null`; an optional
  `T | null` field (one Lean `Option` for two different JSON texts), a field
  that may be both `null` and `undefined`, and a field always `undefined` are
  not modelled.

A record read from anywhere else (a parameter, a local even one bound to a
literal, a field, a call result, a conditional) stays the opaque external. The
translator re-derives the same shape from the same inputs (`FacadeCall.types`,
`argExprs`, and the declaration's Lean names, `lean`) and refuses
(`TSL-E500`) a shape the front would not have admitted; it never guesses an
order. The admitted values serialize without user code (no `toJSON`, no getter:
an object literal defines data properties only) and without a JavaScript throw,
so the form has no thrown error.

**Semantics** (ECMA-262 §25.5.2, `TsLean.Json`, each row checked against
Node by the module's `#guard`s and the DRT gate on `fixtures/apps/json-keys.ts`):

| Value | JSON text |
| --- | --- |
| number | EL-COMP-006 §5: a safe integer is its base-10 digits, either zero sign `0`; NaN and the infinities `null`; an unsafe integer fails `unsafeNumber`, `frac` fails `nonIntegral` (their digits are not the model's) |
| string | `QuoteJSONString` (§25.5.2.3, well-formed since ES2019): `"` … `"`, the short escapes `\b \t \n \f \r \" \\`, every other code unit below `0x20` and every lone surrogate as `\u` plus four lowercase hex digits, a surrogate pair copied unchanged |
| boolean | `true` / `false` |
| `null`; an `undefined` array or tuple element | `null` (§25.5.2.6 step 8.b) |
| array, tuple | `[` the elements in order joined by `,` `]` |
| record (an object literal) | `{` the members `QuoteJSONString(key):value` in the runtime key order joined by `,` `}`; an absent or `undefined` value of an optional or `T \| undefined` field is skipped |

The translator emits `TsLean.Json.stringify <encoder> v`, fallible (a number
can leave the model), where the encoder is spelled from the argument's type
(`num`, `str`, `bool`, `nil`, `nullable e`, `array e`, a tuple as
`tuple (tupleCons e₁ (… (tupleLast eₙ)))` over Lean's right-nested `×`, and a
record as `object [m₁, …, mₙ]` with one `member key e get` or
`optMember key e get` per key in the runtime order, `get` the field's
projection).

**`JSON.parse` (T-P5-09).** `JSON.parse(s)` (ECMA-262 §25.5.1) with one argument whose
static type is a string (a string, a string literal, a string enum: `ToString` is the
value itself) is the catalogue form `JSON.parse` (`forms.ts`, row `JSON#parse`), with the
thrown error `SyntaxError`. A reviver (a second argument) calls user code: no form. The
library types the result `any` (refused, `TSL-E100`, ADR-EL-006 clause (d)), so the front
end (`packages/front/src/adapters/json.ts`) types it **at the call site**, and only at two
kinds of site; every other site keeps the `any` and its refusal (`const v = JSON.parse(s)`,
`const p: Point = JSON.parse(s)`, an assignment, an argument of an `any` parameter such as
`String(JSON.parse(s))`):

- **a guarded result**: the context takes an `unknown` value as it is (the initialiser of a
  local declared `unknown`, a `return` from a function whose result is `unknown`, an argument
  of a parameter typed `unknown`, an arrow body returning `unknown`; parentheses are looked
  through). The result is the one `unknown` construct (T-P0-45, H-14), the carrier
  `TsLean.Unknown`, and every use of it must be a verified inspection (`typeof`,
  `Array.isArray`, `=== null` / `=== undefined`, the own-key reads, a narrowed read; any other
  use is `TSL-E101`, EL-COMP-008). A parsed value is `TsLean.Unknown` restricted by
  `TsLean.Json.isJson`: no `undef`, no `other`, finite numbers, unique keys at every depth;
  `lean/TsLean/Lib/Json.lean` defines no JSON value type of its own;
- **the ASSUMED cast `JSON.parse(s) as T`** (or `<T>JSON.parse(s)`): the call's result is
  typed `T`, and the cast is the `assumeCast` the lowering records with its located `cast`
  assumption (`a:cast.N`, TSL-S4). TypeScript does not check the cast; the model does: it
  decodes the parsed value at `T` and a value that is no `T` is a model failure (the ASSUMED
  fact violated), never a made-up `T`. The decodable targets are the catalogue judgement
  `jsonParseShape`: `number`, `string`, `boolean`, `null`, `T | null`, arrays and records
  (aliases followed) of them, an optional field or a `T | undefined` field taking an absent
  key. A literal or an enum target (a value test the decoder does not make), a tuple, a
  union, a `Map` or `Set`, `undefined`, a recursive record, an optional `T | null` field, a
  field always `undefined` and a key with a lone surrogate have no decoder: the call keeps its
  `any` (`TSL-E100`). A constant of a record (EL-COMP-018; the tag of a variant is one) is no field of
  its Lean record, and a reader takes it from the type: the decoder compares each with the own
  value of its key, at every depth of `T`, so an object with another tag, or none, is no `T`.
  The decoded record holds the declared fields only and drops every other
  key of the JSON object: the cast value is **not exact** (EL-COMP-007 §6: a cast is no exact
  origin), so a reflective read of it stays refused (`TSL-E305`); it is a fresh value that no
  program value aliases (EL-COMP-007 §6, R8).

**Semantics of the parse** (`TsLean.Json.parse`, each row checked against Node by the
module's `#guard`s and the DRT gate on `fixtures/apps/json-parse.ts`): the text is read as
UTF-16 code units against the JSON text grammar (ECMA-404, EL-COMP-012 §6): whitespace is
tab, line feed, carriage return and space only; a string's units from `0x20` up other than
`"` and `\` stand for themselves (a lone surrogate too), the escapes are
`\" \\ \/ \b \f \n \r \t` and `\u` with four hexadecimal digits of either case; a number is
`-? (0 | [1-9][0-9]*) (.[0-9]+)? ([eE][+-]?[0-9]+)?`. A text that is not a JSON text throws
the `SyntaxError` (the `thrown` channel; under the opaque thrown type the value
`TsLean.Json.syntaxError`), which the program may catch (a known thrown type: the catch
policy of `TSL-E239` admits it). The message is the engine's text and has no model: an uncaught
one is outside the model for the DRT, `error-message` (EL-COMP-009 §8.1), never a pass. A number's value is decided by the
number rows of EL-COMP-006, never by its mathematical value alone: a token whose exact value
is a safe integer is that `int` (`-0` is `negZero`); an exact integer beyond the safe
range fails `unsafeNumber` (`JSON.parse("9007199254740993")` is `9007199254740992`, and
`1e400` is `Infinity`: the digits are not the model's); a non-integral exact value fails
`nonIntegral` (its rounding is not modelled; `1.50e1` is the integer 15). Such a failure is
reported only for a text that is JSON throughout (a later syntax error still throws). An
object's members are own data properties made by `CreateDataProperty`: a repeated key keeps
its first position and takes its last value, and the keys are in [[OwnPropertyKeys]] order
(array indices ascending, then the other keys in creation order; `__proto__` is an ordinary
own key here), the order `Unknown.obj` holds. The translator emits
`TsLean.Json.parse TsLean.Json.syntaxError s` for a guarded result and
`TsLean.Json.parseAs <decoder> TsLean.Json.syntaxError s` for a cast, the decoder spelled
from `T` (`dNum`, `dStr`, `dBool`, `dNil`, `dNullable d`, `dArray d`, and `dObject` over one
`dTag` per tag of the record and one `dField` / `dOptField` per declared field in declaration order; an absent optional key that
`Object.prototype` holds reads a prototype member in JavaScript, not `undefined`, and is not
decoded); both are fallible. A reviver stays out of scope.
