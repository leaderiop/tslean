# CHK — The checker adapter

**Goal.** `packages/front/src/tsapi.ts` becomes the checker adapter ADR-EL-003 describes. It is the only front module that:
- calls the TypeScript 7 checker;
- reads a type, symbol or signature handle;
- decodes a flag;
- contains a native panic.

Callers hold branded handles and receive project-owned, decoded values. The type mapper owns its caches, and a type can be mapped "detached" without leaving anything behind. Fixed tuples, refused today by a misread of `ElementFlags`, are admitted once every path by which they reach the translator is modelled or refused (fulfils T-P0-67). When the epic closes, the seam is enforced by the compiler (the raw types are not exported) and by `scripts/check-front-hygiene.mjs`.

**Decision:** [D-09](../../decisions/D-09-checker-adapter-and-value-sources.md) ("CHK", "Detached mapping", "T-P0-67 is absorbed by CHK"), as reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md) §7 and §12.

**ADR:** restores ADR-EL-003 (accepted at T-P0-EXIT); it does not reopen it. No human gate.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C09.1 | `tsapi.ts` only re-exports; about 113 checker calls sit in 11 front files | T-CHK-01 (adapter, small users, signature ratchet) · T-CHK-03 (`types.ts`) · T-CHK-04 (`lower/expr.ts`, `call-flows.ts`) · T-CHK-05 (`effect.ts`, `mono.ts`) · T-CHK-07 (raw types unexported) |
| C09.2 | API-shape casts and hand-coded flag bits outside the adapter; T-P0-67's `ElementFlags` misread | T-CHK-03 (`types.ts` casts and flags) · T-CHK-04 (rest-parameter bit, `call-flows.ts` casts) · T-CHK-06 (tuples admitted, T-P0-67) |
| C09.3 | `withScratch` rolls back mapper caches from outside and forgets two of them | T-CHK-02 |
| C09.4 | `call-flows.ts` has no test through its own interface | T-CHK-04 |
| C09.5 | Checker panic containment copied three times | T-CHK-03 (`types.ts`) · T-CHK-04 (`call-flows.ts` ×2) |
| C09.6 | `collectExternals` never records an external's parameter types (`params` always `[]`); found by T-CHK-01 | T-CHK-08 |
| C09.7 | `await using` in a function body lowers as `const`; found by T-CHK-01 | T-CHK-09 |
| C09.8 | `for…of` heads: `var` refused only by accident (TSL-E213), a mutable `let` head extracted; found by T-CHK-09 | T-CHK-10 |
| C09.9 | **Soundness.** Anonymous object types are keyed by field names only: `{a: number[]}` and `{a: string[]}` in one module share one record, the first wins and the declared Lean parameter type is wrong; found by T-BLT-10 | T-CHK-11 |
| C09.10 | A project that includes or imports a file outside `repoRoot` throws `ts-lean internal error` from project and span loading instead of a located loader refusal (`TSL-E005`, CCR-EL-199); found by the T-FLOW-15 reviewer | T-CHK-12 |
| C09.11 | The bounded panic sweep misses 7 of 54 `certain` wraps; 17 reached survivors are argued, not disproved; the exhaustive run has no gate; found by the T-CHK-04 reviewer | T-CHK-13 |
| C09.12 | `defaultOfType` reads `typeParameter.default`, TypeScript 7 names it `defaultType`: a defaulted generic always refuses `TSL-E122` (over-refusal); the fix changes acceptance; found by the T-CHK-05 implementer | T-CHK-14 |
| C09.13 | The hygiene gate has surviving mutations (test-seam scope restricted to `/src/`, adapter exemption `startsWith("tsapi")`, optional `SymbolRef` brand) and uncaught evasions (dynamic/`typeof` imports, `as any`/Record views, `withApi` raw checker, computed seam access, `declare module` augmentation); the self-test rule list is hardcoded; found by the T-CHK-07 reviewer | T-CHK-15 |
| C09.15 | Recorded external parameters are unpinned on fixed-then-rest, tuple rest, `this`, destructured and default parameters (a rest-index mutation survives); found by the T-CHK-08 reviewer | T-CHK-17 |
| C09.16 | **Soundness.** A tuple-intersection external rest (`[number, string] & {tag: 1}`) falls to the array fallback and records `[array<num>]`, narrower than the call; found by the T-CHK-18 implementer | T-CHK-19 |
| C09.17 | The union-of-tuples rest branch has no discriminating test; a module's `externals` can list one id with different params (last-wins for id-keyed consumers); found by the T-CHK-18 review | T-CHK-19 |
| C09.19 | **Crash.** An empty tuple `[]` makes the trust scan's type query panic and the whole program is lost; found by the T-CHK-06 review | T-CHK-20 (fix) · T-CHK-13 (sweep fixtures) |
| C09.20 | Array rest parameters: extracted function, call sites and DRT call may disagree (pre-existing) | T-CHK-21 |
| C09.21 | A default-only `switch` emits a dangling `else` on synthetic TSIR | T-CHK-22 |
| C09.22 | `placeType` `internal()` on a non-literal index into a tuple (synthetic TSIR) | T-CHK-16 |
| C09.23 | T-CHK-20 mutation survivors: `any` below a panicked node must still be recorded; the outcome-holder refusal branch is reached or removed | T-CHK-23 |
| C09.24 | **Capability gap.** No TSIR rest flag: rest declarations, lambdas, calls and callbacks are refused `TSL-E230` after T-CHK-21 (G1; includes the generic `...xs: T[]` re-check, G2) | T-CHK-25 |
| C09.25 | **Soundness.** A function type with a rest parameter still maps to a one-list `fn` type when only used as a parameter or field type (G3) | T-CHK-24 (refuse) · T-CHK-25 (model) |
| C09.26 | A refused non-string enum declared in the project maps to a dangling `ref` because `ids` is read before `refusedEnums` (no unsound effect found) | T-CHK-26 |
| C09.27 | **Red main.** The translate tuples test pins `TSL-E217` for a call of a rest signature after T-CHK-21 made it `TSL-E230` (the cheap gate missed it) | T-CHK-27 |
| C09.29 | **Soundness-adjacent.** A named interface or object type with a call or construct signature maps to a `ref` to an empty record and the signature is dropped | T-CHK-29 |
| C09.30 | **Soundness-adjacent.** `mapType` maps only `callSignatures[0]`: a later (rest) overload is hidden | T-CHK-30 |
| C09.31 | **Latent soundness.** A case-ful `switch` re-emits its scrutinee in every arm test (N+1 evaluations; `==`) | T-CHK-31 |
| C09.32 | **Silent wrong value.** A non-last `default` that falls through into the next case is extracted without refusal; Lean never runs the next case | T-CHK-32 |
| C09.33 | **Completeness.** A negative integer `case` label (`case -1:`) is refused `TSL-E235` as a non-literal | T-CHK-33 |
| C09.34 | **Completeness.** `completesNormally` is too coarse: a clause that returns on every path through a `try` or a nested `switch` is refused `TSL-E235` as a fall-through | T-CHK-34 |
| C09.35 | **Completeness.** A numeric literal past the double range (`1e999`) fails its declaration with a checker panic (`TSL-E241`) instead of being lowered or refused by name | T-CHK-35 |
| C09.36 | **Completeness.** A `try` that leaves only by `break`/`continue` of a loop is emitted as Lean that does not elaborate (an unresolved `Loop.Ctl` type) | T-CHK-36 |
| C09.37 | **Crash (latent).** A contained checker panic other than the infinite literal, in `collectTypeDecls`, loses every module instead of refusing one declaration | T-CHK-13 |
| C09.38 | **Completeness.** A refused or panicked declarator takes its siblings of the same statement with it (wrong declaration named, siblings given no outcome or refused by the shared span) | T-CHK-37 |
| C09.39 | **Crash.** A service port typed by an infinite literal (`Context.Service<1e999>`, `typeof K`, the class form) ends the extraction of the whole project (stale `progress.current` in the retry loop) | T-CHK-38 |
| C09.40 | **Completeness.** The `TSL-E218` guard is wider than the failure: `Omit<I, 1e999>` and a mapped type over a literal key, extracted before, are refused | T-CHK-39 |
| C09.41 | **Diagnostic.** `TSL-E218` is reported before older refusal causes (`TSL-E121`, `E238`, `E241`, `E401`, `E100`, `E101`) | T-CHK-39 |
| C09.42 | **Wording.** A dependent `TSL-E218` names no literal; spec 008 cites the wrong test file for its negative test | T-CHK-39 |
| C09.43 | **Test evidence.** The call-flow relation's `certain` wraps survive the all-reads panic sweep; only the source scan pins them | T-CHK-40 |
| C09.44 | **Hygiene.** The trust scan catches every error from its type query, not only the contained panic | T-CHK-41 |
| C09.46 | **Coverage / fidelity.** The planner's inference differs from TypeScript's in three places (union argument, `T \| undefined`, inferred literal) | T-CHK-43 |
| C09.47 | **Crash (latent).** Nine call spreads in `lower/module.ts` (found by T-CHK-16; closed by T-CHK-16 itself, the reviewer converted them) | T-CHK-16 |
| C09.48 | **Performance.** `containFailure`'s whole-mapper checkpoint is quadratic in the declarations of a module (found by T-CHK-16) | T-CHK-45 |
| C09.49 | **Crash (whole project, verify).** An overloaded function declaration yields one declaration row per signature under one id, and `verify` dies with a duplicate-declaration-id internal error; the current qadi cannot be censused | T-CHK-46 |
| C09.50 | **Test evidence.** 64 `certain` wraps survive the all-reads panic sweep with no fixture or proof entry (found by the T-CHK-40 census) | T-CHK-47 |
| C09.51 | **Hygiene.** Four catch-alls around checker reads in `mono.ts` and `lower/module.ts` swallow every error, not only the contained panic (found by T-CHK-EXIT) | T-CHK-48 |
| C09.18 | `declIdFor` falls back to an absolute path outside the repository root (reachable for `files`-gathered declarations); found by the T-CHK-18 implementer | T-CHK-11 |

## Tasks

| Task | What | Size |
|---|---|---|
| [T-CHK-01](tasks/T-CHK-01-checker-adapter.md) | The adapter: full query surface, transitional open brands, the `rawChecker` bridge; small users and every cross-file entry point migrated; hygiene rules with a ratchet; bench baseline | M |
| [T-CHK-02](tasks/T-CHK-02-detached-type-mapping.md) | Private `TypeMapCaches`, `createTypeMapContext`, `mapTypeDetached`, checkpoint/rollback; `withScratch` deleted; every context construction on the adapter (**front-matter amendment:** `lower/module.ts`, `specs.ts`) | S |
| [T-CHK-03](tasks/T-CHK-03-type-mapper-through-adapter.md) | The type mapper through the adapter; tuples stay refused, now by the decoded kinds | M |
| [T-CHK-04](tasks/T-CHK-04-lowering-through-adapter.md) | Lowering and `call-flows.ts` through the adapter; `call-flows.test.ts` at its interface | L |
| [T-CHK-05](tasks/T-CHK-05-effect-adapter-and-mono.md) | The Effect library adapter and mono through the adapter | M |
| [T-CHK-06](tasks/T-CHK-06-admit-fixed-tuples.md) ★ | Admit fixed tuples; the translator audit (modelled or refused, with Node rows); fulfils T-P0-67 | L |
| [T-CHK-07](tasks/T-CHK-07-close-the-seam.md) | Close the brands, unexport the raw types, delete the bridge and the ratchet; bench within 10 % (**front-matter amendment:** `lower/context.ts`) | S |
| [T-CHK-08](tasks/T-CHK-08-externals-record-parameters.md) | Externals record their checker-resolved parameter types, or the empty `params` are made normative (found by T-CHK-01) | S |
| [T-CHK-09](tasks/T-CHK-09-refuse-await-using-in-bodies.md) ★ | Refuse `await using` in a function body instead of lowering it as `const` (found by T-CHK-01) | S |
| [T-CHK-10](tasks/T-CHK-10-for-of-head-binding-kinds.md) | `for…of` heads decode their binding kind: `var` is TSL-E231, a mutable `let` head is proved or refused (found by T-CHK-09) | S |
| [T-CHK-11](tasks/T-CHK-11-record-identity-by-structure.md) ★ | Record identity keyed by the full structural type (field names, types, `readonly`, optionality): distinct declarations with deterministic names, or a refusal; Node-vs-Lean regression tests (found by T-BLT-10; filed under PROTOCOL §6.5) | M |
| [T-CHK-12](tasks/T-CHK-12-project-outside-repo-root.md) | A project outside the repository root is refused `TSL-E005` (located, CCR-EL-199) instead of throwing; sweep of project and span loading throws; ordered after T-CHK-07 and the open editors of spec 008 (V8) | S |
| [T-CHK-13](tasks/T-CHK-13-panic-sweep-hardening.md) | Panic-sweep hardening: name the 7 sites the bounded sweep misses, disprove or fix the 17 argued survivors, gate the exhaustive run; also (C09.37) a panic in `collectTypeDecls` refuses one declaration, not the project (low priority; filed under PROTOCOL §6.5) | M |
| [T-CHK-14](tasks/T-CHK-14-type-parameter-defaults.md) ★ | Type-parameter defaults are read through the adapter (`defaultType`), dependent defaults substituted; Node-vs-Lean rows; regenerated artifacts explained; fixes an over-refusal that changes acceptance (found by T-CHK-05; filed under PROTOCOL §6.5) | M |
| [T-CHK-15](tasks/T-CHK-15-hygiene-seam-hardening.md) | Harden the hygiene seam: close the three surviving gate mutations and the pre-existing evasions; the self-test reads the script\'s real rule list (found by T-CHK-07; filed under PROTOCOL §6.5) | M |
| [T-CHK-17](tasks/T-CHK-17-externals-params-fixtures.md) | Pin recorded external parameters on fixed-then-rest, tuple rest, `this`, destructured and default shapes (found by the T-CHK-08 reviewer; filed under PROTOCOL §6.5) | S |
| [T-CHK-19](tasks/T-CHK-19-external-rest-exactness.md) ★ | External rest parameters recorded exactly or refused by kind (tuple-intersection, readonly, branded), a discriminating union-of-tuples case, one answer for an id with several param lists (found by T-CHK-18; filed under PROTOCOL §6.5) | M |
| [T-CHK-20](tasks/T-CHK-20-empty-tuple-literal-never-loses-the-program.md) ★ | An empty tuple type or literal never loses the program: contain the trust scan's type query, refuse the one declaration (found by the T-CHK-06 review; filed under PROTOCOL §6.5) | S |
| [T-CHK-21](tasks/T-CHK-21-array-rest-parameters-consistent-with-call-sites.md) ★ | Array-typed rest parameters agree with their call sites and the DRT call, or are refused | S |
| [T-CHK-22](tasks/T-CHK-22-default-only-switch-never-dangles.md) | A default-only `switch` emits well-formed Lean | S |
| [T-CHK-23](tasks/T-CHK-23-trust-scan-survivor-tests.md) | Pin the trust scan's unknown-node behaviour and the outcome-holder refusal branch (T-CHK-20 survivors; filed under PROTOCOL §6.5) | S |
| [T-CHK-24](tasks/T-CHK-24-refuse-rest-function-types.md) ★ | A function type with a rest parameter is refused by kind in the type mapper (found by the T-CHK-21 review; filed under PROTOCOL §6.5) | S |
| [T-CHK-25](tasks/T-CHK-25-rest-parameter-support.md) | Real rest-parameter support: TSIR rest flag, call-site packing, DRT spread, Lean emission, refusals lifted, Node-vs-Lean rows (found by T-CHK-21; filed under PROTOCOL §6.5) | L |
| [T-CHK-26](tasks/T-CHK-26-refused-enum-refuses-by-kind.md) | A refused non-string enum refuses by kind before the declaration-id lookup (found by the T-FLOW-11 review) |
| [T-CHK-27](tasks/T-CHK-27-tuples-test-pins-rest-call-code.md) ★ | Repair the translate tuples test that pins `TSL-E217` for a call of a rest signature (hotfix for a red main; filed under PROTOCOL §6.5) | S |
| [T-CHK-29](tasks/T-CHK-29-refuse-callable-object-types.md) ★ | A named interface or object type with a call or construct signature is refused by kind, not mapped to an empty record (found by the T-CHK-24 review; filed under PROTOCOL §6.5) | S |
| [T-CHK-30](tasks/T-CHK-30-refuse-overloaded-function-types.md) ★ | A type with more than one call signature is refused by kind, so a later rest overload is never hidden (found by the T-CHK-24 review; filed under PROTOCOL §6.5) | S |
| [T-CHK-31](tasks/T-CHK-31-switch-scrutinee-evaluated-once.md) | A case-ful `switch` binds its scrutinee once and compares the bound value (found by the T-CHK-22 implementer and reviewer; filed under PROTOCOL §6.5) | S |
| [T-CHK-32](tasks/T-CHK-32-default-in-the-middle-falls-through.md) ★ | A non-last `default` that can fall through into the next case is refused `TSL-E235` (found by the T-CHK-22 reviewer; filed under PROTOCOL §6.5) | S |
| [T-CHK-33](tasks/T-CHK-33-negative-integer-case-label.md) | A negative integer `case` label is accepted as the label (found by the T-CHK-31 implementer; filed under PROTOCOL §6.5) | S |
| [T-CHK-34](tasks/T-CHK-34-clause-that-cannot-complete-is-not-a-fallthrough.md) | A switch clause that cannot reach its end through a `try` or a nested `switch` is not refused as a fall-through (found by the T-CHK-32 implementer; filed under PROTOCOL §6.5) | S |
| [T-CHK-35](tasks/T-CHK-35-numeric-literal-past-double-range.md) | A numeric literal past the double range (`1e999`) is lowered or refused by name, not a checker panic (found by the T-CHK-33 implementer; filed under PROTOCOL §6.5) | S |
| [T-CHK-36](tasks/T-CHK-36-try-leaving-only-by-loop-jump-does-not-elaborate.md) | A `try` that leaves only by a loop jump is emitted so that the Lean elaborates (found by the T-CHK-34 implementer; filed under PROTOCOL §6.5) | S |
| [T-CHK-37](tasks/T-CHK-37-sibling-declarator-is-not-collateral.md) | A refused or panicked declarator never takes its sibling declarators of the same statement with it, in the lowering and in the trust scan (found by the T-CHK-35 implementer; filed under PROTOCOL §6.5) | S |
| [T-CHK-38](tasks/T-CHK-38-service-port-infinite-literal-is-refused-by-name.md) | A service port typed by an infinite literal is refused `TSL-E218` by name and does not end the extraction of the project (found by the T-CHK-35 reviewer; filed under PROTOCOL §6.5) | S |
| [T-CHK-39](tasks/T-CHK-39-e218-guard-is-exact-ordered-and-worded.md) | The `TSL-E218` guard refuses only what the checker cannot answer, keeps the older refusal cause, and is worded right; spec 008 sentence fixed (found by the T-CHK-35 reviewer; filed under PROTOCOL §6.5) | M |
| [T-CHK-40](tasks/T-CHK-40-relation-reads-pinned-by-the-sweep.md) | The relation walk's contained reads (`call-flows.ts`) get a fixture or a proof against the all-reads panic sweep (found by the T-CHK-13 census; filed under PROTOCOL §6.5) | S |
| [T-CHK-41](tasks/T-CHK-41-trust-scan-catches-the-panic-not-everything.md) | `scanAnyTypedValues` catches the contained checker panic, not every error (found by the T-CHK-13 implementation; filed under PROTOCOL §6.5) | S |
| [T-CHK-42](tasks/T-CHK-42-field-callee-call.md) | A call whose callee reads a function-typed record field (`h.run(n)`) is lowered, or refused with an accurate code instead of `TSL-E213` (found by T-OUT-13) | S |
| [T-CHK-43](tasks/T-CHK-43-mono-inference-agrees-with-typescript.md) | The planner's inference agrees with TypeScript's: a union argument, `T \| undefined`, an inferred literal (found by T-CHK-14) | M |
| [T-CHK-45](tasks/T-CHK-45-lowering-linear-in-declarations.md) | Lowering is linear in the declarations of a module: `containFailure`'s whole-mapper checkpoint becomes a journal | M |
| [T-CHK-46](tasks/T-CHK-46-overloaded-function-declaration-one-row.md) | An overloaded function declaration yields one declaration row, not one per signature: verify no longer dies with a duplicate declaration id | M |
| [T-CHK-47](tasks/T-CHK-47-census-survivors-get-a-fixture-or-a-proof.md) | The 64 census survivors of `call-flows.ts`, `expr.ts`, `module.ts` and `types.ts` that no table covers get a fixture or a proof (found by the T-CHK-40 census; filed under PROTOCOL §6.5) | L |
| [T-CHK-48](tasks/T-CHK-48-mono-and-lowering-catch-the-panic-not-everything.md) | The four catch-alls around checker reads in `mono.ts` and `lower/module.ts` catch the contained panic, not every error (found by the T-CHK-EXIT measurement; filed under PROTOCOL §6.5) | S |
| [T-CHK-EXIT](tasks/T-CHK-EXIT-chk-exit.md) | Exit gate, deletion check, test replacement, glossary | S |

★ `priority: critical-path` (soundness-bearing).

## Task graph

```mermaid
flowchart TD
  subgraph ext_in[Prerequisites from other epics and .plan]
    P256[T-P2-56 .plan, in flight]
    PS18[T-PS-18 / T-PS-22 .plan, in flight]
    P255[T-P2-55 .plan, in flight]
    FLOW01[T-FLOW-01 walker into tsir]
    SRC02[T-SRC-02 front reads the lens]
    BUG05[T-BUG-05 reflective reads / E310]
    BLT06[T-BLT-06 tsir/0.3 forms]
    VAL05[T-VAL-05 Lean codecs from forms]
    FLOW05[T-FLOW-05 translator converts at flow sites]
    P067[T-P0-67 .plan, fulfilled by CHK-06]
  end
  CHK01[T-CHK-01 adapter + ratchet]
  CHK02[T-CHK-02 detached mapping]
  CHK03[T-CHK-03 type mapper]
  CHK04[T-CHK-04 lowering + call-flows]
  CHK05[T-CHK-05 Effect adapter + mono]
  CHK06[T-CHK-06 admit fixed tuples ★]
  CHK07[T-CHK-07 close the seam]
  EXIT[T-CHK-EXIT]
  FLOW01 --> CHK01
  P256 --> CHK01
  CHK01 --> CHK02
  SRC02 --> CHK02
  P256 --> CHK02
  PS18 --> CHK02
  P256 --> CHK07
  CHK02 --> CHK03
  CHK03 --> CHK04
  BUG05 --> CHK04
  CHK04 --> CHK05
  CHK05 --> CHK07
  CHK03 --> CHK06
  BLT06 --> CHK06
  VAL05 --> CHK06
  FLOW05 --> CHK06
  P255 --> CHK06
  P067 -. fulfils .- CHK06
  CHK04 & BLT03[T-BLT-03] --> CHK08[T-CHK-08 externals params]
  CHK01 --> CHK09[T-CHK-09 refuse await using ★]
  CHK09 --> CHK10[T-CHK-10 for-of head binding kinds]
  CHK06 --> CHK11[T-CHK-11 record identity by structure ★]
  CHK07 --> CHK12[T-CHK-12 project outside repo root]
  CHK05 & CHK07 & CHK13 --> CHK14[T-CHK-14 type-parameter defaults ★]
  CHK07 & CHK12 & CHK13 & CHK14 --> CHK15[T-CHK-15 hygiene seam hardening]
  CHK01 & CHK02 & CHK03 & CHK04 & CHK05 & CHK06 & CHK07 & CHK08 & CHK09 & CHK10 & CHK11 & CHK12 & CHK13 & CHK14 & CHK15 & CHK17 --> EXIT
  subgraph ext_out[Other epics waiting on CHK]
    FLOW08[T-FLOW-08 lowerOpaqueCall]
    FLOW11[T-FLOW-11 total opaque relation]
    FLOW06[T-FLOW-06 library flow facts]
    BLT07[T-BLT-07 emit by form]
    BLT08[T-BLT-08 constructor forms]
    PIPE06[T-PIPE-06 converge Lean consumers]
  end
  CHK05 --> FLOW08
  CHK06 --> FLOW11
  CHK06 --> FLOW06
  CHK06 --> BLT07
  CHK06 --> BLT08
  CHK07 --> PIPE06
  EXIT --> TRKEXIT[T-TRK-EXIT]
```

## Sequencing

- **Two chains.** The migration chain CHK-01 → 02 → 03 → 04 → 05 → 07 runs early, on the front column: it only needs FLOW-01, SRC-02, BUG-05 and T-P2-56. CHK-06 waits for the translator to be ready for tuples (T-OUT-01 through T-FLOW-05, T-VAL-05, T-BLT-06) and sits on the programme's critical path (D-10: … → T-VAL-05 → **T-CHK-06** → T-FLOW-06 → T-BLT-08 → …).
- **Shared files** (D-10 §7):

  | File | Order |
  |---|---|
  | `types.ts` | BUG-05 → CHK-01 (entry-point call sites only) → CHK-02 → CHK-03 → CHK-06 |
  | `lower/call-flows.ts` | SRC-02 → CHK-02 → CHK-04 → FLOW-08 → FLOW-11 |
  | `lower/expr.ts` | BUG-05 → CHK-01 (origin call sites only) → CHK-02 (declaration reads only) → CHK-04 → FLOW-08 → BLT-03 → BLT-05 → BLT-06 → BLT-08 |
  | `adapters/effect.ts` | CHK-01 (entry-point signatures) → CHK-02 (cache reads and writer) → CHK-05 → FLOW-08 → BLT-03 |
  | `tsapi.ts` | CHK-01 → CHK-07 |
  | `scripts/check-front-hygiene.mjs` | CHK-01 → CHK-02 → CHK-03 → CHK-04 → CHK-05 → CHK-07 |

- **The ratchet shrinks monotonically.** Each migration task removes its `(file, rule)` entries, and a stale entry fails the gate. T-CHK-01's table, with owners:

  | Entry | Removed by |
  |---|---|
  | `types.ts` (+ `bridge` from CHK-02) | T-CHK-03 |
  | `lower/expr.ts`, `lower/call-flows.ts` | T-CHK-04 |
  | `adapters/effect.ts`, `mono.ts` | T-CHK-05 |
  | `lower/module.ts`, `specs.ts` | T-CHK-02 |
  | `lower/context.ts` | T-CHK-07 |

- **Transitional pieces** (T-CHK-01, all removed by T-CHK-07):
  - open brands (`TypeRef = Type & { [brand]?: … }`);
  - the `rawChecker` bridge, allowed only in ratcheted pairs;
  - `LoadedProject.checker` and `LowerContext.checker`;
  - `makeLowerContext`'s `{ checker }` input.
  
  `TypeMapContext.checker` goes in T-CHK-02.

## Files held by in-flight `.plan` claims at planning time

The tracker's rule V10 forbids listing a file of an in-flight `.plan` task without a direct `depends_on` on it. The planner added these paths and edges to the front matter:

| Task | In `touches` | In `depends_on` | Why |
|---|---|---|---|
| T-CHK-02 | `packages/front/src/lower/module.ts`, `packages/front/src/specs.ts` | T-P2-56, T-PS-18, T-PS-22 | `module.ts` has a third rollback site over the mapper caches (`containFailure`, 578–620) that D-09 missed, and builds a `TypeMapContext` literal. `specs.ts` builds a `TypeMapContext` literal and `makeLowerContext({ checker })`. The caches cannot become private until both move to the mapper's API. |
| T-CHK-07 | `packages/front/src/lower/context.ts` | T-P2-56 | Removing `LowerContext.checker` and the legacy input. |

T-CHK-02 was also resized from S to M for the eight-file construction-site migration.

## Expected CCRs

- **Normally none:** these are behaviour-preserving migrations.
- **T-CHK-06:** spec 005 (reachability of `tuple`), and spec 008 if the translator audit adds a refusal code. One CCR, reserved at claim.
- **T-CHK-12:** registers `TSL-E005` in spec 008's loader block (CCR-EL-199, reserved at filing).
- **T-CHK-07:** only if the reviewer asks for ADR-EL-003's Consequences to mention the adapter (D-09).

## Exit gate (T-CHK-EXIT, from D-09 "Verification")

- `node scripts/check-front-hygiene.mjs` → ok, with no ratchet; the self-test fires every rule and the planted `Checker` import fails to typecheck.
- Outside `packages/front/src/tsapi.ts`, none of these match:
  - `checker.<method>(`;
  - an `as unknown as { … }` view naming a handle member;
  - `1 << n` or `flags & <number>`;
  - a flag enum;
  - `from "typescript`.
- T-P0-67:
  - `(p: readonly [number, string]) => p[0]` extracts to TSIR `tuple`, and its Lean agrees with Node;
  - `[number, ...string[]]` is refused, naming `rest`;
  - T-P0-67 is `done`.
- Detached mapping: no `withScratch`, and `types-detached.test.ts` shows nothing leaks, including a refused enum and a recursive type.
- Performance: the qadi front bench is within 10 % of the pre-CHK baseline (T-CHK-01 → T-CHK-07).

## Known limits

- **Rest parameters (informational, after T-CHK-21).** The narrowing is that rest functions, rest lambdas, calls of a rest signature and rest callbacks to library calls (`xs.map(restFn)`, `xs.every((...seen) => …)`, `.bind` on a rest function) are **refused** (`TSL-E230`), not supported: TSIR has no rest flag. Before T-CHK-21 some of these extracted as opaque externals or one-list functions that disagreed with their call sites (C09.20). T-CHK-24 refuses function types with a rest parameter by kind; T-CHK-25 adds real support and lifts the refusals.

- **Verification obligation for the T-CHK-11 closer (record-identity bug, from the T-FLOW-11 review).** Anonymous records `{a: number[]}` and `{a: Len | undefined}` both become `RecordA` (the same structural name for different field types). This is T-CHK-11's own bug, so its closer must verify the repro: both literals in one program must get distinct identities, with a Node witness and a regression row. T-CHK-11 is in review and its task file is not edited here.

## Risks

| Risk | Mitigation |
|---|---|
| The unstable TS 7 API changes a handle member | Exactly what the adapter absorbs; `tsapi.test.ts` pins every query against real projects, so a TS bump fails in one file. |
| Performance regression (function hops, checkpoint copies) | Batch queries preserved (`typesAt`/`symbolsAt`); T-CHK-02 may switch the checkpoint to a journal; T-CHK-07's 10 % gate is not waivable. |
| An unaudited tuple position mistranslates silently | T-CHK-06's audit table and position sweep; every modelled position has Node rows; anything uncertain is refused with a located code. |
| The adapter surface misses a query mid-migration | T-CHK-01 builds a call-site inventory before writing; a missing query later is a PROTOCOL §6.3 amendment on `tsapi.ts`, or §10 if the task cannot proceed. |
| In-flight claims on `module.ts`, `context.ts` or `specs.ts` stall T-CHK-02/07 | They are already in the closure (T-P2-56) or independent and short (T-PS-18/22); the PROTOCOL §5 stale-claim rule applies. |
