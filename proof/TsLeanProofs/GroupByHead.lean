import TsLean
import TsLeanCorpus.Apps.GroupByHead

/-!
# GroupByHead — proof port (T-P2-11k): BLOCKED by T-P0-47's TSL-E313 refusal

`fixtures/golden/tsir/manifest.json` (`refused`) holds
`v:apps/group-by-head.ts#groupByHead` with `TSL-E313` (T-P0-47, CCR-EL-151):
the function calls the receiver-mutating built-ins `Map#set` and `Array#push`
on non-fresh operands (the local builder `groups` and the array `existing`
read out of it), which the value semantics cannot express in place.  The
emitted module `TsLeanCorpus.Apps.GroupByHead` therefore has no definition, and
there is no generated function to state a theorem over.

History (superseded: fixed by refusal in T-P0-47).  Before T-P0-47 the
declaration was emitted with the `Map#set` / `Array#push` results bound to `_`
and dropped, so the emitted Lean could only return the empty map while the
TypeScript returns the grouped map.  T-P2-11k proved that divergence over the
old emission (16 theorems, among them `groupByHead_ok_empty`,
`groupByHead_witness_diverges` and `legacy_groupByHead_mem_false`); they were
about a declaration that no longer exists and were retired at merge.  The
analysis, the Node witness and the retired theorem list are kept as historical
evidence in `.plan/reports/P2-proof-port/T-P2-11k.md`.

The 9 legacy theorems of `proof/Proof/GroupByHead.lean` stay BLOCKED, not
faked: T-P2-31 (emit an owned, non-escaping local builder as a rebinding,
narrowing TSL-E313) makes `groupByHead` extract and re-ports them here.  The
import below keeps this file building against the emitted module, so a change
of its emission is noticed here.
-/
