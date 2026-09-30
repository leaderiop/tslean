# TsLean P0 — the extract pipeline: workspace, checker adapter, TSIR contract, origin recognition, type-valid input

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-BEH-002 |
> | Revision | 1.1 |
> | Effective Date | 2026-09-28 |
> | Status | Effective — normative behavior specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.1 (2026-09-30): BEH-EL-007 names the accepted version range instead of the single `tsir/0` spelling: producers write `tsir/0.1`, readers accept exactly `tsir/0.1` and `tsir/0` and refuse other versions and unknown keys (EL-COMP-005 §8, CCR-EL-161). |
> | Change History | 1.0 (2026-09-28): BEH-EL-005..009 give ADR-EL-002/003/004/005/006 their normative statements, invariants, and enforcement rows (CCR-EL-127). |

The P0 half of the pipeline — `@ts-lean/front`, `@ts-lean/tsir`, `@ts-lean/cli`
— is the first strangler-fig increment (ARCHITECTURE §5). These behaviors are
the preconditions for accepting ADR-EL-002..006 at P0 exit (harness CC-P3,
template T-5): each names its invariant, its enforcing gate, and its
acceptance scenario where one exists.

## BEH-EL-005: Workspace layout — packages and Lean libraries

> **Invariant:** [INV-EL-006](../invariants.md#inv-el-006-workspace-boundaries-hold)
> **See:** [ADR-EL-002](../decisions/002-workspace-package-layout.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Every pipeline stage SHALL live in exactly one workspace package
  (@ts-lean/tsir, front, translate, drt, smt, cli) or Lean library
  (TsLean, TsLeanCorpus, TsLeanProofs), declared in the root pnpm workspace.
REQUIREMENT: Packages SHALL depend on each other only through declared
  `workspace:*` dependencies; the Lean libraries SHALL NOT import from any
  package.
RECOMMENDED: A stage's public surface is re-exported from its package index;
  deeper paths are implementation.
```

The layout is what makes the strangler-fig steps independent: the legacy
`src/cli.ts` chain and the new packages coexist until P7 cutover without
sharing modules.

## BEH-EL-006: TS7 checker behind one adapter

> **Invariant:** [INV-EL-007](../invariants.md#inv-el-007-one-typescript-api-import-surface)
> **See:** [ADR-EL-003](../decisions/003-ts7-checker-front-end.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The unstable TypeScript 7 API (`typescript`,
  `typescript/unstable/*`) SHALL be imported only by
  `packages/front/src/tsapi.ts` and the workspace's ambient declaration
  stubs (`*.d.ts`).
REQUIREMENT: The checker SHALL be reachable only through `withApi` /
  `withProject`, which release tsgo on every exit path.
RECOMMENDED: Front-end modules receive `Checker`/`Program`/`SourceFile`
  handles; they never construct API objects themselves.
```

## BEH-EL-007: TSIR is a versioned, validated, deterministic contract

> **Invariant:** [INV-EL-008](../invariants.md#inv-el-008-tsir-artifacts-validate-and-are-deterministic)
> **See:** [ADR-EL-004](../decisions/004-tsir-versioned-contract.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Every TSIR artifact SHALL validate against the Effect Schema
  definition in @ts-lean/tsir and SHALL carry `schemaVersion: "tsir/0.1"`;
  readers SHALL accept exactly the range of EL-COMP-005 §8 (`tsir/0.1`,
  `tsir/0`), SHALL reject other versions with a clear error, and SHALL
  reject a key the schema does not declare instead of dropping it.
REQUIREMENT: Extraction and serialization SHALL be deterministic: the same
  input yields byte-identical canonical JSON across processes.
RECOMMENDED: Serializers write one canonical file per module plus a program
  index; advisory diagnostics never enter recorded artifacts.
```

## BEH-EL-008: Library constructs are recognized by declaration origin

> **Invariant:** [INV-EL-009](../invariants.md#inv-el-009-recognition-flows-only-through-origin)
> **See:** [ADR-EL-005](../decisions/005-recognize-by-declaration-origin.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Library recognition SHALL resolve a reference to its
  declaration's origin (local, package, or lib) and consult the library
  registry through that Origin — never by matching identifier text,
  import spellings, or idiom names.
REQUIREMENT: Renaming an import SHALL NOT change recognition: a renamed
  import of a registered construct resolves to the same Origin.
RECOMMENDED: Origin-bearing records (externals, opaque types) carry the
  resolved Origin so downstream lanes can re-derive the decision.
```

## BEH-EL-009: Only type-valid input is verified

> **Invariant:** [INV-EL-010](../invariants.md#inv-el-010-extracted-input-is-type-valid)
> **See:** [ADR-EL-006](../decisions/006-type-valid-input-only.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Error-category TypeScript diagnostics SHALL refuse the
  affected input; the fixture type baseline SHALL stay empty.
REQUIREMENT: `strict` (and the required strictness options) SHALL be part
  of every verified project's configuration.
REQUIREMENT: Plugin suggestions and other advisories SHALL be recorded but
  SHALL never change a verdict or enter a recorded artifact.
RECOMMENDED: Refusals carry a registered TSL-E code, a located span, and a
  remediation hint.
```
