# EL-COMP-001 — Effect API adapter matrix (DP-M02, R6 mitigation)

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-COMP-001 |
> | Revision       | 1.2 |
> | Effective Date | 2026-09-23 |
> | Status         | Planning — non-normative (component record) |
> | Author         | Effect Lean Engineering |
> | Change History | 1.2 (2026-12-18): CCR-EL-336 — T-P5-15 enforces the pin policy in the new pipeline: the `4.x` row is the specification of the governed range the Effect registry entries carry (`packageRange`, `packages/front/src/registry/effect.ts`), and a declaration of an `effect` package outside it (another major, no recorded version, no `package.json`) is refused with the located `TSL-E408` (EL-COMP-008), the new pipeline's form of E050; the `5.x` row says so. |
> | Change History | 1.1 (2026-09-28): CCR-EL-140 — T-P5-01 adds the semantics pointer: this matrix remains the recognition/version-governance record; the Lean meaning of the recognized surface is normative in EL-COMP-011 (revision 1.0), and the two documents' division of authority is fixed there (§9: the matrix governs recognition, 011 governs meaning). |
> | Change History | 1.0 (2026-09-23): Initial matrix — effect-4 adapter active (CCR-EL-015). |

The recognition layer (`src/effect-adapter.ts`) is the single source of
Effect-name truth for the extractor; DoD 10 fails any `Effect.*` comparison
that appears in `src/extract.ts` outside it. In the new pipeline the Effect
adapter (`packages/front/src/adapters/effect.ts`, EL-COMP-011) recognises by
declaration origin, and the registry entries of its area
(`packages/front/src/registry/effect.ts`) carry the governed range of the
matrix row below as their `packageRange`. This matrix records which Effect
majors the adapters govern and what they recognize. The recognized surface's
Lean meaning is normative in [EL-COMP-011](011-effect-adapter.md).

## Matrix

| Effect version | Adapter | Recognized surface | Extraction behaviour | Status |
| --- | --- | --- | --- | --- |
| `4.x` (incl. `4.0.0-rc.*`) | `effect-4` | `Effect.gen(function* () { … })` immediate-yield bodies · `Effect.Effect<A>` (value) · `Effect.Effect<A, E>` (typed E channel) · `Effect.fail` in `return yield*` position | full dialect per MOD-EL-002 R-1 | **ACTIVE** — corpus pin `4.0.0-rc.117` |
| `5.x` (future), and every other version | — | — | **E050** — extraction refuses at module level (legacy); **`TSL-E408`** — each reference to a declaration of that `effect` package is refused, located (new pipeline; also an `effect` package that records no version or has no `package.json`) | open — new adapter entry is a controlled change |

## Pin policy

1. **Major versions are gated**: recognition is scoped by Effect major; an
   un-governed major is a hard extraction refusal (E050; in the new pipeline
   `TSL-E408`, located at each reference), never a best-effort guess (R6:
   silent API drift is the risk being mitigated). The governed range is
   `4.x`: the major of the version recorded by the `package.json` at the
   root of the `effect` package the declaration lies in (whatever its file
   layout), prereleases included; a missing version is not governed.
2. **Minor/patch drift is tolerated**: recognition matches qualified name
   shape (`Effect.gen`), so `4.0.0-rc.117` → `4.1.0` needs no adapter change —
   but the corpus suite must stay green; the merge gate proves it per commit.
3. **Adding an adapter entry** (major bump): controlled change — CCR, the new
   major's recognition surface, a corpus app re-verified end-to-end (extract →
   ELIR golden → Lean golden → proof leg), and a matrix row here. The ELIR
   goldens are the drift detector: if a new Effect version changes what the
   recognized forms mean, the byte-identical re-extraction fails first.

## Diagnostics introduced

| Code | Source | Meaning |
| --- | --- | --- |
| E050 | `src/effect-adapter.ts` (project-level gate, no source span) | installed `effect` major has no adapter — extend the matrix first (MOD-EL-002 SUB-R-123) |
| `TSL-E408` | `packages/front/src/adapters/effect.ts` (new pipeline; located at the reference; registered in EL-COMP-008) | a declaration of an `effect` package outside the governed range (another major, no recorded version, no `package.json`) — extend the matrix first |
