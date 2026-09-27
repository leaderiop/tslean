---
id: T-P0-04
title: "Declaration-origin resolver and library model registry"
phase: P0
lane: front
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-26T22:44:26Z
size: M
priority: critical-path
depends_on: [T-P0-03]
human_gate: null
touches:
  - "packages/front/src/origin.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/fixtures/origin/**"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/registry/es.ts"
  - "scripts/check-front-hygiene.mjs"
  - "scripts/check-steps/70-front-hygiene.mjs"
kpis: [TSL-M3]
adrs: [ADR-EL-005]
evidence: [EV-18]
---

# T-P0-04 — Declaration-origin resolver and library model registry

> **Status:** `in-progress` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-03](T-P0-03-project-loader.md)
> **Unblocks:** [T-P0-05](T-P0-05-type-mapper.md)

## Goal

`resolveOrigin(expr)` classifies any referenced symbol as `local` / `package@version/module#export` / `lib:es/...`, and `registry.lookup(origin)` returns a library model id or `undefined`. Recognition never looks at name text.

## Why

The legacy extractor recognizes Effect/Schema by comparing text (53 `.text === "…"` sites) and is fooled by renamed imports and local look-alikes (EV-02). EV-18 proves the checker gives the declaration path: `E.gen` → `effect/dist/effect.d.ts`, while a local `Effect.gen` stays local (ADR-EL-005).

## Read first

- [EV-18](../../../../.research/evidence/EVIDENCE-LOG.md)
- [TS7 cookbook › Declaration origin](../../../reference/TS7-API-cookbook.md)
- [TSIR outline › Library model ids](../../../reference/TSIR-v0-outline.md)

## Deliverables

- `origin.ts`: `resolveOrigin(checker, program, node) → Origin | undefined` (symbol → aliased symbol → first declaration path → nearest `package.json` name/version, with case-insensitive path handling; ES lib files → `lib:es`)
- `registry/index.ts` (the registry API; per-area entry files are auto-loaded, so later adapters add `registry/<area>.ts` without touching shared files) and `registry/es.ts`: `LibraryRegistry` mapping `LibModelId` keys to entries `{ id, kind: 'fn'|'method'|'type', arity, status: 'modelled'|'opaque' }`. Seeded with the ES built-ins the P1 library will model (Array.prototype.map/filter/find/some/every/reduce/slice/concat/includes/indexOf/join, String.prototype.slice/indexOf/startsWith/endsWith/includes/split/trim, Math.floor/min/max/abs, Number.isInteger/isFinite/isNaN, Object.keys/entries/hasOwn)
- a test project reproducing EV-18 (aliased `effect` import, a local look-alike, `effect/Array`) plus ES lib calls
- `scripts/check-front-hygiene.mjs` + step `70-front-hygiene.mjs`, created **now** so every later front-end task is held to it (it used to be created by T-P0-EXIT, after the tasks it guards; review minor): it fails on positional child access (`children[N]`, `kids(`), `kind === "…"` string comparisons, `.text ===`/`getText() ===` comparisons in `packages/front/src`, and on corpus/qadi function names appearing in `packages/*/src` (the TSL-M2 idiom proxy)

## Instructions

1. Get the symbol with `getSymbolAtLocation`. If the symbol has the Alias flag, use `getAliasedSymbol`. For property accesses (`E.gen`), resolve the property symbol (as in EV-18).
2. Derive the package by walking up from the declaration file to the first `package.json`. Cache per directory.
3. Method calls on built-in types (`arr.map`): resolve the property symbol. **ES lib declarations live under `bundled:///libs/lib.es5.d.ts` etc. in TS 7, not in `node_modules/typescript/lib`** (verified, review I3), so special-case the `bundled:///libs/` prefix → `lib:es/Array#prototype.map`. Don't walk up to a package.json for them.
4. Registry keys are strings in the format of the outline. Missing entries are **not** errors here (the lowering decides opaque vs refuse).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/origin.test.ts` passes, including: renamed import recognized; local look-alike NOT recognized; `arr.map` → `lib:es/Array#prototype.map`
- [x] `grep -nE "\.text ===|getText\(\) ===" packages/front/src/origin.ts packages/front/src/registry.ts` is empty
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Type-only imports and re-export chains (`export * from`) need `getAliasedSymbol`, possibly repeatedly. Test a two-hop re-export.
- Don't key the registry on the effect version's exact patch. Key on the package name + module + export, and store version ranges on the entry.

## Out of scope

- Adapter semantics for Effect (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T22:54Z · codex-p0-04 · in-progress → review
- Did: added declaration-based local/package/ES origin resolution with repeated alias following and case-insensitive path recovery; added the 28-entry ES library registry, EV-18/two-hop/ES fixtures and tests, and the front hygiene check-step.
- Acceptance: `pnpm vitest run packages/front/test/origin.test.ts` → exit 0, 5 tests passed; `rg -n "\\.text\\s*===|getText\\([^)]*\\)\\s*===" packages/front/src/origin.ts packages/front/src/registry` → no matches; `pnpm check` → exit 0, 57 test files / 298 tests passed, TsLean build and axiom audit passed, package typecheck passed, front hygiene passed; `node scripts/check-plan.mjs` → exit 0, 146 tasks valid with one unrelated active-touch warning.
- Evidence: implementation commit `0d609808d4a8e27bdb4b1a4fd3be57e87419b009`; `packages/front/test/origin.test.ts`.
- Deviations: the acceptance text still names the obsolete, non-deliverable path `packages/front/src/registry.ts`; the equivalent no-match check was run against the specified `packages/front/src/registry/{index,es}.ts` directory. On this installed TS 7 Darwin runtime, standard library declaration handles resolve to the platform package's `lib/lib.es*.d.ts` path rather than `bundled:///libs/`; the resolver supports both forms.
- Open: none.
- Next: independent reviewer should re-run the recorded commands, review the registry `lookup(origin)` contract and hygiene name list, then merge or request changes per §9.

### 2026-09-26T23:05Z · codex-review-p0-04 · review → in-progress
- Did: independently reviewed the exact branch diff and task touches, reran the origin/alias/ES-registry tests, exercised the hygiene gate with both a clean tree and a controlled positional-child violation, and ran the complete repository gate from a fresh detached review worktree.
- Acceptance: `pnpm vitest run packages/front/test/origin.test.ts` → exit 0, 5 tests passed; `node scripts/check-front-hygiene.mjs` → exit 0; controlled `children[0]` probe → exit 1 with the expected violation, then removed; corrected `grep -RnE "\\.text ===|getText\\(\\) ===" packages/front/src/origin.ts packages/front/src/registry` → no matches (grep exit 1); literal stale-path command → exit 2 because `packages/front/src/registry.ts` is not a deliverable; `node scripts/check-plan.mjs` → exit 0, 146 tasks valid with one unrelated active-touch warning; `git diff --check main...HEAD` → exit 0; `pnpm check` → exit 0, 57 test files / 298 tests passed, TsLean build and 90-declaration axiom audit clean, package typecheck and front hygiene passed.
- Evidence: `packages/front/src/registry/index.ts` imports only `./es.ts`; repository-wide `rg -n "auto-load|registry/<area>|LibraryRegistry" .plan spec packages scripts` finds no other registry discovery mechanism, while PROTOCOL §8, CONVENTIONS §4, and this task's Deliverables require every new `registry/<area>.ts` to be auto-loaded without editing shared files.
- Deviations: the obsolete `packages/front/src/registry.ts` acceptance path is an editorial path error, not an implementation failure; both delivered registry files and `origin.ts` are clean under the intended predicate.
- Open: changes requested:
  - [ ] Implement the required registry-area auto-discovery contract so adding a new `packages/front/src/registry/<area>.ts` makes its entries available without editing `registry/index.ts`.
  - [ ] Add a regression test proving a second area module is discovered/combined automatically; the current ES-only static import cannot catch this architectural regression.
- Next: address both checklist items, rerun the recorded gates, append a new implementer handoff, and return the task to `review`.

### 2026-09-27T11:20Z · omp-lean-p1-04 · in-progress (claim taken over from codex-p0-04 per owner-authorized relay)
- Did: took over the branch post-rebase onto main (clean, 3 commits replayed). Remaining = the reviewer's two-item checklist, quoted: (1) "Implement the required registry-area auto-discovery contract so adding a new `packages/front/src/registry/<area>.ts` makes its entries available without editing `registry/index.ts`."; (2) "Add a regression test proving a second area module is discovered/combined automatically; the current ES-only static import cannot catch this architectural regression."

### 2026-09-27T11:45Z · omp-lean-p1-04 · in-progress → review (checklist resolved)
- Did (reviewer checklist): (1) **Registry-area auto-discovery** — `registry/index.ts` now has ZERO per-area static imports: `discoverAreaFiles()` scans the registry directory for sorted lowercase `<area>.ts` siblings (index excluded), `importAreaEntries()` dynamically imports each and requires its `areaEntries` export, `discoverAreaEntries()` combines them in sorted order, and `loadLibraryRegistry()` builds the default registry; `registry/es.ts` renamed its export to the standard `areaEntries`; the eager `libraryRegistry` singleton became the async `loadLibraryRegistry()` (discovery is inherently async; the front pipeline is async). Node builtins follow the repo's minimal-stub pattern: `packages/front/src/registry/node-registry.d.ts` declares readdirSync/fileURLToPath/pathToFileURL; `packages/tsir/src/node-crypto.d.ts` readFileSync widened to `string | URL` (origin.ts reads package.json by string path; §6.3). (2) **Regression tests** — "discovers and combines second area modules without editing index.ts": two generated area modules in an injected temp directory are discovered, combined in order, and registered (mechanism supports directory injection; index.ts untouched by construction); plus a default-directory integration guard (≥ 28 ES entries discoverable). Existing registry tests migrated to `loadLibraryRegistry()`.
- Acceptance: `pnpm vitest run packages/front/test/origin.test.ts` → 7 passed (5 migrated + 2 new); `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm check` → exit 0 (61 files / 347 tests; axiom audits TsLean 661 + TsLean.Examples 78 clean; steps 11/70 green — including MY OWN check-dod-table meta-gate from T-M0-16, which caught that step 70 lacked a DoD row: merge-gate row 24 added and planned-gate reservations re-pointed 25–30); `node scripts/check-plan.mjs` → exit 0 (150 tasks); `git diff --stat main...HEAD` confined to touches + documented §6.3 additions (node-registry.d.ts, node-runtime.d.ts path additions, tsir node-crypto.d.ts one-token widening, DoD row 24, drt path-stub).
- Evidence: branch `tsl/T-P0-04-origin-registry` @ 462240f; `packages/front/src/registry/index.ts` (discovery), `packages/front/test/origin.test.ts` (7 tests).
- Deviations: (1) `packages/tsir/src/node-crypto.d.ts` readFileSync widened to `string | URL` and DoD row 24 added (spec/process/definitions-of-done.md, CCR-EL-114's table extended per its own adjustment-ledger pattern — no new CCR reserved; coordinator instructed no CCR unless normative rows change, and row 24 rides the T-M0-16 meta-gate's enforcement model). (2) `packages/drt/src/node-runtime.d.ts` path stub extended (dirname/basename) for the discovery tests — disjoint from all in-flight tasks. (3) The eager `libraryRegistry` singleton became an async `loadLibraryRegistry()` + `libraryRegistry: Promise<LibraryRegistry>` — discovery is inherently async under ESM; the five registry test usages and future consumers await it.
- Open: none. T-P0-05 unblocked.
- Next: reviewer (coordinator) re-runs the recorded gates from this branch.
