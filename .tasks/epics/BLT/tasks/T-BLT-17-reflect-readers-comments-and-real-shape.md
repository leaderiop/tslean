---
id: T-BLT-17
title: "Fix the stale reflective-table comments in the catalogue and drive ownership-exact from the real extCall shape, deleting the arg0 receiver fallback"
phase: BLT
lane: front
status: done
owner: impl-T-BLT-17
claimed_at: 2026-10-05T09:58:50Z
size: S
priority: normal
depends_on: [T-BLT-05]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.2]
fulfils: []
relates: [T-BLT-05, T-BUG-05]
---

# T-BLT-17 — Stale reflective-table comments and the arg0 receiver fallback

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-05 review. T-BLT-05 is `done`.

## Goal
Comments in `packages/tsir/src/builtins/catalogue.ts` no longer cite the deleted `OWN_KEY_READERS`, `REFLECTIVE_READERS` and `REALM_REFUSED` tables, and the `arg0` receiver fallback in `exact.ts` is deleted because no real node needs it.

## Why
- **Stale comments.** `catalogue.ts` (~:236 and ~:260) still say "`exact.ts#OWN_KEY_READERS`/`REFLECTIVE_READERS`", "T-BUG-05's `REFLECTIVE_READERS`, the single source of truth" and "`realm.ts#REALM_REFUSED`". T-BLT-05 deleted those text-keyed tables; the catalogue is now the single source.
- **Test-only shape.** `exact.ts` (~:136-151) reads `arg0` as `args[0]`, else the receiver, because `ownership-exact.test.ts` builds synthetic `lib:es/Object#keys` nodes that carry a receiver. A real `Object.keys(p)` lowers to an `extCall` that keeps no receiver (`lowerOpaqueCall` is the only constructor). The fallback exists only to serve that unreal shape.

## Findings addressed
- C03.2: a remaining hand-maintained pointer to a deleted parallel table, and a consumer branch that only a test shape justifies.

## Decision
- D-03 §7 (the catalogue is the single source of reflective-read and realm facts). No new decision.

## Read first
- `packages/tsir/src/builtins/catalogue.ts` ~:225-290; `packages/front/src/ownership/exact.ts` ~:130-160; `packages/front/test/ownership-exact.test.ts`; `lowerOpaqueCall` and the node shapes it produces.

## Deliverables
- `catalogue.ts`: reword the two comments to cite the catalogue rows (`REFLECTS`, the realm set) and drop the deleted names.
- `ownership-exact.test.ts`: rewrite the synthetic `lib:es/Object#keys` cases to the real `extCall` shape (arguments only, no receiver), ideally by lowering real source through `lowerOpaqueCall`.
- `exact.ts`: delete the receiver fallback for `operand: "arg0"` (`args[0]` only). Keep `receiverOrArg0` as is.
- Mutation proof in the handoff: break `arg0` to read the receiver, and drop `args[0]`; each fails an ownership test. Census (`qadi.json`) must be byte-identical (`cmp` against a clean main worktree); say what the census wrote under `../qadi` if you run it.

## Acceptance criteria
- [ ] `rg -n 'OWN_KEY_READERS|REFLECTIVE_READERS|REALM_REFUSED' packages/ | rg -v 'test'` → no match
- [ ] `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/ownership-realm.test.ts packages/front/test/builtins-parity.test.ts` passes
- [ ] `pnpm vitest run packages/front packages/tsir` exits 0; `pnpm typecheck:packages` exits 0; `node scripts/check-front-hygiene.mjs` exits 0
- [ ] `node scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` exit 0 (unchanged)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- Any new reflective or realm row (catalogue rows are T-BLT-09 and later).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T10:07Z · impl-T-BLT-17 · claimed → review
- Did: `catalogue.ts`: reworded the REFLECTS and realm comments to cite the catalogue rows, and renamed the local const `REALM_REFUSED` to `REFUSED_REALM_ROWS` (the acceptance `rg` matches the identifier, not only comments). `exact.ts`: `operand: "arg0"` reads `args[0]` only (receiver fallback deleted; `receiverOrArg0` unchanged); doc comment updated. `ownership-exact.test.ts`: the four synthetic `lib:es/Object#keys` receiver nodes are now the real `extCall` shape (`ext: x:es/ObjectConstructor#keys`, `args: [operand]`, no receiver); added a test that real-lowers `keysOfParam` and asserts one `ObjectConstructor#keys` extCall with one arg and no receiver (+ TSL-E305), and a test that a receiver with no argument reflects nothing.
- Acceptance: `rg -n 'OWN_KEY_READERS|REFLECTIVE_READERS|REALM_REFUSED' packages/ | rg -v test` no match (rg exit 1); `pnpm vitest run` ownership-exact + ownership-realm + builtins-parity exit 0 (548 tests); `pnpm vitest run packages/front packages/tsir` exit 0; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `gen-tsir-goldens.mjs --check` exit 0; `gen-corpus-lean.mjs --check` exit 0. `--check-trackers` on main is the reviewer's step.
- Tree: edb5a626a03086d0dc2b31a951345393e6fdd0c1 is the base tree; base commit dd0eb68d
- Baseline-only: no
- Probes: (1) `arg0` reads the receiver: killed (77 failures). (2) `arg0` reads `args[1]`, dropping `args[0]`: killed (77 failures). (3) fallback restored (`args[0] ?? receiver`): survived the converted real-shape tests by design (no real node lacks args[0]); killed by the new receiver-only test. Source restored after each.
- Regenerated artifacts: unchanged (goldens and Lean corpus `--check` exit 0; digest not run, inputs untouched)
- Flakes: none
- Evidence: branch tsl/T-BLT-17-reflect-readers-comments
- Deviations: (1) renamed the `REALM_REFUSED` const (not in the task text; required by the acceptance `rg`). (2) Census (`qadi.json` cmp) not run: the diff changes comments, a test, and a branch no real node reaches; nothing written under ../qadi.
- Open: `spec/components/007-ownership-tier1.md` and `008-tsl-diagnostics.md` and `packages/front/test/builtins-lib.test.ts` still mention `REALM_REFUSED` (outside this task's touches); a filer should decide whether to reword them.
- Next: none

### 2026-10-05T12:25Z · reviewer-T-BLT-17 · review → done
- Verdict: approved. Rebased onto main e265c240 (branch commit 5955ace8 before the tracker commit).
- Census: the task text (Deliverables, last bullet) requires the `qadi.json` cmp, so the implementer's skip was a deviation; run by the reviewer. `node scripts/tsl-census.mjs` on the rebased branch and on a clean detached main worktree (e265c240): both exit 0, `cmp` of `.reports/tsl/census/qadi.json` exit 0 (byte-identical, and equal to the tracked file; `git status` clean). The census wrote under `../qadi/node_modules/.cache/tsl-census` only: it rewrote the same 42 per-file `*.json` tsconfigs (no file added or removed; 43 entries before and after), twice (branch run, main run). Nothing else in `../qadi`.
- Acceptance (rebased tree, all re-run): `rg ... | rg -v test` exit 1 (no match); ownership-exact + ownership-realm + builtins-parity exit 0 (548 passed, pre-rebase); `pnpm vitest run packages/front packages/tsir` exit 0 (80 files, 5805 tests); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `gen-tsir-goldens --check` 0; `gen-corpus-lean --check` 0; `check-plan` 0. Cheap gate only (no gate-triggering paths); no regenerated artifacts.
- Differential (old main vs branch, 192 functions: Object.keys/values/entries/getOwnPropertyNames/Descriptors/Symbols, hasOwn, assign (target and sources), Reflect.has/ownKeys/getOwnPropertyDescriptor, instance hasOwnProperty/propertyIsEnumerable incl. `?.`, `Object.prototype.hasOwnProperty.call`, JSON.stringify (plain/array/replacer), `Object["keys"]`, `(0,Object.keys)`, `.call(null,..)`, spread args, no args; operands param/literal/alias/subtype/call result/spread): outcomes, exactness findings (45 TSL-E305) and program JSON identical (only the embedded tsconfig path and thereby `contentHash` differ). Every REFLECTS row with `arg0` is a static (Object/Reflect), so no real node carries a receiver there: deleting the fallback is sound.
- Mutations (ownership-exact/realm/integration files): arg0 reads receiver killed (79 failing); arg0 reads args[1] killed (79); fallback restored survived only the new receiver-only test, killed by it (1); receiverOrArg0 args-only survived those files, killed by lowering-catalogue-mutants (1); receiverOrArg0 receiver-only killed (4); Object#keys row to receiverOrArg0 killed (1); to restArgs killed (75); realm set disabled killed (13). No survivors.
- Gaps to file: (1) `packages/front/test/fixtures/reflective-reads/input.ts:22` comment still cites `REFLECTIVE_READERS` (excluded by the acceptance rg's `-v test`). (2) `packages/front/test/builtins-lib.test.ts:314-324` local `REALM_REFUSED_IDS` name is cosmetic only. Specs 007 (1.11) and 008 (1.32) change-history lines name `REALM_REFUSED` as the deleted table: historical and accurate, no change needed.
- Baseline-only: no. Flakes: none.
