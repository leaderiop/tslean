# EL-COMP-011 — Effect adapter semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-011 |
> | Revision | 1.0 |
> | Effective Date | 2026-09-28 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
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
EffM (R : Type) (E : Type) (A : Type) := R → JsResult (EffFault E) A
```

`Effect<A, E, R>` maps to `EffM R E A`: a function from the services record to
a `JsResult` carrying either a **typed failure** of `E` or a **defect**.

- **Typed failures** (`Effect.fail`, typed `E`) are ordinary values of the
  union `E`: the carrier's `throw` channel, catchable by the combinators
  (§4) and by translated `catchTag`/`orElse`/`either` rows only — a
  translated `try`/`catch` MUST NOT catch a typed failure (JS never throws
  one).
- **Defects** (untyped `throw`, `Schema.Defect`-annotated values) are the
  model-failure channel: they are observable, classified (D-8's out-of-model
  rows), and never catchable inside verified code in v0.
- **`R`** is the services record: one field per `Context.Service` port the
  function's body dereferences (§5). A function whose body names no port is
  closed: `R` is `Unit` and the carrier is `JsResult (EffFault E) A` after
  η-collapsing the record argument.

The result type `A` and the error union `E` map through the ordinary TSIR
type mapping ([EL-COMP-005](005-tsir-v0.md)); `Effect<A>` (one type argument)
means `E = never`, whose union is uninhabited — `.error` is unreachable and
the emitted error type is `Empty`.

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

Each row: TSIR lowering and the Lean meaning under `TsLean.Lib.Effect`.
`lift` below embeds a pure value or computation into `EffM`.

| API | Modelled as | Lean meaning |
| --- | --- | --- |
| `Effect.succeed(a)` | pure lift | `fun _ => pure a` |
| `Effect.fail(e)` | typed failure | `fun _ => throwEffect e` — `e` flows to the `E` channel |
| `Effect.sync(f)` | pure computation lift | `fun r => pure (f r)` — `f` is a verified pure function; effects inside `f` refuse |
| `Effect.map(ea, f)` | functor map | `mapM f ea` |
| `Effect.flatMap(f, ea)` | monadic bind | `flatMapM f ea` |
| `Effect.catchTag(tag, handler, ea)` | tagged-failure catch | match on the failure's tag: the `tag` variant runs `handler`, every other typed failure rethrows, defects propagate untouched |
| `Effect.orElse(fst, snd)` | failure fallback | run `fst`; a typed failure runs `snd`; a defect propagates |
| `Effect.either(ea)` | result embedding | a typed failure becomes `Either.left`; success `Either.right`; defects propagate |
| `Effect.option(ea)` | failure erasure | a typed failure becomes `none`; success `some a`; defects propagate |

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
with concurrency options, `Scope`, and `Stream.*` refuse with the registry's
unsupported-row diagnostic. `Effect.all` over a TUPLE of effects with
default (sequential) semantics is the accepted spelling of parallel-looking
syntax and lowers to sequential binds.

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
`Effect.catchTag`, `Effect.orElse`, `Effect.either`, `Effect.option` (§4).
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
