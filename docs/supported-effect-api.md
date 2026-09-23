# Supported Effect API

The normative rules live in [../spec/subset/002-supported-subset-v1.md](../spec/subset/002-supported-subset-v1.md)
(MOD-EL-002, 40 checkable rules gate-linked to the extractor's diagnostics).
This page is the practical summary; the rules document is the contract.

## Effect constructs

| Form | Meaning after extraction |
| --- | --- |
| `Effect.gen(function* () { … })` with immediate returns | the generator wrapper is erased — the body is the model |
| `Effect.Effect<A>` | the value type `A` (wrapper erased) |
| `Effect.Effect<A, E>` | `Except E A` — the error channel becomes a value |
| `return yield* Effect.fail(e)` | `Except.error e` — the typed failure path |
| plain `return` in a gen body | `Except.ok`-wrapped success |

Suspension, fibers, services, and `Layer` are **not** recognized (v1).

## TypeScript constructs

- `const` bindings, `if`/`else if`/`else` (block branches), early `return`
- records: interfaces → Lean structures; object literals incl. shorthand;
  spread-first updates (`{ ...base, f: v }`)
- arrays: `ReadonlyArray<T>`, literals, `[...xs, a]` spread-concat
- `.find(p => …)` and `.map(a => …)` with single-parameter arrows
- local arrow-function calls; `.length`; template strings (numeric interpolants)
- operators: `===` `!==` `<` `<=` `>` `>=` `+` `-` `&&`
- ternaries; `undefined`-narrowing guards (bare-identifier subjects),
  including the negated form `!(v === undefined)`
- types: `string`/`number`/`boolean`; `T | undefined`; string-literal unions;
  `Effect.Effect<A, E>` with a string-literal-union `E`
- expression-bodied arrows (`=> expr`)

## Recognition and versioning

Recognition is by **qualified name shape** through the adapter layer
(`src/effect-adapter.ts`): Effect 4.x is governed by the `effect-4` adapter;
an un-governed Effect major refuses extraction (E050) rather than guessing.
Minor/patch drift within the major is tolerated and proven harmless per
commit — the ELIR goldens are the drift detector. See
[../spec/components/001-effect-adapter-matrix.md](../spec/components/001-effect-adapter-matrix.md).

## The lowering target

Everything lowers to Lean's **core prelude only** — `List`, `String`,
`Option`, `Except`, `Nat`, structures. No Mathlib. That keeps a check unit a
single `lean` invocation and the trusted base small (see the assumption
register, TCB section).
