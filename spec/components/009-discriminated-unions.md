# Discriminated unions in TSIR (v0 capability)

> **Document ID:** EL-COMP-018 · **Revision:** 1.0 · **Date:** 2026-09-28
>
> | Property | Value |
> | --- | --- |
> | Status | Active (capability statement) |
> | Registered | CCR-EL-135 (T-P1-15); revision 1.1: CCR-EL-136 (T-P1-16) |

## What maps

A type alias whose target is a union maps to a TSIR `union` declaration when
EVERY member carries a unique string-literal discriminant (`_tag`, `kind` or
`type`):

| Shape | v0 behaviour |
| --- | --- |
| `type M = { _tag: "Eq"; … } \| { _tag: "SomeMatch"; matcher: M }` | maps; the self-referencing member fields become the union's own ref (the alias name is pre-registered before member fields map, so recursion terminates) |
| `type V = typeof Schema.Union([Schema.Struct({ _tag: Schema.Literal("A"), … })]).Type` | maps from the initializer's SYNTAX (the schema wrapper hides the carried type from every checker relation); members must be `Schema.Struct` calls with literal `_tag`s |
| `Schema.Struct` consts (`const R = Schema.Struct({ … })`, `type R2 = typeof R.Type`) | map to a single record ref |
| string-literal unions | map to an enum decl (member-derived name, T-P0-05) |
| `true \| false` | maps to `bool` |
| `T \| undefined` / `T \| null` | maps to `option` |

## Revision 1.1 — identifier members and schema wiring (T-P1-16, CCR-EL-136)

`Schema.Union` members may be IDENTIFIERS of sibling schema consts: the
member's shape resolves from that const's `Schema.Struct` initializer
(cycle-guarded by a resolving set, depth-bounded). `Schema.*` module
constants themselves lower as SCHEMA WIRING — outcome `typeOnly`, excluded
from refusal accounting (the legacy census's wiring bucket) — instead of
refusing on the opaque library callee.

## What refuses

| Shape | Code |
| --- | --- |
| non-discriminated unions (no literal tag) | `TSL-E103` |
| unions mixing literal and object members | `TSL-E117` |
| `Schema.Union` members without a literal `_tag`, or with properties outside the schema subset (`Schema.String`/`Finite`/`Number`/`Boolean`/`Literal`/`Array`/`Struct`) | `TSL-E103` (sharp detail) |
| structurally recursive types beyond the unifier's depth bound during monomorphization | `TSL-E122` |

## Evidence

The qadi census (`.reports/tsl/census/qadi.json`) names `TSL-E103` the top
refusal class; the mapping capability landed here is the precondition for
re-measuring TSL-C1. The residual E103 population decomposes into sibling
classes (schema-const value lowering, object literals against union refs,
`Match.type` pipelines) — each its own capability slice.
