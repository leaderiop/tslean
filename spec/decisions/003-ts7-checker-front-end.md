# ADR-EL-003: The front-end uses the TypeScript 7 checker API behind a single adapter module; tsgoparse is retired
> **Status:** Accepted — accepted at the P0 exit (CCR-EL-130, `.plan/reports/P0-exit.md`).
> **Date:** 2026-09-26
> **Extracted-from:** [Front-end recommendation](../../.research/03-recommendation.md) and [EV-06/EV-19](../../.research/evidence/EVIDENCE-LOG.md#ev-06-front-end-performance-today-vs-the-ts-7-api)
> **Change:** CCR-EL-092

## Context

The current Go shim calls only the TypeScript parser and serializes an untyped positional tree. The extractor therefore reimplements imports, symbol binding, narrowing, and type inference with string kinds, child indices, and name-text comparisons. It also depends on an unpinned sibling TypeScript checkout and produces byte offsets that already caused a source-position defect ([current pipeline](../../.research/01-current-pipeline.md)).

The npm-pinned TypeScript 7 API exposes the official Program, Checker, typed AST, semantic diagnostics, UTF-16 positions, and batched symbol/type queries. It processed all 47 fixtures with types and diagnostics in 216 ms (EV-06), and a real 11.6 kLOC project in about 0.69 seconds with every identifier typed and symbol-resolved ([EV-19](../../.research/evidence/EVIDENCE-LOG.md#ev-19-ts-7-checker-api-at-real-project-scale-qadi-core)). The API is marked unstable, so its surface must not leak through the rest of the system.

## Decision

`@ts-lean/front` uses the pinned TypeScript 7 native API (`typescript/unstable/sync` and `typescript/unstable/ast`) for parsing, binding, checking, module resolution, and source positions. All direct TypeScript imports and API-shape adaptation live in `packages/front/src/tsapi.ts`. Callers receive project-owned values rather than TypeScript API objects. Checker requests are batched where supported, and the API process is closed in `finally`.

```ts
type CheckedProject = {
  readonly files: ReadonlyArray<CheckedSourceFile>
  readonly diagnostics: ReadonlyArray<FrontDiagnostic>
}

// tsapi.ts owns API construction, snapshots, batching, and close().
```

The exact TypeScript version is lockfile-pinned. Goldens and a canary detect API or checker drift. `tools/tsgoparse`, its build script, the sibling checkout dependency, and byte-offset repair are retired after the new front-end reaches parity.

## Alternatives considered

- **Extend tsgoparse to serialize binder and checker data.** This lost because it retains the out-of-tree Go build and adds a bespoke semantic serialization layer where the native API already exists.
- **Adopt oxc, swc, Babel, or tree-sitter.** This lost because none provides the official TypeScript checker semantics; using one would add a second parser while still requiring TypeScript for types.
- **Expose TypeScript AST and Checker objects directly to every package.** This lost because the unstable API would couple the translator and analyzers to each TypeScript release.

## Consequences

**Positive**: the front-end uses the same semantic model as the compiler, removes hand-written binding/type logic, gets typed AST fields and correct UTF-16 positions, and removes the unpinned Go binary.

**Negative**: the native API is explicitly unstable and IPC calls require batching and lifecycle discipline.

**Trade-off accepted**: one adapter package absorbs TypeScript release churn in exchange for compiler-faithful types and symbols throughout extraction.
