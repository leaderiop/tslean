# VAL — Round-trip-safe tsl-value/0 codec

> **Decision:** [D-04](../../decisions/D-04-tsl-value-codec.md), as reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md) §1–§3, §6, §8. Where D-10 renamed a D-04 task, D-10 §12 has the map: D-04 "VAL-01" is now T-BUG-03 + T-VAL-01, "VAL-03" is T-VAL-03 + T-VAL-04, "VAL-04" is T-VAL-05, and "VAL-05" is T-VAL-06.
> **ADRs:** ADR-EL-014 (the tsl-value/0 name is unchanged: no human gate), ADR-EL-004 (shared code lives in `@ts-lean/tsir`), ADR-EL-009 (a string is its UTF-16 code units), ADR-EL-013 (generated codecs are `def`s, never `axiom`).

## Goal

`@ts-lean/tsir`'s codec becomes the single owner of encodability, with these properties:

- **Canonical wire.** Every JSON value has exactly one reading. The sentinel-spelled strings `"NaN"`, `"+Inf"` and `"-Inf"`, and any string with a lone surrogate, are written as `{utf16}` (T-BUG-03 lands this). Integer digits and payloads are canonical, and both decoders reject a shared list of non-canonical cases.
- **One in-memory string representation**, on the TS side and the Lean side, so that `fromJson(toJson(v)) ≡ v` holds exactly.
- **One owner of "does TSIR type T have a tsl-value/0 form, and which one"**: `ValueCodec`, built on the one declaration lens `packages/tsir/src/decls.ts` (T-SRC-01). It encodes, decodes and checks values exactly through aliases, options, tuples, maps, sets, records, unions and enums.
- **Lean codecs rendered from the same forms**, emitted in each module's own file, so thrown records, unions and tuples encode instead of being refused.
- **The DRT generator derives inputs through forms**, so "not run" reasons equal the oracle's refusal text.

Every consumer deletes its private copy: the three sentinel workarounds, four encodability rule-sets, five alias walks, five string→UTF-16 copies, and a second Lean string writer and number writer.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C04.1 | Three consumers patch around the ambiguous sentinel spelling | T-BUG-03 (analyze), **T-VAL-01** (drt `run.ts`, `compare.ts`) |
| C04.2 | "Is T encodable, and how" has three or four owners that disagree (tuples) | T-VAL-03 (the owner), T-VAL-04 (drt/cli/smt consumers), T-VAL-05 (translator), T-VAL-06 (generator) |
| C04.3 | Alias resolution ×5; `tsir resolveDecl` does not follow aliases | T-SRC-01 (the lens), **T-VAL-04** (consumers) |
| C04.4 | String → UTF-16 units re-implemented ×5 | **T-VAL-02** |
| C04.5 | `oracle.ts#numLiteral`/`leanStr` duplicate the printer's writers | **T-VAL-05** |
| C04.6 | TS codec and Lean decoders agree only as far as real-Lean tests check | **T-VAL-02** (shared reject cases, golden mirror), **T-VAL-05** (forms rendered to Lean, conformance test) |
| C04.7 | Latent defects: Map/Set encode as `{rec:[]}`, option-of-union decodes wrongly, alias records lose field order | **T-VAL-03** |
| C04.8 | The T-VAL-05 throw-values fixture and test still say tuples are refused until T-CHK-06; tuple throws are uncompared with Node after it merges | T-VAL-07 |
| C04.9 | The translator keeps six alias-chain walks outside the lens (`oracle.ts`, `expr.ts`, `shapes.ts`, `convert.ts`, `program.ts`, `type-decls.ts`) | T-VAL-08 |
| C04.10 | D-04's deletion grep has two hits that are not workarounds (`SENTINEL_SPELLINGS` in `tsir/src/value.ts`; the front's D-09 property `retyped`) | T-VAL-09 |

## Task graph

```mermaid
flowchart LR
  BUG02[T-BUG-02] --> BUG03[T-BUG-03<br/>canonical sentinel wire<br/>fulfils T-P4-12]
  BUG03 --> V1[T-VAL-01<br/>delete drt workarounds]
  P407([T-P4-07 in flight]) --> V1
  V1 --> V2[T-VAL-02<br/>one string, strict decoders, laws]
  SRC01[T-SRC-01<br/>decls.ts lens] --> V2
  PS17([T-PS-17 in flight]) --> V2
  V2 --> V3[T-VAL-03<br/>ValueCodec]
  SRC01 --> V3
  V3 --> V4[T-VAL-04<br/>consumers through the codec]
  BUG01[T-BUG-01] --> V4
  PIPE01[T-PIPE-01] --> V4
  V4 --> V5[T-VAL-05<br/>Lean codecs from forms]
  FLOW05[T-FLOW-05] --> V5
  RUN01[T-RUN-01] --> V5
  P255([T-P2-55 in flight]) --> V5
  V5 --> V6[T-VAL-06<br/>generator through forms]
  CLAIM04[T-CLAIM-04] --> V6
  V1 & V2 & V3 & V4 & V5 & V6 --> VX[T-VAL-EXIT]
  V4 --> OUT02[T-OUT-02] & PIPE04[T-PIPE-04] & FLOW09[T-FLOW-09] & RUN01
  V5 --> CHK06[T-CHK-06]
  V5 --> RUN03[T-RUN-03]
  V4 --> NAME01[T-NAME-01]
  V5 --> CLAIM02[T-CLAIM-02]
```

**Sequencing.** VAL runs in three columns.

1. **The tsir/drt/cli column (T-VAL-01…04)** runs early and in parallel with the translator column (D-10 §8, `drt/src/run.ts`: T-P4-07 → VAL-01 → VAL-02 → VAL-04 → RUN-01 → RUN-03 → CLAIM-04).
2. **T-VAL-05** sits in the translator column's single order, after T-OUT-01 and T-FLOW-05 and before T-CHK-06 (D-10 §6).
3. **T-VAL-06** comes after T-CLAIM-04 on the committed DRT reports.

**Cross-epic edges (added by the planner):**

- T-VAL-02 and T-VAL-04 edit translator tests (`packages/translate/test/{oracle,throw-values,lone-surrogate-literals}.test.ts`, in their `touches`), because they change the tsir codec API those tests import. T-OUT-01 and T-NAME-01 edit the same tests later: the edge `T-NAME-01 depends_on T-VAL-04` orders them (T-OUT-01 through T-NAME-01, T-VAL-02 through T-VAL-04). It was the cheapest order, lengthening the critical path by 3 agent-days (38.5 → 41.5); the other order costs 42.5.
- T-VAL-05 changes the corpus, so it regenerates `packages/cli/test/golden/corpus.report.digest.json` (in `touches`), a regenerated artifact under D-11: it needs no ordering edge, and the reviewer regenerates it after rebasing. The edge `T-CLAIM-02 depends_on T-VAL-05` exists because CLAIM-02 changes the report format on top of VAL-05's codecs.

## Spec and CCRs

Reserve one CCR per task at claim time (PROTOCOL §8):

| Task | Spec change |
|---|---|
| T-VAL-01 | EL-COMP-009 §8.4 rewritten ("the canonical encoding separates them"); the §8.1 ambiguity harness row removed; the `blindSpots` entry removed |
| T-VAL-02 | EL-COMP-009 §1/§3 (one string value; `{utf16}` is a wire form only), §6 (the two laws, the strict digit and payload rules, the shared reject list) |
| T-VAL-05 | EL-COMP-009 §7.3 (codecs are rendered from value forms and emitted in the module file; thrown values under the opaque carrier); EL-COMP-008 TSL-E509 row narrowed to "no form" |
| T-VAL-06 | none, unless the "not run" wording in §8.6 changes |

ADR-EL-014 is unchanged. The version policy that keeps the `tsl-value/0` name is written into spec 009 by T-BUG-03.

## Exit gate (T-VAL-EXIT)

These are D-04's Verification section, as reconciled by D-10.

1. **Probes are regression tests**, and each passes:
   - `fromJson(toJson(str "NaN")) ≡ str "NaN"` in TS and in Lean;
   - `encode(new Map([["a",1]]), Map<string,number>)` is `{"map":[["a",{"int":"1"}]]}`;
   - `decode({variant:["a",…]}, U | undefined)` has the tag field `"a"`;
   - an alias-typed record keeps declaration order.
2. **Deletion check.** Each `rg` returns nothing:
   - `rg -n 'SENTINEL_SPELLINGS|unambiguous|\bretype\b|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE' packages/*/src`

     The `retype` alternative is the whole word `\bretype\b` (T-VAL-09, C04.10): it targets DRT's deleted `retype` function, while the front's `retyped` and `acrossRetyping` are the D-09 vocabulary of a value source (Glossary "Value source") and stay. D-04's own wording is not edited (PROTOCOL §10); T-VAL-09 is the reconciliation.
   - `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'`
   - `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src`
   - `rg -n '\.utf16' lean/TsLean`
3. **Gates:**
   - `pnpm check` exits 0.
   - The DRT `pr` profile shows 0 divergences and 0 harness failures.
   - One nightly run (≥ 10⁶ cases) shows 0 divergences and 0 harness failures.
   - `node scripts/gen-corpus-lean.mjs --check` passes twice, byte-identically.
4. **Metrics, before and after, in `.tasks/reports/VAL-exit.md`:**
   - TSL-E509 refusals over the corpus and the census (expected to drop);
   - oracle entries (expected to rise or stay);
   - PROVEN count (must not drop).

## Risks

- **T-P4-07 and T-PS-17 are in flight** on `drt/src/{run,arbitrary}.ts` and `smt/src/reify.ts`. VAL-01, 02 and 04 wait for them (V10). Their handoffs must be read before claiming, because T-P4-07 changes the generators and regenerates the DRT reports.
- **Codec placement changes the generated layout.** T-VAL-05 waits for T-P2-55 and T-OUT-01 (`translation.ts` owns module file assembly).
- **Stricter decoders could reject a committed artifact.** T-VAL-02 runs the artifact-decoding check before strictness lands. Any hit is a producer bug and is reported, never loosened (PROTOCOL §11.4).
- **Typed `encode` may surface latent disagreements on the generality corpus.** That is intended: each is triaged in T-VAL-04's handoff, never masked by falling back to structural encoding.
