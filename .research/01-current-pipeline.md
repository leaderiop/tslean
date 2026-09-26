# 01: Current pipeline and where the fragility lives

> **Note (08):** all counts are `grep -c` line counts at HEAD `590c3de` (e.g. `synN` = 92 lines / 139 occurrences). The working tree has since grown (extract.ts 5,009 lines uncommitted). Full evidence: [evidence/EVIDENCE-LOG.md](evidence/EVIDENCE-LOG.md).

## Pipeline today

```text
fixture.ts
  │  execFileSync(tools/tsgoparse/tsgoparse <abs path>)       src/parseTree.ts:80
  ▼
Go shim: tsc/internal/parser.ParseSourceFile → JSON         tools/tsgoparse/main.go
  { kind: string, pos, end (UTF-8 BYTES), text?, children[] }   ← untyped, positional
  │  fixPositions(byte → UTF-16)                              src/parseTree.ts:46-66
  ▼
extract.ts (4,743 lines): syntax-only pattern recognition → ELIR   src/extract.ts
  ▼
emitLean.ts (1,876 lines): ELIR → Lean source text
  ▼
lake / Lean kernel
```

Decision history: CCR-EL-004 (commit `ef03ad8`) moved parsing from TS 5.9 to the TS 7 Go parser because of the "no TypeScript 5 anywhere" rule. At the time, a Go shim compiled inside a local `microsoft/TypeScript` checkout was the only way to reach `tsc/internal/parser`.

## What the Go shim costs us

| Cost | Evidence |
|---|---|
| Needs a sibling checkout of `microsoft/TypeScript` and Go ≥ 1.27, and imports `internal/` packages, so `main.go` has to be copied into the checkout to build | `scripts/build-tsgoparse.sh`, `tools/tsgoparse/go.mod` (`replace … => ../../../TypeScript/tsc`) |
| An 11 MB binary that isn't reproducible from the lockfile. The version of the TS checkout it was built from isn't pinned anywhere in this repo (this conflicts with SEC-006: "pinned and audited") | `tools/tsgoparse/tsgoparse`, `go.mod` `v0.0.0` |
| Byte offsets vs UTF-16 offsets already caused a real bug: an em-dash in a doc comment broke idiom recognition | `src/parseTree.ts:37-45`, commit `58383ea` (CCR-EL-052) |
| Children are an unlabeled array. The code relies on child position (`kids(x)[0]`, 89 places), and on arrow-function child order `[params…, retType, =>, body]`. If TS changes the order, recognition goes wrong without any error | `grep -c 'kids(…)[N]' src/extract.ts` = 89 |
| `kind` is a string with no type checking (`"CallExpression"` appears as a literal throughout), so a typo compiles and simply never matches | 294 `kind ===` comparisons in `extract.ts` |
| One process spawn plus a full JSON dump per file, repeated for "foreign" files reached through imports | `src/extract.ts:606-690`, `3609` |

## The larger cost: no types, no symbols

The Go shim only calls the **parser**. It gives no binder and no checker, so `extract.ts` rebuilds semantics by hand, and does it partially:

- **Name-based recognition.** 53 `.text === "…"` comparisons, for example checking that the callee text is literally `Schema`, then `.String`. An import alias (`import { Schema as S }`), a re-export, or a local variable named `Effect` would either escape detection or be matched wrongly. `src/effect-adapter.ts` keeps qualified names as strings (`"Effect.gen"`, `"Layer.succeed"`) for the same reason.
- **Hand-written module resolution.** `importSourceOf` handles relative specifiers only, and only one hop ("a re-exported name needing two is not (yet) evidenced… stays refused"). That logic is repeated at three call sites. See `src/extract.ts:612-690`.
- **Hand-written type inference.** `typeOf` (`src/extract.ts:1292-1444`), `mergeIntersectionType`, `resolveParamType`, `isStringSchemaExpr`, `structSchemaFields`, `unionVariants`, `schemaFieldType`, `isTemplateLiteralAliasAcrossImport` …
- **The subset spec grows to cover these gaps.** Of the 124 SUB-R rules in `spec/subset/002-supported-subset-v1.md`, about 30 mention widening, `typeof X.Type`, Schema-derived types, aliases, intersections or cross-module resolution. SUB-R-172, 175 and 154 are typical: each is a narrow, idiom-specific re-derivation of something `checker.getTypeAtLocation` returns in one call (for example `typeof RuleEffect.Type` → `"Permit" | "Deny"`).
- **The most common refusal is a type-shape gap.** The most frequent diagnostic code in `extract.ts` is E012 (27 sites): "generic type references other than `Effect.Effect`/arrays" (`docs/unsupported-features.md:25`).

## What *isn't* a parser problem

- **The idiom recognizers** (`iterativeJsonDepthWalk`, `iterativeRoleSetWalk`, `groupByHeadWalk`, `plainForOfSetFold`, …, `src/extract.ts:3111-4060`) are semantic *resynthesis* of imperative loops into recursive functions. No parser choice makes these go away. A typed AST makes them shorter and safer. A general loop-lowering pass would make many of them unnecessary; see `03-recommendation.md` §4.
- **Speed.** Parsing isn't the bottleneck, and there's no performance case for Rust.

## Conclusion

The front-end's weakness is **missing semantic information plus an untyped, positional AST encoding**, not the quality of the parser. Any replacement has to be judged on whether it provides symbols and types. That decides the comparison in `02`.
