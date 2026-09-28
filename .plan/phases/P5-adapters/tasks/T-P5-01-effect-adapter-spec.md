---
id: T-P5-01
title: "Effect adapter semantics spec"
phase: P5
lane: adapters
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T12:40Z
ccr: CCR-EL-140
size: M
priority: normal
depends_on: [T-P2-06, T-M0-10c]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "spec/components/001-effect-adapter-matrix.md"
kpis: []
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-01 — Effect adapter semantics spec

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md), [T-M0-10c](../../M0-stabilize/tasks/T-M0-10c-adrs-batch-c.md)
> **Unblocks:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P5-05](T-P5-05-async-adapter.md), [T-P5-03a](T-P5-03a-effect-lean-model.md)

## Goal

`spec/components/011-effect-adapter.md` defines the Lean meaning of the supported Effect surface: `Effect<A, E, R>` ↦ `EffM R E A := R → JsResult (EffFault E) A` (typed failures `E` vs defects), `Effect.gen` blocks with `yield*` binds, `succeed`/`fail`/`sync`/`map`/`flatMap`/`catchTag`/`orElse`/`either`/`option`, `Context.Service` ports as fields of the `R` record (generalizing the legacy svc-0), `Layer.succeed` as DI wiring (not verified; an ASSUMED binding), `Data.TaggedError`/`Data.TaggedClass` as union variants, `Schema` values as type-level definitions plus decode boundaries (ASSUMED unless validated), and sequential semantics only (no fibers, no concurrency) as an explicit assumption.

## Why

The legacy pipeline hard-codes Effect in the core (`src/effect-adapter.ts`, svc-0, gen-as-identity). Generality requires Effect to be one adapter among others (ADR-EL-016), with its semantics written down.

## Read first

- `src/effect-adapter.ts`, `spec/components/001-effect-adapter-matrix.md`
- `src/elir.ts` header (svc-0 dialect)
- Effect 4 RC docs/types in `node_modules/effect/dist/*.d.ts`

## Deliverables

- spec 011 + the matrix doc updated + a CCR row

## Instructions

1. List every Effect API used by the 15 fixtures (`grep -ho "Effect\.[a-zA-Z]*\|Schema\.[a-zA-Z]*\|Data\.[a-zA-Z]*\|Context\.[a-zA-Z]*\|Layer\.[a-zA-Z]*" fixtures/apps/*.ts | sort | uniq -c`) and make sure each has a row: modelled, opaque, or refused.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] the API usage list is fully covered (in the doc's table)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Effect 4 is an RC. Key the model on declaration origin + export name, and record the version range.

## Out of scope

- Fibers, Scope/resources, Streams (refused; a later adapter version)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T13:10Z · omp-lean-p1-06 · in-progress -> review
- Did: `spec/components/011-effect-adapter.md` (new, EL-COMP-011 revision 1.0) — the
  normative Effect adapter semantics per ADR-EL-016: §1 version governance (origin +
  export-name keyed, Effect major 4 incl. the RC line, corpus pin 4.0.0-rc.117, E050
  policy, RC-scoped semantics); §2 the carrier `Effect<A, E, R>` ↦
  `EffM R E A := R → JsResult (EffFault E) A` with the typed-failure/defect channel
  split, `R` as the services record, the one-type-argument `E = never` → `Empty`
  rule; §3 `Effect.gen` blocks as `yield*` binds with the generalized immediate-yield
  restriction; §4 the combinator surface (succeed/fail/sync/map/flatMap/catchTag/
  orElse/either/option — each with its Lean meaning, typed-failure catches only);
  §5 `Context.Service` ports as `R` record fields (generalizing the legacy svc-0
  `Ports`), `Context.GenericTag` as the recognized legacy spelling,
  `Layer.succeed` as recognized-never-verified DI wiring (ASSUMED contract; proofs
  quantify over `R`), `Layer.Layer` as an opaque assembly type, and the T-P1-17
  classified `Context.Tag` disposition; §6 `Data.TaggedError`/`TaggedClass`/`Class`
  as union variants and `Schema.*` as type-level definitions with ASSUMED decode
  boundaries; §7 the verbatim sequential-only assumption (no fibers/concurrency/
  Scope/Streams; `Effect.all` over a tuple with default options is the accepted
  sequential spelling); §8 the FULL fixture API census — 28 APIs plus one
  import-path artifact (`Layer.ts`), every row modelled/opaque/refused with section
  pointers, plus the no-fixture-yet combinator rows and the refused-on-first-use
  list; §9 the refusal posture and the recognition(meaning authority split.
  `spec/components/001-effect-adapter-matrix.md` — revision 1.1: the semantics
  pointer and the division of authority (matrix governs recognition, 011 governs
  meaning). `spec/components/index.yaml` — EL-COMP-011 registered.
  `spec/README.md` — CCR-EL-140 at revision 1.142.
- Acceptance: spec gates exit 0 (check-registries 5 OK; check-links 176 active links
  OK; check-ccr 137 registered / 137 cited, coverage OK); the API usage list is fully
  covered — the census command from the task Instructions run on this branch yields 29
  distinct matches; 28 are API rows in §8 and 1 (`Layer.ts`) is identified as
  import-path text, not an API; `pnpm check` exit 0 (plan lint 157 tasks, front
  hygiene, tsc clean, goldens byte-identical, 0 undeclared assumptions); diff confined
  to the four touched spec files + the task file.
- Evidence: branch `tsl/T-P5-01-effect-adapter` @ the review flip; commit "Effect
  adapter semantics spec 011 ..." + the in-progress and review flips.
- Deviations: the README revision row is 1.142 (main's actual high-water at rebase was
  1.141, not the 1.142 estimate in the dispatch — recomputed from the branch state per
  the renumber rule). The census's `Layer.ts` match is classified as import-path text
  rather than invented as an API row; the row exists in §8 with that disposition so
  the coverage claim stays total.
- Open: none.
- Next: T-P5-02 (front recognition) and T-P5-03a (the Lean model) implement 011's rows;
  T-P5-05 (async) extends the carrier.
