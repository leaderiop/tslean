---
date: 2026-12-29
task: T-P6-517
---

CCR-EL-512 — T-P6-517 (TSL-S2): what `verify` built of a package behind the wall stays for the next run, in a store outside every project. The key covers all that the build sees of the project, compiled files of the required packages included, and each package is built alone from copies at fixed places, so a build sees nothing that its key does not say but the machine, the time and chance. Tests: `packages/cli/test/build-store.test.ts`, `packages/cli/test/walled-build.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-512 — T-P6-517: §1.2 says what a package finds behind the wall, and defines the store: key, entry, use, and when there is none; §1.3 names it.
