---
id: T-PS-16
title: "`smtName` is not injective: `l:x#2`, `l:x_2` and fresh `l:x` names can spell one SMT symbol"
phase: PS
lane: smt
status: done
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

> **Status:** `done` · **Size:** S · **Lane:** smt · **Found by:** T-P0-58 (omp-front-58, 2026-09-30), auditing every consumer of `LocalId` spellings.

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

### 2026-09-30T14:55Z · claude-reviewer-ps16 · review → done
- Review: approved with one reviewer fix. Rebased onto main twice (3ffeb797, then c19154c7, T-P3-14: front-end ownership only); main's new commits do not touch this task's files. `pnpm check` re-run after the second rebase → exit 0 (159 files / 4277 tests + 7).
- Injectivity checked. `escapeName` is a prefix code: each output token is a kept character or `%XXXX`, and `%` is never kept, so decoding is unique. `unescapeName` refuses non-canonical escapes. The kind is one of `v`/`rec`/`mk`/`sel`, none containing `:`, so the first `:` ends it. Parts are joined by `/`, which escaped text never contains. The copy part is a decimal numeral, and `v:<id>` (one part) never equals `v:<id>/<n>` (two parts). `sel` always has two parts and `rec`/`mk` one, so no two kinds coincide. Program symbols always contain `:`, which is illegal in an SMT-LIB simple symbol. So Z3 prints them with bars, and no internal simple symbol (`result`, `bound-exceeded`, `g_<n>`, `fid_<n>`, `iter_<n>`, `hv_*`, prelude) can equal one, even though `|s|` = `s`. Escaped text contains no `|`, `\`, whitespace, parens or `"`. So it is a valid quoted symbol, `define`'s atomic-term test and `readSexpr` keep treating it as one atom, and the regex in `parseModel` reads it.
- Every program-derived symbol goes through names.ts. Parameters, fresh copies of locals (let, assign, merge, for-of binding), record sort, constructor and selectors all do, and records are keyed by declaration id. Other names are the encoder's own: callees are `reportUnsupported`, never a symbol; `hv_${kind}` takes an internal RoundKind; havoc/literal memo keys are JSON; `inputs.ts` channels are chosen by the caller (noted by the implementer). No consumer outside packages/smt/src reads symbol spellings (git grep). Spec 010 §184's `(mk:R …)` is informal (R is a metavariable).
- Bare-name fallback removal: a parameter missing from the model is defaulted and recorded in `defaulted`. Replay is still the arbiter: REFUTED only on a real violation. BOUNDED comes only from unsat, which reify does not touch. solve.ts's verdict mapping is unchanged (timeout/unknown → unknown).
- Z3 model output checked directly (scratch probe through `runCheck` + `parseModel` + `decodeSymbol`): `a b`, `é`, `|`, `\`, `"q"`, `(x)`, `%`, `;`, 😀 (surrogate pair), a lone `\ud800`, `#@$.-_:`, and a record `t:i#R|é` with fields `a b` and `|`. Z3 prints each as the same quoted symbol, and each decodes back to its exact name and value.
- End to end (real front end, `ts-lean analyze`): parameters `café`, `π`, `$x`, `_é`; parameters `g_1`, `fid_1`, `iter_1`, `hv_add`, `result`, `jsNaN` with a local `JsNum`; an interface with fields `"a b"`, `"é"`, `"|"`, `"a|b"`. Every query was REFUTED and replay-confirmed, with inputs by the right names; an `ok` function was BOUNDED; 0 unconfirmed, 0 unknown.
- Implementer's red check reproduced: with main's encode.ts and reify.ts, the new CLI case gives `half` unconfirmed ("encoder bug: … jsNegInf to a bool input") and `shadow` spec and no-fail unknown ("constant 'l_x_2_1' … already declared").
- Defect found and fixed (4efd7616): the updated loop-bound test in encode.test.ts used `/…\(seq\.len |v:l:accounts|\)…/`. The unescaped `|` made the regex an alternation that matches any script containing `v:l:accounts`, so the assertion was vacuous. Red: with the encoder's `(assert (=> … bound-exceeded))` for the loop bound commented out, the old regex still passed and the escaped one fails. Green on the real encoder. No other regex in the diff has an unescaped bar. A stale `(|mk:R| …)` comment in reify.ts was also refreshed.
- Acceptance (on the rebased, fixed tree): `pnpm vitest run packages/smt` → 11 files, 115 passed (3 runs). `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts` → 118 passed. `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → OK (267 tasks, 1 unrelated overlap warning T-P2-12/T-P2-30). `pnpm check` → exit 0 (158 files / 4254 tests + 7; Lean build and axioms clean; tree clean after).
- Filed: none. Open: the implementer's residuals stand (evalExpr's var fallback strips `^.*[#/]`, a loud EncoderBug only for a spec var that is not a parameter id; a `__result` parameter is spec-language design, T-PS-02).
