# EL-COMP-001 — Effect API adapter matrix (DP-M02, R6 mitigation)

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-COMP-001 |
> | Revision       | 1.1 |
> | Effective Date | 2026-09-23 |
> | Status         | Planning — non-normative (component record) |
> | Author         | Effect Lean Engineering |
> | Change History | 1.1 (2026-09-28): CCR-EL-140 — T-P5-01 adds the semantics pointer: this matrix remains the recognition/version-governance record; the Lean meaning of the recognized surface is normative in EL-COMP-011 (revision 1.0), and the two documents' division of authority is fixed there (§9: the matrix governs recognition, 011 governs meaning). |
> | Change History | 1.0 (2026-09-23): Initial matrix — effect-4 adapter active (CCR-EL-015). |

The recognition layer (`src/effect-adapter.ts`) is the single source of
Effect-name truth for the extractor; DoD 10 fails any `Effect.*` comparison
that appears in `src/extract.ts` outside it. This matrix records which Effect
majors the adapters govern and what they recognize. The recognized surface's
Lean meaning is normative in [EL-COMP-011](011-effect-adapter.md).

## Matrix

| Effect version | Adapter | Recognized surface | Extraction behaviour | Status |
| --- | --- | --- | --- | --- |
| `4.x` (incl. `4.0.0-rc.*`) | `effect-4` | `Effect.gen(function* () { … })` immediate-yield bodies · `Effect.Effect<A>` (value) · `Effect.Effect<A, E>` (typed E channel) · `Effect.fail` in `return yield*` position | full dialect per MOD-EL-002 R-1 | **ACTIVE** — corpus pin `4.0.0-rc.117` |
| `5.x` (future) | — | — | **E050** — extraction refuses at module level | open — new adapter entry is a controlled change |

## Pin policy

1. **Major versions are gated**: recognition is scoped by Effect major; an
   un-governed major is a hard extraction refusal (E050), never a best-effort
   guess (R6: silent API drift is the risk being mitigated).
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
