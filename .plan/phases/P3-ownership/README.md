# P3 — Tier-1 ownership, identity and exactness

> **Goal:** the front-end proves, per function, that a **functional** translation is faithful. Mutation is allowed only on uniquely-owned values; object identity is never observed (identity-sensitive operations only on primitives); reflective operations only on values known to be exact; and the realm assumptions are declared. Everything else is **refused** with a `TSL-E3xx` code. Owned-parameter mutation is translated as Aeneas-style **backward functions**.
>
> **Why:** TypeScript has no ownership, so "immutable data is free" is false under `===` on objects, excess properties and live iteration (review T3–T5; `.research/08` D-4…D-6). Refusal-first keeps the translation sound. The Tier-2 heap model (P8) later turns refusals into proofs.

## Entry criteria
T-P0-10 (effect summary), T-P2-06 (function emission), ADR-EL-012 authored.

## Exit gate
[KPI-GATES › P3 exit](../../KPI-GATES.md#p3-exit-ownership).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P3-01](tasks/T-P3-01-ownership-spec.md) | Ownership & identity semantics spec | front | M | normal | T-P0-10, T-M0-10c, T-P0-EXIT |
| [T-P3-02](tasks/T-P3-02-local-mutation.md) | Local mutation analysis and the live-iteration rule | front | L | normal | T-P3-01, T-P0-07 |
| [T-P3-03](tasks/T-P3-03-identity-rule.md) | Identity restrictions: primitives only | front | M | normal | T-P3-01 |
| [T-P3-04](tasks/T-P3-04-exactness.md) | Exactness analysis for reflective operations | front | M | normal | T-P3-01 |
| [T-P3-05](tasks/T-P3-05-backward-functions.md) | Owned-parameter mutation as backward functions | translate | L | normal | T-P3-02, T-P2-06 |
| [T-P3-06](tasks/T-P3-06-callbacks-realm.md) | Callbacks, captures and realm assumptions | front | M | normal | T-P3-02 |
| [T-P3-07](tasks/T-P3-07-ownership-corpus.md) | Ownership corpus: positive and negative fixtures | front | M | normal | T-P3-08 |
| [T-P3-08](tasks/T-P3-08-ownership-integration.md) | Integrate ownership passes into extract, TSIR and the translator | front | M | normal | T-P3-02, T-P3-03, T-P3-04, T-P3-05, T-P3-06, T-PS-02 |
| [T-P3-09](tasks/T-P3-09-p309-normative.md) | Normative layer for ADR-EL-012 | front | S | normal | T-P3-07 |
| [T-P3-16](tasks/T-P3-16-param-reassigned-to-allocation.md) | A parameter reassigned to an allocation and then written: TSL-E300 | front | S | normal | — |
| [T-P3-EXIT](tasks/T-P3-EXIT-p3-exit.md) | P3 exit: refusal-precision sample, ADR-EL-012 Accepted | front | S | normal | T-P3-07, T-P3-09, T-P2-EXIT |
