# P5 — Library adapters (Effect, Promise, JSON, Schema)

> **Goal:** libraries are supported through **adapters** (ADR-EL-016): front-end registry entries recognized by declaration origin, a Lean model module under `TsLean.Lib.*` with spec lemmas, and DRT runners/arbitraries for the library's values. Effect moves out of the core. The 15 Effect-dependent legacy proof files are re-proved.

## Entry criteria
P2 done through T-P2-10; P3 through T-P3-06 (for Promise/async and JSON); P4 through T-P4-05 (DRT for adapters).

## Exit gate
[KPI-GATES › P5 exit](../../KPI-GATES.md#p5-exit-adapters).

## Effect-dependent proof files (from the baseline)
AuthorizationSafety, ClassServicePort, CrossModuleTaggedError, DecisionsFailClosed, LedgerAccounting, TransferSafety, MatcherUnion, PaymentPort, PaymentIdempotency, SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening, ServicePort, SignatureHistory, TaggedDataUnion (≈ 95 theorems).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P5-01](tasks/T-P5-01-effect-adapter-spec.md) | Effect adapter semantics spec | adapters | M | normal | T-P2-06, T-M0-10c |
| [T-P5-02](tasks/T-P5-02-effect-adapter-front.md) | Effect adapter in the front-end (registry and lowering) | adapters | L | normal | T-P5-01, T-P0-09 |
| [T-P5-03a](tasks/T-P5-03a-effect-lean-model.md) | `TsLean.Lib.Effect` Lean model and spec lemmas | adapters | L | normal | T-P5-01, T-P1-09 |
| [T-P5-03b](tasks/T-P5-03b-effect-translate.md) | Translator Effect adapter and corpus regeneration | adapters | M | normal | T-P5-02, T-P5-03a, T-P2-09, T-P3-08 |
| [T-P5-03c](tasks/T-P5-03c-effect-drt.md) | DRT support for Effect functions | adapters | M | normal | T-P5-02, T-P4-05 |
| [T-P5-04a](tasks/T-P5-04a-effect-proof-port-a.md) | Effect proof port: ClassServicePort, ServicePort, PaymentPort, SignatureHistory | adapters | M | normal | T-P5-03b |
| [T-P5-04b](tasks/T-P5-04b-effect-proof-port-b.md) | Effect proof port: PaymentIdempotency, AuthorizationSafety, DecisionsFailClosed | adapters | M | normal | T-P5-03b |
| [T-P5-04c](tasks/T-P5-04c-effect-proof-port-c.md) | Effect proof port: LedgerAccounting, TransferSafety | adapters | M | normal | T-P5-03b |
| [T-P5-04d](tasks/T-P5-04d-effect-proof-port-d.md) | Effect proof port: SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening | adapters | M | normal | T-P5-03b |
| [T-P5-04e](tasks/T-P5-04e-effect-proof-port-e.md) | Effect proof port: CrossModuleTaggedError, TaggedDataUnion, MatcherUnion | adapters | L | normal | T-P5-03b |
| [T-P5-05](tasks/T-P5-05-async-adapter.md) | Promise/async adapter (sequential semantics) | adapters | M | normal | T-P3-06, T-P2-06, T-P4-05, T-P2-10, T-P5-01 |
| [T-P5-06](tasks/T-P5-06-json-adapter.md) | JSON adapter | adapters | M | normal | T-P1-08, T-P3-04, T-P4-05, T-P2-10 |
| [T-P5-07](tasks/T-P5-07-schema-inputs.md) | Effect Schema as input domains (DRT arbitraries and assumption discharge) | adapters | M | normal | T-P5-02, T-P4-03, T-P4-05 |
| [T-P5-08](tasks/T-P5-08-p508-normative.md) | Normative layer for ADR-EL-016 | adapters | S | normal | T-P5-04a |
| [T-P5-EXIT](tasks/T-P5-EXIT-p5-exit.md) | P5 exit: adapters, Effect proof port, ADR-EL-016 Accepted | adapters | S | normal | T-P5-04a, T-P5-04b, T-P5-04c, T-P5-04d, T-P5-04e, T-P5-03c, T-P5-05, T-P5-06, T-P5-07, T-P5-08, T-P3-EXIT, T-P4-EXIT |
