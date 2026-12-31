---
date: 2026-12-31
task: T-P6-659
---

CCR-EL-648 — T-P6-659 (TSL-S3; EL-COMP-005 §3, §8; EL-COMP-009 §8; ADR-EL-014), `tsir/0.21`: the record of a class says with `noConstruction: true` that `new` of the class runs no code that gives a field a value: neither the class nor one that it extends has a constructor or an initialiser. Its absence means "not known", in a document of every version. `drt` runs the methods and get accessors of such a class on an object whose fields are filled with a drawn record, and counts and names each such case under the situation `fields-filled`, never as an object that `new` made. Where the TSIR has neither the constructor nor the mark, it runs no such member and says so. Before, it ran none of either kind. Tests: `packages/tsir/test/no-construction.test.ts`, `packages/front/test/class-no-construction.test.ts`, `packages/translate/test/oracle-class-members.test.ts`, `packages/cli/test/drt-filled-objects.test.ts`.

## spec/components/005-tsir-v0.md

CCR-EL-648 — T-P6-659: §3 and §8: `noConstruction` on the record of a class, `tsir/0.21`.

## spec/components/009-drt-encoding.md

CCR-EL-648 — T-P6-659: §8: the members of a class that `new` gives no values run on filled objects, and a report says so.
