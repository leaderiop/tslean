# Supported Effect API (effect-4 adapter, version-gated)

> [!NOTE]
> This guide covers the legacy effect-lean adapter (`src/effect-adapter.ts`). The ts-lean Effect adapter is specified in [spec/components/011-effect-adapter.md](../spec/components/011-effect-adapter.md) and [001-effect-adapter-matrix.md](../spec/components/001-effect-adapter-matrix.md).

Recognition is by qualified name through `src/effect-adapter.ts` (DP-M02) —
nothing else in the toolchain may hardcode an Effect name. Current adapter:
`effect-4` (Effect `4.x`).

| API | Form | Lowering |
|---|---|---|
| `Effect.gen(function* () { … })` | immediate-yield gen bodies | wrapper erased — identity (MOD-EL-001) |
| `Effect.Effect<T>` | 1-arg type reference | wrapper erased → `T` |
| `Effect.Effect<T, E>` | 2-arg | `Except E T` (the E channel as a value) |
| `Effect.Effect<T, E, R>` | 3-arg | same as 2-arg; R is carried structurally by port nodes (CCR-EL-043) |
| `Effect.fail(e)` | `return yield* Effect.fail(e)` | `Except.error e` |
| `Context.Service<Iface>("Tag")` | const declaration | svc-0 port: one structure + a module `Ports` record |
| `yield* Tag` | binding position | `ports.<tag-lower>` (the port value) |
| `yield* port.op(args)` / `yield* Tag.op(args)` | named port call | match on `Except` — ok-payload narrowed (`x'`), error aborts verbatim |

Port operations are TypeScript interface **method signatures**; their
parameters need explicit types; their declared error channel folds into the
consuming function's E.

## The TypeScript subset (normative)

The supported language surface — literals, records, arrays (find/map/filter
with single-parameter arrows), string templates, undefined-narrowing, const
bindings, if/return shapes, top-level arrow functions and object literals —
is specified normatively in
[spec/subset/002-supported-subset-v1.md](../spec/subset/002-supported-subset-v1.md)
(SUB-R-001…, E0xx diagnostics). The IR format is
[spec/components/002-effect-ir-v1.md](../spec/components/002-effect-ir-v1.md).

Anything outside the subset is a **located diagnostic**, never a silently
wrong lowering: see [Unsupported Features](./unsupported-features.md).
