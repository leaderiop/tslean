---
id: T-VAL-01
title: "Delete the DRT sentinel workarounds now that the wire is canonical"
phase: VAL
lane: drt
status: review
owner: claude-impl-val01
claimed_at: 2026-10-04T01:09:11Z
size: S
priority: critical-path
depends_on: [T-BUG-03, T-P4-07]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/compare.test.ts"
  - "spec/components/009-drt-encoding.md"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-183
decision: [D-04, D-10]
findings: [C04.1]
fulfils: []
relates: [T-P4-12]
---

# T-VAL-01 — Delete the DRT sentinel workarounds now that the wire is canonical

## Goal

The DRT harness stops working around the ambiguous sentinel spelling. The following are gone:

- `unambiguousJson` and `SENTINEL_SPELLINGS` in `drt/src/run.ts`;
- the comparator's `retype`, `SENTINEL_TEXT`/`sentinelText`/`stringTyped`, `Guide.ambiguous`, the ambiguity branch of `cmp`, and the `ambiguous` flag of `compareDetailed`;
- the harness bucket that `classify` built from that flag.

Spec 009 §8.4 says the canonical encoding separates strings from numbers, the §8.1 ambiguity row is gone, and the `blindSpots` entry about sentinel spellings is removed. The committed DRT `pr` report differs from `main` only by that entry, and one nightly run shows 0 divergences and 0 harness failures.

## Why

- **C04.1.** Three consumers patched around B3.
- **T-BUG-03** (which fulfils T-P4-12) made both encoders write `"NaN"`, `"+Inf"` and `"-Inf"` strings as `{utf16}`, and deleted the `analyze` copy. It could not touch `drt/src/run.ts`, which T-P4-07 holds (D-10 §3, row B3).
- **What is left** is the DRT half. It depends on the workarounds, which are now dead weight:
  - the harness re-encodes every request and report input through `unambiguousJson` (`run.ts:511–531`);
  - the comparator re-reads Lean answers at the declared type through `retype` (`compare.ts:197–250`);
  - at an unguided position, `cmp` (`:296–303`) turns a correct translation into a **harness failure**. That is the TSL-S3 hole spec 009 §8.4 accepts today.
- **After T-BUG-03** no JSON value has two readings, so all of this is deletable (D-04 Decision 6, Rationale "Soundness first").

## Findings addressed

- **C04.1**, closed for the drt consumers: `drt/src/run.ts` `unambiguousJson`, and `drt/src/compare.ts` `retype` plus the ambiguity guard. T-BUG-03 closed the `analyze` copy.

## Decision

- **D-04 Decision 6.** These deletions: `unambiguousJson`, `SENTINEL_SPELLINGS`, `retype`, `SENTINEL_TEXT`/`sentinelText`/`stringTyped`, `Guide.ambiguous`, and the `ambiguous` flag of `compareDetailed`. Spec 009 §8.4's workaround text and §8.1's "an answer whose meaning the encoding leaves open" row are removed.
- **D-10 §3, row B3.** T-BUG-03 owns T-P4-12. T-VAL-01 deletes the DRT workarounds after T-P4-07.
- **Not in this task.** `compare.ts#resolveType`, `unitsOf` and `resolveShared` stay until T-VAL-02 and T-VAL-04 (D-10 §8 order on `drt/src/run.ts`).

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`: Decision 1, Decision 6, Migration path 1.
- `.tasks/epics/BUG/tasks/T-BUG-03-*.md` and its handoff: what the wire now emits, and the golden cases it added.
- `.plan/phases/P4-drt/tasks/T-P4-07-drt-mutation.md` and its handoff: what the mutation harness changed in `run.ts` and `arbitrary.ts`, and the regenerated reports (commit `b2c0a5a2` on its branch).
- `packages/drt/src/run.ts`:
  - `:99` `literalPools` (the sentinel spellings stay in the pools: they are exactly what the tests must keep exercising);
  - `:511–531`;
  - `:541–552` `makeCase`, `:571–573` `argsFromJson`;
  - `:697–708` `BLIND_SPOTS`;
  - `:813`, `:856–857`, `:884`, `:929` (the other `unambiguousJson` callers).
- `packages/drt/src/compare.ts`:
  - `:1–30` (header comment);
  - `:190–310` (Guide, the sentinel comment block, `retype`, `resolveType`, `compareDetailed`, `cmp`);
  - `:458–487` `classify` (`:479`).
- `packages/drt/test/compare.test.ts:322–360`, the describe block "the sentinel spellings …".
- `packages/drt/test/run.test.ts:231–275`, "strings spelled like number sentinels (T-P4-12)", and the fake oracle at `:300–350`.
- `spec/components/009-drt-encoding.md` §3, §8.1, §8.4.

## Deliverables

- **`packages/drt/src/run.ts`:**
  - `SENTINEL_SPELLINGS` and `unambiguousJson` are deleted.
  - Every caller uses `toJson` from `@ts-lean/tsir`. The request line (`makeCase`), harness inputs, `describeNode`, `investigate`'s `base.input` and `minimal.input` all change.
  - `argsFromJson` becomes `json.map((j) => fromJson(j))`. The `params`/`ctx` arguments are dropped and its callers updated.
  - The `nodeCall` comment (`:553–559`) is updated: the request line and the typed values now agree without a type.
  - The sentinel entry of `BLIND_SPOTS` (`:701`) is deleted.
- **`packages/drt/src/compare.ts`:**
  - Deleted: `SENTINEL_TEXT`, `sentinelText`, `stringTyped`, `retype`, `Guide.ambiguous`, and the unguided-sentinel branch of `cmp`.
  - `compareDetailed` is deleted, and `compareValues` calls `cmp` directly with `resolveShared` on both sides and no retyping.
  - `classify` loses the `compared.ambiguous` → harness line.
  - The file header and the deleted comment block are rewritten to say: the canonical encoding separates strings from numbers (spec 009 §3), and no reading needs a type.
- **`packages/drt/test/compare.test.ts`:** the sentinel describe block is rewritten for the canonical wire (see Tests).
- **`packages/drt/test/run.test.ts`:** the T-P4-12 describe block is rewritten.
  - A `"NaN"`/`"+Inf"`/`"-Inf"` string parameter's request carries `{"utf16":[…]}`, and the real oracle answers agree.
  - `argsFromJson` of that request gives `{ k: "str", value: "NaN" }` at every type, including `null`.
  - The fake oracle's `num`/`str` decoding (`:318`) reads `{utf16}` as the string.
- **`spec/components/009-drt-encoding.md`:**
  - §8.4 is rewritten, about 5 lines: the canonical encoding (§3) spells a string whose units are `NaN`, `+Inf` or `-Inf` as `{utf16}`, so every JSON value has one reading, and the comparator reads Lean answers without a type. There is no harness bucket for encoding ambiguity.
  - The §8.1 harness row "an answer whose meaning the encoding leaves open" is deleted.
  - The blind-spot list, if the spec restates it, loses the sentinel entry.
  - Revision bumped. The Change History cites this task's CCR (PROTOCOL §8).
- **`.reports/tsl/drt/pr.json` and `nightly.json`:** regenerated.
  - The only content change is the removed `blindSpots` entry. Any other diff is a finding to triage.
  - `divergences.json` and `bench.json` come out byte-identical.

## Interface

```ts
// packages/drt/src/run.ts — changed signature (callers: investigate's replay, drt tests)
export function argsFromJson(json: readonly unknown[]): TslValue[]          // was (json, params, ctx); no retype
// packages/drt/src/compare.ts — removed from the interface
//   retype, compareDetailed, Guide.ambiguous
// kept (unchanged signature):
export function compareValues(node: TslValue, lean: TslValue, ty: TsirType | null, ctx: ValueTypeContext): ValueMismatch
export function classify(node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, ctx: ValueTypeContext): Verdict
```

## Instructions

1. Claim this task only when T-BUG-03 and T-P4-07 are both `done`. Rebase onto `main`, and re-read the line anchors above against the post-T-P4-07 code.
2. **`compare.ts`:**
   - Delete lines `:197–255`: the sentinel comment, `SENTINEL_TEXT`, `sentinelText`, `stringTyped` and `retype`.
   - Delete the `ambiguous` field from `Guide`, and the branch at `:298–303`.
   - Replace `compareDetailed` and `compareValues` with one function: `compareValues(node, lean, ty, ctx) = cmp(resolveShared(node), resolveShared(lean), ty, { ctx }, "$")`.
   - In `classify`, replace `compareDetailed(...)` with `compareValues(...)` and delete the `ambiguous` line.
   - `undeclaredFields` calls `resolveType(t, { ctx })`, so update its argument.
3. **`run.ts`:**
   - Delete `SENTINEL_SPELLINGS` and `unambiguousJson`.
   - Replace every `unambiguousJson(x)` with `toJson(x)` (import it from `@ts-lean/tsir`), and every `c.args.map(unambiguousJson)` with `c.args.map(toJson)`.
   - Simplify `argsFromJson`, and update its one production caller if any, plus the test caller at `run.test.ts:129`.
   - Delete the sentinel line of `BLIND_SPOTS`.
   - `rg -n "unambiguousJson|retype|SENTINEL" packages/drt` must be empty.
4. **Tests** (see "Tests replaced"). Run `pnpm vitest run packages/drt` until green.
5. **Rebuild the oracle, which T-BUG-03's Lean encoder change requires:** `~/.elan/bin/lake build tsl-oracle` (after T-PIPE-01, through `resolveLake`).
6. **Regenerate the reports:**
   - `pnpm ts-lean drt --profile pr --jobs 4`, then `pnpm ts-lean drt --profile nightly --jobs 8`. Both write to `.reports/tsl/drt/`, the default `--out`.
   - Check the diff with `git diff --stat .reports/tsl/drt`. `pr.json` and `nightly.json` should change only in `blindSpots`, and `divergences.json` should not change.
   - Record the nightly case count, agree/outside counts, 0 divergences and 0 harness failures in the handoff.
7. **Spec 009 edits** (Deliverables). Reserve the CCR in the claim commit.
8. Run `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface** (`compare.test.ts`, a rewrite of the `:322` block):
  - A Lean answer `{"utf16":[78,97,78]}` equals a Node `{k:"str",value:"NaN"}` at `STR`, at `null` (unguided) and inside `{rec}`, `{arr}` and a map key.
  - A Lean answer `"NaN"` against a Node string `"NaN"` is a **divergence** (`number on one side only`) at every type, `null` included.
  - `classify` of that pair at an opaque thrown position is `divergence`, never `harness`.
- **Also new** (`run.test.ts`): for each of the three spellings, the `makeCase` request line contains `{"utf16":[`, and `argsFromJson(JSON.parse(request).args)` gives the string at every type.
- **Deleted as waste:**
  - the typed-reading rows (the Lean `"NaN"` read as a string at `STR`);
  - the "at a position with no type guidance a matching spelling is ambiguous: a harness failure" test;
  - every assertion on `compareDetailed(...).ambiguous`.

  They test a workaround that no longer exists.
- **Kept unchanged (regression guards):**
  - T-BUG-03's golden cases and round-trip tests in `packages/tsir/test/value.test.ts`;
  - the Lean mirror `lean/TsLean/Tests/Value.lean`;
  - T-BUG-03's DRT `compare` test with a `"NaN"` string parameter;
  - the `compare.test.ts` mutation table (`:124–160`).

## Acceptance criteria

- [ ] `rg -n 'unambiguousJson|SENTINEL_SPELLINGS|retype|compareDetailed|stringTyped|sentinelText|SENTINEL_TEXT|ambiguous' packages/drt/src` → no match
- [ ] `pnpm vitest run packages/drt/test/compare.test.ts packages/drt/test/run.test.ts` → all pass, including the new canonical-wire rows
- [ ] `~/.elan/bin/lake build tsl-oracle && pnpm ts-lean drt --profile pr --jobs 4` → exit 0, 0 divergences, 0 harness failures; `git diff .reports/tsl/drt/pr.json` shows only the removed `blindSpots` entry
- [ ] `pnpm ts-lean drt --profile nightly --jobs 8` → exit 0, ≥ 1 000 000 cases, 0 divergences, 0 harness failures; `git diff .reports/tsl/drt/nightly.json` shows only the removed `blindSpots` entry; `git diff --exit-code .reports/tsl/drt/divergences.json` → exit 0
- [ ] Spec 009 §8.4 rewritten and §8.1 ambiguity row removed: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls

- **The Lean oracle binary must be rebuilt.** A stale `tsl-oracle` still prints a Lean string `"NaN"` as plain `"NaN"`. With `retype` gone, that becomes a divergence (D-04 Open risks). The DRT gate builds before running, but a hand-run `--oracle` path does not.
- **Keep the sentinel spellings in `literalPools`** (`run.ts:99`). They are inputs that must keep being generated, and now they simply agree.
- **T-P4-07 rewrote the generators and regenerated the reports** (commits `cb876308`, `97bf4888`, `b2c0a5a2` on its branch). Regenerate from the post-T-P4-07 `main`, never from a stale report.
- **Do not touch `resolveType`, `unitsOf` or `resolveShared`.** T-VAL-02 and T-VAL-04 replace them.

## Out of scope

- The `{utf16}` in-memory kind, `unitsOf` and strict decoders: T-VAL-02.
- The alias walk `resolveType` and `ValueTypeContext`: T-VAL-04.
- The `analyze` workaround: already deleted by T-BUG-03.
- The probe's request encoding: T-RUN-03, which uses plain `toJson` (D-10 §8).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T04:00Z · claude-impl-val01 · claimed → review
- Did: deleted `unambiguousJson`/`SENTINEL_SPELLINGS` (`drt/src/run.ts`; request line and reported inputs use `toJson`), `argsFromJson(json)` takes only the JSON, sentinel `blindSpots` entry removed; deleted `retype`, `SENTINEL_TEXT`/`sentinelText`/`stringTyped`, `Guide.ambiguous`, the unguided-sentinel branch of `cmp`, `compareDetailed` and the harness line in `classify` (`drt/src/compare.ts`); rewrote the sentinel describe blocks of `compare.test.ts`/`run.test.ts` for the canonical wire and updated the fake oracle to answer `{utf16}`; spec 009 rev 1.5 (§8.4 rewritten, §8.1 ambiguity row removed), spec/README 1.185, CCR-EL-183; regenerated `.reports/tsl/drt/pr.json` and `nightly.json`.
- Acceptance: `rg` deletion pattern over `packages/drt/src` → no match · `pnpm vitest run packages/drt/test/compare.test.ts packages/drt/test/run.test.ts` → 54/54 pass · `lake build tsl-oracle` ok; `ts-lean drt --profile pr --jobs 4` → PASS, 16603 cases, 0 divergences, 0 harness; `git diff .reports/tsl/drt/pr.json` = only the removed blindSpots entry · `--profile nightly --jobs 8` → PASS, 1 000 070 cases (agree 878556, outside 121514), 0 divergences, 0 flaky, 0 harness; `nightly.json` diff = only that entry; `git diff --exit-code .reports/tsl/drt/divergences.json` → exit 0 · spec checks (registries, links, ccr: 181/181) exit 0 · `pnpm check`: only failure is `tests/differential/evaluate-decision.differential.test.ts` (3 tests, `fiber.succeedWith is not a function`: the sibling `../qadi` resolves effect@4.0.0 against the repo's rc.117); it fails identically on a clean `main`, 4585 other tests pass.
- Evidence: `.reports/tsl/drt/{pr,nightly}.json`; branch tsl/T-VAL-01-sentinels.
- Deviations: `argsFromJson` returns the `{utf16}` in-memory kind (`fromJson` keeps it until T-VAL-02); the test asserts the string reading through `compareValues` at null/str/num instead of `{k:"str"}` equality. CCR reserved in the branch (claim commit predates it).
- Open: none. The qadi effect-version mismatch is an environment issue (reviewers: it fails on `main` too).
- Next: T-VAL-02 owns the `{utf16}` kind and `unitsOf`; `resolveType`/`resolveShared` untouched.

### 2026-10-04T05:00Z · claude-review-val01 · review → done
- Verdict: approved. Diff read against Deliverables/Out of scope/Pitfalls: only `touches` files changed (plus the task file and spec/README.md Change History, required by the CCR); `resolveType`/`unitsOf`/`resolveShared` untouched; sentinel spellings kept in `literalPools`; tests replaced, not layered (typed-reading rows, the ambiguous-harness test and every `compareDetailed(...).ambiguous` assertion deleted; new canonical-wire rows for utf16 at STR/null/rec/arr/map key, bare "NaN" a divergence at every type incl. null, classify opaque thrown = divergence never harness, seeded property, makeCase request carries `{"utf16":[`, argsFromJson string reading).
- Re-ran: `rg` deletion pattern over `packages/drt/src` → no match · vitest compare+run → 54/54 · `lake build tsl-oracle` ok · `drt --profile pr --jobs 4` → PASS, 16603 cases, pr.json byte-identical to the committed one (regenerates deterministically) · `drt --profile nightly --jobs 8` → exit 0, PASS, 1 000 070 cases, 0 divergences, 0 harness; `git diff main -- .reports` = only the two removed blindSpots lines; divergences.json byte-identical (after the nightly run) · spec checks registries/links/ccr (181/181) exit 0 · rebased onto main (clean, no README conflict; CCR-EL-183 unique, 184/185 reserved by others) · `pnpm check` on the rebased branch: 4585 pass, only failure is the known baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests, qadi effect@4.0.0) · `node .tasks/tracker.mjs --write` run on main.
- Notes: deviation (argsFromJson returns the `{utf16}` kind until T-VAL-02; test asserts via compareValues) accepted.
