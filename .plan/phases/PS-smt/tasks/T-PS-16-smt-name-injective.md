---
id: T-PS-16
title: "`smtName` is not injective: `l:x#2`, `l:x_2` and fresh `l:x` names can spell one SMT symbol"
phase: PS
lane: smt
status: review
owner: claude-impl-ps16
claimed_at: 2026-09-30T13:36:01Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/**"
  - "packages/smt/src/names.ts"
  - "packages/cli/test/analyze.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-PS-16 — Injective SMT names

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Found by:** T-P0-58 (omp-front-58, 2026-09-30), auditing every consumer of `LocalId` spellings.

## Goal

`smtName` (`packages/smt/src/encode.ts`) maps `:` and `#` to `_`, and `fresh` appends `_<counter>`: a parameter `x_2_7` (`l_x_2_7`) and the 7th fresh constant of `l:x#2` (T-P0-58's numbered ids) or of `l:x_2` spell the same symbol. Z3 rejects the duplicate `declare-const` (loud, no wrong verdict), but the analyzer then reports nothing for the function. Make the mapping injective (escape `_` first, or quote every symbol `|…|`) and keep `reify.symbolForParam` in step.

## Acceptance criteria

- [x] a test with a parameter and a local whose names collide under the current mapping: one declaration each, the query runs
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T14:40Z · claude-impl-ps16 · claimed → review
- Red on main (real front end, `ts-lean analyze` on `//@ ensures __result > x` `shadow(x, x_2_1) { let r = x; { const x = r + x_2_1; r = x } return r }` and `half(result: boolean, x) { return x / 2 }`): `shadow` spec and no-fail both `unknown` "solver error: invalid declaration, constant 'l_x_2_1' … already declared" (the inner `x` is `l:x#2`, its first fresh copy spelled the parameter's symbol); `half` no-fail `unconfirmed` "encoder bug: reify half/result: model assigned jsNegInf to a bool input" — reify fell back to the bare parameter name and read the encoder's own `result` constant. Both real bugs were lost. No false BOUNDED was reachable: Z3 (z3-solver) rejects every duplicate declaration (constant, selector, datatype sort) and every ambiguous reference to same-named constants of two sorts, so each symbol collision was loud; the silent hole was the reverse map. Branch: all three rows REFUTED, confirmed on the real TypeScript (`half` input `{result: false, x: -Inf}`, `defaulted: ["result"]`).
- Did: `packages/smt/src/names.ts` (new): program names become quoted symbols `|<kind>:<escaped>[/<part>]|` — `v` (parameter/local id), `v` + `/n` (the encoder's n-th fresh copy of a local), `rec`/`mk` (record sort/constructor, keyed by declaration id, not bare name), `sel` (record id + field). `escapeName` keeps `[A-Za-z0-9_$#:.@-]` and writes every other UTF-16 unit (non-ASCII, lone surrogates, `|`, `\`, `/`, `%`, whitespace, parens) as `%XXXX`; `unescapeName`/`decodeSymbol` invert it, so the map is injective by construction, and disjoint from the encoder's own simple symbols (`result`, `g_<n>`, `hv_*`, prelude), none of which contains `:`. encode.ts: `smtName` = `localSymbol`; fresh constants take a typed base (internal word or `{ local: id }`); record symbols via names.ts (the lossy `quoted` is gone); havoc/literal memo keys are JSON (terms now contain `|`). reify.ts: `symbolForParam` = `smtName`; a parameter is read only under its symbol (bare-name fallback removed, in `reifyInputs` and `inputClass`); model names compared as SMT-LIB symbols (`|s|` = `s`); `parseModel` reads quoted names; record constructors matched by declaration id.
- Tests: `packages/smt/test/names.test.ts` (10): the shadow collision (one declaration each, all declared symbols distinct, REFUTED + replay), `half` (REFUTED, `result` defaulted; a bare-name model entry is never read), record fields `a|b` / `a_b` / `a\b` (REFUTED; on main two spelled `|R.a_b|`), two records named `P` (two sorts); property over > 6000 adversarial names (every string of ≤ 2 symbols of a 27-symbol alphabet incl. `:#_|\%/`, é, π, lone surrogates, whitespace, parens; every string of ≤ 4 core characters; 2000 seeded (0x7516) longer ones): escape round-trips and is injective, every symbol decodes back to its name and no two of `v`/copy/`rec`/`mk`/`sel` coincide, disjoint from internal symbols, Z3 accepts one declaration per name and the model reads back through `symbolForParam`. `packages/cli/test/analyze.test.ts`: the end-to-end case above through the real front end. Existing smt tests updated to the new spellings.
- Touches: added `packages/smt/src/names.ts` (new module) and `packages/cli/test/analyze.test.ts` (end-to-end regression through the real front end; no in-flight task holds it).
- Acceptance: `pnpm vitest run packages/smt` → 11 files, 115 passed (three runs); `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts` → 117 passed (before adding the new case), new case passed; `pnpm tsc -p packages/tsconfig.json` → exit 0; `pnpm check` → exit 0 (157 files, 4250 tests; tree clean after); `node scripts/check-plan.mjs` → exit 0. No spec change (symbol spelling is not normative in spec 010), no CCR.
- Open: not SMT symbols, left as is: `evalExpr`'s var fallback strips `^.*[#/]` (`l:x#2` → `2`; loud EncoderBug, only reachable for a spec var that is not a parameter id); a parameter named `__result` is shadowed by the reserved spec binding (spec-language design, T-PS-02); `enumerateInputs` channel names are caller-chosen.

