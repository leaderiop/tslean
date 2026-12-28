---
date: 2026-12-28
task: T-P6-515
---

CCR-EL-511 — T-P6-515 (TSL-S2): `verify --lake-root` builds every package of the user from a copy of its sources, in a folder of the run, and never uses or changes a compiled file of theirs. With a compiled file made from `:= True` in the place of a definition whose source says `1 = 2`, `MyP.t : MyP.claim` was PROVEN, in the library's own package, in one that it requires, and in a module of no library. What can answer for another source is refused by name; after the build each loaded module has one compiled file, from the package of its source, for every target. A key that decides where a source is and that is not read as Lake reads it is refused too. The lakefiles that `verify` writes and every `lake` of `ts-lean` shut Lake's artifact cache off. The compiled files of the repository, which stay from run to run, can still be changed by the code of a proof library: open until T-P6-472. `project.compiledBefore` and `b:compiled-before` (CCR-EL-510) are gone. Tests: `packages/cli/test/package-copy.test.ts`, `packages/cli/test/verify-shipped-build.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-511 — T-P6-515: §1.2 says how `--lake-root` is built, what it refuses, and what is open: the repository's compiled files, which stay from run to run; `project.compiledBefore` (§2), `b:compiled-before` (§4) and `onCompiledBefore` (§6) are gone.

## spec/process/definitions-of-done.md

CCR-EL-511 — T-P6-515 (D-12): merge-gate 37: the Lean toolchain module has a fifth door, `package-copy.ts`, which copies the packages of a user.
