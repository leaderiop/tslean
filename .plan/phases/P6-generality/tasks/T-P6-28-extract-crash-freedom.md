---
id: T-P6-28
title: "`ts-lean extract` crashes with an uncaught SchemaError (Declaration id) on badrap/valita@87b62bb instead of a located refusal: fix it, keep a regression fixture, and add a crash-freedom test over the generality corpus"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/front/src/**"
  - "packages/front/test/**"
  - "packages/cli/test/**"
  - "fixtures/README.md"
  - "THIRD_PARTY_NOTICES.md"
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
