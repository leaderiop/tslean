/-!
# TaggedDataUnion — INV-PILOT-023 (CCR-EL-073/074/075, SUB-R-181/182/183)

Four new front doors, all real qadi idioms this fixture is byte-faithful
to (down to a field name, `attribute`, that surfaced a real emitter bug —
see below):

- **Class-form tagged DATA** (E044, as opposed to CCR-EL-057's class-form
  SERVICE): `class X extends Schema.TaggedError<X>()("Tag", {…}) {}` /
  `Data.TaggedError("Tag")<{…}> {}` / `Data.TaggedClass("Tag")<{…}> {}` —
  qadi's ENTIRE `Errors.ts` taxonomy (0/22 extracted before this round) and
  `Decision.ts`'s `Allow`/`Deny`. Registers as a plain `structure`, usable
  standalone (`missingAttribute`) exactly like any other interface.

- **Named-member tagged union** (E011, SUB-R-181, the named sibling of
  SUB-R-179's inline-`TypeLiteral` one): `type Decision = Allow | Deny`,
  a union of separately-declared tagged classes/interfaces. `QadiError =
  EvaluationError | InvalidBoundedPermits` additionally FLATTENS an
  earlier same-module union alias (`EvaluationError`) — qadi's own idiom
  exactly (`Errors.ts`).

`errorCode`'s own `switch (self._tag)` (CCR-EL-072) over `QadiError`
surfaced a real switch-resolution bug this fixture pins: with
`EvaluationError` ⊂ `QadiError` both registered, the switch's OLD
"first union containing the first case's tag" resolution wrongly picked
the NARROWER `EvaluationError` (2 variants) for a 3-case, no-default
switch actually typed over `QadiError`. Fixed: no-default now requires an
EXACT variant-count match; a default prefers the NARROWEST containing
union (a flattened union's tag set only ever GROWS, so the narrowest
match is the most specific candidate).

`MissingResource`'s own field is named `attribute` — real qadi's actual
name (`Errors.ts`) — which collided with Lean 4's `attribute` COMMAND
keyword. Every struct/union field name (declaration, object-literal
construction, property read) was unescaped before this round — `leanId`
was already applied to every function/parameter/local name but never a
field name, so nothing had exercised it. Verified against the real `lean`
binary: `attribute : String` inside `structure … where` fails to parse;
`attribute_` (what this dialect now emits) compiles. Referenced as
`.attribute_` below.

- **`X["_tag"]` indexed-access widening** (CCR-EL-074, SUB-R-182, E014):
  qadi's own `Trace.policyTag: Policy["_tag"]` idiom (Decision.ts). Widens
  to `String` UNCONDITIONALLY, without resolving `X` at all — sound by
  construction for ANY TypeScript discriminated union, which is what makes
  it load-bearing: real qadi's `Policy` there is imported from a SEPARATE
  file, so this per-file dialect could never otherwise resolve it. Landing
  this also fixed a real, LATENT bug: `Allow`/`Deny` above already
  "extracted" successfully even before this round despite their real qadi
  counterparts embedding a `trace: Trace` field whose own `Trace`
  interface refused (E014) — the census never compiles Lean, so it
  couldn't see that the emitted `Allow`/`Deny` would have referenced an
  undefined `Trace` type.

- **Bare data-wrapper class** (CCR-EL-075, SUB-R-183, E044): qadi's own
  `ActedEvent`/`RelationshipEdge` idiom (`DecisionHistory.ts`/
  `RelationshipResolver.ts`) — `class X extends Data.Class<Input> {}`, the
  UNTAGGED sibling of the class-form tagged-data rule above: no call at
  all (`Data.Class` is a generic base, never invoked) and no `_tag` — `X`
  copies `Input`'s own fields verbatim (`Input` a same-module interface).
-/

open EL.TaggedDataUnion

theorem missingAttribute_reads_own_field (r : MissingResource) :
    missingAttribute r = r.attribute_ := rfl

theorem missingAttribute_concrete :
    missingAttribute (MissingResource.mk "role") = "role" := rfl

theorem errorCode_missingResource (r : String) :
    errorCode (QadiError.MissingResource r) = "ACL001" := rfl

theorem errorCode_circularRoleInheritance (name : String) (cycle : List String) :
    errorCode (QadiError.CircularRoleInheritance name cycle) = "ACL002" := rfl

theorem errorCode_invalidBoundedPermits (permits : Nat) :
    errorCode (QadiError.InvalidBoundedPermits permits) = "ACL003" := rfl

theorem isAllow_allow (subjectId : String) (durationMillis : Nat) :
    isAllow (Decision.Allow subjectId durationMillis) = true := rfl

theorem isAllow_deny (subjectId reason : String) :
    isAllow (Decision.Deny subjectId reason) = false := rfl

theorem traceLabel_reads_own_field (t : Trace) : traceLabel t = t.label := rfl

theorem tracePolicyTag_reads_own_field (t : Trace) :
    tracePolicyTag t = t.policyTag := rfl

theorem tracePolicyTag_concrete :
    tracePolicyTag (Trace.mk "Allow" "root") = "Allow" := rfl

theorem stampSubjectId_reads_own_field (s : Stamp) :
    stampSubjectId s = s.subjectId := rfl

theorem stampSubjectId_concrete :
    stampSubjectId (Stamp.mk "s1" "login") = "s1" := rfl
