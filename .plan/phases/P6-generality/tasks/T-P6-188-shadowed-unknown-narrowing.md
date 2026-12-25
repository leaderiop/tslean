---
id: T-P6-188
title: "An `unknown` parameter that shadows another local and is narrowed by a `match` is emitted under a name Lean does not parse (`x#2_kind_N`)"
phase: P6
lane: translate
status: done
owner: wf165-impl-T-P6-188
claimed_at: 2026-12-25T06:01Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/shadowed-unknown-narrowing.test.ts"
  - "packages/translate/test/fixtures/shadowed-unknown-narrowing/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-188 — a narrowed `unknown` parameter that shadows another local

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-rev-T-P6-173`, who met it in a probe of T-P6-173. It does not come from that task.

## Goal
The function below elaborates.

## Why
It is extracted and emitted, and the real compiler rejects the text (`unexpected token '#'; expected '=>'`). Loud, never a wrong value:

```ts
export function shadowed(x: unknown): string[] { return Array.isArray(x) ? x.map((x) => (typeof x === "string" ? x : "?")) : [] }
```

The inner `x` is the local `x#2`, written `«x#2»` where it is bound and read. The payload of its `match` is named from the raw name and is not escaped:

```lean
pure (match «x#2» with | .str x#2_kind_6 => (x#2_kind_6) | _ => (TsLean.JsString.ofUtf16 "?"))
```

With the inner parameter named `y` it elaborates.

## Read first
- `withMatched` in `packages/translate/src/unknown-match.ts` (``ctx.names.fresh(`${ctx.lean.local(guard.id)}_kind`)``), and how `packages/translate/src/lean-names.ts` escapes a local
- The other fresh names built from a local's name (`${name}_kind` in `packages/translate/src/expr.ts`): check each with a shadowed local, and add the file to `touches` if one is affected

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/shadowed-unknown-narrowing.test.ts` → exit 0, against the real Lean compiler: a shadowed `unknown` parameter narrowed to each kind that has a payload gives Node's values, in a `?:` and in an `if`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-loop-examples.mjs --check` → exit 0
- [x] Hand-applied mutants of the new code are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The spelling of a shadowed local itself.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T06:13Z · wf165-impl-T-P6-188 · in-progress → review
- Did: `withMatched` (`packages/translate/src/unknown-match.ts`) names the arm's payload after the local in plain identifier characters (`x_2_kind_6`), as `bindMonadic` already does for the extraction's. The same defect hit a local with a `$` in its name (`$v_kind_N`), so it has a row too. Names of plain locals are unchanged. New test and fixture (12 functions: each kind with a payload in a `?:` and in an `if`, three nested locals of one name, the shadowed local read beside the shadowing one, a `const` of an inner block, `$v$`), a README row, a `SPAWNING_TESTS` entry.
- Other fresh names built from a local's name (*Read first*): in `expr.ts` every `${name}_kind` goes through `bindMonadic`, which replaces the same characters; the other `fresh` calls take a fixed base. None is affected, no other file changed.
- Acceptance:
  - `npx vitest run packages/translate/test/shadowed-unknown-narrowing.test.ts` → exit 0, real Lean compiler
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-188`, `npx vitest run tests/vitest-projects.test.ts`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0 each; the static steps of §9.2 rule 3 → exit 3 (their pass)
- Affected files: `npx vitest run --maxWorkers=4` on `unknown-constructor-match`, `mutation-expr-s06`, `shadowing`, `unknown-inspection`, `unknown-element-names`, `name-capture` → exit 1, 84 passed, 1 failed: `name-capture` › "over every translator fixture" refuses a fixture local named `none`. That function (`«none#0»`) was removed from the new fixture; `name-capture` and the new test re-run → exit 0, 8 passed. The source under test did not change between the two runs.
- Tree: 36b124467747cf48e477fa845e1b18186a4ed6fc (before this entry); base c64f22ee443d70bec663a50da41cb665e903e584
- Baseline-only: not run (no full check, §9.2)
- Probes: 4 mutants, 4 killed, all by the new test: no replacement → `unexpected token '#'`; only the first character replaced → `unexpected token '$'`; only `#` replaced → `unexpected token '$'`; only `$` replaced → `unexpected token '#'`
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none beyond the tests
- Deviations: 1. a local spelled like the emitter's vocabulary (`none`, emitted `«none#0»`) has no committed row, because the validator of `name-capture.test.ts` keeps such locals out of the translator fixtures; it elaborated and gave Node's values while it was in the fixture.
- Open: none
- Next: rebase onto `main` (it moved: T-P6-177 and others merged); `git merge-tree` against `main` conflicts only in `fixtures/README.md` and `SPAWNING_TESTS`, both append-only: keep both entries.

### 2026-12-25T06:26Z · wf165-rev-T-P6-188 · review → done (approved, §9.2)
- Diff: inside touches, no tracker edit, one behaviour change (the payload's name in `withMatched`), the same replacement as `bindMonadic`. Every other `fresh` base in `packages/translate/src` is fixed text or goes through that replacement: checked by grep.
- Deviation 1 (no row for a local named `none`): accepted, it takes the same replacement as the `#` rows.
- Added by the reviewer: `sameStem` (fixture and row). `x#2` and a source local `x_2` now share their plain characters, so only the fresh counter keeps the two payloads apart. Mutant "the payload name is not fresh" survived the implementer's rows; with this row Lean rejects the `#guard` (wrong value).
- Acceptance, re-run: `npx vitest run packages/translate/test/shadowed-unknown-narrowing.test.ts` → exit 0; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0
- Mutations: no replacement, `#` kept, `$` kept → killed; not fresh → killed by `sameStem`; a wrong expected number in the test → killed. "The enclosing match of the same local is not restored" survives this test file: code this task did not change, not run against the other suites.
- Probes (not committed), exit 0 in the real compiler: a parameter `é`, a parameter `$`, source locals named `x_2_kind` and `x_2_kind_1` to `_4`, a `const x_2: unknown` beside `x#2`.
- Rebase onto `main` 7ff15c6c4: conflicts in `fixtures/README.md` and `SPAWNING_TESTS` only, both entries kept. R4: no regenerated artifact listed.
- Pre-merge gate on the rebased tree: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 274 files, 4023 passed (record 6e85bd52474993d2); typecheck, front hygiene, check-plan, touches-diff, step 74 → exit 0; the static steps of §9.2 rule 3 → exit 3 (their pass); the source guards → exit 0, 259 passed; the wave's list of 8 files → exit 0, 312 passed
- `main` then moved by 83be622ac, a plan commit (documents of `.plan/` only): nothing to run again but check-plan.
- Baseline-only: not run (no full check, §9.2). Flakes: none.
