---
id: T-P6-78
title: "A located realm reliance of a declaration is lost from the verify report when an earlier module declares the same name: both locate the id `a:realm.<k>.<name>.<n>`"
phase: P6
lane: evidence
status: in-progress
owner: wf122-impl-T-P6-78
claimed_at: 2026-12-22T03:10Z
size: S
priority: critical-path
depends_on: [T-P6-59]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-355                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-78 — Located reliances of same-named declarations in the verify report

> **Status:** `in-progress` · **Size:** S · **Lane:** evidence · **Priority:** critical-path
> **Depends on:** [T-P6-59](T-P6-59-realm-reliance-census-column.md) (edits the same file; its count is already by declaration)
> **Filed by:** wf121-impl-T-P6-59 (found while testing the realm-reliance count, 2026-12-22).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

Every declaration row, every theorem's `assumptions` and the register of a `tsl-report/1` carry every located realm reliance of the declaration, whatever other modules name their declarations.

## Why

A located reliance id is `a:realm.<6|7|8>.<name>.<n>` with `<name>` the declaration's name and no module (`packages/front/src/extract.ts`). Two modules that each declare `at` both locate `a:realm.7.at.1`. `assembleReport` (`packages/cli/src/commands/verify.ts`) looks the id up with `ctx.manifest.realmReliances.find((r) => r.id === a.id)`, so for the second module it gets the first module's declaration, and no row of the second module matches it.

Reproduced on `main` at 587e3202b's `verify.ts` with `a.ts` and `b.ts`, each `export function at(d: Date): number { return d.getTime() }`, through `ts-lean verify --project`: `v:a.ts#at` lists `a:realm.7.at.1`, `v:b.ts#at` lists only the module-wide `a:realm.7`, and the register entry has `decls: ["v:a.ts#at"]`. A theorem about `v:b.ts#at` would omit a trust point it rests on. The committed corpus manifest has no such collision today (2 reliances, distinct ids), so its digest shows nothing.

## Read first

- `packages/cli/src/commands/verify.ts` `assembleReport`, "The assumption register"
- `packages/front/src/extract.ts`, the `realmReliances` records and their ids
- `spec/components/013-tsl-report.md` §4

## Instructions

1. Resolve a reliance by id and module (the record whose `decl` is in the module being read), so each module's declaration gets its own.
2. Two declarations then share one register entry, whose `statement` and `source` are the first one's. Decide whether the entry must be split (a module-qualified register id) and state the rule in EL-COMP-013 §4. Changing the TSIR id itself is a front-end change with golden fallout: if it is needed, amend `touches` first (PROTOCOL §6.3).
3. Check the other per-declaration ids that carry a bare name (`a:exact.<fn>.<param>`, `a:realm.4.<name>`, `a:effect.sequential.<name>`) for the same loss and record the result.

## Acceptance criteria

- [ ] two modules with a same-named reliant declaration: each row, the register and a theorem about the second one carry the reliance — `npx vitest run packages/cli/test/reliance-id-collision.test.ts` → exit 0
- [ ] the corpus report digest is unchanged, or every change is explained — `npx vitest run packages/cli/test/verify.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The realm-reliance count (`realmReliance`, `packages/cli/src/tsl-c3.ts`) reads the manifest's records by declaration and is not affected; do not derive it from the register.

## Out of scope

- The realm-reliance count and TSL-C3.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
