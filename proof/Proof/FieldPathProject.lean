/-!
# FieldPathProject — INV-PILOT-036 (CCR-EL-090, SUB-R-208/209)

Hand-authored proofs over the GENERATED model in `EL.FieldPathProject`
(`fixtures/apps/field-path-project.ts` — real qadi's own `FieldPath.ts`
`makeFrame`/`projectAt`/`project`, curated). See the fixture's own doc
comment for the full reformulation argument (the `Json`-domain narrowing,
and the honest stack-depth-fidelity caveat). Cheap structural facts only —
full behavioral equivalence is the differential test's job
(`tests/differential/field-path-project.differential.test.ts`), the same
division of labor `SimplifyPolicy.lean`/`PermissionProvenance.lean`'s own
doc comments state. Any goal touching a NON-EMPTY `entries` list needs
`projectRec`'s OWN `.attach.filterMap` unfolded through `groupByHead`'s
OWN well-founded recursion (`groupByFirstGo`) simultaneously — a
compound-unfolding shape this file leaves to the differential test rather
than chasing a bespoke tactic recipe for every witness shape, the same
"don't force every fact through Lean when a differential grid already
covers it honestly" posture this project's own `SimplifyPolicy.lean`
established for `simplify`'s harder cases.
-/

open EL.FieldPathProject

/-- An empty spec list projects to nothing. -/
theorem project_empty_specs :
    project (Json.obj [("a", Json.str "x")]) [] = Json.obj [] := by
  unfold project projectRec
  rfl

#print axioms project_empty_specs
