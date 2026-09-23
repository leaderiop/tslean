# MOD-EL-001 — Supported subset v0 (feasibility corpus)

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-SUBSET-001 |
> | Revision       | 1.1 |
> | Effective Date | 2026-09-22 |
> | Status         | Planning — non-normative (MOD series) |
> | Author         | Effect Lean Engineering |
> | Change History | 1.1 (2026-09-23): superseded as the normative surface by EL-SUBSET-002 (subset v1, checkable rules); stale honesty notes corrected — variant-record lowering landed (CCR-EL-005), the ledger pipeline is gate-checked end-to-end, and Effect.fail/typed E-channel is SUPPORTED since CCR-EL-008.<br>1.0 (2026-09-22): Initial record — subset frozen to exactly the feasibility corpus dialect (CCR-EL-003). |

**This record asserts no verified behaviour.** It becomes normative only by acquiring `BEH`/`INV`/`REQ` identifiers in the ordinary way (see [../process/requirement-id-scheme.md](../process/requirement-id-scheme.md) §2).

## What the v0 dialect contains

Chosen empirically: exactly the constructs the two corpus programs use (`fixtures/apps/payment-service.ts`, `fixtures/apps/ledger-service.ts`), plus nothing — PRD P2 (explicit subset), artifact 01 §3.1 (subset driven by which invariants matter).

| Construct | Lowering (Lean 4, core only) |
| --- | --- |
| `const` bindings, `if`/`else if`/`else`, early `return` | `let` / `ite` terms |
| `Effect.gen(function* () { … })` with immediate returns | identity (wrapper erased) — suspension is v1 |
| `Effect.succeed`-shaped returns (plain objects) | record constructors |
| Arrow-function local calls (`findReceipt(…)`) | direct application |
| `arr.find((p) => pred)` | `List.find?` + guard-`match`; None-guard idiom lowers to a total `match` |
| `arr.map((a) => expr)`, ternary | `List.map` / `ite` |
| `[...xs, a, b]` spread concat | `xs ++ [a, b]` |
| Object literals + object spread update | anonymous structures / `with`-update |
| `===`, `!==`, `<`, `<=`, `>`, `>=`, `+`, `-`, `&&` | `=`, `≠`, `<`, `<=`, `>`, `>=`, `+`, `-`, `∧` |
| `x.length`, template strings with interpolants | `.length` / `++` with `toString` |
| `if (v === undefined) { … }` narrowing | guard-`match` / `ite` with Some-narrowed continuation |

Types: named interfaces → `structure`; `ReadonlyArray<T>` → `List T`; `T | undefined` → `Option T`; string-literal unions → `String`; `Effect.Effect<T>` → `T` (wrapper erased).

## Explicit exclusions at v0 (each = a diagnostic, never a silent model)

`Promise`/async, `Map`/`Set`, classes, exceptions (`throw`), loops, closures capturing mutable state, generics, `Effect.fail`/typed error channel (corpus uses union returns), suspend/fibers, `Layer`/service injection. Each lands with its own corpus app + invariant — subset changes go through change control with a KPI impact note (GXP-FM-02).

## Honesty notes (what v0 does NOT claim)

- Narrowed reads compile to `Option.get!` behind an emitted guard — reachability is structural, not proved (the idempotency theorem never exercises the default).
- Ledger **model** extraction is complete; its Lean emission currently fails on variant-record fields (`_tag`/`error` against the opaque `TransferOutcome`) — variant-record lowering is the first DP-1 item. Only the payment pipeline is gate-checked end-to-end today.
- Parsing runs on the official TS 7 Go parser (microsoft/TypeScript tsc/internal/parser) via the tools/tsgoparse Go bridge — no TS 5.x dependency (CCR-EL-004).
