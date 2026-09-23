# effect-lean CLI

The Phase-0/1 pipeline command set. All gates below run in `pnpm check`
(DoD 1–15) and on every push via CI.

## Commands

| Command | Purpose |
| --- | --- |
| `extract <fixture.ts>` | TypeScript → ELIR (`elir/0`) via the TS 7 Go parser bridge |
| `emit <elir.json>` | ELIR → core-Lean module (deterministic; no Mathlib) |
| `map <fixture.ts>` | source-span map (`el-map/0`) — definition ↔ source-line traceability |
| `check <fixture.ts> --proof <proof.lean> [--prelude <lean>]` | concatenate Generated + prelude + proof, compile with Lean, report `el-check/0` (theorem status + axiom base + proofSpan) |
| `report <fixture.ts> --proof <proof.lean> [--validate] [--out <dir>]` | verification report (`el-report/0`) with the §17 P4 fields: verified property, assumptions, external contracts, excluded behavior, model/toolchain/revision |

## Proof check units

A check unit = generated model ++ optional prelude ++ hand-authored proof.
`--prelude` is repeatable (shared libraries such as `lean/EffectLean/Core.lean`).

## Gate legs (pnpm check)

DoD 1 registries · 2 links · 3 doc-examples · 4 doc-control · 5 BDD ·
6 payment proofs · 7 transfer proofs · 8 authorization proofs · 9 accounting
proofs (+ library) · 10 subset rules ↔ diagnostics · 11 extraction corpus ·
12 IR doc ↔ mechanism · 13 core library · 14 source maps · 15 verification
reports · 16 contracts. (Numbering as recorded through CCR-EL-022; the
authoritative list is `package.json`'s check script.)
