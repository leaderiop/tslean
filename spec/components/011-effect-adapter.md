# EL-COMP-011 — Effect adapter semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-011 |
> | Revision | 1.1 |
> | Effective Date | 2026-09-28 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.1 (2026-09-29): CCR-EL-154 — T-P5-01b aligns the text with the merged Lean model `TsLean.Lib.Effect` (T-P5-03a) and with the pinned runtime (`effect@4.0.0-rc.117`; every behavioural claim re-run under Node): §2 names the three failure channels (typed failure `EffFault.fail`, defect `EffFault.die (defect : TslValue)`, out-of-model `JsFault.model`), states that the last two are uncatchable, that a JavaScript exception raised inside an `Effect.gen` body or a row's callback is a defect, that interruption is not modelled and unreachable, and that a closed effect is emitted as `EffM Unit E A` (not η-collapsed); §4 gives each row its pinned data-first JavaScript spelling (`Effect.orElse` and `Effect.either` are not exports of the pinned version: those rows are spelled `Effect.catch` and `Effect.result`) and its exact Lean term (`sync` receives the services record, `catchTag` takes the selector `sel : E → Option T` built from the `_tag` discriminant and keeps `E`, `catch`/`orElse`/`result`/`option` have a free result error type `E'`, `Empty` at an emitted signature), pins `Result.Result` ↦ `TsLean.Lib.Effect.Either` and `Option.Option` ↦ `Option`, and makes `die`/`outOfModel`/`service`/`ofJs` library-internal; §7 lowers `Effect.all` over a tuple to a left-to-right `flatMapM` chain with no combinator row. |
> | Change History | 1.0 (2026-09-28): CCR-EL-140 — T-P5-01 establishes the adapter's Lean semantics: the `EffM` carrier, typed-failure versus defect channels, `Effect.gen` block semantics, the combinator surface, service ports as `R` record fields (generalizing the legacy svc-0 ports), `Layer.succeed` as an ASSUMED binding, `Data`/`Schema` classifications, and the sequential-only assumption; every fixture-used Effect API carries a modelled/opaque/refused row. |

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
unchanged (`catchFail_die`, `catchFail_outOfModel`). A requirement set `R1`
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
module (`TsLean.Lib.Effect.Either`); the core has none.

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
  validated exactness lane) — the report names the crossing.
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

Everything outside §4–§6 refuses with a located, registered diagnostic — the
adapter adds no new codes in v0 (the registry's unregistered-member and
unsupported-row diagnostics name the row that is missing). The matrix
([EL-COMP-001](001-effect-adapter-matrix.md)) remains the version-governance
record; this document is the semantics record. Where the two disagree, the
matrix governs recognition and this document governs meaning.
