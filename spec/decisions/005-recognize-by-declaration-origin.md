# ADR-EL-005: Library constructs are recognized by declaration origin, never by name text
> **Status:** Accepted — accepted at the P0 exit (CCR-EL-130, `.plan/reports/P0-exit.md`).
> **Date:** 2026-09-26
> **Extracted-from:** [EV-18](../../.research/evidence/EVIDENCE-LOG.md#ev-18-declaration-origin-is-available-from-the-ts-7-api-replaces-name-guessing)
> **Change:** CCR-EL-092

## Context

The legacy extractor recognizes library operations through source text such as `Effect.gen`. This misses aliases and re-exports and can misclassify a local object that happens to use the same name. Such a false match is a semantic error: the extractor applies a trusted library model to code that did not come from that library.

The TypeScript 7 checker resolves aliased imports to declarations. EV-18 confirmed that a renamed `effect` import, an `effect/Array` namespace import, and a local `Effect.gen` look-alike have distinct declaration paths, including through alias resolution.

## Decision

Library recognition starts from the checker symbol at the relevant node, resolves aliases with `getAliasedSymbol`, and classifies the canonical declaration origin as package plus exported module plus declaration. Registry keys use that resolved identity, not the spelling at the call site.

```text
effect:effect#gen          -> Effect.gen model
effect:effect/Array#map    -> Effect Array.map model
user:src/example.ts#gen    -> not a library construct
```

Package detection normalizes path case and separators and derives package boundaries from resolved source files/package metadata rather than substring matching. An aliased or re-exported genuine symbol matches; a shadowed or structurally similar local symbol does not. If origin cannot be resolved unambiguously, the front-end refuses with a located diagnostic rather than guessing.

## Alternatives considered

- **Match callee/property text such as `Effect.gen`.** This lost because aliases produce false negatives and local look-alikes produce false positives.
- **Track import statements and accepted local aliases manually.** This lost because it must reproduce re-export chains, path mapping, package exports, and shadowing already handled by the checker.
- **Recognize a library operation by type shape alone.** This lost because unrelated APIs can share a compatible structural type; a library model is justified by implementation identity and contract, not shape alone.

## Consequences

**Positive**: aliases and re-exports work without special cases; shadowing is safe; adapters have a stable, auditable identity key.

**Negative**: registry matching depends on checker symbol/declaration APIs and must normalize platform-specific paths carefully.

**Trade-off accepted**: origin resolution adds adapter complexity but prevents applying trusted semantics to an unrelated function with a familiar name.
