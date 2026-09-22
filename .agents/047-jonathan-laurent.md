# 047 — Jonathan Laurent

**Cluster:** C6 — Rust-verification precedents (Aeneas lineage)
**Roster role:** Aeneas/Charon co-developer
**PRD anchors:** §22 IR, §37 tactics

## Why this engineer
Laurent maintains and extends the Aeneas toolchain — the day-to-day reality of IR stability, trait resolution, and backend churn that Effect Lean will face. The Charon issue history is a pre-written risk register for a TS→IR extractor.

## References for Effect Lean
**Key works**
- [Aeneas: Rust verification by functional translation](https://doi.org/10.1145/3547647) — ICFP 2022 (Proc. ACM Program. Lang. 6, ICFP), 2022. Co-authored implementation work behind the toolchain; same canonical reference for the pipeline design.
- **Recent Charon/Aeneas maintenance and extension work (ULLBC, trait support, Lean backend)** — 2024. Tracks the practical pain points (traits, generics, loops) any TS→IR extractor will hit; the repos' issue history is a design guide.

**Repos & tools**
- [AeneasVerif/charon](https://github.com/AeneasVerif/charon) — See Son Ho entry; focus on how traits/generics are resolved into the IR.
