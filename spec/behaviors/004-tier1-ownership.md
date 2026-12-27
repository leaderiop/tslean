# TsLean P3 — Tier-1 ownership: mutation under proven uniqueness, primitive identity, exact reflection, declared realm

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-BEH-004 |
> | Revision | 1.4 |
> | Effective Date | 2026-12-01 |
> | Status | Effective — normative behavior specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.4 (2026-12-27): CCR-EL-431 — T-P6-322: BEH-EL-016 states the ninth realm assumption (realm.9, the greatest sizes of the engine; EL-COMP-007 §10) among the verbatim notes, `a:realm.1` … `a:realm.9`. |
> | Change History | 1.3 (2026-12-19): CCR-EL-314 — T-P6-54: BEH-EL-016 states the eighth realm assumption (realm.8, local time; H-17, EL-COMP-007 §10) among the verbatim notes, `a:realm.1` … `a:realm.8`; BEH-EL-015 records a local-time member call of `Date` as the located reliance `a:realm.8.<name>.<n>`. |
> | Change History | 1.2 (2026-12-18): CCR-EL-313 — T-P6-53: BEH-EL-013's local allocation that does not escape includes a local `Date` (D-17 decision 4, EL-COMP-007 revision 1.30 §4a): a `setTime` / `setUTC*` statement on an owned local `Date` is translated as the rebinding of its one owner, and a setter whose `Date` another name, a closure or the caller can observe stays `TSL-E313`, never modelled as a copy. |
> | Change History | 1.1 (2026-12-18): CCR-EL-312 — T-P6-52: BEH-EL-016 states the seventh realm assumption (realm.7, `Date` objects; H-17, EL-COMP-007 §10) among the verbatim notes, `a:realm.1` … `a:realm.7`; BEH-EL-015 records a member call on a `Date` that is not a fresh `new Date(…)` as the located reliance `a:realm.7.<name>.<n>`, and refuses a cast into `Date` of a value that is not one (TSL-E305). |
> | Change History | 1.0 (2026-12-01): CCR-EL-263 — T-P3-09: BEH-EL-013..016 give ADR-EL-012 its normative statements (mutation translated only under proven unique ownership, identity only on primitive operands, reflection only over exact values or a declared exact boundary, the realm assumed out loud and its reflected operations refused), with INV-EL-013..015 and their enforcing gates, and their acceptance scenarios REQ-EL-011 BDD-S52..S56 (`features/ts_lean_extract.feature`, the real `ts-lean extract`). |

_Previous: [003 — claim levels](./003-claim-levels.md)_

TypeScript has no ownership: aliases, object identity, excess runtime keys,
callbacks and the realm itself can all observe what a functional translation
erases. These behaviors are the precondition for accepting ADR-EL-012 at the
P3 exit (harness CC-P3, template T-5): each names its invariant, its
enforcing gate, and its acceptance scenario. The rules, their JavaScript
counterexamples and the passes that enforce them live in
[EL-COMP-007](../components/007-ownership-tier1.md) (§2–§10 the rules, §11 the
`TSL-E300`–`TSL-E314` block, §13 the integration); the codes are registered in
[EL-COMP-008](../components/008-tsl-diagnostics.md#ownership-block-tsl-e300tsl-e314).
Every refusal below is a located `error` diagnostic on the offending
declaration; its users are refused `TSL-E217`, and the rest of the module is
still extracted.

## BEH-EL-013: Mutation is translated only under proven unique ownership

> **Invariant:** [INV-EL-013](../invariants.md#inv-el-013-no-translated-mutation-is-observable-through-another-reference)
> **See:** [ADR-EL-012](../decisions/012-tier1-ownership.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The extractor SHALL refuse, with a located diagnostic, every
  mutation whose update another reference could observe: a place mutated
  after its root escaped or moved (TSL-E300); a mutating parameter not
  uniquely owned at every call site (TSL-E301); a closure that mutates a
  captured local, or a captured local assigned while the closure can still
  run (TSL-E302); an array mutated inside its own loop (TSL-E306); a
  throw-path post-state no owner can rebind (TSL-E307); a mutation through a
  borrowed local (TSL-E312) or through a shared `this` (TSL-E311); a
  receiver-mutating built-in on anything but fresh storage (TSL-E313); and an
  interior assignment to a value other names may hold (TSL-E314).
REQUIREMENT: A local allocation that does not escape MAY be updated, and the
  update SHALL be translated as a rebinding of its one owner. A local `Date`
  is such an allocation: a setter on it SHALL be a rebinding of the local to
  the new time value's cell, and a setter on a `Date` another name, closure
  or caller can observe SHALL be refused (TSL-E313), never modelled as a copy.
REQUIREMENT: A function that writes a parameter SHALL be translated only as a
  backward function: every written parameter proven uniquely owned at every
  call site and not escaping, its post-state returned on both the normal and
  the throw channel and rebound by the caller; the translator SHALL refuse
  any other function whose effect summary writes a parameter (TSL-E501),
  never emit a forward definition that drops the update.
REQUIREMENT: `readonly` and `as const` SHALL NOT count as evidence of
  immutability.
RECOMMENDED: A refusal names the source that makes the value shared (a local,
  a parameter, the result of a call), so the user can rebuild the value
  instead of updating it.
```

The lowering is stricter than the ownership passes today: it refuses every
receiver-mutating built-in whose operand is not fresh storage (`TSL-E313`,
until T-P2-31 emits local builders) and every interior assignment it cannot
prove unaliased (`TSL-E314`, a `let` local nobody else holds is re-admitted,
T-P0-48), before the passes run. The passes of EL-COMP-007 §13
(`ownership/local.ts`, `ownership/params.ts`) are the net under them: with the
lowering refusals turned off (the test-only `keepReceiverMutation`), every
counterexample of the ownership corpus is still refused by its own rule.
Three codes of the block are not produced yet, and each counterexample is
refused by another code (the `NO_PRODUCER` table of
`packages/front/test/ownership-corpus.test.ts`): `TSL-E309` (R-External,
wired by T-P3-10; an uncontracted ambient external has no value, `TSL-E243`),
`TSL-E311` (v0 admits no object-literal method, so `this` cannot be written,
`TSL-E214`) and `TSL-E312` (a write through a borrowed parameter is refused as
a receiver mutation, `TSL-E313`, or by R-Escape/R-UniqueParam).

The user-visible contract of this behavior is REQ-EL-011
(`features/ts_lean_extract.feature`, BDD-F12): an interior assignment to a
local record another local holds is refused at the assignment with
`TSL-E314`, while the unaliased update of a local record extracts (BDD-S52); a
callback that increments a captured counter is refused at the closure with
`TSL-E302`, while a fold that returns its accumulator extracts (BDD-S53).

## BEH-EL-014: Identity is observed only on primitive operands

> **Invariant:** [INV-EL-014](../invariants.md#inv-el-014-no-object-identity-and-no-inexact-reflection-is-modelled)
> **See:** [ADR-EL-012](../decisions/012-tier1-ownership.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: `===` and `!==` SHALL be extracted only when both operands are
  primitive-typed (numbers, strings, booleans, literals, string enums,
  aliases of these and options of them; a comparison with `undefined` or
  `null` is a nullness test); any other operand SHALL be refused (TSL-E303).
REQUIREMENT: A `Map` key or `Set` element type, and the searched value of
  `includes`, `indexOf` and `lastIndexOf`, SHALL be primitive wherever it
  occurs; any other SHALL be refused (TSL-E304).
```

Two structurally equal records are distinct in JavaScript and equal in the
structural model, and a copy made at a mutation boundary is distinct from its
source in the model and the same object in JavaScript; both observations would
flip, so neither is modelled. The user-visible contract is REQ-EL-011 BDD-S54:
`a === b` on two record parameters is refused at the comparison with
`TSL-E303`, `xs.includes(a)` over an array of records with `TSL-E304`, and the
comparison of a primitive field (`a.id === b.id`) extracts.

## BEH-EL-015: A reflective operation needs an exact value

> **Invariant:** [INV-EL-014](../invariants.md#inv-el-014-no-object-identity-and-no-inexact-reflection-is-modelled)
> **See:** [ADR-EL-012](../decisions/012-tier1-ownership.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: `Object.keys`, `Object.entries`, `Object.values`, object spread,
  `JSON.stringify` and `for…in` SHALL be extracted only over a value whose
  runtime key set is provably its static type (EL-COMP-007 §6), or over a
  parameter the user declared exact (`//@ exact <param>`); any other SHALL be
  refused (TSL-E305), with no option to turn the refusal off.
REQUIREMENT: A declared exact boundary SHALL appear in the TSIR and the report
  as the ASSUMED assumption `a:exact.<fn>.<param>` (kind `exact`), an
  obligation on the caller, never as a silently trusted fact.
REQUIREMENT: A first-position spread over a non-exact record, admitted only
  under realm assumption 6, SHALL be recorded as the located reliance
  `a:realm.6.<name>.<n>` of its declaration.
REQUIREMENT: A value whose runtime kind is not an object record (an array, a
  string, a `Map`, a `Set`, a function, a number) SHALL NOT flow into a
  declared record type (TSL-E305).
REQUIREMENT: A member call on a `Date`-typed receiver that is not a fresh
  `new Date(…)` of verified code, admitted only under realm assumption 7, SHALL
  be recorded as the located reliance `a:realm.7.<name>.<n>` of its
  declaration; a cast into `Date` of a value that is not a `Date` SHALL be
  refused (TSL-E305).
REQUIREMENT: A local-time member call of `Date` (a local getter,
  `getTimezoneOffset`, a local setter), admitted only under realm assumption
  8 and translated over a zone every theorem quantifies over, SHALL be
  recorded as the located reliance `a:realm.8.<name>.<n>` of its declaration.
```

A record passed structurally may carry an excess own key, so `Object.keys`
counts more keys in JavaScript than the declaration has fields. The
user-visible contract is REQ-EL-011 BDD-S55: `Object.keys(p).length` over a
record parameter is refused (`TSL-E305`, at the declaration), while a field
read of the same parameter extracts. The admitted half of R-Exact (reflection
over a fresh literal) has no scenario yet: the CLI crashes on it when the
operand is a declared record (filed as T-P0-72); the front-end tests INV-EL-014
names enforce it.

## BEH-EL-016: The realm is assumed out loud; nothing outside the rules is silently modelled

> **Invariant:** [INV-EL-015](../invariants.md#inv-el-015-every-extracted-module-states-the-realm-it-assumes)
> **See:** [ADR-EL-012](../decisions/012-tier1-ownership.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Every extracted TSIR module SHALL carry the realm assumptions
  `a:realm.1` … `a:realm.9`, kind `realm`, whose notes are verbatim:
  "builtins unmodified"; "no Proxies"; "no accessors/`valueOf` on data
  types"; "no cross-`await` shared mutable state"; "bounded recursion depth
  (no `RangeError` stack overflow)"; "declared properties are own,
  enumerable data properties"; "a value typed `Date` is an object with a
  [[DateValue]] internal slot whose prototype chain includes this realm's
  %Date.prototype% (`instanceof Date` holds)"; "every local-time operation of
  a run reads one host time-zone offset function, which does not change during
  the run (e.g. `process.env.TZ` is not reassigned), and LocalTime and UTC are
  computed from it as ECMA-262 §21.4.1.25-26 specify"; "no text, list, `Map`,
  `Set` or `bigint` grows past the greatest size the JavaScript engine allows
  (no `RangeError` such as `Invalid string length`; a text has at most
  536870888 UTF-16 code units in Node)". The verification report SHALL list them in
  its assumption register (kind `realm`).
REQUIREMENT: Where an assumption can be enforced structurally it SHALL be: a
  call of a reflected realm operation (`Reflect.get`/`set`/`has`/`ownKeys`/
  `defineProperty`/`setPrototypeOf`/`deleteProperty`,
  `Object.defineProperty`/`defineProperties`/`setPrototypeOf`, `new Proxy`,
  `Proxy.revocable`), recognised by resolved origin (ADR-EL-005) whatever its
  operand, and a user data type with an accessor, `valueOf`, `toString` or
  `[Symbol.toPrimitive]` member are refused (TSL-E310); the
  implicit ToString of a non-primitive operand is refused (TSL-E219); a
  function that awaits and reads or writes a module-level mutable binding is
  refused (TSL-E308).
REQUIREMENT: Anything outside the Tier-1 rules SHALL be refused with a located
  diagnostic or appear in the report as an explicit assumption; it SHALL
  never be silently modelled.
```

ADR-EL-012 lists five realm assumptions; the sixth ("declared properties are
own, enumerable data properties") was added by human gate H-12 (option b,
EL-COMP-007 §10), the seventh (`Date` objects) and the eighth (local time) by human gate H-17 (D-17,
T-P6-52, T-P6-54), the ninth (the greatest sizes of the engine) by T-P6-322. The user-visible contract is REQ-EL-011 BDD-S56:
`Reflect.get(b, "v")` is refused at the call with `TSL-E310`, the plain read
`b.v` extracts, and the written `program.tsir.json` states the nine realm
assumptions of the module verbatim, in order.
