---
id: T-P1-06
title: "JsString (UTF-16) implementation, spec and grids"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T01:57:06Z
size: L
priority: normal
depends_on: [T-P1-04]
human_gate: null
touches:
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Tests/GridString.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/grids/string.mjs"
  - "scripts/gen-lean-grids.mjs"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "lean/TsLean.lean"
kpis: [TSL-S2, TSL-S7]
adrs: [ADR-EL-009]
evidence: [EV-11]
ccr: CCR-EL-103
---

# T-P1-06 — JsString (UTF-16) implementation, spec and grids

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-04](T-P1-04-jsnum-impl-grid.md)
> **Unblocks:** [T-P1-08](T-P1-08-map-set-math-object.md), [T-P1-EXIT](T-P1-EXIT-p1-exit.md), [T-P4-01](../../P4-drt/tasks/T-P4-01-value-encoding.md), [T-P1-12](T-P1-12-p1-normative.md)

## Goal

`TsLean.String` models JS strings as UTF-16 code units with every operation in the reference table (incl. lone surrogates, code-unit ordering, `slice`/`substring`/`indexOf` rules, `trim` whitespace set, ASCII-only case mapping). Grids from Node verify each op, and the normative spec `012-jsstring-semantics` covers strings.

## Why

Lean `String` is code points and can't hold lone surrogates. Length, indexing and ordering all differ from JS (EV-11, review T8). ADR-EL-009.

## Read first

- [JsString/Array reference](../../../reference/JSSTRING-ARRAY-semantics.md)
- ECMA-262 §22.1 (String objects)

## Deliverables

- `String.lean` (`structure JsString where units : Array UInt16`, `ofString`, `toString?`, ops, `lt`/`le` with a total-order proof, `DecidableEq`)
- the string section of `spec/components/012-jsstring-semantics.md` + a CCR row
- a string grid in `gen-lean-grids.mjs` (inputs: `""`, ASCII, `"😀"`, a lone surrogate `"\uD800"`, mixed; ops × argument grids incl. negative/out-of-range indices)

## Instructions

1. `ofString` encodes code points to UTF-16 (the same algorithm as T-M0-07's `utf16Units`).
2. Generated literals with lone surrogates use the units constructor directly (the translator's job; provide `JsString.ofUnits`).

## Acceptance criteria

- [ ] `node scripts/gen-lean-grids.mjs --check` and `lake build TsLean` exit 0
- [ ] the grid includes the EV-11 pair and asserts JS order
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `indexOf("", from)` returns `min(max(from, 0), length)` (`"abc".indexOf("", -5) === 0`; review I2).
- `split("")` splits into **code units**, breaking surrogate pairs, exactly like JS.
- `replace`/`replaceAll` with a **string** pattern still expand `$&`, `` $` ``, `$'`, `$$` in the replacement (`"abc".replace("b","$&$&") === "abbc"`). Model GetSubstitution, or refuse replacements containing `$`.
- `repeat` throws RangeError at the engine's maximum string length (`"a".repeat(2**29)` throws in V8). Model results longer than 2^29 − 24 units as `fail unsupported` (engine-dependent), not as success.

## Out of scope

- Regex, Intl, full Unicode case mapping (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T03:20Z · omp-lean-p1-06 · in-progress → in-progress (gate escalation open)
- Did: `lean/TsLean/String.lean` (UTF-16 code-unit model per ADR-EL-009: `ofString`/`ofUnits`/`toString?`, `length`, `strictEq`, `lt`/`le` with the total-order proofs `lt_total`/`lt_asym`/`le_total`/`le_iff_lt_or_eq`, `get`/`atIdx`/`charAt`/`charCodeAt`/`codePointAt`, `slice`/`substring`, `indexOf`/`lastIndexOf`/`includes`/`startsWith`/`endsWith`, `append`, `split`, `trim`/`trimStart`/`trimEnd`, `repeatStr`, `padStart`/`padEnd`, `replace`/`replaceAll` with GetSubstitution, ASCII-only `toUpperCase`/`toLowerCase`, spec lemmas `append_assoc`/`length_append`/`strictEq_eq`); `scripts/grids/string.mjs` → 4015 Node-derived guards in `lean/TsLean/Tests/GridString.lean` (EV-11 pair rows included and asserted); imports appended to `lean/TsLean.lean` and `lean/TsLean/Tests.lean`; `spec/components/012-jsstring-semantics.md` (EL-COMP-012, CCR-EL-103) + `spec/components/index.yaml` row + `spec/README.md` Change History 1.107. JS names `at`/`repeat` are Lean keywords → `atIdx`/`repeatStr` (documented in docstrings and spec §1/§10).
- Deviation 1 (PROTOCOL §6.3): `scripts/gen-lean-grids.mjs` (not in original touches) — `renderGrid` hardcodes `import TsLean.Num`/`import TsLean.Result` and the `EL-COMP-006` id, so no new grid area can reference its own module; added backward-compatible knobs `generated.imports` and `generated.component` (defaults keep GridNum.lean byte-identical, verified with `--check` before and after). Coordinated with omp-lean-p1-07, who cherry-picked the same hunk (a0ae13d) for T-P1-07; both sides add the path to touches per §6.3.
- Deviation 2 (PROTOCOL §11.4/§10): registering CCR-EL-103 (required by DoD) raised the register high-water past T-M0-05's pending reservation CCR-EL-102 (codex-m0-05, claimed, no commits), so `check-plan` — unchanged — now errors on that task file and `pnpm check` cannot exit 0 on this branch until T-M0-05 registers 102 or the reservation rule is corrected (validator requires exceeding the CURRENT high-water; the protocol text only requires it at reservation time). Escalated to Main with options (T-M0-05 lands first / gate-fix task T-M0-17 / owner decision). All other gates are green (below).
- Acceptance: `lake build TsLean` → exit 0; `lake build TsLean.Tests` → exit 0 (8 modules); `node scripts/check-lean-axioms.mjs TsLean` → "8 source files, 397 declarations, clean" (exit 0); `node scripts/gen-lean-grids.mjs --check` → exit 0 ("GridNum 6364 guards up to date", "GridString 4015 guards up to date"); generator double-run → GridString.lean md5 8991f803214b0ae3af2a0458b9671408 identical across runs; grid includes the EV-11 pair (`"😀" < "！"` = `true`, its converse `false`) with a Node consistency check; grid guards: 4015 rows, 0 failures (`lake env lean GridString.lean` clean after fixing `findFrom` position alignment, `splitGo` remainder branch, and GetSubstitution `$&` take); `node spec/scripts/check-registries.mjs` → "5 registries OK"; `check-links.mjs` → "118 active links OK"; `check-ccr.mjs` → "102 registered, 102 cited, coverage OK" (all exit 0); `node scripts/check-plan.mjs` → exit 0 on main's task set, but 1 error on the branch from T-M0-05's pending reservation (Deviation 2); `pnpm check` → BLOCKED at step 10 by the same (exit 1) — the only open item.
- Evidence: commits fd4318b, a0ae13d, 31fd72c, 395f668 on tsl/T-P1-06-jsstring; grid diff coverage per op in `scripts/grids/string.mjs`; ECMA edge semantics pinned against Node (`"aaa".replaceAll("aa","b") = "ba"`, `padStart(2**29)` → RangeError, `"a😀b".split("")` breaks pairs).
- Open: pnpm check green-light depends on the CCR-EL-102/103 sequencing (Main adjudicating); then flip status → review.
- Next: reviewer re-runs the acceptance commands above; T-P1-08 can build on `JsString` (unit-level `split`, `indexOf` rows ready for Map/Set key semantics).

### 2026-09-27T05:20Z · omp-lean-p1-06 · in-progress → review
- Did: resolved the CCR-102/103 sequencing via Main-authorized T-M0-17 — reviewed (repro: active-task exemption ✓, todo-stale rejection ✓, duplicate rejection ✓, diff surgical) and squash-merged it to main (df949ed, done 7b4f3aa); rebased this branch onto main (c6bacee tip); appended the second handoff entry; flipped status → review.
- Acceptance: `pnpm check` → exit 0 on the rebased branch (plan lint clean; vitest 56 files / 293 tests passed; `check-step 49` grid currency green for both areas; `lake build TsLean` + `TsLean.Tests` green; `check-lean-axioms TsLean` clean, 397 declarations; package typecheck green); `node scripts/check-plan.mjs` → exit 0; spec checks all exit 0; generator double-run byte-identical; `git diff --stat main...HEAD` confined to the touches list (+ `scripts/gen-lean-grids.mjs` justified in Deviation 1).
- Evidence: branch tip c6bacee; main df949ed/7b4f3aa (T-M0-17).
- Open: none.
- Next: reviewer — re-run the acceptance commands from a clean checkout of tsl/T-P1-06-jsstring; merge order vs T-P1-07 is free (shared surfaces are append-only; keep both sides).
