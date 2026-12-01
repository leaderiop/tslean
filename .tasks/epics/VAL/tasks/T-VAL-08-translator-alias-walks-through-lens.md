---
id: T-VAL-08
title: "The translator's alias-chain walks read declarations through the lens; the alias deletion check is restated as an allowlist"
phase: VAL
lane: translate
status: in-progress
owner: wf23-impl-T-VAL-08
claimed_at: 2026-12-01T14:16:26Z
size: M
priority: normal
depends_on: [T-VAL-05, T-VAL-07, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-CHK-25, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-OUT-14, T-OUT-23, T-P5-10, T-P2-36]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/test/alias-lens.test.ts"
kpis: []
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-10]
findings: [C04.9]
fulfils: []
relates: [T-VAL-04, T-SRC-05, T-VAL-EXIT]
---

# T-VAL-08 — The translator's alias-chain walks read declarations through the lens

> **Filed under PROTOCOL §6.5** by the T-VAL-EXIT implementer (`[impl-val-exit]`), from the exit measurement of 2026-10-11 on `main` `f83f54bd`.

## Goal
`packages/tsir/src/decls.ts` is the only code that follows an alias chain. Every place in `packages/translate/src` that today walks `decl.k === "alias"` with its own `seen` set, `stack` or `aliases` set to reach a target reads it through the lens (`typeTable(...).resolve`, `unaliased`, `resolveDecl`) instead. The walks that are not chain resolution (they dispatch on the kind of a declaration they emit) stay, are listed in the handoff with the reason, and form the allowlist the exit check reads.

## Why
T-VAL-EXIT criterion 6 (`rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → no match outside `decls.ts`) is NOT met on `main`. drt, smt and cli are clean (T-VAL-04). The translator was excluded from T-VAL-04 ("`oracle.ts#resolveAlias` is the translator's and goes in T-VAL-05"); T-VAL-05 removed `resolveAlias` (criterion 5 of the exit holds) but six other alias-aware walks remain, found by the exit's `rg`:

| Site | What it does |
|---|---|
| `oracle.ts:223` `foreignCodecOwners` | follows `decl.target` through aliases with a `seen` set to collect the modules whose `<Module>.Codec` an oracle entry uses (on the value path) |
| `expr.ts:1083` `stringPart` | follows an alias target with an `aliases` set to find the string part of a `toString` argument |
| `shapes.ts:96` `derivable` | follows an alias with a `seen` set to decide whether `deriving` can see through the type |
| `convert.ts:125` `refLean` | follows an alias with a `stack` to the Lean key of the target |
| `program.ts:305` `mentionsFunction` | follows an alias with a `seen` set to find a function type |
| `type-decls.ts:130,145,174,198` `aliases`, `reachesAlias`, `expandAliases` | emission of alias declarations as abbreviations and the expansion of an alias that sits on a `mutual` cycle (a declaration-graph walk) |
| `program.ts:285` `typeParts` | names the parts of each declaration kind (a kind dispatch) |

D-10 §1 states one alias resolver. These walks differ from the lens in cycle handling (each invents its own `seen`/`stack`), which is the defect C04.3 named for the other packages.

## Findings addressed
- C04.9: closed.

## Decision
- D-10 §1 (one declaration lens, which VAL consumes) and D-04 (C04.3, "one alias resolver").

## Read first
- `packages/tsir/src/decls.ts` (the lens: `typeTable`, `resolve`, `unaliased`, `resolveDecl`, the `alias-cycle` reason).
- The six sites above; `packages/translate/test/` for the tests that pin each (`oracle.test.ts`, `fresh-shapes.test.ts`, `type-decls*.test.ts`).
- T-VAL-04's handoff entry (deviation 2): the precedent for a declaration-graph walk that is a kind switch, not a chain resolver.

## Deliverables
- `oracle.ts`, `expr.ts`, `shapes.ts`, `convert.ts`, `program.ts`: each chain-resolving walk calls the lens. An alias cycle keeps the behaviour it has today (the walk stops and the caller refuses or falls back as it does now); the lens names it `alias-cycle` and the caller maps that to the existing outcome, never to an error.
- `type-decls.ts`, `program.ts#typeParts`: either converted, or kept as kind dispatch with a one-line comment saying why the lens does not apply (the alias is the declaration being emitted, not a reference being resolved).
- `packages/translate/test/alias-lens.test.ts`: one table, one row per converted site, each over a chain of length 3, an alias cycle, an alias of a record and an alias of a container; each row compared with the output on `main` before the change (recorded in the handoff).
- The handoff lists the final allowlist: every remaining `k === "alias"` in the four packages, with file, line and reason.

## Instructions
1. Run the exit's `rg` and record the hits before changing anything.
2. Convert the five chain walks one at a time; after each, `pnpm vitest run packages/translate`.
3. Decide `type-decls.ts` and `typeParts` as in Deliverables.
4. Regenerate nothing by hand; run the five `scripts/gen-*.mjs --check` (the corpus must be byte-identical: this task changes no output).

## Tests replaced (deleted / moved)
- **New at the interface:** `alias-lens.test.ts`.
- **Deleted as waste:** none expected; a test that pinned a private `seen`/`stack` behaviour is rewritten over the lens and listed.
- **Kept unchanged (regression guards):** the DRT `pr` gate, `gen-corpus-lean --check`, `oracle.test.ts` conformance, `fresh-shapes.test.ts`.

## Acceptance criteria
- [ ] `rg -n 'decl\??\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → only the allowlist recorded in the handoff (every hit is a declaration-kind dispatch, none resolves a reference).
- [ ] `rg -n 'seen|stack|aliases' ` over the converted functions shows no private alias set (read the diff).
- [ ] `pnpm vitest run packages/translate packages/tsir/test/decls.test.ts` passes.
- [ ] Mutation: replacing the lens call in each converted site with the old walk's cycle behaviour reversed fails `alias-lens.test.ts` by row name (at least 10 mutations recorded).
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and the other four `gen-*.mjs --check` → exit 0, no file changes.
- [ ] `pnpm check` exits 0; `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- `foreignCodecOwners` collects owners of records and unions through `referencedTypes`; keep the order of `out` (the oracle's imports are emitted in it).
- `stringPart` and `refLean` stop on a cycle without an error today; keep it.

## Out of scope
- The front end's alias walks (T-SRC-02, T-SRC-05, done).
- Changing `decls.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
