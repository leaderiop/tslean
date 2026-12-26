# P9 — Everyday code

> **Goal:** accept the syntax, the calls, the local writes and the exceptions of ordinary TypeScript, with no heap.
>
> Phase 2 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: at most 118 of 558 by the count of D-32, and 145 of 525 by the old one (upper bounds of the study). Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P9 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P9-01](tasks/T-P9-01-for-of-destructuring.md) | `for (const [k, v] of m)`, destructuring assignment and the swap `[a, b] = [b, a]` | front | M | normal | T-P6-332 |
| [T-P9-02](tasks/T-P9-02-switch-labels.md) | `switch` on enum members, constants, `undefined` and `true`, with real fall-through | front | M | normal | T-P6-332, T-P6-324, T-P9-06 |
| [T-P9-03](tasks/T-P9-03-values-of-assignments.md) | `x++` and `x = e` used as values, the comma operator, `void`, `x == null` and `debugger` | front | M | normal | T-P6-332 |
| [T-P9-04](tasks/T-P9-04-spread-arguments.md) | A spread argument `f(...xs)`, unary `+` on a date, tagged templates and `var` | front | S | normal | T-P6-332 |
| [T-P9-05](tasks/T-P9-05-index-flags-off.md) | With the strict index flags off, `xs[0]`, `d["a"]` and `n += xs[i]` are refused (TSL-E246), and most projects have them off | front | M | normal | T-P6-332 |
| [T-P9-06](tasks/T-P9-06-string-enum-members.md) | A member of a string enum or a `const enum` is a value: `Color.Red` | front | M | normal | T-P6-332 |
| [T-P9-07](tasks/T-P9-07-nested-functions.md) | A function declared inside a function, a local arrow that calls itself, and a `let` set in `try` or `switch` | front | L | normal | T-P6-332, T-P9-08 |
| [T-P9-08](tasks/T-P9-08-call-of-a-value.md) | The TSIR calls only a named function or a local: add a call of any value (`o.f(x)`, `t[k](x)`, `f(1)(2)`) | translate | L | critical-path | T-P6-332 |
| [T-P9-09](tasks/T-P9-09-method-calls-on-a-known-class.md) | `x.m()`, `this.m()` and `B.f()` after `import * as B` when the exact class or module is known | translate | L | critical-path | T-P9-08 |
| [T-P9-10](tasks/T-P9-10-built-ins-as-values.md) | `filter(Boolean)`, `map(String)`, `map(Number)`: a global function used as a value | front | M | normal | T-P9-08 |
| [T-P9-11](tasks/T-P9-11-writes-to-local-objects.md) | `const a = {…}; a.n = 1`, `a.b.c = 1`, `o[i] = v` and `o.sort()` on an object the function owns | front | L | critical-path | T-P6-332, T-P6-313 |
| [T-P9-12](tasks/T-P9-12-order-of-uses.md) | A builder that is returned, wrapped, read by a function or mapped after its last write is refused (TSL-E313) | front | L | critical-path | T-P9-11 |
| [T-P9-13](tasks/T-P9-13-parameters-that-are-written.md) | A function that writes its parameter is refused, although the translator can return the changed value | front | L | normal | T-P9-12 |
| [T-P9-14](tasks/T-P9-14-closures-that-write.md) | `xs.forEach(x => { t += x })`: a closure that writes a captured variable and does not escape | front | M | normal | T-P9-12 |
| [T-P9-15](tasks/T-P9-15-union-of-thrown-types.md) | Two thrown types in one function, inferred by the tool, with one unknown case for external code | front | L | normal | T-P6-332, T-P6-322 |
| [T-P9-16](tasks/T-P9-16-caught-values.md) | `catch (e)` with `e` used: `e instanceof Error`, `e.message`, error classes with fields, `this.name = …` | front | L | normal | T-P9-15 |
| [T-P9-17](tasks/T-P9-17-never-type.md) | `never`: `assertNever(x)` and `kind?: never` | front | S | normal | T-P6-332 |
| [T-P9-18](tasks/T-P9-18-console-as-no-op.md) | `console.log` refuses the function; its output is not modelled and changes no value | front | S | normal | T-P6-332 |
| [T-P9-19](tasks/T-P9-19-tag-read-before-the-test.md) | A field all variants share, read before the tag is tested, is refused at translate | translate | S | normal | T-P6-332 |
| [T-P9-20](tasks/T-P9-20-front-end-speed.md) | Extraction takes 1.5 to 1.8 s against a target of 250 ms, and about 2.2 to 2.5 s for 1,000 lines on qadi | front | L | normal | T-P6-332 |
| [T-P9-21](tasks/T-P9-21-large-project-build.md) | No Lean build of a large project was ever measured | evidence | M | normal | T-P6-332 |
| [T-P9-22](tasks/T-P9-22-application-corpus.md) | A second corpus of application code: a count over 100 repositories, one NestJS service, one React logic layer, one command-line tool | evidence | L | normal | T-P6-332 |
| [T-P9-23](tasks/T-P9-23-competitors-run.md) | Run LemmaScript, Thales, TLA-ts and Ariadne on the same programs as ts-lean | evidence | M | normal | T-P6-332 |
| [T-P9-24](tasks/T-P9-24-holes.md) | An unsupported expression without side effects becomes an unknown value of its type, not a fault | translate | M | normal | T-P6-319, T-P6-332 |
| [T-P9-25](tasks/T-P9-25-integer-division.md) | `Math.floor(a / b)` and `Math.trunc(a / b)` on integers fault when the division is not exact | translate | S | normal | T-P6-332 |
| [T-P9-26](tasks/T-P9-26-p9-measure.md) | Measure P9: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P9-08, T-P9-09, T-P9-11, T-P9-12 |
| [T-P9-EXIT](tasks/T-P9-EXIT-p9-exit.md) | P9 exit: everyday code | process | S | critical-path | T-P9-01, T-P9-02, T-P9-03, T-P9-04, T-P9-05, T-P9-06, T-P9-07, T-P9-08, T-P9-09, T-P9-10, T-P9-11, T-P9-12, T-P9-13, T-P9-14, T-P9-15, T-P9-16, T-P9-17, T-P9-18, T-P9-19, T-P9-20, T-P9-21, T-P9-22, T-P9-23, T-P9-24, T-P9-25, T-P9-26 |
