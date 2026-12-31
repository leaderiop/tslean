---
date: 2026-12-31
task: T-P6-792
---

CCR-EL-795 — T-P6-792: a read of an element that may be `null` had no value: `m.get(k)` and `xs.at(i)` were externals without a model, and `xs[i]`, `r[k]` and `xs.find(f)` were refused. The read is now a `TsLean.Nilable`, in which a stored `null` and an element that is not there are two values.

## spec/components/008-tsl-diagnostics.md

CCR-EL-795 — T-P6-792: the row `TSL-E500` no longer has the reads of an element or of a dictionary value that may be `null`. It names `t?.[k]` of a tuple member that is only `null`.

## spec/components/015-jscollections-semantics.md

CCR-EL-795 — T-P6-792: §2: `Map.get` takes values that may be `null`, and the text says what the other reads of such an element give.
