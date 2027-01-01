---
date: 2027-01-01
task: T-P6-825
---

CCR-EL-837 — T-P6-825: a `Match` of effect over a tag or over literals was refused, though it is a `switch`. `Match.type<T>().pipe(…)` and `Match.value(x).pipe(…)` are read now where their meaning is exactly that in each release that was compared with our rows, and become the TSIR `switch`, without new Lean. In qadi's core this lets 17 more declarations through, 132 of 995 after 115. Every other form is refused, each with its own reason. What `Match` does was run in 43 programs on 4.0.0-rc.117, 4.1.2 and 4.2.3, which `scripts/effect-releases.mjs` has as rows now; six differ between the releases.

## spec/components/011-effect-adapter.md

§4.1, new: where a `Match` is read, which arms, what it does, where the releases differ, what is refused.

## spec/components/009-discriminated-unions.md

The residual of the census: `Match.type` pipelines are read where they are a `switch`, and the refusal is no longer `TSL-E214`.

## spec/components/008-tsl-diagnostics.md

`TSL-E401`: a `Match` outside §4.1 is an example, and the way out names the forms that are read.
