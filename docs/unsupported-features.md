# Unsupported Features

> [!NOTE]
> This guide covers the legacy effect-lean dialect (`E0xx` codes). For ts-lean, the status of every TypeScript construct is in [spec/components/016-construct-coverage.md](../spec/components/016-construct-coverage.md), and every `TSL-E` code in [008-tsl-diagnostics.md](../spec/components/008-tsl-diagnostics.md).

Fail-closed posture: anything the dialect cannot represent is a located
diagnostic (`E0xx line:col`) — the extraction refuses, the module is not
mis-compiled. The normative rule table is
[spec/subset/002-supported-subset-v1.md](../spec/subset/002-supported-subset-v1.md);
this guide is the tour.

## Language

| Refused | Diagnostic | Because |
|---|---|---|
| `let` (any position) | E030 | no reassignment in the dialect |
| uncalled `let`-style mutation, `while`/`for` | E033 | loops are recursion only |
| `Promise`/`await`, classes, regex, spread-after-element, … | E026/E033/E044 | outside the subset (R-1/R-2) |
| `!` on non-undefined-narrowing | E025 | boolean negation is `x === false` |
| method calls beyond `.find/.map/.filter` on lists | E020 | only list combinators + svc-0 port calls |
| string `+` | E024-adjacent | use template literals (lower to `++`) |
| `===`/`!==` on object-typed operands | E027 | JS compares references, the model's `=` is structural — compare primitives or a literal (`undefined`/`null`/tag strings), or test identity via a primitive key (CCR-EL-112) |

## Types

| Refused | Diagnostic |
|---|---|
| non-string literal unions, non-`T \| undefined` unions | E011 |
| generic type references other than `Effect.Effect`/arrays | E012 |
| missing parameter/return annotations | E042 |

## Numbers — `number` is `Nat` (declared assumption)

`number` is not refused, but it is not modelled exactly either: every
`number` lowers to Lean `Nat` (SUB-R-018). That erasure is a **declared
assumption**, `ASM-NUM-NAT` (CCR-EL-110), carried by every verification
report whose fixture uses `number` — an honest scope statement, not a
silent approximation:

| Accepted | Lowers to | Limit (EV-04) |
|---|---|---|
| `number` fields, parameters, returns | `Nat` | non-negative integers only; subtraction saturates at 0 — TS can overdraw an account to −2 where the model yields 0 |
| fractions, `NaN`, `±Infinity` | outside the model | no `Nat` value represents them; every theorem over `Nat` silently excludes these inputs |

`Number.isInteger`/`isFinite`/`isNaN` guards lower to constants for the
same reason (see `proof/Proof/NumberGuardErasure.lean`). The
checked-arithmetic replacement is the JsNum model (P1/P2).

## Effect surface (svc-0 boundary)

| Refused | Diagnostic |
|---|---|
| unrecognized `yield*` targets | E035 |
| `Context.Service` without the interface type argument | E046 |
| ports-consuming function returning no error channel | E047 |
| Layer composition, scoped `provide`, memoized services, `Context.Reference` defaults | E020/E044 (located) |
| fibers, concurrency, interruption | out of the sequential-deterministic model (PRD §25) |

Effect rows, scoped resources, and reified program reasoning are **v1 by
design** — entry criteria recorded in EL-COUNCIL-07-SVC's follow-up register.

## Spec-layer gate (not extraction, but refusal-shaped)

An `effect-lean check` proof file that declares `def <Svc>.Spec` without a
proven `*<svc>*_spec` witness blocks the gate (CCR-EL-045) — an
unsatisfiable contract proves anything.
