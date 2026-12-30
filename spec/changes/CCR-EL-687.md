---
date: 2026-12-30
task: T-P6-687
---

CCR-EL-687 — T-P6-687 (TSL-S2; EL-COMP-008, EL-COMP-013): the report has a new assumption, `a:script-files.1`: a file without import and export is taken as a module of its own, as Node loads it. In a web page that loads the files as scripts, `eval("g = () => 2")` in `b.ts` changes the `g` of `a.ts`, and a claim about a reader of `g` does not hold there. Nothing said so. The entry stands only where it can matter: with a second such file, or with code that reaches the global object by a name that the source does not show.

## spec/components/008-tsl-diagnostics.md

CCR-EL-687 — T-P6-687: what is assumed of a file that `TSL-E011` lets through.

## spec/components/013-tsl-report.md

CCR-EL-687 — T-P6-687: the row of `a:script-files.1`, one entry of the modules that it is about.
