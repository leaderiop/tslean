# 03: Recommendation

> **Errata (08):** corrected after the second-pass review in [08-review.md](08-review.md). The changed statements are marked *(corr. 08)*.

## Decision

Do **not** introduce Rust or oxc. Replace the Go shim (`tools/tsgoparse` plus `src/parseTree.ts`) with the **TS 7 native API** (`typescript/unstable/sync` and `typescript/unstable/ast`, pinned at 7.0.2). Then move the extractor from recognizing things by syntax to recognizing them by **symbol and type**.

This is a change-control item (it would be a new CCR superseding CCR-EL-004's mechanism, though not its intent: it is still the same official TS 7 parser).

## What it deletes or simplifies

| Today | After |
|---|---|
| `tools/tsgoparse/*`, `scripts/build-tsgoparse.sh`, the sibling TypeScript checkout, the Go toolchain, the 11 MB unpinned binary | nothing: `typescript` from the lockfile |
| `byteToCharOffset`/`fixPositions` (`src/parseTree.ts:46-66`) and the class of bug CCR-EL-052 fixed | offsets are already UTF-16 (verified, see `04`); only leading trivia needs skipping, via `getTokenPosOfNode`-style helpers from `unstable/ast/utils` |
| 89 positional `kids(x)[N]` reads and 294 string `kind ===` comparisons | named fields (`call.expression`, `call.arguments`) and `SyntaxKind` / `is*` guards; TS upgrades show up as compile errors |
| `importSourceOf` and 3 copies of one-hop foreign-file parsing plus `foreignFileCache` | `checker.getSymbolAtLocation` + `getAliasedSymbol`; declarations can be any number of hops away, including re-exports and aliased imports |
| Name-based Effect detection (`.text === "Effect"`, strings in `effect-adapter.ts`) | check that the resolved symbol's declaration comes from the `effect` package (and from which module), so aliased imports work and a local variable that merely happens to be called `Effect` doesn't match |
| Hand-written type inference: `typeOf`, `mergeIntersectionType`, Schema widening (`isStringSchemaExpr`, `structSchemaFields`, `unionVariants`, template-literal aliases), about 30 SUB-R workaround rules | `checker.getTypeAtLocation` / `getTypeFromTypeNode`, then **one** `Type → ElirType` mapper (string/number/boolean literal unions, object types via `getPropertiesOfType`, `ReadonlyArray`, `Option`, `Effect<A, E, R>` via type arguments) |
| Syntax-only confidence ("looks like a string schema") | semantic diagnostics: refuse any file with `getSemanticDiagnostics().length > 0` before extraction; the checker becomes a correctness gate |

A rough estimate of what goes: a meaningful share of `extract.ts` (≈1–1.5k of 4.7k lines, i.e. the type, import and Schema machinery) turns into one type-mapping module. The idiom resynthesizers stay (see §4).

## Soundness / TCB effect

- **The TCB shrinks overall.** "effect-lean's partial re-implementation of TS typing" goes away and "`tsc`'s checker" comes in. `tsc`'s checker was already implicitly trusted, since the code under analysis type-checks with it. The PRD already lists "TypeScript compiler behavior" in the §57 TCB.
- **Types go in as a lookup, not as a proof.** Lean still re-checks everything emitted. A wrong type mapping shows up as a Lean elaboration failure, never as a false "PROVEN".
- **Keep the refusal posture.** The `Type → ElirType` mapper refuses (E012) any type it can't map exactly. It never widens to `any`.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| The API is labeled **unstable** | Pin `typescript` to an exact version (it currently isn't: `^7.0.2` in `package.json`). Wrap the API in one thin adapter module (`src/tsFront.ts`), the same isolation pattern as `effect-adapter.ts`. Make the ELIR goldens the regression net: re-extraction has to stay byte-identical, as it did in CCR-EL-004. |
| IPC latency when calling per node | Batch: most `Checker` methods accept arrays. Collect candidate nodes per file, then resolve them in one call. Measured baseline: 86 ms total for a fixture, including startup (`04`). |
| A tsconfig is needed (the repo has none) | Generate an in-memory or temporary tsconfig per run (the probe did exactly this), or accept the user's tsconfig when running on a real project such as qadi. This is actually a *gain*: the CLI will see what the user's `tsc` sees. |
| Types reflect the *declared* Effect API, and Effect 4 is still in RC | `effect-adapter.ts` keeps its version gate. It pins by the declaring module plus the symbol name instead of by text. |
| Behavior drift during migration | Migrate in parallel: run the old and new front-ends over every fixture plus the qadi census, and diff the ELIR. Switch over only on zero diff (except for cases that were refused before and now extract, each reviewed). |

## Suggested sequence (for later; nothing implemented here)

1. **Spike (≤1 day).** Write a `tsFront` adapter that returns a typed `SourceFile` plus a `Checker` for one fixture. Port `parseViaTsgo` callers onto it behind a flag. Diff the ELIR goldens.
2. **Symbols.** Replace `importSourceOf` and the foreign-file parsing with symbol resolution. Replace name-based Effect detection with a declaration-origin check.
3. **Types.** Build the `Type → ElirType` mapper. Delete the Schema-widening and intersection machinery, and fold the related SUB-R rules into one "types as `tsc` computes them" rule, plus explicit refusals.
4. **Gate.** Refuse files that have semantic diagnostics. Optionally run `effect-tsgo diagnostics` as a lint pre-gate.
5. **Delete** `tools/tsgoparse`, `scripts/build-tsgoparse.sh` and the byte-offset code. Update DoD, CCR and docs.

## Other simplification levers (independent of the parser)

These can't be solved by a parser, but they're worth recording because they drive the size of `extract.ts` more than parsing does:

1. **Generic loop lowering instead of per-idiom resynthesizers.** *(Superseded by 08 D-1: `for…of` → Lean `for` with invariants, general loops → `partial_fixpoint`.)* `iterativeJsonDepthWalk`, `iterativeRoleSetWalk`, `groupByHeadWalk`, `plainForOfSetFold` and others each pattern-match one specific qadi loop shape and synthesize a recursive function (`synN` appears on 92 lines, 139 occurrences *(corr. 08)*). A general `for…of` / worklist → fold/`List.foldl` lowering in ELIR (with the termination measure derived from the list structure) would cover whole families at once. Recognizers become `for-of over a known-finite list with an accumulator` instead of `this exact file's loop`.
2. **Emit Lean from a structured AST rather than strings.** `emitLean.ts` (1,876 lines) builds Lean text directly. A small Lean-syntax ADT plus a pretty-printer would remove quoting and precedence bugs, and would make "one ELIR node → one Lean rendering" checkable.
3. **Validate ELIR against its schema at the boundary.** ELIR is plain TS types. Validating it with Effect `Schema` at the extract→emit seam would catch malformed IR early. The repo already depends on `effect`.

None of these need Rust either.
