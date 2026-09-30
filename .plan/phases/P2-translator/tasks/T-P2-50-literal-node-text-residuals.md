---
id: T-P2-50
title: "An object-literal computed key `[k]` is read as the identifier's TEXT `k` (SILENT: `{ [p]: 1, [q]: 2 }` with `p = \"q\"`, `q = \"p\"` swaps the fields in Lean), string-literal NODE texts still read over the BOM-dropping API wire (object-literal and destructuring keys, Effect tags/keys), and declaration names reach docstrings raw"
phase: P2
lane: front
status: done
owner: claude-impl-p250
claimed_at: 2026-09-30T10:48:02Z
size: M
priority: critical-path
depends_on: [T-P2-47, T-P2-46, T-P2-48]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/types.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/front/test/fixtures/literal-node-text/**"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-54-refused-owner-lean-errors.md"
  - ".plan/phases/P2-translator/tasks/T-P2-56-module-statements-ambient-consts.md"
  - ".plan/phases/P2-translator/tasks/T-P2-49-record-string-key-access.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-50 — Literal node texts and checker property names: the T-P2-47 residuals

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** critical-path (a silent wrong-meaning bug, step 0)
> **Found by:** the T-P2-47/T-P2-46 review (omp-reviewer-3, 2026-09-30), reviewer probe on the T-P2-46 stack (extract → emit → real Lean vs fresh Node). Step 0 found by T-P2-48 (claude-impl-48) and shown silent by its review (claude-reviewer-48, 2026-09-30).

## Goal

Every object-literal key is the key JavaScript uses (a computed key is its expression's VALUE, never its text), every string-literal node the front-end reads takes its value from `exactLiteralText` (never the API's `node.text`), and every property name the checker reports with U+FFFD is recovered or refused with a located code (T-P2-48). No Lean elaboration error stands in for a refusal.

## Why (measured)

**SILENT (step 0).** `propertyNameText` (`packages/front/src/lower/expr.ts`) reads a `ComputedPropertyName` as its expression's `text`. For `[p]` that is the identifier's NAME `p`, not its value. The same function names shorthand, destructuring and parameter bindings. Reviewer probe on the T-P2-48 branch (extract → emit → real Lean vs fresh Node):

```ts
const p = "q"
const q = "p"
interface PQ { readonly p: number; readonly q: number }
export const swapP = (n: number): number => {
  const o: PQ = { [p]: n, [q]: n + 1 }
  return o.p
}
```

The emitted `let o := ({ p := n, q := add_1 } : Record_PQ); return o.p` elaborates. `swapP 0` is `0` in Lean and `1` in Node (6/6 rows disagree, no error, no refusal). When the key texts do not happen to cover the literal's fields, the result is LOUD instead: `{ [KEY]: n }` with `KEY = "a"` fails with `Fields missing: a`, and a computed key into an index signature is refused TSL-E214. A key whose expression is not an identifier (`[o.k]`) becomes the raw source text `[o.k]`.

T-P2-47 cooks string-literal EXPRESSIONS and template parts from source, because the TS 7 API decodes node `text` per segment with a `TextDecoder` that drops a leading U+FEFF. Other readers of the same node kind still use `node.text`:

- `propertyNameText` (`packages/front/src/lower/expr.ts`): object-literal keys, destructuring keys, parameter binding names. Probe: `const o: { readonly "﻿a": number; readonly a: number } = { a: 2, "﻿a": 1 }; return o.a` — Node 2; emitted Lean fails with `Fields missing: «﻿a»` (both keys became `a`). LOUD today, but only because the record constructor checks field coverage.
- `stringLiteral` in `packages/front/src/adapters/effect.ts`: service keys, `Data.TaggedError(...)`/`catchTag(...)` tags (not probed: a leading-BOM tag would drop the BOM, while an expression literal `e._tag === "﻿…"` compares the exact units).

Plain record property names (`{ readonly "\uD800": number }`) arrive from the checker as U+FFFD (three per lone surrogate). **Superseded by T-P2-48:** such names are now recovered from the declarations of the property (`exactPropertyName`) on the record, interface, intersection and union paths, and refused TSL-E100, located, only when no declaration spells them (a mapped type's property).

`emit.ts` writes `decl.name` raw into docstrings (`/-- \`Record\uD800\`: the canonical shape …`), so a lone surrogate in a synthesized name reaches the file as U+FFFD — inside a comment only, but the only place emitted text is not exact; `docCommentText` exists for this.

## Instructions

0. (SILENT, first.) An object-literal key is its JavaScript key. A computed key takes the value of its expression's string (or number) literal TYPE, through `exactStringLiteralOf` (T-P2-48) for strings, so `[p]` with `const p = "q"` is `q`. A computed key whose type is not a single literal is refused with a located code, never its text. Apply the same to destructuring and parameter binding names read through `propertyNameText`. Add the probe above (and the swapped variant `swapQ`) as Node-vs-Lean rows.
1. Replace every `node.text` read of a `StringLiteral`/`NoSubstitutionTemplateLiteral` node in the front-end with `exactLiteralText` (grep `SyntaxKind.StringLiteral` and the `text` reads in `lower/expr.ts`, `adapters/effect.ts`).
2. ~~Refuse (TSL-E100) a record whose checker property name is not `checkerTextIsExact`, in the plain record mapping.~~ Superseded by T-P2-48 (recovered, or refused TSL-E100 located when no declaration spells the name). Nothing to do.
3. Route every `decl.name` in emitted docstrings through `docCommentText`. Since T-P2-48 this matters more: recovered names reach docstrings. `packages/translate/test/checker-string-fidelity.test.ts` pins 18 such comment lines and must be updated to 0.
4. Tests: the probes above (step 0 included), each against Node in real Lean or refused with a located code, and red on main. The corpus stays byte-identical.

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer-3 · created
- Probe: reviewer fixture (`objBomA`/`objBomB`, `LoneKey`/`loneKeyLit`, `destructLone`/`twoLone` — the destructuring ones are refused TSL-E230) on the T-P2-46 branch after T-P2-47's merge; the emitted text's docstrings hold `Record\uD800`-style names.

### 2026-09-30 · claude-reviewer-48 · todo → todo (extended)
- Step 0 added: an object-literal computed key read as its identifier's text is a SILENT wrong-meaning bug (reviewer probe `swapP`/`swapQ` on the T-P2-48 branch: the Lean elaborates and disagrees with Node on 6/6 rows). Priority raised to critical-path, and T-P2-EXIT now depends on this task. `depends_on` gains T-P2-48 (`exactStringLiteralOf`, `exactPropertyName`).
- Step 2 superseded by T-P2-48 (names recovered, or refused TSL-E100 located).

### 2026-09-30 · claude-impl-p250 · claimed → review
- Did (step 0, SILENT): `propertyNameText` is gone. An object-literal key is `objectKey` (`lower/expr.ts`): a static name through `staticPropertyKey` (`lower/literal-text.ts`: identifier; quoted name via `exactLiteralText`; numeric name = `Number::toString`, refused when that is not the checker's name), a computed name through `literalKeyOf`: the key expression must be a pure read (literal, identifier, member read that is not an accessor, template of such reads, under parentheses / `satisfies` / a value-preserving assertion — decided on types: the operand's type is already the asserted literal, so `"p" as const` and `` `${q}` as const `` pass and a lying `k as "q"` is refused) and its checker type ONE string/number literal (`exactStringLiteralOf` for strings, T-P2-48; `String(n)` for numbers). Anything else is TSL-E214, located. Review probe `swapP`/`swapQ` now agrees with Node (was 6/6 wrong, elaborating).
- Did (audit — every other name-from-text site): (a) element access `o[e]` on a record/union (`recordElementKey`) reads the FIELD its key denotes (was `TsLean.Array.atIndex o "q"`, which did not elaborate) or is refused E214 (key not fixed, key not declared, enum value); also for assignment targets (`o[p] = v` is `o.q = v`, refused TSL-E314 like it). This subsumes **T-P2-49** (its probes `"with space"`, `"a»b"`, `mut`, a lone-surrogate key are rows here) — the merger can close T-P2-49 as done by T-P2-50. (b) `plainObject` refuses a key the record does not declare (the translator's constructor drops such a key and would fill an optional slot with `none`); a union variant's tag field is exempt (the constructor carries it). (c) lambda parameter binding patterns and catch binding patterns are refused TSL-E230, located (were bound under their text / E213). (d) class member names (`lower/module.ts`) through `staticPropertyKey` (a `"\uFEFFm"` method no longer collides with `m`; a computed method name is refused E121). (e) enum member names (`propertyNameOf`, `types.ts`) read a computed `["X"]` as `X`. (f) Effect adapter: `stringLiteral` (service keys, `Data.TaggedError`/`TaggedClass`/`Schema.TaggedError` tags, `catchTag` tags), service-class member names and `Schema.TaggedError` field names are exact (a `"\uFEFFBoom"` tag was `Boom`). Unchanged, checked: property-access names (identifiers; escapes cooked, row `escKey`), shorthand keys, destructuring declarations / for-of / module destructuring (already E230), Schema struct keys (T-P2-48), spreads (keys from record types).
- Did (step 1): every string-literal node read in the front-end goes through `exactLiteralText` (swept `SyntaxKind.StringLiteral` readers).
- Did (step 3): every name written into an emitted comment is escaped: `docCommentText` for docstrings (`emit.ts` records/enums, `unions.ts`, `oracle.ts` codecs/entries, `externals.ts`), new `lineCommentText` for line comments (lone surrogate → `\u{D800}`, line break → `\n`: a synthesized record name holds field names verbatim and a raw newline would end the comment) in `emit.ts`, `oracle.ts` (`-- no codec for`), `refusal.ts`. `checker-string-fidelity.test.ts`: 0 ill-formed lines (was 18); it now pins the 20 docstrings that write `\u{D…}`.
- Tests: `packages/translate/test/literal-node-text.test.ts` (fixture `packages/front/test/fixtures/literal-node-text/{input,effect,classes}.ts`): 78 Node-vs-Lean `#guard` rows (22 functions × n ∈ {0,1,2} + 12 data-class rows over `Boom`/`\uFEFFBoom`), keep-mode Effect encoding (exact union tags, `catchTag` handler typed `Bommed`, services field `\uFEFFapp/Clock`), 8 located refusals (E214 ×5, E230, E314, E121), enum/class member names, comment escaping. Red on main (src stashed): 5/5 tests fail (with the fidelity test); green on the branch.
- Acceptance: `pnpm vitest run packages/translate/test/literal-node-text.test.ts packages/translate/test/checker-string-fidelity.test.ts` → 6 passed; `pnpm check` → exit 0 (157 files, 4190 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean --check` → 129 byte-identical; `gen-tsir-goldens --check` → 48 byte-identical; `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens --check` → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → success; `check-lean-axioms` TsLean / TsLean.Examples / TsLeanCorpus / TsLeanProofs → clean; `pnpm ts-lean verify --gate --report <scratch> --digest packages/cli/test/golden/corpus.report.digest.json` → pass, digest unchanged (corpus Lean unchanged, so no proof statement changed); `check-registries`, `check-links`, `check-ccr`, `check-dod-table` → 0; `node scripts/check-plan.mjs` → 262 valid.
- No spec change, no CCR (refusals reuse TSL-E214/E230/E121/E314).
- Filed: **T-P2-54** (two pre-existing Lean elaboration errors standing in for refusals, independent of names: methods of a class refused TSL-E107 are extracted against the missing `Record_<Class>`; a `switch`/ternary on a data-class union's `_tag` projects the narrowed field from the union). Not added to T-P2-EXIT's depends_on (reviewer's call).
- Open: none.


### 2026-09-30T15:30Z · claude-reviewer-p250 · review → done
- Review: rebased onto `8523c4fc` (T-P2-43 merged; one import conflict in `externals.ts`, both imports kept), then onto main at merge. Diff read against Goal/Instructions. Adversarial probes (reviewer scratchpad fixture, extract → emit → real Lean vs fresh Node), results on the branch as handed in: **agree** — `["__proto__"]: n` (own field), shorthand `{ __proto__ }`, spreads interleaved with computed keys (`{ [q]: n, ...{ q: 3 }, [p]: … }`), `0x10`/`1_000`/`[-0]`/`[0.5]`/`` [`${1e21}`] ``/`[9007199254740993]`, a numeric enum's members as keys, a union tag through `u["kind"]`, `o[1]`/`o["1"]`/optional `o["x"]`, `o["toString"]` on a record declaring it; **refused, located** — `[k]` after a closure write (TSL-E302), a key mutated through an alias inside a function (TSL-E314), a union tag through a computed key's dup (TS error), a getter; **SILENT, fixed here** — (1) `const kc = sp as "q"` with `sp = "p"`, then `{ [kc]: n }`: the key came from `kc`'s TYPE (`q`) while JavaScript uses its value (`p`); Lean `n`, Node `-1`. (2) The key read from the type did not mention `kc` in the TSIR, so a key naming a REFUSED constant kept its reader extracted: `const ka: "q" = JSON.parse('"p"')` (ka refused E100, `anyKey` extracted and wrong), `const kn = m.get("y")!` (kn refused E217, reader extracted and wrong), `declare const kd: "q"` then `o[kd]` (kd refused E230, `declElem` extracted; Node throws ReferenceError). (3) `{ __proto__: n }` and `{ "__proto__": n }` set the PROTOTYPE (no own property), but were read as the field `__proto__`: Lean `n`, Node `Object.prototype` (3/3 rows, elaborates).
- Reviewer fix (commit `c45ecf17`, red on the handed-in branch: the refusal test lists 7 declarations it extracted): `literalKeyOf` computes the key from the SOURCE (`constantKeyValue`: a string/numeric literal, a signed numeric literal, a template of such values, an identifier naming a non-ambient `const` with an initializer — followed across modules and namespace imports —, an enum member of a non-ambient enum, a plain member of a non-ambient `const` object literal with no spread/computed/method/accessor member; through parentheses, `satisfies`, `as`, `<T>`, `!`, which never change a run-time value), then requires the checker's type to be that ONE literal (a disagreement — an assertion upstream — is refused). A parameter, a `let`, a call, a getter, an ambient declaration (`.d.ts` or `declare`) is refused TSL-E214 at the key expression. `pureKeyExpression`/`isValuePreservingAssertion` are gone. Narrowed `let` keys and literal-typed parameters are now refused (conservative: their value is the caller's / the flow's). `__proto__: v` with a non-computed name is refused TSL-E214. Rows: 6 new Node-vs-Lean functions (`importKey`, `nsKey` via `import * as`, `chainKey` through `const`s and a template, `numForms`, `protoComputed`, `protoShorthand`; 96 `#guard` rows, was 78) and 8 new located refusals (`castUpKey`, `anyKey`, `ambientElem`, `narrowed` + its caller E217, `protoKey`, `protoQuoted`), fixture `keys.ts` added.
- Comment escaping checked: every name/path into `/-- … -/` goes through `docCommentText` (both `/-` and `-/` broken, lone surrogates escaped); line comments through `lineCommentText` (`\n`/`\r` escaped; Lean ends a line comment only at `\n`). The DRT oracle header `/-! DRT oracle for \`${mod.path}\`` still writes the module path raw — a path with `/-` or `-/` would open/close a comment (LOUD: the oracle file would not parse); noted, not blocking.
- T-P2-49: its goal and every acceptance row are met here (`knobs`: `"with space"`, `"a»b"`, `mut`, a lone-surrogate key against Node; `elemUnion`: a non-literal key refused located; reads and writes through `recordElementKey`) — closed as done by this merge.
- Filed: **T-P2-56** (critical-path, added to T-P2-EXIT's depends_on — a silent divergence class): a module-level statement that is not a declaration (`W.A = 5` through an alias, `Object.defineProperty(G, …)`) is refused on its own (unlocated `unknown-<kind>` outcome) while the constants it changes and their readers stay extracted (`aliasTopVal`: Lean 1, Node 5); `declare const kdi = "q"` is extracted as a program constant (Lean returns, Node throws). Pre-existing, independent of keys. T-P2-54 extended with two more loud cases (union common field `u.x`; an object literal whose tag is a union-typed value). **T-P2-54 is not added to T-P2-EXIT**: it is loud (Lean does not elaborate), not a divergence class, like T-P2-55.
- Acceptance (reviewer, load 50–70): `pnpm vitest run packages/translate/test/literal-node-text.test.ts packages/translate/test/checker-string-fidelity.test.ts packages/front/test` → 45 files / 3198 passed; `pnpm check` → exit 0 (157 files / 4201 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-loop-examples`/`gen-lean-grids`/`gen-lean-tokens --check` → 0 (corpus byte-identical); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; `check-lean-axioms` TsLean/TsLean.Examples/TsLeanCorpus/TsLeanProofs → 0; `pnpm ts-lean verify --gate --report <scratchpad> --digest packages/cli/test/golden/corpus.report.digest.json` → pass (323 decls, 248 built, 589 PROVEN), digest byte-identical; `spec/scripts/check-registries`/`check-links`/`check-ccr`/`check-dod-table` → 0; `node scripts/check-plan.mjs` → 0.
