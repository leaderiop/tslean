# P6 — Generality corpus

> **Goal:** measure and demonstrate generality on **three non-Effect open-source TypeScript libraries** (chosen by the human, H-4). Run the census, rank the construct gaps, close the top ones as construct-level tasks (never idioms), and prove at least 3 meaningful properties per library end to end.

## Entry criteria
P5 exit (or at least T-P5-05/06 for async and JSON). H-4 resolved.

## Exit gate
[KPI-GATES › P6 exit](../../KPI-GATES.md#p6-exit-generality).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P6-01](tasks/T-P6-01-generality-select.md) | Select and vendor the generality corpus | process | M | normal | T-M0-03 |
| [T-P6-02](tasks/T-P6-02-generality-census.md) | Generality census and construct-gap ranking | front | M | normal | T-P6-01, T-P2-12 |
| [T-P6-03a](tasks/T-P6-03a-generality-proofs-a.md) | Demo properties on generality library A | translate | L | critical-path | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06 |
| [T-P6-03b](tasks/T-P6-03b-generality-proofs-b.md) | Demo properties on generality library B | translate | L | normal | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06 |
| [T-P6-03c](tasks/T-P6-03c-generality-proofs-c.md) | Demo properties on generality library C | translate | L | normal | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06 |
| [T-P6-01b](tasks/T-P6-01b-generality-readmission.md) | Re-admit the generality corpus under D-13 (H-14) | process | M | critical-path | T-P6-01 |
| [T-P6-25](tasks/T-P6-25-adr-006-types-are-an-input.md) | Amend ADR-EL-006 to "Types are an input" (H-14) | process | M | critical-path | — |
| [T-P6-26](tasks/T-P6-26-per-flag-strict-gate.md) | Per-flag strict gate (clause a) | front | S | critical-path | — |
| [T-P6-27](tasks/T-P6-27-clause-e-flag-dependent-types.md) | Clause (e): flag-dependent checker types; retire `a:compilerOption` | front | L | critical-path | T-P6-25, T-P6-26 |
| [T-P6-28](tasks/T-P6-28-extract-crash-freedom.md) | Extract crash freedom (valita regression) | front | M | normal | T-P6-01b |
| [T-P6-29](tasks/T-P6-29-census-controls-and-type-input.md) | Census controls group, retired rows, type-input line | evidence | M | critical-path | T-P6-01b, T-P6-26, T-P6-27, T-P6-28, T-P6-04 |
| [T-P6-30](tasks/T-P6-30-unary-plus.md) | Unary `+` on string and number | front | S | normal | T-P6-18 |
| [T-P6-31](tasks/T-P6-31-default-parameter-values.md) | Default parameter values | front | M | normal | T-P6-02 |
| [T-P6-32](tasks/T-P6-32-date-intl-model.md) | `Date`/`Intl` library model for @formkit/tempo | lean | L | normal | T-P6-01b |
| [T-P6-33](tasks/T-P6-33-tsl-c3-counting-definition.md) | TSL-C3 counting definition (H-15) | evidence | M | critical-path | T-P6-29 |
| [T-P6-EXIT](tasks/T-P6-EXIT-p6-exit.md) | P6 exit: generality gates | process | S | critical-path | T-P6-03a, T-P6-03b (T-P6-03c dropped, D-18) |

### Filed 2026-12-26 from the coverage study ([D-31](../../../.tasks/decisions/D-31-coverage-programme.md))

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P6-308](tasks/T-P6-308-nonnull-in-chain.md) | A false `!` inside an optional chain gives `undefined` in Lean where Node throws: `o?.a[0]!.b`, `o?.a.find(p)!.toString()` | front | S | critical-path | — |
| [T-P6-309](tasks/T-P6-309-unsound-suite.md) | The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test | evidence | L | critical-path | — |
| [T-P6-310](tasks/T-P6-310-false-theorems.md) | The false theorems of the study must fail to be proved, on every commit | lean | M | critical-path | T-P6-309 |
| [T-P6-311](tasks/T-P6-311-assumption-texts.md) | Each assumption text has a counterexample test: the text must be false of the program that breaks the claim | evidence | M | critical-path | T-P6-302, T-P6-303 |
| [T-P6-312](tasks/T-P6-312-assumptions-shown.md) | The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws | evidence | M | normal | T-P6-311 |
| [T-P6-313](tasks/T-P6-313-drt-blind-spots.md) | The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write | drt | L | critical-path | T-P6-277 |
| [T-P6-314](tasks/T-P6-314-libraries-against-node.md) | The three scored libraries are compared with Node, and the report says how many declarations were | drt | L | critical-path | T-P6-313, T-P6-315 |
| [T-P6-315](tasks/T-P6-315-lean-fixpoint-issue.md) | Lean issue 16887 (compiled `partial_fixpoint` code returns a value where the function never ends) is tested on our version, and `native_decide` is refused | lean | S | normal | — |
| [T-P6-316](tasks/T-P6-316-soundness-gate.md) | Gate 0: no known false statement is open | process | S | critical-path | T-P6-308, T-P6-309, T-P6-310, T-P6-311, T-P6-313, T-P6-212, T-P6-243, T-P6-266, T-P6-293, T-P6-297, T-P6-298, T-P6-300, T-P6-301, T-P6-302, T-P6-303 |
| [T-P6-317](tasks/T-P6-317-module-isolation.md) | One module that Lean rejects sets its whole library to 0 in the score and fails `verify` | translate | M | critical-path | — |
| [T-P6-318](tasks/T-P6-318-claim-levels-per-declaration.md) | The report gives each declaration a level from L0 to L5 and names every opaque built-in its result rests on | evidence | M | critical-path | T-P6-314 |
| [T-P6-319](tasks/T-P6-319-fault-on-reach.md) | An unsupported expression refuses its whole function, where only the runs that reach it are unknown | front | L | normal | T-P6-318, T-P6-317, T-P6-316 |
| [T-P6-320](tasks/T-P6-320-score-definition.md) | TSL-C3 counts the code that runs, at level L3, and is not valid while a false statement is open (D-32) | evidence | M | critical-path | T-P6-318, T-P6-317, T-P6-309, T-P6-310 |
| [T-P6-321](tasks/T-P6-321-module-state-doubt.md) | Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244) | front | M | normal | — |
| [T-P6-322](tasks/T-P6-322-built-ins-that-cannot-throw.md) | A modelled built-in counts as one that may throw anything: `out.push(x)` beside a `throw`, and `toFixed` inside a `try`, are refused (TSL-E240, TSL-E239) | front | M | normal | — |
| [T-P6-323](tasks/T-P6-323-false-any.md) | A bigint literal, `const m: Map<K, V> = new Map()` and an unannotated `let x;` are refused as `any` (TSL-E100) | front | M | normal | — |
| [T-P6-324](tasks/T-P6-324-last-switch-clause.md) | The last clause of a `switch` with no `break`, and `case 2: default:`, are refused as fall-through (TSL-E235) | front | S | normal | — |
| [T-P6-325](tasks/T-P6-325-small-declarations.md) | Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name | front | M | normal | — |
| [T-P6-326](tasks/T-P6-326-comments-and-checker-panic.md) | `// @ts-ignore` is read as a specification comment, and `(s.match(/a/g) ?? []).length` stops at a panic of the checker | front | S | normal | — |
| [T-P6-327](tasks/T-P6-327-record-keys-and-index-signatures.md) | `Object.keys(r)` over a `Record`, an interface with a string index signature, and a generic function that calls itself are refused | front | M | normal | — |
| [T-P6-328](tasks/T-P6-328-rows-with-an-unused-model.md) | `Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model | translate | S | normal | — |
| [T-P6-329](tasks/T-P6-329-coverage-table-checked.md) | The coverage table EL-COMP-016 is wrong in 15 rows; a script checks each row against a real sample, and each refusal has a test | evidence | M | normal | T-P6-296 |
| [T-P6-330](tasks/T-P6-330-messages-name-the-cause.md) | Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …) | front | M | normal | T-P6-321, T-P6-322, T-P6-323, T-P6-252 |
| [T-P6-331](tasks/T-P6-331-adrs-of-the-coverage-programme.md) | Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type | process | M | critical-path | — |
| [T-P6-332](tasks/T-P6-332-ground-gate.md) | Gate 1: one Lean type per type, no accepted program that Lean rejects, honest levels | process | S | critical-path | T-P6-316, T-P6-331, T-P6-317, T-P6-318, T-P6-319, T-P6-320, T-P6-321, T-P6-322, T-P6-323, T-P6-324, T-P6-325, T-P6-326, T-P6-327, T-P6-328, T-P6-329, T-P6-330, T-P6-314, T-P6-208, T-P6-228, T-P6-235, T-P6-241, T-P6-251, T-P6-252, T-P6-256, T-P6-258, T-P6-259, T-P6-262, T-P6-267, T-P6-273, T-P6-274, T-P6-276, T-P6-279, T-P6-281, T-P6-283, T-P6-287, T-P6-291, T-P6-292, T-P6-295, T-P6-296, T-P6-299, T-P6-304, T-P6-305, T-P6-312, T-P6-315, T-P6-333, T-P6-306 |
| [T-P6-333](tasks/T-P6-333-one-lean-type-invariant.md) | An invariant test: one TypeScript type has one Lean type in the whole project (D8) | translate | M | critical-path | T-P6-208, T-P6-279, T-P6-283, T-P6-295 |
