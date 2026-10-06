---
id: T-BLT-19
title: "Fix the stale tsir/0.3 text: spec 005 §8.2 last sentence, the spec 013 report example, and state what a migrated document's contentHash means"
phase: BLT
lane: process
status: done
owner: impl-T-BLT-19
claimed_at: 2026-10-06T07:38Z
size: S
priority: normal
depends_on: [T-BLT-06, T-CLAIM-02, T-CLAIM-05, T-CHK-06]
human_gate: null
touches:
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "spec/components/index.yaml"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-204
decision: [D-03]
findings: [C03.6]
fulfils: []
relates: [T-BLT-06]
---

# T-BLT-19 — Stale `tsir/0.3` text and the migrated `contentHash`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-06 review, open items (b) and (d). T-BLT-06 is `done`. CCR-EL-204 is reserved at filing (greps of `spec/` and `.tasks`/`.plan` show 200 held by T-VAL-05, 201 and 202 used, 203 merged by T-BLT-06; T-TRK-17 makes reservations order-free).

## Goal
Spec text agrees with the shipped `tsir/0.3`: no sentence promises a future bump that has happened, the report example shows the version a current producer writes, and the `contentHash` of a document migrated from an older spelling is specified.

## Why
- `spec/components/005-tsir-v0.md` §8.2 still ends "The next additive change takes `tsir/0.3`…", but T-BLT-06 (CCR-EL-203) is that change.
- `spec/components/013-tsl-report.md:199` shows `"tsirSchemaVersion": "tsir/0.2", "tsirProducedVersion": "tsir/0.2"`; a current report says `tsir/0.3`.
- A `tsir/0.2` document read by `decodeTsirProgram` gains `form` on every ES `libCall`, so the decoded tree no longer hashes to its stored `contentHash` (T-BLT-06 deviation 3). Nothing in `src/` verifies the hash today.

## Findings addressed
- C03.6 (part): the documented contract of the recorded form.

## Decision
- **Gap 4 is decided here: DOCUMENT, do not re-hash.** `contentHash` identifies the document as its producer wrote it. Re-hashing at decode time would give one produced artifact two hashes (the stored one and a derived one) and make a 0.2 report's recorded hash unverifiable against its own bytes. Spec 005 states: a decoded document of an older spelling keeps the producer's `contentHash`; it is the hash of the older-spelling content, not a function of the decoded tree; a verifier that wants to check it hashes the source document before decoding (or compares `contentHash` only on `tsir/0.3` documents). This is a spec statement only; no code changes, and if a test or consumer is found that compares `contentHash(decoded)` with the stored hash on a migrated document, report it and file a follow-up rather than re-hashing.

## Read first
- `spec/components/005-tsir-v0.md` §1 (`contentHash`), §8.1, §8.2; `packages/tsir/src/canonical.ts`; the T-BLT-06 handoff (deviation 3).
- `spec/components/013-tsl-report.md:190-205`, and `grep -rn 'tsir/0\.2' spec` for any other stale example (not the version-history rows).

## Deliverables
- 005 §8.2: delete or replace the final "next additive change takes `tsir/0.3`" sentence (the next change is a new superseding decision, as §8.1 already says); add the `contentHash` rule in §1 or §8.2. Bump 005's revision and add its Change History row.
- 013: the example shows `tsir/0.3` in both fields, or reads them from `SCHEMA_VERSION` text; no other change.
- `spec/README.md` register row CCR-EL-204 and the `index.yaml` revision, as the CCR gates require.

## Interface
Documentation only.

## Instructions
1. `grep -rn 'tsir/0\.2' spec/components` and classify each hit (history, or a stale current-version claim). Fix only the stale ones.
2. Edit, bump revisions, add CCR-EL-204 row.
3. Run the three spec gates.

## Tests replaced (deleted / moved)
- None (documentation). If the report example is machine-checked, its test stays untouched and must pass.

## Acceptance criteria
- [x] `rg -n 'next additive change takes' spec/components/005-tsir-v0.md` → no match
- [x] `rg -n '"tsirSchemaVersion": "tsir/0.2"' spec` → no match
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- `spec/README.md` is append-only: add the CCR row and a Change History line; never reorder.
- Do not touch the 013 register-row text for `fixture-deviation` (T-TRK-19).

## Out of scope
- Changing decoder behaviour, or verifying `contentHash` anywhere.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T09:45Z · impl-T-BLT-19 · claimed → review
- Did: `spec/components/005-tsir-v0.md` rev 1.17: §8.2 closing "next additive change takes `tsir/0.3`" sentence replaced by "a further change is a new superseding decision (§8.1)"; §8.2 `loadProgram` (deleted by CCR-EL-210) replaced by `readTsirGoldens`; §8.1/§8.2 generated-Lean-header bullet deleted (translator writes no versioned header, guard deleted; confirmed by grep of packages/translate/src and fixtures); new §8.2 bullet and §1 `contentHash` row text: a migrated document keeps the producer's `contentHash` (hash of the older-spelling content, never recomputed at decode; verify by hashing the source before decoding or compare only on 0.3). `013-tsl-report.md` rev 1.9: §1.3 example shows `tsir/0.3` twice. `spec/README.md` rev 1.214 + CCR-EL-204 row. `spec/components/index.yaml`: no revision field exists, so no change (listed in `touches`, nothing to edit).
- Acceptance:
  - `rg -n 'next additive change takes' spec/components/005-tsir-v0.md` -> no match (rg exit 1)
  - `rg -n '"tsirSchemaVersion": "tsir/0.2"' spec` -> no match (rg exit 1)
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs`, `check-dod-table.mjs`, `check-doc-examples.mjs`, `check-contracts.mjs`, `check-ir-doc.mjs` -> each exit 0
  - `node scripts/check-plan.mjs` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0
  - every `scripts/gen-*.mjs --check` (corpus-lean, lean-grids, lean-tokens, loop-examples, tsir-goldens) -> each exit 0
  - full `pnpm check`: see the final entry below
- Tree: see git log of tsl/T-BLT-19-tsir-0-3-doc-fixes; base 5bc022de
- Baseline-only: yes (see final entry)
- Probes: documentation only; no mutations.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch tsl/T-BLT-19-tsir-0-3-doc-fixes
- Deviations: (1) the two extra 005 items (§8.2 `loadProgram`, §8.1 header bullet) were folded under this task's CCR-EL-204 (005 is in `touches`). (2) `index.yaml` untouched (no revision field). (3) No consumer was found by grep of `src/` that compares `contentHash(decoded)` with a stored hash on a migrated document (nothing in `src/` verifies the hash); no follow-up filed.
- Open: none.
- Next: no spec 005 text remains that names `loadProgram` outside the history rows; the T-CHK-25 touch of 005 may proceed.

### 2026-10-06T10:20Z · impl-T-BLT-19 · review → review (final gate)
- Did: ran the full gate on the final tree (a61e09b2 content; this entry is the only later change).
- Acceptance: `pnpm check` -> exit 0 ("run-check: all steps passed", 11:20 wall, load < 10 at start), exactly 3 KNOWN-FAILURE lines (evaluate-decision differential: agrees, denies, boundary); the 4th grep hit is the harness control test title. Includes typecheck, hygiene, check-plan and all generators.
- Baseline-only: yes
- Open: none. ../qadi: no explicit write by this task; any census write inside `pnpm check` is the known node_modules/.cache one (T-TRK-16).

### 2026-10-06T10:30Z · rev-T-BLT-19 · review → done
- Did: independent spec review, approved. Verified against code: `readTsirGoldens` exists and is used by translate tests; no `GENERATED by ts-lean` header or `tsir/0.` header check remains in packages/translate/src, scripts or the corpus; the decoder (packages/tsir/src/schema.ts) never recomputes `contentHash` (only canonical.ts `contentHash`/`withContentHash` and the front's own re-hash in specs.ts on a freshly produced program do); no consumer hashes a decoded migrated document's `contentHash`; `moduleHash` is not mentioned or conflated; verify.ts writes `tsirSchemaVersion` (manifest) and `tsirProducedVersion` (SCHEMA_VERSION = tsir/0.3); remaining `tsir/0.2` hits in 005/015 are history or version-specific. index.yaml has no revision field: untouched is correct.
- Acceptance: rebased onto 1ea40076 (clean); spec check-registries/links/ccr/dod-table/doc-examples/contracts/ir-doc each exit 0; five gen-*.mjs --check exit 0; pnpm typecheck:packages exit 0; check-front-hygiene exit 0; check-plan exit 0. Full pnpm check not re-run: main moved only in .plan/.tasks files since the implementer's green full check, and the diff is spec-only, so the implementer's run (exit 0, 3 KNOWN-FAILURE) stands.
- Baseline-only: yes
- Probes: spec-only, no mutations applicable.
- Deviations: none
- Open: none
