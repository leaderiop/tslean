---
id: T-P2-51
title: "Synthesized declaration names are built by concatenation (`Record` + capitalized field names / tags) and registered with an unchecked `ctx.decls.set`: two different shapes, or a shape and a user declaration, share one name and the later one silently replaces the earlier in TSIR"
phase: P2
lane: front
status: in-progress
owner: wf30-impl-T-P2-51
claimed_at: 2026-12-01T22:35:20Z
size: M
priority: normal
depends_on: [T-P2-48]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/src/backward.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/fixtures/synthesized-names/**"
  - "packages/translate/test/synthesized-names.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-51 — Synthesized declaration names are not injective, and a collision overwrites

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-48 (claude-impl-48, noted in its handoff) and its review (claude-reviewer-48, 2026-09-30), reviewer probes on the T-P2-48 branch (extract → emit → real Lean vs fresh Node).

## Goal

Two different TSIR type declarations never share a declaration id. Every synthesized name is either an injective function of the shape it names, or a collision is detected and resolved deterministically (or refused with a located code). The corpus stays byte-identical.

## Why (measured, typescript@7.0.2, real pipeline)

`synthesizedName(kind, parts)` (`packages/front/src/types.ts`) is `kind + parts.map(capitalize).join("")`. It is used for anonymous records (sorted field names), literal-union enums (sorted members), unnamed discriminated unions (tags), their variant records (`Record` + tag, or `<alias>` + capitalized tag) and intersections (`Merged…`). It is not injective, and the registration sites (`mapObject`, `mapAliasTargetNode`, `mapIntersection`, the union member records) call `ctx.decls.set(id, …)` without checking whether `id` already holds a DIFFERENT declaration. Only the enum site checks, and it keeps the first.

Reviewer probes (all in one module):

- `type ᵤ0041 = { readonly p: number }` and `type A = { readonly p: string }`: both aliases' targets are `RecordP`, and the second silently replaces the first. `(a: A) => a.p` then fails in Lean with `a.p : JsNum, expected JsString`.
- `export interface RecordQ { readonly r: string }` and an anonymous `{ readonly q: number }` in the same file: the synthesized `RecordQ` replaces the user's interface, and `(s: RecordQ) => s.r` fails in Lean (`Invalid field r`).
- A named union whose tags differ only by case (`{ kind: "a"; v: number | null } | { kind: "A"; v: number | undefined }`): both variants get the record `ShA`, and the second one's fields win. `ShA.v` has `none: "undef"` for both variants, and the module does not elaborate.
- Concatenation: `["ab", "Cd"]` vs `["abCd"]`, `["aB", "c"]` vs `["a", "bC"]` (`RecordABC`), and in lone-surrogate strings `["\uD800", "\uDC00"]` vs `["𐀀"]` (the synthesized enum `EnumB𐀀` for `"B" | "\uD800" | "\uDC00"`).
- `{ p: number | null }` vs `{ p: number | undefined }` share `RecordP`, with the last `none` kind kept. The translation agreed with Node on every row probed, because `===`/template/`??` read the use-site type. But the TSIR record now misstates a field of one of them. The DRT oracle (`packages/translate/src/oracle.ts`) and the structural shapes read field types from the declaration.

Every translation probe that differed was LOUD: Lean's structures are nominal in their field names and carriers. No silent wrong meaning was found. But the TSIR is wrong, and the translation is safe only because Lean happens to reject it.

Related, the same pattern in the translator: `Thrown_${fn.name.replaceAll(/[^a-zA-Z0-9_]/g, "_")}` (`packages/translate/src/backward.ts`) gives `f$` and `f_` the same `Thrown_f_`, and `errorTypeName` there writes a ref's raw declaration name instead of `declName(…)`.

## Read first

- `packages/front/src/types.ts`: `synthesizedName`, `declIdFor`, and every `ctx.decls.set` (grep).
- `packages/translate/src/types.ts` `declName`: the injective `ᵤXXXX` spelling from T-P2-48, which is the model for an injective encoding.
- `packages/translate/src/backward.ts`: `throwUnionDecl`, `errorTypeName`.

## Deliverables

- `packages/front/src/types.ts`: one registration helper used by every synthesized-declaration site. If `id` is free, register. If it holds a structurally identical declaration, reuse it. If it holds a different one, disambiguate deterministically (a pure function of the shape, never a checker id or registration order), or refuse with a located TSIR code. A user-declared name always wins over a synthesized one.
- `packages/translate/src/backward.ts`: `Thrown_` names made injective (through `mangleIdent`/`declName`-style escaping), and `errorTypeName` goes through `declName`.
- Tests: the probes above, each extracted and either compared with Node in real Lean or refused with a located code.

## Instructions

1. Add the helper and route every `ctx.decls.set` of a synthesized declaration through it. Keep the enum site's "first wins" only when the two members lists are equal.
2. Choose the disambiguation so that NO corpus name changes. Only a collision gets a new name. Check with `gen-corpus-lean --check` and `gen-tsir-goldens --check`.
3. Fix the two `backward.ts` spellings.
4. Tests as in Deliverables. They must be red on main.

## Acceptance criteria

- [ ] every probe above agrees with Node in real Lean, or is refused with a located code — `pnpm vitest run packages/translate/test/synthesized-names.test.ts packages/front/test/synthesized-names.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-tsir-goldens.mjs --check` → 0 (byte-identical)
- [ ] `pnpm check` exits 0

## Pitfalls

- Synthesized names are compared by `namedRecordOf` / `namedUnionOf` / `variantRecordOf` and by the union transaction's saved id sets, so a rename must keep those in step.
- The DRT oracle and the shapes read `decl.fields`, so a stale declaration there is a harness bug even when Lean elaborates.

## Out of scope

- Literal-node text and computed keys (T-P2-50).
- The Schema text path (T-P2-52).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-48 · created
- Probe: reviewer fixtures (kept in the reviewer scratchpad, reproduced in Why) on the T-P2-48 branch after rebasing onto `3fee6f74`+.
