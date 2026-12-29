---
date: 2026-12-29
task: T-P6-612
---

CCR-EL-612 — T-P6-612 (EL-COMP-013): the compiled files of the repository are never put into Lake's artifact cache, also when a Lake of the user builds beside `verify`.

## spec/components/013-tsl-report.md

CCR-EL-612 — T-P6-612: a Lake with the cache on made hard links to the compiled files of the repository. Each new link changed their ctime, and a `verify` at the same time ended with "was changed after the generated library was built" for 30 files with the same bytes. Now the repository's `lakefile.toml` says `enableArtifactCache = false`, which Lake asks before the environment and before the package that requires it. The mark of a file keeps the ctime.
