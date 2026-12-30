---
date: 2026-12-30
task: T-P6-697
---

CCR-EL-690 — T-P6-697 (TSL-S3; EL-COMP-008, spec-annotation block; EL-COMP-010; EL-COMP-013): a contract in the words of a comment, `/** @requires n >= 1 */` or `// @requires n >= 1`, was ignored without a word, and a counterexample was confirmed with an input that it forbids. It is named now, `TSL-E264`, advisory, and no input of its function counts. Each such word in a comment counts, unless the whole text has a form that is known to ask nothing that is unread: an annotation that is read says the same, or settles prose that says nothing of a value, or the text is the name of one module, or in a comment about the file the version of one tool or package. An annotation in a declaration file of the project is `TSL-E261`. No change of the format. Tests: `packages/front/test/unread-contracts.test.ts`, `packages/cli/test/{unread-annotations,analyze-declared-values}.test.ts`.

## spec/components/008-tsl-diagnostics.md

CCR-EL-690 — T-P6-697: `TSL-E264`, what counts as a contract in the words of a comment, and the contracts in declaration files.

## spec/components/010-smt-analyzer.md

CCR-EL-690 — T-P6-697: a `requires` in the words of a comment says that the inputs are not known.

## spec/components/013-tsl-report.md

CCR-EL-690 — T-P6-697: the extraction step counts the contracts in the words of a comment, and does not fail for them.
