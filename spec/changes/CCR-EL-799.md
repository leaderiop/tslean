---
date: 2026-12-31
task: T-P6-346
---

CCR-EL-799 — T-P6-346: an object literal at a tagged union whose tag a conditional spread decides was refused (`TSL-E214`) where a source beside that conditional calls something. It is one merge now, which evaluates each source once and in the order of JavaScript.

## spec/components/005-tsir-v0.md

CCR-EL-799 — T-P6-346: the type of a `spreadMerge` can be a tagged union; the tag that the sources taken give says which variant it builds.

## spec/components/016-construct-coverage.md

CCR-EL-799 — T-P6-346: the row `ObjectLiteralExpression` names the merge at a tagged union and what stays refused.

## spec/process/definitions-of-done.md

CCR-EL-799 — T-P6-346: merge gate 62, every fixture folder has its file in `fixtures/provenance/`.
