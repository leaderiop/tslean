---
id: T-CHK-47
title: "The 64 census survivors of call-flows.ts, expr.ts, module.ts and types.ts that no table covers: a fixture or a proof for each"
phase: CHK
lane: front
status: in-progress
owner: wf13-impl-T-CHK-47
claimed_at: 2026-11-30T09:26:14Z
size: L
priority: normal
depends_on: [T-CHK-40, T-FLOW-29, T-P5-05]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-survivors/**"
  - "packages/front/test/fixtures/panic-packages/**"
  - "packages/front/src/types.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.50]
fulfils: []
relates: [T-CHK-40, T-CHK-13, T-CHK-04]
---

# T-CHK-47 — The census survivors that no table covers get a fixture or a proof

> **Filed 2026-11-29 under PROTOCOL §6.5** (`[wf3-impl-T-CHK-40]`) from the T-CHK-40 census, at the T-CHK-40 reviewer's request (finding F1).

## Goal
Every `certain` wrap of `packages/front/src/lower/call-flows.ts`, `lower/expr.ts`, `lower/module.ts` and `src/types.ts` that survives the all-reads panic sweep with the wrap removed has a fixture that makes its faulted lowering differ (with a `NAMED_KILLS` entry when the sampled picks miss the killing read), or a written proof of equivalence in a table of `packages/front/test/lower-panic.test.ts` that a test pins to the wrap, as T-CHK-13 did for the 17 survivors of T-CHK-04 and T-CHK-40 did for the relation walk.

## Why
T-CHK-40 ran the mutation census over every wrap of the four files (178 wraps; tree `7208702d`, base `6a266c88`; the four source files are unchanged on `main` at `97db4533`): 89 killed, 81 survived, 8 unreached. Of the 81 survivors, 17 have an entry (`SURVIVORS`, `RETIRED`, `RELATION_WALK` or `NAMED_KILLS`). The 64 below have none: today only the source scan pins them, so a regression that removes one `certain` is caught, but no behavioural evidence says the wrap matters or that its loss is harmless. Two were reproduced by the T-CHK-40 reviewer (`call-flows.ts:221` and `:363`, every read faulted over `panic`, `panic-packages` and `effect-adapter`: both survive).

Census command, per row (unwrap the n-th `certain(() => X)` of the line to `(X)`, then): `PANIC_SITE=src/<file>:<line> PANIC_STATIC=0 PANIC_FIXTURES=<the fixtures that reach the line in the unfaulted trace> pnpm vitest run packages/front/test/lower-panic.test.ts`, with mode **A** = `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000` (every read, one-shot and recurring) and mode **C** = `PANIC_BY_CALLER=1` (first recurring, last, three spread one-shots per asking line and caller; used for lines read more than 100 times). Row format `<line>[#wrap] <mode> S/<positions faulted>`; the query is the wrapped expression. Line numbers are those of the tree above: match a row by its code, not its number, after a rebase.

- `packages/front/src/lower/call-flows.ts` (12):
  - `168 A S/14`: `walk.adapter.typeText(type, walk.at)`
  - `221 A S/44`: `walk.adapter.unionParts(param)`
  - `308 A S/52`: `walk.adapter.referenceName(source)`
  - `339 A S/18`: `walk.adapter.tupleElements(source)`
  - `363 A S/8`: `walk.adapter.properties(source)`
  - `364 A S/8`: `walk.adapter.typeOfSymbol(member)`
  - `375 A S/4`: `walk.adapter.tupleElements(param)`
  - `406 A S/24`: `walk.adapter.tupleElements(source)`
  - `469 A S/48`: `walk.adapter.callSignatures(source)`
  - `471 A S/48`: `walk.adapter.signatureShape(only).returnType`
  - `612 A S/78`: `adapter.baseConstraint(declaredParam)`
  - `613 A S/38`: `adapter.typeText(declaredParam)`
- `packages/front/src/lower/expr.ts` (23):
  - `264 A S/16`: `ctx.adapter.symbolAt(node)`
  - `264#2 A S/16` (wrap 2): `ctx.adapter.shorthandValueSymbol(shorthand)`
  - `265 A S/6`: `ctx.adapter.canonicalSymbol(at)`
  - `270 A S/12`: `ctx.adapter.primaryDeclaration(symbol)`
  - `272 A S/12`: `ctx.adapter.sourceFileOf(declaration)`
  - `405 A S/12`: `ctx.adapter.canonicalSymbol(symbol)`
  - `667 A S/2`: `ctx.adapter.typeOfSymbol(rest.symbol)`
  - `1181 A S/48`: `ctx.adapter.typeAt(node)`
  - `1202 A S/34`: `ctx.adapter.declarationsOf(property)`
  - `1237 A S/16`: `ctx.adapter.typeAt(node)`
  - `1326 A S/124`: `ctx.adapter.typeAt(expression)`
  - `1328 A S/148`: `ctx.adapter.stringLiteralText(type)`
  - `1328#2 A S/148` (wrap 2): `ctx.adapter.literalValue(type)`
  - `1400 A S/60`: `ctx.adapter.symbolAt(node)`
  - `1406 A S/30`: `ctx.adapter.symbolAt(view.name)`
  - `1440 A S/118`: `ctx.adapter.sourceFileOf(node)`
  - `1447 A S/12`: `ctx.adapter.canonicalSymbol(initial)`
  - `1469 A S/2`: `ctx.adapter.typeAt(ref)`
  - `1470 A S/2`: `ctx.adapter.literalValue(type)`
  - `1485 A S/16`: `ctx.adapter.symbolAt(node)`
  - `1490 A S/2`: `ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name)`
  - `1530 A S/2`: `ctx.adapter.shorthandValueSymbol(property)`
  - `1840 A S/2`: `ctx.adapter.typeAt(node)`
- `packages/front/src/lower/module.ts` (8):
  - `823 A S/14`: `ctx.adapter.typeParameterDefault(parameter as unknown as Node)`
  - `824 A S/6`: `ctx.adapter.nodeText(defaultNode)`
  - `976 A S/110`: `ctx.adapter.symbolAt(parameter.name)`
  - `1503 A S/62`: `ctx.adapter.signatureShape(signature).returnType`
  - `1642 A S/18`: `ctx.adapter.intersectionParts(type)`
  - `1665 A S/16`: `ctx.adapter.unionParts(restType)`
  - `1668 A S/32`: `ctx.adapter.typeFacts(member).has("array")`
  - `1669 A S/16`: `ctx.adapter.typeText(restType, at)`
- `packages/front/src/types.ts` (21):
  - `554 C S/19`: `adapter.parentOf(node)`
  - `605 A S/12`: `adapter.typesAt(nodes)`
  - `610 A S/102`: `adapter.stringLiteralText(type)`
  - `611 A S/102`: `adapter.literalTypeIds(type)`
  - `652 A S/4`: `adapter.typeAt(expression)`
  - `691 C S/56`: `ctx.adapter.stringLiteralText(type)`
  - `798 C S/101`: `adapter.nodeText(name)`
  - `882 A S/2`: `ctx.adapter.typeAt(signature.type)`
  - `923 A S/12`: `ctx.adapter.symbolAt(typeName)`
  - `1037 A S/10`: `adapter.nodeText(at)`
  - `1098 C S/322`: `adapter.aliasSymbol(type)`
  - `1208 C S/109`: `ctx.adapter.typeSymbol(part)`
  - `1210 A S/10`: `ctx.adapter.parentSymbol(partSymbol)`
  - `1334 A S/54`: `ctx.adapter.nodeText(memberNode)`
  - `1412 A S/96`: `ctx.adapter.typeText(propType)`
  - `1602 C S/97`: `ctx.adapter.referenceName(type)`
  - `1672 A S/38`: `ctx.adapter.nonNullable(type)`
  - `1863 C S/89`: `ctx.adapter.indexInfos(type)`
  - `1870 C S/93`: `ctx.adapter.typeSymbol(type)`
  - `2138 A S/54`: `ctx.adapter.typeAt(initializer)`
  - `2436 A S/54`: `ctx.adapter.typeSymbol(member)`

## Findings addressed
- C09.50: closed.

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule.

## Read first
- T-CHK-40 handoff (the census table, its modes and the runner shape), T-CHK-13 handoff (`PANIC_SITE`, `PANIC_BY_CALLER`, `PANIC_SITE_ALL`; how `panic-packages/rest` reaches a package callee whose parameter the mapper has no type for), `packages/front/test/lower-panic.test.ts` (`SURVIVORS`, `NAMED_KILLS`, `RELATION_WALK`, `UNREACHED`, `BARE`).

## Deliverables
- For each row above: a fixture declaration whose faulted lowering differs once the wrap is removed (a `NAMED_KILLS` entry when the sampled picks miss it, and a mutation proof: the named kill fails BY NAME with the wrap removed), or a proof entry in a table pinned to the wrap's site id (the shape of `RELATION_WALK`: one entry per wrap, a test that the site exists and that the declaration named as reaching it still lowers as stated). `SURVIVORS` is pinned to the 17 T-CHK-04 keys: use a new table, or amend that pin with a reason.
- The mode-C rows re-run in mode A (all reads) where the run time allows, the result recorded.

## Instructions
1. Rebase the census onto the tree you start from (T-FLOW-29 changes `call-flows.ts`); record which rows still survive.
2. For each, try inputs that reach the read with a shape whose answer matters (for the relation: a package callee whose parameter the mapper refuses, a union, tuple or callable parameter, a constrained type parameter), and fault every read.
3. Fixture or proof; mutation proof for every fixture.

## Tests replaced (deleted / moved)
- **New at the interface:** table entries, `NAMED_KILLS` entries, fixture declarations.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** the source scan, `SURVIVORS`, `RELATION_WALK`, `MONO_EQUIVALENT`.

## Acceptance criteria
- [ ] Each row above (or its rebased successor) is killed by name in the default sweep or has a proof entry pinned to its site; the re-run census table is in the handoff.
- [ ] `pnpm vitest run packages/front/test/lower-panic.test.ts` exits 0; added default-suite time under 10 s.
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A wrap whose loss is harmless only on the fixtures run is not proven: argue it from the adapter's fallback answer (`tsapi.ts`) for every input, as `RELATION_WALK` does, and try at least two counter-inputs.
- Lines with two wraps need an entry per wrap.

## Out of scope
- The 89 killed wraps whose killing read the default sweep's samples are not shown to pick (pinned by the source scan, as before T-CHK-40).
- Any change to the four source files beyond what a found violation needs (then the fix is this task's, by a §6.3 amendment).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
