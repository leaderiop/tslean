---
id: T-P6-28
title: "`ts-lean extract` crashes with an uncaught SchemaError (Declaration id) on badrap/valita@87b62bb instead of a located refusal: fix it, keep a regression fixture, and add a crash-freedom test over the generality corpus"
phase: P6
lane: front
status: in-progress
owner: wf18-impl-T-P6-28
claimed_at: "2026-12-01T05:38:46Z"
size: M
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/front/test/instance-id-schema.test.ts"
  - "packages/front/test/fixtures/instance-id-schema/**"
  - "packages/front/src/mono.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/valita-instance-id.test.ts"
  - "packages/front/test/fixtures/valita-instance-id/**"
  - "packages/cli/test/extract-crash-freedom.test.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "THIRD_PARTY_NOTICES.md"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3, TSL-C5]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-28 — Extract crash freedom (valita regression)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (the crash-freedom test runs over the re-admitted corpus)
> **Filed by:** wf17-plan-H14 (H-14 plan change 5), from the P6 judge panel's candidate measurement (D-13 §5).
> **Unblocks:** [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`ts-lean extract` never ends in an uncaught exception on strict-clean TypeScript: the valita input that crashes today yields located refusals (or extractions), and a test proves crash freedom over every committed generality library.

## Why

On `badrap/valita@87b62bb6` (MIT, 2,451 lines, `tsc` strict exit 0) `ts-lean extract --json` crashed with an uncaught `SchemaError: Expected <Declaration> at ["modules"][0]["functions"][0]["id"]`: the front end built a declaration id the TSIR schema rejects, and the whole project produced nothing. The census counts what extract reports, so a crash on unseen strict TypeScript makes the census untrustworthy (H-14 open risk).

**Diagnosis (wf-plan-p628, 2026-12-01, main `0a7d7267`).** The rejected id is a monomorphic instance id with two `#`: valita's `function dedup<T>(arr: T[]): T[]` (src/index.ts:1758), called at a declared type, becomes `v:<rel>/src/index.ts#dedup__ref(t:<rel>/src/index.ts#EnumArrayBigintBooleanNullNumberObjectStringUndefined)`. `isPathId` (`packages/tsir/src/schema.ts`) accepts exactly one `#`, so `decodeTsirProgram` in `packages/front/src/write.ts` throws. The cause is `encodeTypeInstance` in `packages/front/src/mono.ts:357-358` (``case "ref": return `ref(${type.decl})` ``), which copies the type id, `#` included, into the instance key. `planMonomorphization` then builds the id as `` `v:${generic.rel}#${generic.name}__${key}` `` (`mono.ts:501` and `:533`). Minimal repro, 3 lines, strict, `nodenext`: `interface Box { readonly n: number }` / `function id<T>(x: T): T { return x }` / `export function f(b: Box): Box { return id(b) }` → `ts-lean extract --json` exit 1, `SchemaError: Expected <Declaration> at ["modules"][0]["functions"][0]["body"][0]["value"]["callee"]`, produced id `v:…/src/index.ts#id__ref(t:…/src/index.ts#Box)`. The front unit tests never decode, so they pass with these ids: `mono.test.ts:58` and `hardening.test.ts:37` pin `project__ref(t:…#Subject)` and `pickStep__ref(t:…#Plan)`, and must change with the encoding. Probe: in a scratch copy of `packages/front/src` (not committed), escaping the `#` in the `ref` case alone makes both the repro and the whole of valita decode (valita: 18 extracted, 117 refused, 2 type-only, 4 re-exports, no exception). No other front-end module is involved. The same defect is filed as [T-P0-65](../../P0-front-end/tasks/T-P0-65-instance-id-schema.md) (todo, found by a T-P3-15 probe). Whichever task lands first fixes `mono.ts`. If T-P0-65 is done first, this task adds only the valita fixture and the crash-freedom test.

## Read first

- the panel's clone `.tmp/p6dec/replace/valita` (scratch, may be gone: re-fetch `badrap/valita` at `87b62bb68c4cb221e49ecc496f24e6f9fd935371`, MIT) and its `tsconfig.ts-lean.json` (strict, `nodenext`)
- `packages/front/src` where declaration ids are built (`v:<file>#<name>`), and `packages/tsir/src/schema.ts` (the `DeclarationId` pattern)

## Deliverables

- the fix at the id construction (or a located refusal where no valid id exists), with a minimised regression fixture derived from valita under `packages/front/test/fixtures/` (MIT notice in `THIRD_PARTY_NOTICES.md`, provenance row in `fixtures/README.md`)
- a crash-freedom test: `extract` over every `fixtures/generality/*` library exits normally (refusals allowed, an uncaught exception or a non-zero exit other than a project refusal fails the test)

## Instructions

1. Reproduce on the pinned valita sources, minimise to the declaration that crashes, and record the minimised source and the id the front end produced in the handoff.
2. Fix the cause (an id the schema should accept is a schema bug only if spec 005 says so; otherwise the front end must produce a valid id or refuse with a registered code).
3. Run the same extract over the strict-clean candidate pool of D-13 §5 (`@std/semver`, `@std/datetime`, `@formkit/tempo`, valita, jsonc-parser) in scratch clones and list the result per library in the handoff; only the committed generality trees go in the test (no network in tests, §11 rule 5).

## Acceptance criteria


- [ ] (from T-P0-65, merged) the T-P0-65 probe (`export const idg = <T,>(x: T): T => x` called as `idg<Rule>(r)`, plus a generic instantiated at a union and at an array of records) extracts with `ts-lean extract --out` (exit 0), every instance id is a valid `DeclId` (encoding deterministic and injective, no `#` in the key), and `ts-lean translate --tsir` reads the output
- [ ] the minimised valita fixture extracts with located outcomes and no exception — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] the crash-freedom test over `fixtures/generality/*` → exit 0 (its file named in the handoff)
- [ ] the pool sweep (step 3) is in the handoff, one line per library
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A broad `try/catch` that turns the crash into a generic refusal hides the defect (see C09.51 / T-CHK-48: catch-alls catch the panic, not everything). Fix the id, or refuse with a specific code at the specific site.
- The crash-freedom test spawns the CLI per library: classify it in `SPAWNING_TESTS` if the vitest project rules require it.

## Out of scope

- Admitting valita to the corpus (D-13: zod stays)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T12:00Z · wf-plan-p628 · todo (plan amendment, PROTOCOL §6.3)
- Did: diagnosed the crash (see Why, "Diagnosis"): the instance key encodes a `ref` type argument with its `t:…#Name` id (`packages/front/src/mono.ts:357-358`), so the instance `DeclId` gets a second `#`. touches narrowed: `packages/front/src/**`, `packages/front/test/**`, `packages/cli/test/**` → `packages/front/src/mono.ts`, `packages/front/test/mono.test.ts`, `packages/front/test/hardening.test.ts` (both pin `__ref(t:…#…)` instance names), `packages/front/test/valita-instance-id.test.ts`, `packages/front/test/fixtures/valita-instance-id/**`, `packages/cli/test/extract-crash-freedom.test.ts` (spawns the CLI), `vitest.config.ts` (its `SPAWNING_TESTS` entry), `fixtures/README.md`, `THIRD_PARTY_NOTICES.md`.
- Next: start from the 3-line repro in Why. Encode the `ref` key without `#`, deterministically and injectively (T-P0-65 deliverable 1). Spec 005 does not define the instance key, so no spec change is needed. Coordinate with T-P0-65, which touches the same `mono.ts`. Scratch evidence is in `.tmp/p6dec/p628/` (`min/`, `dump.ts`, `run.ts`, a patched `front/` copy).

### 2026-12-01T04:53Z · orchestrator · todo (plan amendment, PROTOCOL §6.3)
- T-P0-65 merged into this task (same `mono.ts` defect): its deliverables (an injective, `#`-free instance key for every type argument; a decode test over a record, a union and an array of records) and its probe acceptance are added here; touches += T-P0-65's test file and fixture dir. T-P0-65 is dropped.
