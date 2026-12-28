---
date: 2026-12-28
task: T-P6-453
---

CCR-EL-480 — T-P6-453 (process): the rule "Revision and Effective Date equal the latest history entry" is gone from the harness. No check ever held it, although two of its places say so, and the number it asks for is what made independent branches collide: each rebase had to write it anew. Nothing takes its place, because a document has no revision any more. All other text of the harness is word for word as it was. Where it still speaks of the Change History of a document and of the register in `spec/README.md`, it describes the form before CCR-EL-480; the rule of today is `.plan/PROTOCOL.md` §8.

## .harness/02-spec-writing/README.md

The sentence in the text about the heading block, the words in the row about a header that drifts from its history, and the half of the last checklist line are gone.

## .harness/10-cross-cutting/change-control.md

The sentence under "Grounding", the sentence that says why the rule exists, and the half of the checklist line are gone.
