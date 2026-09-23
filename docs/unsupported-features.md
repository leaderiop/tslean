# Unsupported Features

Everything outside [Supported Effect API](./supported-effect-api.md) is
**rejected at extraction** with a typed, source-positioned diagnostic — the
pipeline never silently approximates your program (P2). A rejection looks like:

```
E011 12:20 only "T | undefined" unions and string-literal unions are supported (got 3 members)
```

## Deferred constructs (each fails with a diagnostic today)

| Construct | Diagnostic | What it would take to support |
| --- | --- | --- |
| `Promise`/async beyond the erased gen | E026/E034 | a suspension semantics — v1 |
| `Map` / `Set` | E026 | finite-map encodings + decidability |
| `while` / `for` loops | E033 | termination evidence or recursion |
| `throw` / exceptions | E033 | an error-channel discipline decision |
| classes with mutable state | E026/E044 | a state semantics (v1 `EffectLean.State`) |
| I/O and any side effect | E026/E044 | the model/purity boundary is the point |
| `Int` / `Float` arithmetic | E013/E026 | a numeric policy (Nat only in v0) |
| user generics | E012 | schema + inference work |
| narrowing on property subjects (`if (b.v === undefined)`) | E045 | unwrap-substitution keyed by path — deferred deliberately |
| un-governed Effect major | E050 | a new adapter entry (controlled change) |

## The full diagnostic catalog

| Code | Raised when |
| --- | --- |
| E011 | unsupported union shapes |
| E012 | unsupported generic/type references (incl. unsupported type-alias targets) |
| E013 | non-string literal types |
| E014 | unrecognized type nodes |
| E019 | property access without a name |
| E020 | method calls other than `.find`/`.map` with a single-parameter arrow |
| E021 | calls to non-local targets |
| E022 | multiple/non-initial spreads in an array literal |
| E023 | unsupported object-literal member forms |
| E024 | operators outside the supported set |
| E025 | unary `!` outside identifier-subject narrowing |
| E026 | any other expression kind outside the dialect |
| E030 | declarations other than `const name = initializer` |
| E031 | `if` branches that are not blocks |
| E033 | statement kinds outside the dialect |
| E034 | function body kinds not otherwise covered (defensive fallthrough) |
| E035 | yield forms other than `return yield* Effect.fail(expr)` |
| E040–E044 | module-level malformations |
| E045 | narrowing on a property subject (deferred) |
| E050 | installed `effect` major has no adapter |

The enforcement is **checked, not aspirational**: DoD 10 verifies the rules
document and the extractor agree bidirectionally, and DoD 11's negative
corpus proves each rejection fires on a real file, per merge.
