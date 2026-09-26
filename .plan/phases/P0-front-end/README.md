# P0 — Front-end on the TS 7 checker → TSIR v0

> **Goal:** `@ts-lean/front` reads any TypeScript project through the official TS 7 checker (`typescript/unstable/sync`) and emits **TSIR v0**: typed, name-resolved, control-flow-preserving, versioned JSON, with located refusals (`TSL-E###`) for everything it can't represent. The legacy parse bridge also moves onto the TS 7 API, which retires the Go `tsgoparse` binary.
>
> **Evidence this is feasible:** EV-06 (216 ms for 47 fixtures with types), EV-18 (declaration origin), EV-19 (0.69 s for qadi core, 10.7k identifiers typed), EV-20 (the diagnostic-category pitfall).

## Entry criteria
T-M0-11 done (workspace). T-M0-04 done (`fixtures/tsconfig.json`). ADR-EL-003/003/004/005/017 authored (Proposed).

## Exit gate
[KPI-GATES › P0 exit](../../KPI-GATES.md#p0-exit-t-p0-exit-front-end): TSL-S1 = 100 %, TSL-M3 = 0, TSL-M4 = 0, TSL-S6 = 100 %, parity report complete.

## Design anchors
- IR shape: [reference/TSIR-v0-outline.md](../../reference/TSIR-v0-outline.md) → normative `spec/components/005-tsir-v0.md` (T-P0-01).
- API usage: [reference/TS7-API-cookbook.md](../../reference/TS7-API-cookbook.md).
- Only `packages/front/src/tsapi.ts` imports `typescript/unstable/*`.

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P0-01](tasks/T-P0-01-tsir-schema.md) | TSIR v0 schema package and normative spec | front | L | critical-path | T-M0-11, T-M0-10a |
| [T-P0-02](tasks/T-P0-02-diagnostics-spans.md) | Diagnostics, spans, the TS-API adapter stub and the TSL-E code registry | front | S | critical-path | T-P0-01 |
| [T-P0-03](tasks/T-P0-03-project-loader.md) | TS 7 API adapter and project loader with the type-validity gate | front | M | critical-path | T-P0-02, T-M0-04 |
| [T-P0-04](tasks/T-P0-04-origin-registry.md) | Declaration-origin resolver and library model registry | front | M | critical-path | T-P0-03 |
| [T-P0-05](tasks/T-P0-05-type-mapper.md) | Type mapper: checker types → TsirType | front | L | critical-path | T-P0-04 |
| [T-P0-06](tasks/T-P0-06-lower-expressions.md) | Lowering: expressions | front | L | critical-path | T-P0-05 |
| [T-P0-07](tasks/T-P0-07-lower-statements.md) | Lowering: statements and control flow | front | L | critical-path | T-P0-06 |
| [T-P0-08](tasks/T-P0-08-lower-functions-modules.md) | Lowering: functions, modules, constants and externals | front | M | critical-path | T-P0-07 |
| [T-P0-09](tasks/T-P0-09-lower-generators.md) | Lowering: generator blocks and registered library blocks | front | M | normal | T-P0-08 |
| [T-P0-10](tasks/T-P0-10-effects-trust.md) | Effect summary and trust annotator | front | M | normal | T-P0-08 |
| [T-P0-11](tasks/T-P0-11-tsir-serialize-determinism.md) | TSIR serializer, content hash and determinism gate | front | S | critical-path | T-P0-08, T-M0-09 |
| [T-P0-12](tasks/T-P0-12-cli-extract.md) | `ts-lean extract` CLI | front | S | normal | T-P0-11, T-P0-10 |
| [T-P0-13](tasks/T-P0-13-census-v2.md) | Census v2 and front-end benchmarks | front | M | normal | T-P0-12, T-P0-19 |
| [T-P0-14](tasks/T-P0-14-corpus-parity.md) | Corpus TSIR goldens and the parity report | front | M | normal | T-P0-12, T-P0-09, T-P0-19 |
| [T-P0-15](tasks/T-P0-15-legacy-bridge-ts7.md) | Move the legacy parse bridge onto the TS 7 API; retire tsgoparse | legacy | L | normal | T-M0-02, T-M0-14 |
| [T-P0-16](tasks/T-P0-16-bdd-extract.md) | BDD scenarios for `ts-lean extract` | front | S | normal | T-P0-12 |
| [T-P0-17](tasks/T-P0-17-ts-canary.md) | TypeScript 7.x canary | front | S | normal | T-P0-14 |
| [T-P0-18](tasks/T-P0-18-thrown-types.md) | Thrown-type unions, catch policy and built-in throws | front | M | normal | T-P0-07, T-P0-10 |
| [T-P0-19](tasks/T-P0-19-monomorphization.md) | Generic monomorphization | front | M | normal | T-P0-08, T-P0-18 |
| [T-P0-20](tasks/T-P0-20-assumption-lint.md) | Assumption-completeness lint (TSL-S4) | front | S | normal | T-P0-10 |
| [T-P0-21](tasks/T-P0-21-construct-coverage.md) | Construct-coverage table (TSL-C4) | front | M | normal | T-P0-08 |
| [T-P0-22](tasks/T-P0-22-p0-normative.md) | Normative layer for P0 ADRs (behaviours, invariants, traceability) | front | M | normal | T-P0-14, T-P0-16 |
| [T-P0-EXIT](tasks/T-P0-EXIT-p0-exit.md) | P0 exit: gates, front-end hygiene check, ADRs Accepted | front | S | normal | T-P0-13, T-P0-14, T-P0-15, T-P0-16, T-P0-17, T-P0-18, T-P0-20, T-P0-21, T-P0-22, T-M0-EXIT |
