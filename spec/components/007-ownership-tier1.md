# EL-COMP-007 — Tier-1 ownership and identity semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-007 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

This document is the normative ownership contract for the Tier-1 (Aeneas-equivalent)
translation. It implements [ADR-EL-012](../decisions/012-tier1-ownership.md) against the
place/allocation vocabulary of [TSIR v0](005-tsir-v0.md) (`Place`, `OwnershipFacts`,
`EffectSummary`). Its consumers are the ownership analysis (T-P3-02), the identity rule and
exactness refinements (T-P3-03/T-P3-04), the translator's backward functions (P2), and the
DRT gate, whose inputs are trees because a declaration these rules admit cannot observe argument
aliasing within its contract ([ADR-EL-014](../decisions/014-differential-random-testing-gate.md),
amended by CCR-EL-284; EL-COMP-009 §8.7): the refusals are enforced at extraction, not by
generated inputs.

Tier 1 is deliberately conservative: **anything not clearly safe is refused**, and P8 is
where precision grows. A rule has three parts everywhere below: the *precondition* the
analysis MUST establish on TSIR, the *refusal* emitted when it cannot, and a two-line
JavaScript counterexample showing what the functional model would get wrong without it
(the counterexamples are the seed list for the negative fixtures of T-P3-07).

## 1. Terms

- **Place** — a TSIR `Place`: a root local (`local`), a field selection chain, or an
  index into an array, rooted at exactly one local. `acc.entries[i].balance` is one place.
- **Root** — the local a place is rooted at.
- **Allocation site** — the expression that creates a value: a record literal, an array
  literal, a `Map`/`Set` construction, a string or number literal, or a call to a
  constructor of an exact record. A value introduced by a `let` in the same function has
  the allocation site of its initializer.
- **Fresh storage** — a value no other reference reaches because the expression that
  produces it creates it: an allocation site, a closure, the result of a built-in that
  allocates its result (`slice`, `map`, `filter`, `concat`, `Object.keys`, a constructor, …),
  or an expression that IS fresh storage: a conditional or a logical expression of fresh
  storage, a cast of it, or a built-in that returns its operand (`sort`, `Map#set`,
  `Object.assign`) over it. One rule, `isFreshStorage` of `packages/front/src/value-sources.ts`
  (D-09): the ownership analyses (§3, §4, §4a) and the exactness and effect passes read it
  instead of each listing node kinds. Only the TOP-LEVEL storage is fresh: a copy
  (`xs.slice()`) holds its source's elements, and `{ inner: a }` holds `a`.
- **Writable storage** (T-P6-294, CCR-EL-409) — fresh storage the program can still extend and write.
  Freshness says that no other name sees a write, not that the write succeeds: `Object.freeze`,
  `Object.seal` and `Object.preventExtensions` return their operand, so `Object.seal([1])` is fresh,
  and `push` on it throws a `TypeError` (ECMA-262 §7.3.14, §10.1.4). An allocation is writable
  storage; a conditional, a logical expression or a cast is when every value it can be is; a method
  that returns its receiver (`sort`, `Map#set`) and `Object.assign` return writable storage when
  their operand is; the three restricting members return it only for a `Map`, a `Set` or a `Date`,
  whose updates write an internal slot that no integrity level reaches (`Object.freeze(new
  Map()).set(k, v)` completes), never for an array, a record or a `Record<string, V>`; no other
  static that returns its operand does (`Object.defineProperty`, `Object.setPrototypeOf`, refused
  `TSL-E310` in any case). `isWritableStorage`, same module. The rule does not ask which write
  follows: `Object.seal([2, 1]).sort()` completes in JavaScript and is refused.
- **A tuple is no list** (T-P6-300, CCR-EL-412) — a tuple is a product: its length is a constant of
  its type and a member is read at the place the type gives it, so a write that adds, removes or
  moves members has no update that a later read would see (`const t: [number[]] = [[1, 2]]; t.pop();
  t.length` is 0 in JavaScript and 1 by the type). A member of `Array` that writes its receiver
  (`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`, `fill`, `copyWithin`) is admitted
  only on an operand whose TSIR type is `array`, or an `option` of one, fresh or not; on a tuple, or
  an `option` of one, it is `TSL-E313`, which says so. The type is judged under its `option`
  because `xs?.push(v)` writes the array where there is one and does nothing where there is none,
  whichever of `undefined` and `null` stands for none. `Object.freeze`, `seal`, `preventExtensions`, and `Object.assign` of a tuple of the same
  type, keep the length and the type of each member, and are not concerned.
- **Uniquely owned** — fresh storage that holds no value another name, or the outside,
  reaches: no local, parameter or capture it holds, no value of unknown origin (a call
  result, a module constant, what a callback returns), and none stored into it by a mutator
  that returns it (`new Map().set(k, a)`, `[].fill(a)`). `isUniquelyOwned`, same module. A `Date`
  constructed from any operand (`new Date(t)`, `new Date(d)`) holds nothing: its one slot is a time
  value, and ECMA-262 §21.4.2.1 step 4.a only READS a `Date` argument's [[DateValue]] (T-P6-75).
- **Fresh result** (T-P6-75, CCR-EL-345) — the result of a call of a user function of the program
  whose every `return` of its own body (a lambda's `return` is the lambda's) hands back
  (a) a uniquely owned value, or `undefined` (`return;`), or
  (b) a bare local the function owns and only returns: locally allocated, with no escape anywhere
  in the body (§3: no store into another value, a parameter or module state, no capture, no binding
  to another name, no `throw`, no hand-off to a retaining call) and holding no value another name or
  the outside reaches (no local, parameter or value of unknown origin stored into it),
  where a call of such a function counts as uniquely owned in (a) and as fresh storage in (b). The
  callee keeps no reference to what it returns, on any path, so the caller alone holds it. The fact
  is program-wide, `freshResults` of `packages/front/src/ownership/local.ts`: the GREATEST fixpoint
  over the program's functions (start from all, drop a function while one of its returns fails under
  the current set). It is sound by induction on the depth of the calls that RETURN: a recursive or
  mutually recursive function (`range(n)` returning `range(n - 1)` with one more element) is fresh
  when every return is fresh assuming its recursive calls are, and a function that never returns is
  vacuously fresh. Never fresh: an async function (its result is a promise), a function value (a
  local callee), a function the program does not hold (an external, a function refused at extraction,
  whose body is not verified). A call with a fresh result is fresh storage holding nothing
  (`valueShape` reads the fact), so a local it initialises is locally allocated, and its arguments are
  no part of its result for the escape analysis (§3) and for the parameter-mutation summary
  (`mutatesParams`: `const d = copy(p); d.setUTCDate(1)` writes a new `Date`, not `p`).
- **Locally allocated** — a local whose every reaching definition is fresh storage with slots
  a write can reach (a function value is fresh storage, a closure holding its captures, but has
  no slots and never makes its local allocated) in the analyzed function. A parameter is
  **never** locally allocated: its owner is the caller.
- **Owner** — the unique party entitled to mutate a value: the allocation site's function
  for locally allocated values, the caller for parameters.
- **Unique ownership** — the state in which exactly one reference to a value is reachable
  from program variables: every other reference is provably dead (last use) or never
  existed (fresh allocation).
- **Borrow** — a read-only observation: aliasing for the duration of a call or expression
  with no mutation of the borrowed value by any party while outstanding.
- **Escape** — the value becomes reachable from outside the local ownership domain (§3).
- **Exactness** — the static type admits no runtime properties beyond those the
  declaration states (§6).

## 2. Places, allocation sites, and the ownership facts

The analysis MUST classify every local of a function into the three TSIR `OwnershipFacts`
lists, which are disjoint:

- `ownedLocals` — locals the function uniquely owns: locally allocated values, and
  parameters that satisfy §4 at every call site (for those, ownership transfers at entry).
- `borrowedLocals` — parameters observed read-only (§4's alternative to ownership).
- `escapingLocals` — locals whose value escapes (§3); a value in this list MUST NOT be
  mutated after its escape point (R-Escape).

A **place is mutable by the function** if and only if its root is in `ownedLocals` and no
escape of the rooted value precedes the mutation. Mutation of a place rooted at a
`borrowedLocals` local is refused (as `TSL-E314` or `TSL-E313` by the lowering; `TSL-E312` is
reserved and nothing gives it); mutation after escape is refused with
`TSL-E300`.

The precondition is on TSIR, not on TypeScript: `readonly` markers are NOT evidence of
immutability (they are assignable to mutable shapes and `as const` does not freeze), so a
deeply `readonly` value may be shared only under the same escape and identity rules as any
other value.

> Counterexample (readonly is not runtime immutability): the model treats the `readonly`
> parameter as freezable and misses the caller's later observation.
>
> ```ts
> function f(xs: readonly number[]) { (xs as number[]).push(4) }
> const a = [1, 2, 3]; f(a); a.length // 4 in JS; a snapshot model returns 3
> ```

## 3. Escape

A value **escapes** at the earliest of:

1. **Result reachability** — it (or a place within it) flows into the returned expression,
   or into a value that flows there.
2. **Storage into a longer-lived place** — assignment into a field or element of a
   parameter, a capture cell, or any place whose lifetime exceeds the local scope.
3. **Capture** — a function value created in the function references it.
4. **Uncontracted external hand-off** — it is an argument of a call to an external whose
   contract does not declare the matching `modifies`/`captures` clause (§9).

Escapes are recorded in `escapingLocals`. The rules below consume that classification.

**R-Escape (no mutation after escape).** Precondition: for every mutation of a place,
no escape of the root precedes it in any execution reaching the mutation. Refusal:
`TSL-E300`. A last-use *move* into the result is not an escape for this purpose — moving
ends local ownership precisely when the local ceases to be referenced; mutation after the
move is a use-after-move and refused with `TSL-E300` as well.

> Counterexample (mutation after the value became shared): the callee's update and the
> caller's held alias diverge; the functional model makes one of them stale.
>
> ```ts
> function f(o: Config) { result.push(o); o.timeout = 0 } // stored, then mutated
> // caller: result now aliases o; reading result[0].timeout yields 0 in JS, the stale
> // value in a copied-into-result model
> ```

## 4. Uniqueness at call sites
**R-UniqueParam.** Precondition: a parameter is mutated (declared in the function's
`EffectSummary.mutatesParams`) only if the analysis proves, for **every** call site of the
function, that the argument expression is uniquely owned at the call: **uniquely owned fresh
storage** (§1: a literal, a `Map`/`Set` construction, a conditional, a logical expression or
a cast of those, a returns-operand mutator over one, holding nothing shared), or a last use
(no other reference is reachable afterwards, including in the caller's later statements).
Fresh storage around a shared value (`touch({ inner: a })`) is not uniquely owned: a write
below the argument's own slots reaches `a`. Refusal when any call site fails: `TSL-E301`.

The front end refuses such a function before this rule is asked (T-P6-329): a write
through a parameter is `TSL-E313` or `TSL-E314` (§4a, §13), for any call site. The rule
binds the translator, which reads TSIR, and a later front end that keeps such writes.

The translation is then the backward function: the callee returns the updated value and
the caller rebinds it. Call sites that pass a borrow (read-only, no mutation anywhere in
the callee) need no uniqueness; the parameter is then in `borrowedLocals` for that
analysis context. A function with a mutating parameter that is called with a shared or
unknown-owner argument somewhere is refused — not downgraded per site.

> Counterexample (mutation without proven uniqueness): the caller's `config` and the
> callee's parameter are the same object; the functional update rebinds only the caller's
> name, and the other alias observes the stale value.
>
> ```ts
> function touch(c: Config) { c.timeout = 5 }
> const config: Config = load(); const alias = config; touch(config); alias.timeout // 5 in JS, stale in a rebind-only model
> ```

## 4a. Receiver-mutating built-ins

**R-ReceiverMutation.** Precondition: a call to a built-in that writes its receiver
(`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`, `fill`, `copyWithin`;
`Map`/`Set`/`WeakMap`/`WeakSet` `set`, `add`, `delete`, `clear`, `getOrInsert*`; typed
array, `Date`, `DataView`, `ArrayBuffer` writers; iterator advance; and the statics
`Object.assign`/`defineProperty`/`freeze`/… and `Reflect`/`Atomics` writers, whose
mutated operand is the FIRST argument) is admitted only when the mutated operand is
**fresh storage** (§1; the older text called it a *fresh temporary*), and writable storage (§1)
unless the member is itself `Object.freeze`, `seal` or `preventExtensions`, which succeed on a
restricted object, and an array or an optional one where the member is one of `Array` (§1, *A tuple is no list*): an expression that allocates
the value the call mutates, or is it, so no name, parameter, field or other expression can observe
the update. The table is
the built-in catalogue (`packages/tsir/src/builtins/`, the `facts.writes` of each row), checked member by member against the TypeScript
lib declarations. Every other operand (a local, a parameter, a field or element reached
through either, a module constant, the result of a call, a conditional with a shared arm)
is refused: `TSL-E313`.

The fresh storage an operand may be is, by the one rule of §1: an array literal (spread
included), an object literal or spread, `new Map()`/`new Set()`, the result of a built-in
that allocates its result (`slice`, `map`, `filter`, `concat`, `flat`, `split`,
`Object.keys`, `Array.from`, the `to*` copies, …), a conditional or a logical expression of
fresh storage (`c ? [] : [1]`, `xs.slice() || [1]`), a cast of one, and a chain of mutators
that return their operand over one (`[...xs].sort().reverse()`). A local that holds a fresh
value is not tracked: it is a local receiver. The diagnostic names the source that makes the
operand not fresh (`freshnessWitness`: `the local \`out\``, `the parameter \`p\``, `the result
of a call`).

*Why a refusal and not R-Escape/R-UniqueParam.* Those rules describe when an update may be
carried by a backward function. The translator does not thread the update today
(T-P3-05, T-P3-08), so accepting the local builder that §3 admits would drop the
mutation in the emitted Lean: a `let` cannot be rebound, and the call lowers to an opaque
external whose result is discarded. The refusal is the sound minimum until the emission
exists; when it does, `TSL-E313` narrows to the shapes §2–§4 still refuse. The §2–§4 passes run
in extraction since T-P3-08 (§13), so the narrowing (T-P2-31 for the receiver-mutating built-ins,
T-P0-48 for interior assignment) only has to add the emission: with the lowering refusals off,
the passes already refuse every `TSL-E313`/`TSL-E314` probe of T-P0-47 except the owned,
unescaped local builders and the indirect invocations (`f.call(xs, …)`, T-P3-10).

**The owned local builder (T-P2-31).** A receiver-mutating call whose operand is a bare local is
admitted, and emitted as a rebinding of that local (`out.push(x)` is `out := out ++ [x]`,
`groups.set(k, v)` is `groups := JsMap.set groups k v`; the local is `let mut`, carried by a loop's
or a `try`'s state like any assigned local), when all of these hold:

- the call is a statement (its result is not used) and its member is one of `Array#push` (on a local
  whose type is an array, or an optional one, `t?.push(v)`: a tuple is no builder, optional or not, §1), `unshift`, `pop`, `shift`, `splice` (T-P2-139,
  with the arguments *The splice rebinding* states),
  `Map#set`, `delete`, `clear`, `Set#add`, `delete`, `clear` (the members whose update the value
  model has: `sort`, `reverse`, `fill`, `copyWithin` and every other writer stay `TSL-E313`);
- the local is declared in a frame's own body, by a `let`/`const` initialised with writable
  storage (§1: `const o = Object.seal([1])` is no builder), and is never assigned. A frame is the function's body or the block body of a lambda
  (T-P2-140, *A lambda's own builder*); a generator block is none;
- every other occurrence of the local only READS it without holding it: a field or element read
  (`out.length`, `out[0]`), the receiver of a built-in that returns a value, a fresh copy or a part
  (`m.get(k)`, `m.has(k)`, `xs.slice()`), an array spread item (`[...out]`), the iterable of a
  `for…of` whose body does not update it (JavaScript's iteration is live, §7), a test of whether it is there (T-P6-356: `m === null`,
  `!m`, `if (m)`; an operand of `&&`, `||` or `??` may be the value of the whole, so `if (m && c)`, `const n = m && m` and `m ?? []` give it a second name), and `return out`,
  which moves it out, all in the local's own frame. `return Object.freeze(out)` is the same move, as are
  `Object.seal(out)`, `Object.preventExtensions(out)`, one around another, and a cast of any of these (T-P6-299): the
  call returns its operand (ECMA-262 §20.1.2.6, §20.1.2.20, §20.1.2.22), and no statement of the frame runs after it but those of
  a `finally`. The result is not writable storage where the restriction reaches what the caller writes (§1): a caller that
  pushes to the array stays refused, and one that writes the entries of a sealed `Map` is admitted. Anywhere else the call
  (a statement, a stored value, an arm of a conditional, a second name) keeps `TSL-E313`. A bare use as a value (`const alias = out`,
  `f(out)`, `[out]`), a capture by a lambda, any occurrence in another frame, and an update inside
  a `finally` (which runs after `return out` handed the value to the caller) keep the call
  `TSL-E313`.

*A lambda's own builder (T-P2-140).* A lambda's block body is judged as a function body is, in its
own frame: `xs.map((x) => { const out = []; out.push(x); return out })` admits the push, and the
lambda's emitted `do` block declares `let mut out` and rebinds it there (`out := out ++ [x]`; a loop
or a `try` in the lambda carries it in its state, a `return out` is the lambda's own). Each call of
the lambda evaluates the initialiser again, so each call owns a fresh builder, and running the
lambda any number of times, or never, changes nothing. A builder of an enclosing frame stays
refused whatever the lambda does with it: an update (`xs.forEach((x) => { out.push(x) })`), a read
(`() => out.length`, `[...out]`) or a capture keeps the enclosing builder's calls `TSL-E313`, since
the lambda may run any number of times, or never, or after the update; likewise a lambda's own
builder that a closure nested in it reads, or that is stored. The write-back of a map entry below
is lowered in the function's own body only (in a lambda its push keeps `TSL-E313`), and a
generator block's (`Effect.gen`) locals are no frame of this rule.

*The splice rebinding (T-P2-139).* `out.splice(start, deleteCount, ...items)` on such a builder is
the fallible rebinding `out ← TsLean.Array.splice out start deleteCount items`
(`lean/TsLean/Array.lean`): `start` is clamped like a `slice` bound (`ToIntegerOrInfinity`, `NaN`
is `+0`, a negative value counts from the end, the result saturates to `[0, len]`), `deleteCount`
to `[0, len - start]` (ECMA-262 §23.1.3.31), and the items replace the deleted run. An omitted
`deleteCount` deletes to the end (step 9); the emission passes `+∞`. A fractional `start` or
`deleteCount`, which JavaScript truncates and the model does not, is a model failure
(`nonIntegral`), never a value. The call is admitted only when `start` is given and `start` and
`deleteCount` are typed `number` or a numeric literal: a `deleteCount` that may be `undefined`
(`+0` when passed, to-the-end when omitted, steps 8-10) keeps the call `TSL-E313`, as does any use
of its result (the removed elements: `const removed = out.splice(0, 1)`).

*The write-back of a map entry.* `const e = m.get(k); … e.push(v)` writes the array STORED in
`m`. It is admitted, and lowered to the update of the map, `m.set(k, [...e, v])` (`[v, ...e]`
for `unshift`), when `e` is an array and no tuple (§1), known to be there where
it is written (`e?.push(v)` on an entry that may be absent does nothing in JavaScript, and the `set`
would add an entry: `TSL-E313`), `m` is such a builder, initialised by `new Map()` with every value it is
given by `set` writable storage (§1), and no value of `m` can reach another name: every `m.get` of the body
initialises a local that is itself only tested against `undefined` and written back, and `m` is
otherwise only the receiver of a built-in that hands out no stored value and takes no callback
(`m.has`, `m.size`, its writes) or the operand of `return m` (an iteration `for (const entry of m)`,
a spread `[...m]`, `m.forEach(f)`, `m.values()`, or a `get` kept in another local, such as
`const saved = m.get(k)` returned or read after the push, rejects the map: that holder would see
JavaScript's in-place push and not the new array the rewrite stores); `k` is a local or parameter of
a primitive type or of a string enum (a union of string literals is one, T-P6-195) that is never assigned, `e` is only tested against `undefined` and written back, and on
every path from the `get` at most one write-back is reached and no write of `m` precedes it (a
write-back inside a loop, a `switch` or a `try` is not admitted). Every other shape keeps
`TSL-E313`.

*The taking call (T-P0-79).* `const x = b.pop()` and `const x = b.shift()`, where `b` is such a
builder and the call is the whole initialiser of a `let`/`const` of the builder's own frame, are
admitted under the same conditions as the statement form, the call counting as one of the
builder's updates. The result is the element the call removes (the last or the first one, or
`undefined` on an empty array, ECMA-262 §23.1.3.22 and §23.1.3.27): the local takes it over and
the builder no longer holds it, so no second name holds the builder's own slots. It is emitted as
the read of that element from the builder's current value, `let x := List.getLast? b` (`List.head?
b` for `shift`), followed by the rebinding `b := List.dropLast b` (`List.tail b`): JavaScript reads
the element, then removes it. The explicit stack of an iterative walk is this shape (`while
(stack.length > 0) { const frame = stack.pop(); … stack.push(next) }`). The result of a writer used
in any other way (`return b.pop()`, `1 + (b.pop() ?? 0)`, `const n = b.push(x)`), and a taking call
in a `finally` block, keep `TSL-E313`.

*The `Date` setter (T-P6-53, CCR-EL-313).* A `Date` is a record of one slot, its [[DateValue]]
(§21.4.4): a setter writes that slot and returns the value it stored. `d.setTime(t)` and
`d.setUTC<Field>(…)` (the setters the value model has, T-P6-52's `Date.setUTC` form) are therefore
members of the owned local builder above, and a setter STATEMENT on a local `Date` is admitted
exactly where a builder's update is: `d` is declared in its frame by fresh storage (`new Date(t)`,
`new Date(x)` of a `Date`), never assigned, and every other occurrence of it is a read in that frame
(a time-value getter `d.getTime()` / `d.getUTC<Field>()`, whose result is a Number and shares nothing
with `d`) or `return d`. It is emitted as the rebinding of the local to the cell of the new time
value, `d ← TsLean.JsDate.ofTime =<< TsLean.JsDate.setUTCDate d n` (`new Date(r)` of the returned
`r`, which TimeClip already holds), carried by a loop's or a `try`'s state like any rebound local.
This is tempo's `addDay` / `monthEnd` shape (`const d = new Date(x); d.setUTCDate(d.getUTCDate() + n);
return d`). The value is never copied: every shape in which a second name could see the write keeps
`TSL-E313` with its witness, the D-17 alias row `const a = d; a.setUTCDate(5); d.getUTCDate()`
first among them (Node answers 5 through `d`; a copy would not), then a parameter (§4 has no
write-back for it), a field, a capture or a lambda's update of an enclosing `Date`, a module
constant, a `Date` stored into another value, a write in a `finally` after `return d`, a setter whose
result is kept (`const r = d.setUTCDate(5)`), and the result of a user call whose callee may keep or
share it (*A user call's fresh result* below; tempo's `const d = date(x)` is admitted there, `date()`
returning `new Date(x)` or a local it builds and returns). Two shapes are refused
conservatively, not for unsoundness: the number-hint coercion `+d` / `d - e` (a call of `valueOf`,
whose catalogue result is its receiver) and `new Date(d)` of the local (a bare operand). The
local-time setters (`setFullYear`, `setMonth`, `setDate`, `setHours`, `setMinutes`, `setSeconds`,
`setMilliseconds`) are admitted and emitted by the same rule (realm.8, §10, T-P6-54): tempo's own
`addDay` and `monthEnd` are rebindings of a local over `setDate` / `setMonth`. The Annex B `setYear`
stays refused (`TSL-E214`).

*A user call's fresh result (T-P6-75, CCR-EL-345).* The owned local builder's initialiser may be a
call with a fresh result (§1 *Fresh result*): `const d = date(x); d.setUTCDate(d.getUTCDate() + n);
return d` (tempo's `addDay` over the UTC setter, with tempo's `date()`), `const xs = range(n);
xs.push(m)` and `const m = emptyIndex(); m.set(k, v)` are admitted under exactly the conditions
above and emitted the same way (`let mut d := date_1`, then the rebindings). The local is fresh
storage of its frame because the callee allocated it and kept nothing of it. The lowering judges one
declaration before the program is whole, so it reads every user call's result as fresh
PROVISIONALLY; once every declaration is lowered, the extraction re-judges each function body under
the whole program's fact, before any other post-lowering pass reads the program, and a builder that
only the provisional reading admitted refuses its declaration `TSL-E313` (witness: the local). Its
callers follow (`TSL-E217`). The fact is narrower than a fresh result (T-P6-294): every value the
callee's `return`s hand back is writable storage too, a returned local through each value the body
gives it and a call through its own callee (`writableResults`, a greatest fixpoint of the same
kind), so `const o = mk(); o.push(2)` is refused when `mk` returns `Object.seal([1])` on any path.
Refused rows, never modelled as a copy: a callee that returns a
parameter (always, on one path, in a nested block), a module constant, or a local it captured,
aliased, threw or stored (a store into module state or a parameter's field refuses the callee
itself, `TSL-E313` / `TSL-E314`, and its caller `TSL-E217`); fresh storage holding an argument
(`return [d]`, a local array it pushed `d` into); an async callee; a function value
(`const mk = (t) => new Date(t)` inside the caller). A module-level arrow is a function of the
program and is judged like one. Every caller shape the builder rule refuses stays refused whatever
the callee (`const a = d`, `[d]`, `make(t).setUTCDate(5)`). A record field write on a call result
(`const o = mk(); o.n = 1`) stays `TSL-E314`: R-InteriorAssignment admits only a plain record
allocation that passes through no call.

**R-InteriorAssignment.** An assignment whose target is not a whole local (`o.f = v`,
`xs[i] = v`, `xs.length = n`, `o.f += v`, nested places included) is refused: `TSL-E314`.
The emission of such an assignment is a rebinding of the ROOT name (`o := { o with f := v }`),
which reaches no other name, element view or closure holding the value. A `const` local or
a parameter cannot be rebound (Lean rejects the module); a `let` local can, and then builds
with the stale value in every alias (`let p = o; o.f = 2; p.f`; `const b = a; a[0] = 9; b[0]`;
`const g = () => o.f; o.f = 5; g()`; a `let` initialised from a parameter). Proving a place
unaliased is the escape analysis of T-P3-02/T-P3-08; the refusal is the sound minimum until
it is wired. Rebuild the value (`o = { ...o, f: v }`) instead.

One form is carried: `o.f = v` (plain or compound) where `o` is a `let` initialised by a plain record
allocation that no other name, element, closure or callee ever holds. It writes ONE record, which has the
field `f`. Where `o` is declared at that record, the emission is its update (`o := { o with f := v }`).
Where `o` is declared at a union, whose Lean value is no structure, the record is the member the checker
narrows `o` to at the write, by the initialiser or a test, and the write is the rebuild of that member
(`o = { ...o, f: v }`). The rebuild is made on the final program: every rule of this document judges the
write in place, as the source makes it (`try { return o } finally { o.f = 9 }` stays `TSL-E300`). Where no
single member is known (a field the members share), or the record has no field `f` (`o.toString = g`), the
write is `TSL-E314`.

> Counterexample (the builder that vanished): JS returns `Map {a => [[x],[z]], b => [[y]]}`;
> the emitted Lean returned the empty map.
>
> ```ts
> const groups = new Map<string, string[][]>()
> for (const tail of tails) { const h = tail[0]; if (h === undefined) continue
>   const e = groups.get(h); if (e === undefined) groups.set(h, [tail.slice(1)]); else e.push(tail.slice(1)) }
> return groups
> ```

## 5. The identity rule

**R-Identity.** Precondition: `===`, `!==`, use of a value as a `Map` key or `Set`
element, and `includes`/`indexOf` comparisons, are applied only to values of
primitive-typed operands (`number`, `string`, `boolean`, `null`, `undefined`, and their
union forms). Object- or array-typed operands are refused: `===`/`!==` with
`TSL-E303`, identity-keyed collection membership with `TSL-E304`.

The ground truth is JavaScript identity on references, which the functional translation
does not preserve under copying: two structurally equal records are distinct in JS, and
one alias copied at a mutation boundary becomes distinct after the copy — both
observations would flip under a structural model. This is the P-6 audit decision: the
current `===`-lowered-to-`=` pipeline is sound only because Tier 1 refuses the
object-typed operand. The sort-order divergence (EV-11) is the string-comparison analogue
and is governed by the JsString spec, not here.

*Where it is enforced.* `===`/`!==` at the lowering (`TSL-E303`, T-P0-30). The collection
half in extraction (`ownership/integrate.ts`, T-P3-08): an `Array`/`ReadonlyArray`
`includes`/`indexOf`/`lastIndexOf` whose searched value is not primitive, and every `Map` key
or `Set` element type that is not primitive wherever it occurs (a parameter, a result, a local,
any expression, a module constant): a `Set` of records deduplicates by reference in JavaScript
and structurally in the model before any membership test runs.

> Counterexamples (identity must not become structure): JS prints `false` for the first
> pair and `true` for the second; a structural model prints `true` and `false` — both
> observations flipped.
>
> ```ts
> const a = { n: 1 }; const b = { n: 1 };
> a === b // JS: false (distinct references); structural: true
> const c = { n: 2 }; const d = c;
> c === d // JS: true (same reference); copy-per-mutation model: false
> ```


### 5a. The visited set of an explicit-stack walk (T-P0-75, CCR-EL-304)

One identity-keyed `Set` is admitted, because it decides nothing the function returns: the
visited set of a last-in-first-out walk over an argument graph (qadi's `Role.ts#roleNames` and
`#flattenPermissions`, `fixtures/apps/iterative-role-names.ts`). The lowering recognizes the
shape exactly and DROPS the set (its `let`, the `has` guard and the `add`) before the passes
run; the rest of the walk is extracted as written (`packages/front/src/lower/visited-set.ts`).
The shape, on the function body's top-level statements:

- `const seen = new Set<T>()`, `T` not primitive, read only by the guard and the mark below;
- `const stack = <array>`, read only by the loop's test, its `pop` and the visit's pushes;
- an unlabelled `while (stack.length > 0)` after both, whose body is exactly
  `const current = stack.pop(); if (current === undefined) continue; if (seen.has(current)) continue; seen.add(current);`
  followed by the **visit**;
- the visit has three statement forms only: `out.add(e)`, with `out` a `const` `Set` of `string`
  or `boolean` elements (or literals of them) declared before the loop; `stack.push(x)`, with `x`
  a STRICT sub-value of `current` (a chain of non-optional field reads from `current`, or a
  `for…of` binding whose iterable is one); and `for (const b of e) <visit>`. Every `e` reads no
  local but `current`, the visit's bindings and the parameters (calls are admitted).

*Why the result is unchanged*, on a finite acyclic graph: (1) without the set the walk observes
no identity, so it computes on the graph what it computes on its unfolding, a tree, which is the
model's value, and it terminates there because every pushed value is strictly smaller; (2) with
the set, a node reached again is skipped. A visit is a function of the node alone and its effects
are idempotent (`add` of a present string or boolean is a no-op in JavaScript and in
`TsLean.JsSet`; a number element is excluded, since the model's comparison of two fractional
numbers fails). Because the stack is last-in-first-out and the graph acyclic, when a node is
popped again every node reachable from it has already been visited, so the walk without the set
is the walk with it plus redundant sub-walks, each re-adding present elements and leaving the
stack as it found it: the result sets hold the same elements in the same insertion order, and a
call that throws in a redundant visit threw at that node's first visit, earlier.

*Limit.* A **cyclic** argument graph has no value in the model, so no claim and no DRT input
(trees, EL-COMP-009 §8.7) covers it: JavaScript terminates on one through the set, and the model
has no counterpart. This is the one place where an admitted declaration can observe argument
aliasing, and it is bounded to termination on inputs outside the contract. A queue (`shift`), a
counter, a list result, a number result, an early exit, a read of the set or the stack elsewhere,
a seeded set, or any other statement keeps the set, which stays `TSL-E304`.

## 6. Exactness

**R-Exact.** Precondition: a reflective operation — `Object.keys`, `Object.entries`,
`Object.values`, object spread, `JSON.stringify`, `for…in`, and the `in` operator (`in`
is otherwise refused at the expression layer with `TSL-E201`; this rule governs the
exactness obligations of the reflective forms that v0 admits), or `Array.from` of an object
with a `length`, which reads each index below it (T-P6-355) — is applied to a value
whose static type is **exact**: every runtime property is a declared property of an exact
record/union-of-exact-records, with no optional properties of unknown presence beyond what
the model represents, no index signatures except the registered `Record<string, V>` form,
and no runtime-injected excess. A union is exact only if it is discriminated. Refusal
otherwise: `TSL-E305`.

*The exact origins (T-P3-08).* Exactness is decided on the reflected value, flow-insensitively
(every definition of a local counts, whatever its position; a greatest fixpoint, so an alias
re-taken after a rebinding in a loop is not exact). An exact value is an object or array literal
in verified code, a spread construction over exact values, a conditional or logical choice
between exact values, an exact local, an exact module constant (below), or the result of a
same-program function whose every return is exact (the greatest fixpoint over the program: a
returned value is built by a finite chain of returns ending at a non-call). A value that is not a fresh literal is exact only at its
own declared type, and at one that declares the same keys (below): `const narrow: Point = wide` with `wide = { x, y, z }` is not
(TypeScript's excess-property check guards only fresh literals). Nor is a spread construction at a type whose
record lacks one of its own type's fields: the spread copies every own key of its source and
TypeScript does not check the keys a spread contributes for excess, so `const r: Rule = { ...noted }`
holds `note`; a nested value of a literal is judged at the slot of the type the literal flows into
(`{ r: { ...noted } }` as a `{ r: Rule }`, `[{ ...noted }]` as a `Rule[]`). A parameter, a field or index read, any
other module constant, a cast, and every external or library result are not exact: structural typing
admits extra keys, and a spread copies OWN enumerable properties only, so an inherited declared
field vanishes (`{ ...Object.create({ effect: "Deny" }) }.effect` is `undefined`). A function
that writes an object in place (a receiver-mutating built-in on a non-fresh operand, a call to a
parameter-mutating function; for the deep reading also an interior assignment) has no exact
local. The reflective reads are the built-in catalogue's rows whose `facts.reflects` is set
(`packages/tsir/src/builtins/`, T-BLT-05; `ownership/exact.ts#reflectiveReads` reads them by resolved origin):
`Object.keys`/`values`/`entries`/`getOwnPropertyNames`/
`getOwnPropertyDescriptors`/`getOwnPropertyDescriptor`/`getOwnPropertySymbols`,
`Object.prototype.hasOwnProperty`/`propertyIsEnumerable`, `Reflect.has`/`get`/`ownKeys`/
`getOwnPropertyDescriptor`, `structuredClone`, and `Object.hasOwn` (T-BUG-05, closes C03.9;
the value), the SOURCES of `Object.assign` (its own keys are
copied), object spread (every spread value), and `JSON.stringify`, which serializes every nested
own key: its argument must be exact and every nested value primitive or a literal-built exact
value. A value of a union of texts or of primitive types (`"a" | "b"`, `string | number`, also with
`null` or `undefined`) is primitive here, wherever it comes from (T-P6-339).

*Exact module constants (T-P6-24).* A module-level `const` is an exact origin when its initializer
is an object literal (a TSIR `object`: a literal with a spread lowers to a spread construction,
which is not one; an `as const` initializer is a cast) recorded at the constant's own type, with
no `__proto__` member (`__proto__: x` sets the prototype and creates no key; the lowering refuses
it, `TSL-E214`), whose nested values are exact for the deep reading, and which no code of the
program writes. Its runtime key set is then the literal's: an object literal creates exactly its
members as own, enumerable data properties. *Unwritten* rests on refusals that already hold:
verified code writes no object it did not just allocate (`TSL-E313` refuses a receiver-mutating
built-in on anything but fresh storage, `TSL-E314` an interior assignment outside one unaliased
`let` shape, §4a), a refused declaration is code the model does not run, and module state such
code can reach and write is refused `TSL-E244` with every declaration whose source names it
(`TSL-E217`, EL-COMP-005 §2.1). The analysis checks it once more on the program it sees: a
constant is not exact when a body that writes objects (a write call on a non-fresh operand, a
call of a parameter-mutating function; for the deep reading also an interior assignment)
mentions it, directly or through the declarations it mentions (a callee, a function value,
another constant), so a program that keeps such a body (a test-only extraction option, a
hand-built TSIR) still gets `TSL-E305`. A helper that returns such a constant has an exact
result, and a spread over one needs no realm assumption 6.

*The same keys at another type (T-P6-277).* An exact local, constant or function result is exact at a type of another
declaration when the two declare the same keys: records with the same field names in the same order, each field optional in
both or in neither; unions with the same tag field, each variant with the variant of its tag; and, element by element, options,
arrays, tuples and unions of kinds. The types of the fields are compared by the same rule where the operation reads nested values
(`JSON.stringify`), and do not count for `Object.keys`. So `{ n?: T }` and `{ n?: T | undefined }`, two records in TSIR
(EL-COMP-005 §3), are one for this rule. The order counts because the model reads the keys in the order of the record. For
`JSON.stringify` the record of a class is the same only as itself: it does not hold the methods, and a `toJSON` of the instance would
be called where the other record shows none.

*An instance with a `toJSON` (T-P6-395).* `JSON.stringify` writes what the `toJSON` of a value answers (ECMA-262 §25.5.2.2 step 2), and a type
that names only the fields does not show the method: `const p: { readonly n: number } = new Named(1)`. The keys of `p` are those of its type,
so it is exact for `Object.keys` and for a spread, which copies own keys only. For `JSON.stringify` it is not: a value that a constructor
of a class with a `toJSON`, a method or a get accessor, own or inherited, can have built is refused `TSL-E305`. An exact value is built
in the program, so its locals and its calls lead to that constructor. A method that is refused itself counts too. A static `toJSON` does
not count, since no instance has it.

*A key claimed absent or valued (T-P6-401).* A type predicate or an assertion function may read a name at a type that leaves a key out
(`x is { k: 1 }` of `x: { n?: number; k: number }`). The value may have the key, and nothing checks the claim: `{ ...a, ...x }` takes `n`
from `x` in JavaScript and from `a` in the model, and `JSON.stringify(x)` writes it. Or it may read the name at a type whose key is `n?: T`,
of a value declared with `n?: T | undefined`, or with `n?: unknown`: it claims that the key is not there with `undefined`. The model has
one absent value for both, so it cannot check the claim, and a spread shows the difference: `{ ...a, ...x }` takes `undefined` from such an
`x` in JavaScript and the key of `a` in the model. So a name read at a type that takes this marker from a key is not exact where a read
asks which keys the value has, or at one that leaves a key out, and neither is what is made from it: the reflective read is refused
`TSL-E305`, `//@ exact` or not. In a union the claim is judged against the record of the same tag. `JSON.stringify` asks for a key that
is left out, inside the value too; it leaves out a key with `undefined` and does not ask for that. An exact local that lands in a place
itself loses nothing: the model converts it from the record it is stored as, and so it does a local that is given nothing but that one,
at the type it is read at (`const y = x`), or a choice of such locals that are declared at one type (`b ? x : w`; T-P6-303). A record inside it is converted from the type it is read at, so a place that declares a key
which that type leaves out refuses it, unless the place is of the type the name is declared at. Every other use of the narrowed value is
left as it is, and a claim that the key is there with a value is checked where it is read.

*Listed reflection (T-P6-24).* On the final program (after every ownership and module-state
refusal, so the constant is still extracted and R-Exact's judgement of it stands), `Object.keys`,
`Object.values` and `Object.entries` of an exact module constant become the list they return,
computed from its literal: the key strings, the field reads `c.k`, or the pairs `[k, c.k]`, in
ECMA-262 OrdinaryOwnPropertyKeys order (§10.1.11.1): the array indices (canonical integer strings
below 2³² − 1) ascending, then the other strings in creation order, a repeated key at its first
position (`{ b: 1, 2: 0, a: 1, 1: 0 }` lists `"1"`, `"2"`, `"b"`, `"a"`; `{ 0x10: 0, 1_0: 0 }`
lists `"10"`, `"16"`). A key is the member's name as the lowering resolves it (a computed name the
lowering fixes to a constant counts). A `values` or `entries` element whose type is not the
field's (a conversion would be needed) keeps the opaque external, as does every other reflective
read: they are exact, so admitted, but the model does not know their answer.

*The first-position spread under realm assumption 6 (T-P3-11, H-12 option b).* A spread whose
value is not exact is ADMITTED, with no finding, when all three hold:

1. it is in **first position**: nothing precedes it in the object literal (for a `spreadUpdate`,
   no explicit field's source position precedes the base; for a `spreadMerge`, it is the first
   source, or the first source of a `when` branch that is itself first);
2. the value's static type is a **declared record** (a TSIR `record` declaration, through
   aliases): not a union, a library type or any other type. Its RUNTIME kind is then an object
   record: a value whose runtime kind is not one never reaches a record type in verified code
   (*Non-record values* below), and at the program's boundary realm assumption 6 excludes it (an
   array's or a string's `length` and a function's `name` are own but not enumerable, a `Map`'s or
   `Set`'s `size` is inherited);
3. every field of the **literal's** record type is either a declared field of the value's record
   type or set by a source that follows the spread on every path (CCR-EL-800): an explicit property
   after it, one in both branches of a later `when`, or a required field, other than the three
   below, of a value spread later (such a value is not in first position, so it is a finding of its
   own unless it is exact, and an exact value has each required key of its type); and none of
   `message`, `cause`, `stack` is copied from the value (each is set after the spread or absent
   from the literal's type): an instance of the Effect adapter's Error-derived data classes holds
   these as own NON-enumerable properties (§10), which a spread does not copy.

Soundness argument. JavaScript's spread copies the value's own enumerable properties (ECMA-262
CopyDataProperties); the model copies the value's declared fields. Under realm assumption 6
(§10) every declared field of the value is an own, enumerable data property, so the two agree on
every declared field. The value may also carry EXCESS own keys (structural typing admits a
subtype); in JavaScript they land in the result, but (1) no earlier explicit property exists for
one to override, (3) every key the literal's type names is either a declared field of the value
(the value's own declared property wins, as in the model) or overwritten afterwards (as in the
model), so an excess key lands only under a name the result type does not have: it is observable
only by reflection. The result is therefore NOT exact, and every reflective read of it (`Object.keys`/
`values`/`entries`/`getOwnPropertyNames`/`getOwnPropertyDescriptors`/`getOwnPropertyDescriptor`/
`getOwnPropertySymbols`, `hasOwnProperty`/`propertyIsEnumerable`, `Reflect.has`/`get`/`ownKeys`/
`getOwnPropertyDescriptor`, `structuredClone`, `Object.hasOwn`, a source of `Object.assign`,
`JSON.stringify`, a later spread of it that is not itself admitted, `for…in` and `in`, which the
lowering refuses first with `TSL-E233` and `TSL-E201`) stays a finding. A spread in a later
position is not admitted (an excess own key of it would override an earlier explicit property:
`{ tag: "t", ...r }` with `r` carrying an own `tag`), nor is a result field the value's type does
not declare and no later property sets (an excess own key would supply it:
`{ ...r, ...(c ? { note } : {}) }`). Any wider admission needs its own argument here.

*Reliance.* Every admitted spread records, for its declaration, a located `realm` assumption
`a:realm.6.<name>.<n>` at the spread value (n from 1 in position order), in the module's
assumptions next to the module-wide `a:realm.6`, and in `ExtractResult.realmReliances` (which the
TSIR goldens' manifest lists); a declaration that calls or passes a relying declaration records
one naming it, at its first reference. A report states, per declaration, that its results (and
every theorem about it) hold under realm assumption 6. The spread of an exact value, and a spread
through a declared exact boundary (below), rely on nothing.

*Flow sites (T-FLOW-04).* Both predicates below run at **every flow site** of the declaration,
`checkOnly` sites included: every place a value lands in a place of declared type, enumerated once
by `programFlows` and defined by the *Flow positions* table of EL-COMP-005 §6.1 (a `let`
initializer, a `return`, a lambda body, a thrown value, an assignment to a local, a field or an
element place, a required or optional record slot, an array item and spread item, each arm of a
conditional, a logical operand, the operand of an `as` cast and the type it is cast to, an argument
of a same-program function, of a local function value and of a library call whose parameter types
the model knows, what a row of `Effect` is given and the function it calls). The exactness analysis keeps no list of positions of its own, so a position the
translation converts at is a position this rule visits; `packages/translate/test/conversion-point-guard.test.ts`
fails when a second conversion point appears in the translator (a second record rebuild or a second caller of
`convert.ts#conversion`), and a per-field sweep fails when a field of `FIELD_ROLES` lands a value that is not checked here. An
argument of a callee TSIR cannot see into is an **opaque site**, related at lowering (below).

*Widening.* Where the value's record type and the target's record type are different
declarations, the translation rebuilds the record field by field and gives a target field the
value's type does not declare its absent value; in JavaScript an excess own key of the value under
that name is read instead (`const n: Noted = r` with `r: Rule` reads `r.note`). `missingOnWidening`
mirrors every conversion that can fill a field so: records of different declarations; a record
into a union whose variant record, the one its discriminant names, is a different declaration (the
variant injection from a separately declared record: every absent optional field of the variant is
a path); arrays element-wise; options (a value into an option, an option narrowed into its
payload); and functions with variance (a parameter is converted from the target's parameter type
to the value's, the result from the value's to the target's). Aliases are resolved on both sides.
The tag of a variant is no field of the variant's record, but every value of the variant has it and the
translation writes it, so it is not missing (`_tag?: "A"` of a list of `{ _tag: "A"; … }`, T-P6-337).
The discriminant names a variant only when every value of the record has it: with an optional one, or
one that is any text, the absent fields of every variant are paths.
Such a widening (also below a field, an array element, an option, or a function's parameter or
result) is refused with `TSL-E305` unless the value is exact (deeply exact when the missing field is
below the value). This is independent of the realm assumptions, and it covers the admitted spread's
result flowing into a wider shape (`const n: Noted = { ...r }`).

*What a row of `Effect` hands over (T-P6-342).* `Effect.succeed(v)` and `Effect.fail(v)` keep the object `v` itself, and `sync`, `map`,
`flatMap`, `catch` and `catchTag` give and take the same object, so a widening there reads a further own key of it as anywhere else. The
argument of `succeed` and `fail`, and the result of the function that `sync` and `map` call, are judged as an argument and a lambda's
result are. The value that a row calls its function with comes from a channel of a computation, and the widening to the parameter's type
is admitted only when each value on that channel is exact. It is where the type of the channel is the one the values are exact at, and
the computation is: a `succeed` or a `fail` of an exact value; a `sync` or a `map` with a function written there that returns exact
values; a generator that does, for what it succeeds with; a `flatMap`, `catch` or `catchTag` whose own effect, as far as it reaches the
channel, and whose function written there has exact values on it; a conditional of two such computations; a local, or a call of a
function of the program, whose every definition or return is such a computation on both channels. A channel of `never` has no value. Any
other computation is an unknown origin: a parameter, a port operation, one of a library, a failure inside a generator, one at another
type. An Effect has no known key itself, so no reflective read of one is exact.
`Effect.map(Effect.succeed<R>({ a: n }), (o: O) => o.z ?? 60)`, with `z?: number` in `O` only, is admitted; with `Effect.succeed(r)` of a
parameter `r: R` it is refused, since the caller may hand over an object with a `z`.
The rule for a member on the prototype is asked there too: each value on the channel is followed to the classes that can have built it, as
an exact value is (T-P6-812), and `Effect.map(Effect.succeed<R>(new C()), (o: O) => o.z ?? 60)` is refused where `C` has a get accessor `z`.

*A member on the prototype (T-P6-141).* Exactness speaks of a value's own keys, and a class instance
also has the members of its prototype. The record of a class holds its fields only, so an instance
converted to a record type with an optional field `inner` would get the absent value there even when
its class has a method or a get accessor `inner`, which JavaScript finds: with
`class C { readonly n: number = 1; inner(): number { return 1 } }` and
`interface I { readonly n: number; readonly inner?: () => number }`, `const i: I = new C()` reads the
method. A widening whose missing optional field is a method or a get accessor of the value's class,
or of a base of it, is therefore refused with `TSL-E305` whether or not the value is exact, a new
instance as any other. The rule holds at every flow site and at every depth *Widening* reaches (a
field, an element, an option, a union's variant, a function's parameter or result). An optional
field that no such member supplies, a static member of the name included, keeps the rule above, so
an exact instance is admitted there. A spread of the instance (`{ ...new C() }`) copies its own keys
only: the result has no such member, and the rule above decides it.

*The type need not name the class (T-P6-812).* An exact value may be an instance that is held at another
type: `const k: N = new C()` with `interface N { readonly n: number }` has the keys of `N`, so `k` is exact,
and a conversion of `k` to `I` would give the absent value where JavaScript finds the method. An exact value
is built in the program, so its locals, the functions that return it and the arms of a choice lead to every class
that can have built it. The rule above is asked of each of them as well, and of what a function that is
converted returns. Only these are refused: an instance whose class has no such member stays admitted, at
whatever type it is held, and so does every read of own keys (`Object.keys`, a spread).

*What this refuses too much (T-P6-813).* The rule asks which classes can have built the value, not when. So it refuses a program that is right for every
argument, in two forms. Two conditions that exclude each other: in `const a: N = n < 0 ? new C() : { n }; const b: N = n > 0 ? a : { n }` the instance never reaches
`b`. An earlier value that is always written over before the read: `let a: N = new C(); if (n > 0) a = { n }; const b: N = n > 0 ? a : { n }`. In both the program can convert
a copy of the own keys instead (`{ ...b }`, or `{ n: b.n }`), which has no member of a prototype. A program where some argument leads the instance to the read is refused rightly,
also when the arguments of a test do not show it.

*Non-record values (T-P3-15).* Structural typing lets a value whose runtime kind is not an
object record — an array or tuple, a string, a number, a boolean, a bigint, an enum member, a
`Map`, a `Set`, a function, a library or opaque value — flow into a declared record type (or a
union of records) naming only properties it has: `const v: Len = xs` with
`interface Len { readonly length: number }` and `xs: number[]`, likewise a string (`length`), a
`Map` or `Set` (`size`), a function (`name`, `length`), a number (`toFixed`). The record's fields
are not own enumerable data properties of such a value, so a spread of it copies none of them
(Node: `{ ...[1, 2] }.length`, `{ ..."ab" }.length` and `{ ...new Map([["a", 1]]) }.size` are
`undefined`), and the translation has no conversion from it to the record. Such a flow is refused
with `TSL-E305`, whatever the value's origin (a fresh literal too), at every flow site above,
and at every argument of a library, external or adapter call whose parameter types are not known
to the model (the opaque sites, below). The flows inside an array, `Map` or `Set` method call are
sites whose parameter types the model knows (an element callback's `(element, index, array)`, a
fold's accumulator, seed and callback result, `map`'s callback result, `concat`'s arguments,
`sort`'s comparator, a `forEach` callback's `(value, key, collection)`). The check follows the
static types below the value: record
fields (each variant of a union), array and tuple elements, options (a nil into an option is not a
flow), `Map` and `Set` components, a library type's arguments, and a function type's parameters
(contravariantly) and result.

A library, external or adapter callee is not in the program, and TSIR keeps a call's arguments
and result, not the callee's instantiated signature; the translation builds an external's Lean
signature FROM THE CALL SITE (its type variables unify with the arguments), so a non-record value
handed to a record-typed parameter there type-checks in Lean (review of T-P3-15:
`Array.from(xss, (l: Len) => ({ ...l }))` with `xss: number[][]` compiled and credited
assumption 6 to the callback's spread; `Array.of<Len>(xs)`, `[{ length: 1 }].fill(xs)` and
`new Map<string, Len>().set("a", xs)` compiled with an array where the result's type says a
`Len`). The lowering therefore checks every call to a library or package callee (a modelled
library call, an external, an Effect adapter call) and every `new` on a library constructor
against the checker's RESOLVED signature: each argument's type is related to its instantiated
parameter type (type arguments inferred or given explicitly; a rest parameter's element), with
the same relation, a function argument against its parameter's function type with the parameters
contravariantly. The relation is TOTAL over the parameter type (T-FLOW-11, C01.7): every argument is
related to its parameter type by `relateArgument` (`packages/front/src/lower/call-flows.ts`), which
asks the rules below in order, the first that applies deciding, and there is no outcome "nothing":
a parameter is related by a named rule, or refused, and none is silently left unrelated. The rules
read the type through the checker adapter (`typeFacts`, `unionParts`, `intersectionParts`,
`typeArguments`, `tupleElements`, `indexInfos`, `callSignatures`, `isAssignable`) and the
catalogue's `libTypeFacts`, never a table of library names kept here.

| # | Parameter type (decoded) | Rule |
| --- | --- | --- |
| R1 | one the type mapper takes | the non-record flow of the argument's mapped type into the mapped parameter type; for an index-signature `Map` mapping, also the argument record's fields against the value type. Two containers of different kinds (array, `Set`, `Map`: a `ReadonlyMap<string, number[]>` is structurally a `ReadonlySet<Len>` and iterates `[key, value]` entries) are not related by their element types: a residual (R9) |
| R2 | a union | the argument is split into its own constituents when its checker type is a union (an absent one, `undefined`, `null` or `void`, lands at no record and is dropped), and each is related to the constituents it is assignable to: related when one of them is, a flow only when EVERY candidate has one, else the residual of a candidate that could not be related. A constituent the relation has no checker type for (an element, a callback's result or a field its argument's type does not name, a variadic slice) or that is assignable to none leaves EVERY parameter constituent a candidate, and then ALL must be related: a constituent the value cannot be assigned to (`undefined`, `number`) never absorbs the flow of the record-bearing one. Nested sites carry the checker type of what they relate where it is named: an array's, a `Set`'s or an iterable's element argument, a tuple's slots, a `Map`'s entry tuple (the checker's own `[K, V]`, read as the element of its `entries()`), the plain `string` type of the characters of a string, a string literal or a string enum (never the argument's own literal or enum type: a character is no `"abc"` and no enum member, so an equal constituent does not absorb its flow), a callback's return type, a field's declared type. A checker panic is loud (the declaration is refused `TSL-E241`), never a candidate dropped |
| R3 | an intersection | a flow when ANY constituent has one |
| R4 | a reference whose target the catalogue gives an element argument (`ArrayLike<T>`, `Iterable<T>`, `ConcatArray<T>`, …: `libTypeFacts`) | that type argument against EVERY element the argument supplies: an array's, a `Set`'s or a tuple's elements, a string's (or a string literal's or string enum member's) characters, a `Map`'s `[key, value]` entries, an array-like record's index fields; for an argument whose own type says nothing, the element argument of its own checker type |
| R5 | a tuple the mapper does not take | element-wise by kind: required and optional positions against the elements supplied at them, rest against the remaining ones, variadic against the remaining ones as a tuple |
| R6 | a type with call signatures, against a function argument | each parameter the signature passes against the function's own (contravariantly), the function's result against the signature's result (`String#replace`'s `(substring: string, ...args: any[]) => string`). A passed type the mapper does not take (`any`, `unknown`) could be anything, at any depth: it is related when the function's own parameter reaches no declared record at any depth (through an array, a `Map`, a tuple, an option, a callback; a library value counts as reaching one), and a residual otherwise. A last array-typed parameter may be a rest parameter, which receives every remaining argument, each of the element type: the arguments beyond it are related at that element |
| R7 | a type with index signatures | the value type against the argument's property values (a numeric index: the index fields only; an array's or a tuple's elements) |
| R8 | a type no declared record is reachable in: its type facts are all in {`any`, `unknown`, `never`, `number`, `string`, `boolean`, `bigint`, a literal, `undefined`, `null`, `void`, `symbol`, a template-literal or string-mapping type (`` `a${string}` ``, `Uppercase<string>`)} (or a type the mapper takes that reaches no declared record), or an object type (not a mapped one) whose properties, index signatures and call signatures are all such | related vacuously: no non-record value can land at a declared record there |
| R9 | anything else (an unresolved type parameter, a mapped or conditional type, an object type the mapper refuses) | a residual, handled below |

A flow is refused with `TSL-E305` located at the argument. Where a rule meets a nested type it
cannot relate (a rest element, a callback's result, an index signature's value) it yields a
residual for that type. Each pair of an argument type and a parameter type is related once: a
pair that is met again below itself, in a recursive type, adds nothing there, since a flow lies at
a finite depth and is found on another way. What was related or a residual only because of that is
not kept for the other ways. A type that grows at each level (`interface G<T> {
next: G<T[]> }`) has no last pair: past 100 levels or 2,000 pairs the type was not read to its end,
which is a residual, and one that refuses also where the parameter's declared type mentions a
constrained type parameter (T-P6-663). A residual is handled as follows:

* **(a)** if the argument's mapped type holds no non-record value at any depth (every value
  reachable through record fields, a union's variants and options is itself a record), nothing
  non-record can land anywhere: the argument is related vacuously;
* **(b)** otherwise the call is refused with `TSL-E305` at the argument: "the parameter type
  `<type>` of `<callee>` (a `<kind>`) cannot be related to argument `<n>`: a non-record value could
  land at a declared record there (spec 007 §6)";
* **(c)** a residual kind may be ASSUMED (a located reliance on realm assumption 6,
  `a:realm.6.<name>.<n>`) only when a census shows a declaration refused by (b) whose kind a Node
  probe shows cannot deliver the flow. The census of the qadi core and of `fixtures/apps` shows no
  such declaration, so no residual kind is assumed and (c) has no producer.

(Review of T-P3-15 found the flows that `Array.from<Len>(s)`, `Array.from(m, (l: Len) => l)`,
`new Map<string, Len>(m)`, `Object.values<Len>({ a: xs })` and `s.replace("a", (m: Len) => …)`
make; they are R4, R4, R4, R7 and R6.)

*A declared record recovered from `unknown` (T-P5-09).* R6 and R8 relate a value passed at an `unknown` (or `any`)
position vacuously when no declared record is reachable from the receiving side: the value is then only inspected
(T-P0-45), never read as a record. That reading stays sound only while no path turns an `unknown` value back into a
declared record. The one such path admitted is the ASSUMED cast `JSON.parse(s) as T` (EL-COMP-011 §12), and it holds
no program value: its operand is the parse of a string, so the recovered record (or array of records) is a FRESH value
the parse builds from the text, aliased by nothing a call could have received at an `unknown` position; and the model
decodes it at `T`, so a JSON array or a primitive never lands at a declared record (a model failure). The recovered
value is not exact (a cast, above). Every other recovery stays refused: a cast of an `unknown` value (`v as T`) and a
type predicate `x is DeclaredRecord` on one are no inspection (`TSL-E101`, EL-COMP-008), so the vacuous relation of R6
and R8 needs no revision for them.

An argument is related by the type it is lowered at. A literal, a conditional or a function that holds something the checker gives no type (`{ n, kids: [] }`, whose `kids` is `never[]`) is lowered at the type its position demands, not at the checker's own type of it, and is related by that type (T-P6-386). Each part of it lands where it is written, so what a part loses is refused there: with `xs` a list, `out.push({ of: xs, kids: [] })` is refused at `xs` when `of` is a declared record. A position with no TSIR type demands what it names: a list of `T`, or a `T`, at `T | ConcatArray<T>`; a list of `T` at `Iterable<T>`. A list literal takes a type from its position only when that type is a list or a tuple: `[]` at a record holds no part that a flow could refuse, so it is refused itself (`TSL-E116`). A function takes the one type of all it returns only when each of its ways returns a value.

The checker types a call by its callback where nothing else fixes a type parameter of the callee: `qs.map((q) => ({ ...q, kids: [] }))` is a list of `{ n: number; kids: never[] }`, which has no TSIR type. Such a call is read as the program with the type argument written, `qs.map<F>(…)` at a `readonly F[]`: the type parameter stands for what the place of the call demands where the result of the callee has it, the literals of the callback are lowered there, the call has that type, and the callback is related to its declared parameter with that substitution (T-P6-334). It holds for a function written as the argument, when the type parameter occurs in no other parameter of the callee and the result of the callee is it or a list of it. The callback may give back the type parameter or, as that of `flatMap` does, a list of it; `[]` for a list whose elements are lists could be either, and is refused. One of its ways that gives no value is refused as above. A call with no place, or whose own type has a TSIR type, keeps the checker's inference.

The checker gives the operand of a spread no type of its place. The place is what the operand spreads into (T-P6-426): in a list literal the list that the place of the literal demands, in the arguments of a call the list that the rest parameter packs, in an object literal the type that the place of the literal demands. So the operand is lowered, and each element it gives is related, as if the elements were written there: `[...gs.map((g) => ({ ...g, kids: [] }))]` at a `readonly F[]` is a list of `F`. A place that is a tuple demands nothing of an operand, whose elements have no known position. `f(...[a, b])`, which the checker types as a tuple of arguments, is the list that the rest parameter packs. What is spread into a list or into a rest parameter is an array, a `Set`, a `Map` or a text: a `Map` gives its entries, each a pair of the key and the value, in insertion order, and a text its code points. A tuple is no list, and stays refused. The flow of the operand is that of the list of what it gives: a list of numbers in a `Map` that is spread where a declared record is asked, or a record that may have a key that the new type would read, is `TSL-E305` as it is from a list.

An argument for a tuple (`readonly [K, V]` of `new Map`) is related to it position by position. The index signature of a tuple is the union of its positions, which no position takes: `new Map<string, U>([["x", a], ["z", b]])` with `a` and `b` of two variants related the key to `U`, and was refused (T-P6-426).

A parameter whose declared type is a type parameter of the callee's own signature (`<T extends Iterable<Len>>(x: T)`) is related through the BASE CONSTRAINT of that type parameter, not through the instantiated type: the instantiated parameter is the argument's own type, so relating it says nothing about what the callee can do with the value, which it knows only as its constraint (T-FLOW-22). `f(xss)` with `xss: ReadonlyArray<ReadonlyArray<number>>` is a flow of an array into `Len` (R4 through `Iterable<Len>`) and is refused. A constraint chain (`T extends U, U extends V`) is followed to its base; a constraint the checker cannot answer (`T extends U, U extends T`) is declared but unanswered, so the type parameter itself is related, which is a residual (R9b: refused unless the argument holds no non-record value, R9a), never the instantiated type. A constraint the relation answers but cannot take apart (a residual: `Effect<any, any, any>`) is no finding about the argument: the call is related as instantiated, as before. A type that names no property (`object`, an interface with no member) is no finding either, at any depth of the constraint (T-P6-406): the callee knows nothing there that the value could lose, and the value keeps its own type, so `Object.freeze({ us })` is admitted with a list `us` (its constraint is `{ [idx: string]: U | null | undefined | object }`). It says nothing about what stands beside it: an array at `Len | object` is a flow into `Len`, and a constraint the mapper refuses (`{ a: Len | object }`) is related field by field for that. The rule is of the constraint only. A parameter whose own type is `object`, and the parameter of a function in the argument, take the value at that type, and a list there is refused. The same holds when the constraint relates the argument (`T extends {}` with an explicit `f<Len>(xs)` still flows an array into `Len`): the constraint only ADDS flows, it never lifts a refusal the instantiated reading gave and never refuses a call T-FLOW-11 accepted. An unconstrained type parameter, a class's (`ReadonlyArray<Len>#includes`, fixed by the receiver's type) and a parameter that merely mentions one are related as instantiated (the last is a filed gap, T-FLOW-29). The catalogue has constrained parameters too (`Object.assign<T extends {}, U>`, `Object.freeze`, `Promise.all<T extends readonly unknown[] | []>`); their constraints hold no declared record, so they relate vacuously (R8).

The test of the flow sites also places an array probe at every flow site and requires this finding there.

*The record member of a union (T-P6-108).* In a union of primitive members, with or without a `Date`, and one record
(`string | Options`, `string | Date | Options`; EL-COMP-005 §3) a run-time test picks the member, where the model reads the
constructor the static type chose. The two agree when a value typed as the record is an object record: not a primitive, not
an array, not a function, not a `Date`. TypeScript does not say so. It lets `Object.assign(new Date(0), { text: "t" })` and
`Object.assign(() => 0, { text: "t" })` flow into `{ readonly text: string }`; Node then answers `true` to `instanceof Date`
for the first and `"function"` to `typeof` for the second, where the model answers `false` and `"object"`. Three rules close
the gap:

* the union is mapped only when no other member of it is assignable to the record (`TSL-E103` otherwise): the members the
  type itself names are always told apart;
* in verified code, a flow into the record member of a value that is no object record is refused `TSL-E305`, as a flow into
  the record is (*Non-record values*): a value of another member's kind is that member, and any other value (a function, an
  array, a `Date` where the union has none, a string where it has none) lands at the record;
* at the program's boundary realm assumption 6 excludes such a value (§10), whether or not the record's fields are its own
  enumerable properties, and each test that would show it is a **located reliance**: `typeof x`, `x instanceof Date` and
  `Array.isArray(x)` on such a union, absent or not, record `a:realm.6.<name>.<n>` at the test (n in source order with the
  declaration's spreads), and a declaration that calls or passes a relying one records one through it, as for a spread.
  `typeof x === "string"` gives the same for each of the excluded values, and relies on nothing (*The kind of a value*).
  `x instanceof Date` records its `a:realm.7.<name>.<n>` as well. A test for `undefined` or `null` answers the same for every
  value that is neither and relies on nothing. A test for truthiness does so only where no primitive has the record's type: `""` is
  a `{ readonly length: number }` (*The kind of a value*).

A conversion into the record member follows *Widening*: the record's missing optional fields are paths, and a literal is
exact there. A cast of the union to its own record (`x as Options`) is the ASSUMED projection of any `as` cast: a value of
another member is a model failure.

*The kind of a value (T-P6-843).* The model answers five questions by the type of the value, where Node asks the value: `typeof x`, `Array.isArray(x)`, a
truth test (`if`, `?:`, `!`, `&&`, `||`, the condition of a loop or of a conditional spread), `xs.flat()`, which asks each element whether it is a list, and `xs.concat(ys)`, which asks `xs` and `ys` (IsConcatSpreadable, ECMA-262 §23.1.3.2.1). TypeScript
gives a type to every value with its members, so the type is no answer by itself. It takes without a cast

- a text for `{ readonly length: number }`, a number for `{ toFixed(digits?: number): string }`, a symbol for `{ readonly description: string | undefined }`, a function for `{ readonly name: string }` and for `object`, a list for `{ readonly length: number }` and for `object`: as they are;
- a function or a list for any record, class without a private member, tagged union or dictionary, once the fields were added: `Object.assign(() => 0, { id: 1 })` for `{ readonly id: number }`, `Object.assign([1], d)` for the type of a dictionary `d`;
- a primitive for a dictionary and for a record whose fields are all optional, by way of a `{}`: `const zero: {} = 0`, and then `const d: { readonly [key: string]: number } = zero`;
- a function that has every member of a list, a tuple, a `ReadonlyMap` or a `ReadonlySet` for that type, or that was given the members of an `Option`, an `Effect` or a `Date`: `Object.assign(() => 0, Option.some(1))`, `Object.assign([1], new Date(0))`.

So each question is judged at its place, by the type of what it asks; each member of a union is asked apart, and `undefined` and `null` are left out.
`typeof x === "k"` and `typeof x !== "k"` ask less than `typeof x`: with `"object"` every other kind of value gives another answer, with another text only the kind that it
names. So `typeof x === "number"` is a question about numbers, and `{ readonly length: number }` in a `number | { readonly length: number }` is none. In a
union with `string`, `number`, `boolean` or `bigint` itself, each value of that kind is that member.

1. An ordinary text, number, boolean, bigint, symbol, list or function has the record's type as it is, and the answer for it is another one: refused `TSL-E305`. An
   entry would exclude the very values that the question is asked for. The message says to write `unknown`, whose model holds which kind of value it is.
   `object` and `{}` are one record in the TSIR, so a truth test of an `object` is refused with that of a `{}`.
2. Any other record, a dictionary, a list, a tuple, a `Map`, a `Set`, a type of Effect, and a `Date` or another type of the library: a **located reliance** `a:realm.6.<name>.<n>` at the question, which says what the value is: "an
   object record, never an array, a function, a `Date` or a primitive that holds its fields", and the like for the others. A truth test, and a comparison of `typeof` with the name of a
   primitive, rely on it only for a dictionary and where every field of the record is optional: a `{}` may be a primitive, and it has such a type.
3. Nothing where the program makes the value. Each expression that can give the value has to be one of these; what is none of them comes from outside:
   - a literal of a list or an object, also one with a spread, and `undefined` or `null`;
   - a call of a built-in that makes its value (`s.split(",")`, `xs.map(f)`, `new Date(n)`), or that gives one of these back (`[...xs].sort()`);
   - a call of a function of the program each of whose `return`s gives one of these, a constructor among them. `await f(x)` is what the async function `f` returns;
   - a constant of the program, and a name that a `let` or a `const` declares, when every value that it is given is one of these. A parameter and the variable of a `for…of` are no such name,
     also where the program assigns to them later, and neither is what a default value or a pattern reads from another object;
   - of a type of Effect, a call that is given no value of such a type but these.

   It does not matter who has had the value in between: nothing makes an array, a function or a primitive of an object that is there. (`Object.hasOwn` asks for the keys, which other
   code can change, so the object may not be handed out at all: R-Exact.) Of the elements that `flat` asks for, a literal and `map` say what they are; a list with a name, or one that `fill` has
   written, does not. No other kind of value gets into such a type inside the program: each of those flows is refused (*Non-record values*), and so are `Object.assign` on a function or a list (`TSL-E230`) and the boxed primitives (`TSL-E205`).

A function type relies on nothing: TypeScript gives it to functions alone. So do a primitive, a literal and an `enum`. A `void` may be any value, and no read of one has a model (`TSL-E500`). `flatMap` asks what its function gives back, `flat` with a depth asks further down, `concat` with several arguments
or with one element asks each of them, and `some`, `every`, `filter`, `find` and their like ask for the truth of what their function gives back: none of these has a model where the kind of a
value decides, so a theorem says nothing about the answer and there is no entry. A model of one has to bring it.

*A value that becomes an `unknown`.* The model makes the `unknown` of a list or a dictionary by its type, and every later question gets that answer: with
`isList = (v: unknown) => Array.isArray(v)`, `isList(d)` is `false` for each dictionary `d`. So the place where a list or a dictionary that a caller gave becomes an `unknown`, by itself or inside another value, has the
entry of 2. No other object has such a conversion (`TSL-E512`).

> Counterexample: JS prints `function`; the model proves `object` of every `HasId`.
>
> ```ts
> const kind = (o: HasId): string => typeof o
> console.log(kind(Object.assign(() => 0, { id: 1 }))) // JS: function; the caller breaks a:realm.6.kind.1
> ```

> Counterexample: JS prints `2`; the model proved `1`.
>
> ```ts
> const some = (o: { readonly length: number }): number => (o ? 1 : 2) // TSL-E305
> console.log(some("")) // JS: 2
> ```

*Records with no tag (T-P6-160).* `{ date: S; time: S } | { date: S } | { time: S }` maps to one open record of every member's
fields (EL-COMP-018), here `date` and `time`, both optional. A value typed `{ date: S }` may hold a `time` of any type:
TypeScript accepts `const y = { date: s, time: 5 }; f(y)`, and no member's type is broken. The record's own `time` says `S`.
So its optional fields are read only as the presence test below says, and what else would read one is refused `TSL-E305`:

* a flow, at every flow site and opaque site above and at any depth, of the open record into a type that declares one of its
  optional fields: an interface with the same fields, a variant of a tagged union, a member of the union (`x as { date: S }`).
  Below a value the walk follows a record into the variant its tag names, as the variant injection does, so an open record at
  a field of a variant is found too; so is there a value that is not an object record (an array at `{ length: number }`).
  Exactness does not excuse it. Another open record that leaves the field optional says no more, and is no such type;
* a value that the checker narrowed to a member, or to some members, read whole at a local, a constant, a field, an element
  or a local function's result declared at the union: by `in`, by an assignment (`const x: StyleObj = { date: "full" }`) or
  by a type predicate. The model does not hold which member the value is. Where the context asks for the union itself
  (`f(x)` with `f: (x: StyleObj) => …`) nothing reads the narrowing, and the value is the union's. An object spread is the
  exception: `{ ...x }` stays refused after a narrowing, whatever its context asks for, also through parentheses,
  `satisfies`, `!`, `c ? x : y`, `x ?? y` and an inner spread. The checker types the literal from the narrowed `x`, so it
  would keep that member's keys only, where Node copies every key. `{ ...x }` of a value not narrowed, and
  `{ ...(x as StyleObj) }`, are the union's. The declared type and the type read are compared at every depth, so a predicate
  on what holds the union is found at the read of the holder (`xs is readonly { date: S }[]`, `xs.every(isDate)`,
  `h is { f: { date: S } }`);
* a read of such a field itself, absent or not. The checker allows it in a generic body only,
  `<T extends { date?: S }>(t: T) => t.date`, whose instance at the union reads the open record. The instance is refused, and
  a caller of it with it (`TSL-E217`).

*The presence test (T-P6-178).* `"date" in x`, for a field that some members require and the others leave out, is
`x.date !== undefined` on the open record, and a read `x.date` that the checker types as present is the present field:
after the test, in the `else` branch for the fields of the members it leaves, after an assignment, after a type predicate. It
is read where the place has a name: a local, a constant, a field `o.f`. An element (`xs[0].date`) is refused. A narrowing that
is wrong is a model failure, never a value. A generic body's `t.date !== undefined`, and its read after it, are the same.

Neither follows from the type. A value typed `{ time: S }` may hold a `date`, own or inherited, where Node answers `true` and
the model `false`. Verified code makes none. Where the type of the value does not name `date`, its flow into the union is
refused unless exact (*Widening*). Where it does, the value of another type than the field's has no conversion, and a key that
may hold no value is refused (*A key without a value*, below). What is left is a value from outside, so each test and each
read of such a field records its located reliance `a:realm.6.<name>.<n>`: a value typed as a member that does not declare
the field holds no property of that name. A receiver that is exact records none, since every key it holds is known.

*A key without a value (T-P6-297).* TypeScript accepts `{ a: 0, b: undefined }` as a value of `{ a: number } | { b: string }`,
under every strict flag and also written in place, and `"b" in u` is `true` for it in Node. The open record has a key only with
a value: it would say that `b` is absent. So, for a field that the open record holds as optional, a record that may hold the
key with `undefined` or `null` is refused `TSL-E305`, exact or not:

* where it flows into the union, at every flow site and opaque site above and at any depth (a field, an element, a function's
  result, a variant of a tagged union, the record member of a union of primitives). Its type decides: the field admits a nil
  (`undefined`, `null`, `S | undefined`), or is optional and may be there with `undefined` (`admitsUndefined`, `tsir/0.19`). `f?: S`
  under `exactOptionalPropertyTypes` excludes it and flows, unless the program claims the key (below, T-P6-298);
* where a type predicate narrows a value to the union, or to what holds it: at each read of the name, the field or the element, and
  in what a library call gives back of its receiver or an argument (`xs.filter(isU)`, `xs.find(isU)`). Nothing checks the predicate,
  and the value keeps its keys (T-P6-298);
* where an object literal, an update or a merge is built at the union itself, which no flow shows
  (`{ a: 0, ...(c ? { b: undefined } : {}) }`).

A slot of the open record that a member declares as `f?: S | undefined` has the marker, and takes a key with `undefined`: `"f" in x` is
refused there (`TSL-E201`), so nothing asks its presence. It takes no `null` that its type does not say. An open record is no other one
because the marker differs in a slot: `{ a: S; c?: S | undefined } | { b: S }` flows into `{ a: S } | { b: S } | { c: S }` as any record
does, and is refused at `c`.

*A claimed key (T-P6-298).* TypeScript checks at an assignment that a field `f?: S` gets no `undefined`, and takes the program's word
for it in a cast, in a type predicate (a narrowed read, and the result of `filter` and `find`), in the parameter of a method, which it
compares in both directions, and in an object literal that spreads a value of a type parameter: `{ ...x, f: undefined }` is a `T & { f: undefined }`,
so it is a `T` whatever `T` says of `f`. A record built at a type whose key `f` has a value, of a source that may write `undefined` there, claims
the key. Where one of the others takes a type whose key `f` may hold `undefined`, or a part that may be anything, to one
that says it has a value, the key `f` is claimed. A flow keeps the name of a key, so every field `f` of the program is then read as one
that may hold `undefined`, in every module, and the finding says that a claim is the reason.

*One absence for the other (T-P6-298).* The model holds `undefined` and `null` as one absent value wherever the type has only one of them. A
cast (`s as string | null` of a `string | undefined`), and the literal above (`{ ...x, f: null }`), give a value the absence that its type does
not say, and `=== undefined` would answer for the wrong one. A flow, at any depth, of a value whose type admits `undefined` or `null` into a type
that admits the other and not this one is refused `TSL-E305`. The left operand of `??` and `||` lands with a value, so its absences are not asked.

What the program writes at the flow is known better than its type says: `{ a, ...(b !== undefined ? { b } : {}) }` holds `b` only
with a value, and is admitted, at the value and at every place below it that the expression shows: a field of a record built
there (an object literal, an update, a merge), an element of an array literal, a return of a function written there, an arm of
a conditional, an operand of `??`, `||` or `&&`. A place is related from each expression that may give its value, so all of them
must show it: `{ u: { a, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: w } : {}) }` is refused where the type of `w` admits
the nil. A writer that a later one always replaces is none of them, and in a tagged union neither is a build with the tag of
another variant.

A container that a library call allocates is shown too, where the call builds it of values the program writes in it (T-P6-344). The
built-in catalogue says of each such call where its elements come from (`BuiltinFacts.elements`): the elements of the receiver or
of an argument (`filter`, `slice`, `toSorted`, `toReversed`, `Array.from(xs)`, `new Map(entries)`, whose elements are its entries), what
the callback returns for them (`map`, `flatMap`, `Array.from(xs, f)`), an argument itself (`concat`, `toSpliced`, `with`, `Array.of`),
opened one level where the member does so (`flat()`, `flatMap`, `concat`). So `bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))`
is admitted, and `bs.map((b) => ({ a: 0, b }))` is not. Every source must show it. Where the callback may be absent, or `flat` has a
depth, the type decides. So it does after a call that changes the container in place (`fill`, `Map#set`): its result is what the receiver
holds after the write. `Object.freeze(v)`, `Object.seal(v)` and `Object.preventExtensions(v)` change nothing that the value holds and give it
back: what `v` shows, they show.

What a name or any other call gives is known by its type, also where a spread copies it or a cast changes it, so a build
kept in a local first, or returned by a named function with no declared result type, is refused. The
argument of a library call is related in the same way. A field that every member
requires is none of this: its key is in every value. Nor is an optional field with no marker of a value whose type is itself an open
record, since the rule held where that value came in.

*One absence for the other (T-P6-425).* The model holds `undefined` and `null` as one absent value wherever the type has only one of them.
A cast (`s as string | null` of a `string | undefined`), and an object literal that spreads a value of a type parameter (`{ ...x, f: null }` is a
`T & { f: null }`, so it is a `T` whatever `T` says of `f`), give a value the absence that its type does not say, and `=== undefined` would answer for
the wrong one. A flow, at any depth, of a value whose type admits `undefined` or `null` into a type that admits the other and not this one is refused
`TSL-E305`. The left operand of `??` and `||` lands with a value, so its absences are not asked. The flow site of such an operand says so
(`choosing`); the path of a site is for messages only, since it holds names of the program (T-P6-451).

A field that every member requires is read as in any record. A value into the union follows *Widening*: `{ date: S }` leaves
`time` out, so it is refused unless exact, and a value of the member that declares every field is not. The rule is wider than
the reason for one case: a field optional in every member is refused at such a flow and at a read too, since the record does
not tell it from one that a member leaves out.

*A string-keyed plain object (T-P6-46).* `Object.entries(o)` of a value typed `Record<string, V>` or `{ [k: string]: V }`
(the TSIR `map` marked `plain`), lowered to the call form `Object.entries:record` (EL-COMP-015 §5), is no finding. The type
declares every string key, so no own key of the object exceeds it; its carrier is the `JsMap` of every own enumerable key
(the `tsl-value/0` codec encodes them all, never a declared subset); and no record value reaches one inside verified code
(a structural flow of a record into it has no conversion, `TSL-E512`), so the reflected key set is the carrier's. A
caller outside verified code that passes an object whose excess own key holds a value of another type breaks the
parameter's type, as it does for the plain-object read `o[k]` (T-P2-158). `Object.keys` and
`Object.values` of such an object are none either (T-P6-786): they are the two parts of the same pairs.

`Object.hasOwn(o, k)` of one also sees an own key that is not enumerable, which the carrier does not hold. It is no finding where
`o` is an object that the program made, by a literal of that type or by `Object.fromEntries` (every key is enumerable then), and
that no other code can have changed: the call itself makes it, or `o` is a local or a module constant whose every value is made so
and whose every use reads an element of it or is the object of one of these four calls. A use that hands it on (an argument, an
answer, a part of another value, another name) makes the call a finding. A constant that code outside
the program can reach has its entry `a:unwritten.<constant>.<n>` (§9), which each claim about a reader lists: to define a key on the
object is to write it. Every other reflective read keeps the rule.

*Declared exact boundary.* `//@ exact <param>` above an extracted function or member of a class (the
spec-annotation syntax, EL-COMP-008 `TSL-E260`–`TSL-E263`) declares that the argument's runtime
own-key set is exactly its declared type's, a key `n?: T` there only with a value of `T`, in the argument and in every value in it, and that
no such value has a `toJSON`, own or inherited (`Object.create({ toJSON() { … } }, …)` has the keys of the type and is an instance of no class): a reflective read of that parameter itself is
accepted, and the module records the ASSUMED boundary as `a:exact.<fn>.<param>` (kind `exact`, `tsir/0.4`: an
unchecked assertion about the argument, a caller obligation) at the annotation. A name that is no
parameter of the function is `TSL-E262`.

*Enforcement.* Extraction enforces R-Exact on every program (functions and module constants): a
finding refuses its declaration with `TSL-E305` (§13), and `ExtractResult.exactnessFindings` lists
every finding of every round. There is no option to turn it off.

> Counterexample (reflection observes an excess property): the JSON round-trip carries a
> runtime property the static type does not name; the model's `Object.keys` misses it.
>
> ```ts
> const raw: Config = JSON.parse(src) // type says Config, runtime carries "debug": true
> Object.keys(raw).length // 2 in JS, 1 in a declaration-shaped model
> ```

## 7. The live-iteration rule

**R-LiveIteration.** Precondition: for every `for…of`/`for` loop over an array, the
analysis proves the iterated array is not mutated — no `push`/`pop`/`shift`/`splice`,
index write, or length change — by any statement in the loop body, any function invoked
from it, or any callback it passes. Refusal: `TSL-E306`.

JS array iteration is live over the underlying storage: appended elements are visited, and
removed elements shift the visit sequence. A snapshot/functional-stream model iterates a
fixed sequence, so the two diverge exactly when the body mutates the iterable.

> Counterexample (live iteration sees pushes): JS loops five times, a snapshot model
> three.
>
> ```ts
> for (const x of a) if (x < 3) a.push(x) // a=[1,2] visits 1,2 then the pushed 1,2,…
> ```

## 8. The throw-path rule

**R-ThrowPath.** Precondition: when a function mutates a place and can subsequently
throw (its `EffectSummary.throws` is set, or any callee can), the translated backward
function carries the mutated value on BOTH completion channels: the caller rebinds from
the throw path exactly as from the normal path, because JavaScript preserves partial
mutation. The analysis MUST refuse (`TSL-E307`) the construct where the mutated place is
rooted at a value the caller cannot rebind (a borrowed parameter's interior, or a place
whose owner is absent at the throw). The post-state of mutated arguments on the throw
path is part of the backward function's contract in every report.

A library call is a throw site when it can throw by itself. For an ECMAScript built-in its
catalogue row decides on the call as written (EL-COMP-008, `TSL-E239`–`TSL-E240`); a write of
storage that is not known to be fresh and writable can throw the `TypeError` of a frozen
object. Every other external is a throw site.

> Counterexample (partial mutation travels with the throw): JS prints `1` in the catch
> block; a model that discards updates on the exceptional path prints `0`.
>
> ```ts
> function f(o: Box) { o.v = 1; throw new Error("x") }
> try { f(box) } catch { console.log(box.v) } // 1 in JS
> ```

## 9. Callbacks, captures, and external contracts

**R-Capture.** Precondition: a function value created inside the analyzed function does
not capture a local by reference for mutation — the capture set of every closure contains
only values that are non-mutated for the closure's lifetime (deeply readonly under §2's
caveat counts only if the closure never mutates). A closure that mutates a captured
local, or that is invoked while the capturing function can still observe the local
through another path, is refused: `TSL-E302`. A callback argument handed to a loop or
higher-order library model is additionally subject to R-LiveIteration.

*Where each half is enforced (the lowering, `lowerLambda`; for the read half and an assigned local, `closure` in
`packages/front/src/lower/closure.ts`, the one place that makes a function value, the generator of `Effect.gen`
included; T-P6-742, CCR-EL-733).* The **write half** — the
closure assigns a captured local, or writes through a captured object — is refused by
`scanCaptureMutations` and a place scan of the lowered body. The **read half** — the
enclosing function assigns a captured local while the closure can still be called — is
refused by `lateCapturedWrite`: a Lean `fun` reads a local when the closure is created,
JavaScript when it runs, so the two agree only if no assignment can lie between. The
decision is syntactic and conservative, over the function that declares the local
(nested functions included):

- an assignment (`=`, compound and logical assignment, `++`/`--`, a destructuring
  assignment, the head of a `for … in/of`) **textually after** the closure is refused;
- an assignment **inside a loop that also creates the closure** is refused when the local
  is declared outside that loop (a closure of an earlier iteration observes the
  assignment of a later one); a local declared in the loop body, or in a `for (let …)`
  head, is a fresh binding per iteration and is not carried over;
- an assignment **whose value holds the closure**, however deep, is refused: the local gets
  that value after the closure is made, and the closure reads it (`go = (m) => go(m - 1)`,
  `a = b = () => a()`, `g = wrap(() => g())`; T-P6-778);
- an assignment **before** the closure is created, outside such a loop, is accepted: the
  model captures the value JavaScript will read;
- a callback **consumed in place** (an argument that a built-in only calls, `onlyCalls` of
  the catalogue, or an immediately invoked lambda) has finished before the next statement,
  so only an assignment inside the closure itself is refused. A closure handed to anything
  else may be kept and is not in place: to a function of the program, to `push`, `unshift`,
  `fill`, `concat` or `with`, to a lazy method of an iterator, or as the seed of a fold.
  Neither is a closure that is made inside a callback, which can get out of it (T-P6-778).
  An `async` closure goes on after its call, and a spread argument hides which place a
  closure has; both are refused before this check (`TSL-E406`, `TSL-E214`);
- the **generator** of an `Effect.gen(…)` that is itself the operand of a `yield*` is
  consumed in place too: the effect has run to its end before the next statement. An
  effect that has a name, or that is handed to a function (`Effect.map(Effect.gen(…), f)`),
  may run later and is not in place.

Module-level `let` and function declarations inside a body are refused earlier
(`TSL-E231`, `TSL-E232`) and never reach this check.

> Counterexample (the closure stands in the assignment): after `let go = (m: number): number => 100`
> and `go = (m) => (m <= 0 ? 0 : 1 + go(m - 1))`, JS gives `3` for `go(3)`; the model called the
> old `go` and gave `101`. With one `let x` outside a loop that runs `x = i; fs.push(() => x)`
> twice, both functions give `1` in JS, and gave `0` and `1` in the model (T-P6-778).

> Counterexample (callback mutates the capture): JS prints `3`; a model that passed a
> snapshot of the counter prints `0`.
>
> ```ts
> let n = 0; items.forEach(() => { n += 1 }); console.log(n) // 3 in JS
> ```

**R-External.** Precondition: every external declaration used in verified code carries
`modifies` (which argument places the callee may write) and `captures` (which arguments it
may retain beyond the call) clauses in the TSIR external's contract record. A call whose
argument value flows into an external lacking the matching clause is refused with
`TSL-E309` (the hand-off is an escape of unknown extent, §3 case 4).

*Enforcement (T-P3-10, T-P3-17, `packages/front/src/ownership/external.ts`).* The TSIR external
record carries the contract as an optional `contract` (EL-COMP-005 §2, `tsir/0.9`): `modifies` and
`captures` list argument places, `"receiver"` or the index of a positional argument. The front end
copies it from the external's library registry entry (`LibraryModelEntry.contract`, an `opaque`
entry that is no ES built-in); an external without one is **uncontracted**, and so is every
`libCall` of a `pkg:` model, which has no external record, except the Effect rows below. No registry
entry carries a contract today, so every external of the corpus is uncontracted. Code whose body is not in the program is
judged by this rule in three shapes:

1. an `extCall`/`libCall` the ES built-in catalogue does not cover (a package export, a host
   global outside ECMA-262): the catalogue's `writes` fact is exact for the ES built-ins (§4a,
   `TSL-E313`), and no other callee has one;
2. a call of a **function value whose body is not in the program**: a parameter (but see
   *A supplied function* below), a lambda parameter, a mutable or twice-bound local, a local read out of a collection, a field or a
   call result, a module constant not bound to a known value, or a program function with a
   non-empty `mutatesParams` reached through a value. A lambda literal, a program function
   with an empty `mutatesParams`, a module constant or immutable local bound to one of
   these, and a choice between them (`c ? f : g`, `f ?? g`) are **known**: the other rules judge their bodies, and a direct call of a program
   function stays R-UniqueParam's (§4);
3. a built-in that **calls** such a function value (`xs.map(f)`, `xs.forEach(f)`,
   `m.forEach(f)`, `xs.reduce(f, acc)`, `Array.from(xs, f)`) with what its catalogue row says
   the callback receives: the receiver itself, its elements, keys or values, an accumulator
   seeded by an operand.

An uncontracted shape-1 call or a shape-2 call is refused when an operand can hold a writable slot (anything but
a primitive, an option of one, a function, an enum or a union of primitives such as
`string | number`, or an Effect value whose success and error channels hold none of those: an
`Effect<A, E, R>` is a description with no slot of its own, but a callee that runs it receives
what it succeeds or fails with; `R` is provided by the runner, not carried) and is not uniquely owned (§1 fresh
storage: a fresh allocation that holds nothing another name reaches, which no one can
observe the callee writing). A fresh allocation whose elements, keys or values cannot hold a
writable slot is accepted too (`[...ys]` over numbers, the rest pack of `f(...ys)`): the callee
can write only the allocation, which no other name holds. A shape-3 call is refused when what the callback receives can
hold a writable slot, fresh or not, because the built-in reads the receiver again after each
callback. `readonly` is not a contract (§2), and neither is a declared parameter list: an
implementation `(x: unknown, i?: unknown, a?: unknown) => { if (Array.isArray(a)) a.push(1) }`
is assignable to `(x: number) => void` without a cast. The finding refuses its declaration
like every pass of §13.

A **contracted** shape-1 call is judged at each operand's place. An operand at a place the contract
neither modifies nor captures is only read by the external and is accepted whatever it is. At a
`captures` place it is refused like an uncontracted operand (the retained value can be written
after the call, by code the model does not run) unless it is uniquely owned or a fresh allocation
whose contents hold no writable slot. At a `modifies` place it is refused the same way, with a
`TSL-E309` message naming the declared write: a declared write is not yet *carried*. Carrying it
would treat the place like a backward callee's written parameter (§13: the call returns the
post-state and the caller writes it back), but an external is an opaque Lean constant with no body
that could return a post-state, so the translator has nothing to settle; a written operand no other
name reaches needs no write-back and is accepted. A place in both lists is judged as `modifies`.

*A supplied function (T-P6-110, CCR-EL-379, [D-30](../../.tasks/decisions/D-30-supplied-function-hand-off.md)).* A function
parameter is judged by who can call the function that declares it
(`packages/front/src/ownership/callers.ts`):

- **The program shows every function that can reach it.** The declaring function is not exported, its
  file is a module, and every mention of its name in the file is the callee of a call the program holds.
  The parameter is then known, supplied (next case) or of unknown body as the arguments of those calls
  are, a default value included; an omitted argument adds nothing. No assumption is made. When a mention
  is anything else (the function used as a value, a call in a refused declaration), the program does not
  show every function, and the parameter stays a function value of unknown body. So a function that
  writes what it is handed, or keeps it to be written later, leaves the refusal in place: its body is
  refused (`TSL-E230`, `TSL-E313`), and the declaration that hands it on with it. An instance of a
  generic and a class member are not judged by their calls.
- **It comes from the caller of an exported function.** A parameter of an exported function, or a
  function-typed field of such a parameter (nothing assigns the parameter), is **supplied**: code
  outside the program chooses it, as a Layer chooses a port's handler. A shape-2 or shape-3 hand-off to
  it is admitted under a **located reliance**: the function writes nothing it is handed there, during
  the call or later, and keeps none of it. The entry `a:function-input.<name>.<n>` of the call
  (EL-COMP-013 §3) states it, so every theorem over the declaration or a caller of it lists it. A call
  of the program that hands over a program function with a non-empty `mutatesParams` refuses all the same.

Every other function value of unknown body (an element, a lambda parameter, the result of a call, a
rebound local, a port operation read as a value) stays refused `TSL-E309`.

> Example (the bodies decide, a reliance, a refusal).
>
> ```ts
> function gap(a: Date, b: Date, unit: (x: Date, y: Date) => number) { return unit(a, b) }
> export const days = (a: Date, b: Date) => gap(a, b, (x, y) => x.getTime() - y.getTime())   // accepted, no assumption
> export const pick = (ps: Part[], f?: (p: Part) => boolean) => ps.filter(f ?? (() => true)) // accepted, `f` relied on
> export const first = (b: Box, fs: ((b: Box) => void)[]) => fs.map((f) => f(b))             // refused TSL-E309
> ```

*The Effect rows (T-P5-13, CCR-EL-327).* Every `pkg:effect/Effect#…` row the Effect adapter lowers to a
`libCall` (EL-COMP-011 §4, `EFFECT_ROWS` of `packages/front/src/registry/effect.ts`, and `Effect.gen`)
carries a contract in that table: it **captures** every argument place and **modifies** none. A row
never writes what it is handed (an Effect value is a description; a row callback is a lambda, which
may not write its parameters, `TSL-E230`), but the Effect value it returns retains each operand until
it runs: `Effect.fail(e)` fails with the very object `e`. Unlike an external's, that capture is
**modelled**: the retaining value is the row's result, and the EL-COMP-011 §10 encoding holds the
operand in the Lean `Effect` too, so no code outside the model keeps it. R-External therefore accepts
an operand at a captured place of an Effect row whoever else reaches it (a parameter, a local, a
call's result). What a write after the hand-off could make observable stays refused by the rules
that judge every other retained value: a write by the program is a write to a value another name
holds (§3: an external's argument escapes; `TSL-E314`, `TSL-E313`, `TSL-E300`); a write by code whose
body is not in the program needs the Effect value handed to it, and an Effect whose success or error
channel can hold a writable slot is a writable operand (above, `TSL-E309`). The port forms
(`Context#Service`, `Context#Service.op`) are not rows: a port operation is the implementation the
program is given, and its contract is the next paragraph's.

*A port operation (T-P6-72, CCR-EL-331).* A port operation call (`store.lookup(query)`, `h.op(x)` inside
`Tag.use`; the `libCall` of `pkg:effect/Context#Service.op`, EL-COMP-011 §10) applies the implementation a
Layer binds to the port, code whose body is not in the program. Its contract **modifies** and **captures** no
place: the handler neither writes nor retains its arguments. Nothing in the program holds the handler to it;
it is the Layer binding's ASSUMED contract (EL-COMP-011 §5: the abstract services record is instantiated with
the bound value, whose operations the model holds as Lean functions of their arguments, which can neither write
nor keep them). An assumption is never silent: the contract applies to a call only where the TSIR records it as
an `external` assumption at the call's own span (the front end records one at every port operation call that
hands an operand a writable slot could be in, its note naming the operation), so it enters the assumption
register of every claim that rests on the call (EL-COMP-013). A port operation call without that record is
uncontracted. A port operation read out of the port as a value (`const op = store.lookup; op(q)`) is a function
value of unknown body like any other (shape 2), uncontracted. `readonly` on the port's declared parameters is
no part of the contract (§2).

> Example (the ASSUMED port contract; a function value stays uncontracted).
>
> ```ts
> const count = (q: Query) => Effect.gen(function* () { const s = yield* Store; return yield* s.lookup(q) })
> // accepted, under the recorded assumption: the handler a Layer binds to `Store.lookup` neither writes nor keeps `q`
> const apply = (q: Query, pick: () => (q: Query) => number) => { const f = pick(); return f(q) }
> // refused TSL-E309: `f` is no port operation call, and no caller supplies it
> ```

> Example (the capture is modelled; a later write is refused by the write rules).
>
> ```ts
> const failWith = (e: AppError) => Effect.fail(e)            // accepted: the Effect value holds `e`, in JS and in Lean
> const late = () => { const e = { _tag: "Invalid", code: 1 }; const eff = Effect.fail(e); e.code = 2; return eff }
> // refused TSL-E314: running `eff` fails with code 2 in JavaScript, with the value from before the write in the model
> const leak = (e: AppError, mk: () => (x: Effect.Effect<number, AppError>) => number) => { const run = mk(); return run(Effect.fail(e)) }
> // refused TSL-E309: `run` may run the effect and write the failure it receives
> ```

> Counterexample (an uncontracted external mutates its argument): JS prints `{"v":2}`; a
> model that assumes the external is pure prints `{"v":1}`.
>
> ```ts
> const box = { v: 1 }; sink(box) // external writes box.v = 2, contract undeclared
> console.log(JSON.stringify(box)) // JS: {"v":2}
> ```

*A function that runs before a value it reads is there (T-P6-640, `packages/front/src/held-early.ts`).* The model reads a constant of a module as
its value, at any time. In Node a function can be called before the line of the constant has run. It finds `undefined`, or it throws a
`ReferenceError`. A constant whose own value needs the missing one is refused (`TSL-E502`, `TSL-E249`), but a function is not: it is
wrong only for a caller that comes too soon. An import is such a line too, whatever it brings, a `function` or a name of a package: unless all
files are surely ES modules, it gives nothing before it has run, and so does a line that hands a name on. A class none of
whose own members became a function is a type alone, and has no entry. So a function, and a constant or a class that holds one, has an `external` assumption,
`a:held-early.<name>.1`, when it reads, itself or through a function that it names, a value at module level that can come later than the
function, and somebody can have the function by then:

- code that runs before the line of the value names the function, itself or through what it names or calls: a statement, the value of a
  constant, a static member, a decorator (one of a parameter too) or a heritage clause, in this module or in one that it loads. What that code does with it is not followed.
  Everything in such a line counts as code that runs, except the forms that surely call nothing: a literal, a name, a function or a class, an object or
  a list of these without a spread, a key that is a literal, `===`, `!`, `&&`, `||`, `??`, `?:`, `typeof`, and a read of a member that the program
  declares and that no accessor of the program shares its name with, whatever its type says. So a pattern, a `using` and a key that is a value count, and a class with
  a decorator counts as a whole, for the decorator is handed all of it;
- the program can ask the loader itself, or make code out of a text, anywhere (`createRequire`, `module.require`, `require.cache`, `require` or `globalThis` as a
  value, `eval`, `Function`; the list is that of the module state, EL-COMP-005 §2.1). A CommonJS file that has not ended is then handed out as far as it is, and the loader goes
  from hand to hand, so neither the order of the lines nor the imports are asked: every function has the entry that reads a value below it, or any value of
  another file, a `function` declaration also one above it, in a file that is not surely an ES module (below). Node never hands out an ES module that has not ended. The entry names the first place
  that asks. A package can look into the cache of `require` too: that no code outside the program does so and calls such a function or hands one out is assumed of every package, without an entry;
- or a file of the same import cycle keeps it after the loading has thrown. Here a line is harmless only when it cannot throw either: a name, a
  read of a member and an `extends` call nothing, but they throw when what they ask for is not there yet, so they count. Under CommonJS a file that has ended stays loaded when the one that
  asked for it fails. Of ES modules every file of the cycle fails with it, so this way counts unless every file of the cycle is surely an ES
  module: its ending is `.mts` or `.mjs`, or it is not `.cts` or `.cjs` and the nearest `package.json` says `"type": "module"`, and
  `module` is not `CommonJS`. A `package.json` that is missing, cannot be read or says anything else leaves it a CommonJS file. So does a `module` for
  which TypeScript does not read it (`ESNext`, `Preserve`): there only the ending says it.

A `function` declaration exists before the first line of its module, so a value above it can be missing as well. The entry names the first
such value and the code that can have the function. A module that merely can throw while it loads gives no entry: without one of these ways
nobody gets the function, for Node drops a module whose loading threw, and an `import()` or a `require` that asks again throws again.

*A loading that always ends with an error* (T-P6-640, T-P6-847). Every declaration of such a module, and of each module that surely loads it,
is refused `TSL-E242`: nobody ever has it. An error is a `throw`, or a read of a `const`, a `let` or a class that has no value yet, and it counts
when it stands in code that runs whenever the module is loaded: at module level, in a bare block, in a static field or block of a class there,
or in a function of the program that such code calls by its name. Not when it may be skipped: behind `&&`, `||`, `??`, `?.` or `? :`, in a
branch, a loop or a `try`, as a default, or below a statement that may `return`. An `async` function and a generator hand no error on.

Without its value is what stands below in the same file, in whatever order the modules are loaded. So is, among ES modules, each name of a
file that has not run. In an import cycle this depends on the file that is loaded first, so it counts only when the loading fails from every
file of the cycle, and only when the order is known: no file of the cycle, nor one that it loads, waits, loads code that nobody read, or
loads a file perhaps. What gives `undefined` and no error does not count: a `var`, an `enum`, a name below a `using` at module level, and
under CommonJS an `export const` and every name of another file. When the checker has no answer about such code, the module is refused too.

A loading that fails by the value of a call, as `export const k = g(1)` with a `g` that throws for 1, is not found. It is one that merely can
throw.

> Counterexample: Node ends with a `ReferenceError` whenever this file is loaded; the model proves that `f` answers its argument.
>
> ```ts
> const g = (): number => q
> export const k = g()
> const q = 1
> export function f(x: number): number { return x }
> ```

*What a `require` of an ES module gives* (T-P6-862). Every import of a CommonJS file is a `require`, and so is `import x = require(…)` in any file.
Where the module that it asks for is an ES module, the importing file, and each file that surely loads it, is refused `TSL-E242` in these cases:

- the ES module waits while it is loaded (`await`, `for await` or `await using` outside an `async` function), or one that it imports does. Node throws
  ERR_REQUIRE_ASYNC_MODULE. A module that is asked for by `import()` only does not count;
- the ES module, or what it loads, loads the importing file. Node throws ERR_REQUIRE_CYCLE_MODULE. From some files of a longer cycle it may load all
  the same; it is refused for all of them;
- it exports a value by the name `"module.exports"`, and the import takes a name or the whole. Node gives that value in place of the exports. An
  `export *` of a CommonJS file or of a package counts, for in Node 23 and later each CommonJS file has an export of this name;
- it exports `__esModule` itself, not as a `const` with the literal `true`, and the import takes the default export or the whole. Node sets no mark then, and the
  JavaScript that TypeScript writes takes the whole module for the default.

The first two cases are also looked for in a package, and in JavaScript of the project behind a declaration. There every import of the project counts, by whatever
kind of file: a CommonJS file of a package asks by `require` too. So does an ES module that makes itself a `require` with
`createRequire`: each text that such a file calls something with counts, whatever the name. A cycle that lies wholly in such code is refused as well. A `require` in a function
of such code does not count, unless the function is used where it is written: called, made with `new`, or asked for a member, in brackets or not. The loading may fail by it then, but it is not known to, and
each claim about a program with such code assumes that its loading ends normally (T-P6-863). A `require` in a block counts as one that runs: whether the condition holds, and whether a `catch` takes the
error, is not looked at, so a package that Node loads can be refused, and the message says that the import can fail. The text is read as words, and where it is not clear whether an
`await` belongs to a function without braces, it runs. What such code exports by the other two names
is not looked at: its declarations are believed.

> Counterexample: `total(1)` is 8 in Node, and the model proves 3.
>
> ```ts
> // rates.mts                                       // main.ts, CommonJS
> export const rate = 2                              import { rate } from "./rates.mjs"
> const whole = { rate: 7 }                          export const total = (n: number): number => n + rate
> export { whole as "module.exports" }
> ```


> Counterexample: JS prints `undefined`, or throws a `ReferenceError` as an ES module; the model proves that `g` answers `2`.
>
> ```ts
> const show = (f: () => number): void => { console.log(f()) }
> export const g = (): number => limit
> show(g) // the program breaks a:held-early.g.1
> export const limit: number = 2
> ```

*The types that a declaration file states (T-P6-554, `packages/front/src/declared-types.ts`).* A declaration file says what the code
beside it does, and nothing checks that it is true. What a package gives is refused where it is used: a function, a type predicate, an
`asserts` function, a constant, an enum, a class. So is a function, a member or an iterator of the ES library that such a file types anew
(`TSL-E214`; the elements of a `for…of` too). What is left is a type: `f = (k: K) => { switch (k) { case "a": return 1; case "b": return 2 } }`
is verified for the values that the file states for `K`, and answers `undefined` in Node for any other. The report has one `external`
assumption for the program, `a:declared-types.1`, on every module, when a type that a result rests on comes from a declaration file apart
from TypeScript's own: a declaration that is not refused names something that such a file states, or it names another declaration that
does, refused or not, and so on (`ReturnType<typeof refused>`). The name of a module (`typeof b`, `import("./b.ts")`) is one of all that the
module exports. A file that adds to the global scope or to another module (`declare global`, `declare module "m"`, a file that is no module) is
always named, once the program has a result: a member that it adds to a type of the ES library is in no value, and a type can take it without
its name (`Error["extra"]`, `keyof Date`, an `infer`). Where the checker fails at a question, or a type is written in a way that the
front end does not know, every declaration file that was loaded is named. A file too many costs a line in the report. A
package that ships its types as sources (`"exports": "./index.ts"`) has no declaration file, and gives no entry. Its text names each package with its version and five of its files, and counts the
rest; the entry's `files` has them all (EL-COMP-013 §4). A file of the program itself (`own.d.ts`) is named like one of a package. The
types that the named ones name in turn are meant and not listed. Of a package that is installed twice with one version, TypeScript reads
one copy for both, so a value of the other can be outside its type.

*A value read after code outside (T-P6-302, CCR-EL-436, `packages/front/src/foreign-writes.ts`, `packages/front/src/foreign-reach.ts`).* The rules above judge what the
program writes and what it hands over. They say nothing of code outside the program that already holds a value: the caller that
passes `o` and `f` to an export can write `o.v` in `f`. The model holds `o` as the value the declaration got, so
`twice = (o, f) => { const a = o.v; f(); return o.v - a }` is 0 for every Lean `f`. Such code can run

- in a call of a function value whose body the program does not show, in a library member that calls one, in the handler of a port
  operation, in a `yield*`, and in a call of a function of the program that does one of these with what it is given;
- in any `await`, and between the end of an async function and the job that reads its answer;
- at any time after the declaration has answered, or handed over, a function or a computation that reads the value when it is run.

Every value the declaration reads after such a point, and that a name outside the declaration can reach, is one located `external`
assumption `a:unwritten.<name>.<n>`, at the first such read, one for each source (a parameter, `this`, the answer of a function the
program does not show, a caught value): no code outside the declaration writes it, or an object it holds, until the declaration has
read it for the last time. To answer the value, to pass it on and to iterate over it are reads of it. `readonly` changes nothing
(§2). There is no entry for

- a primitive, a function, an enum; a copy that holds only these (`{ ...o }`, `xs.slice()`);
- a value read only before the point, or got at that very point (`const c = f(); return c.v`);
- a value the declaration built and gave to no one (*What keeps a value*). Where it handed the value to a function, the entry of that
  call says that the function keeps none of it (*A supplied function*).

A call of a function literal is one such point, at the call: what `const g = () => f()` answers at one call is read after the point
when `g()` was called again since.
A literal calls the parameters of the function it is in, not the operands of its own call: a call of
`h = (f) => { const g = (n) => { f() }; g(1) }` is such a point when `h` is given code outside. Of a literal that another call made
(`const g = make(f)`), the parameters are taken to be code outside.

*A module constant.* The object of a module constant can be written from the end of the module's load on, so every read of it is one
after such a point. It has one entry, `a:unwritten.<constant>.<n>` at the constant, when code outside the program can reach it: its
module exports it (`export { c }` and a script file included), a refused declaration of its module uses it, or some use of it does
not keep it (*What keeps a value*). The note names one way, one with the fewest steps.

A client can also hand the constant to code of the program that writes what it is given (T-P6-441): `w(K)` with
`export const w = (o: { x: number }): void => { o.x = 2 }`, or a function that `w` gives back, or `K` inside another object, or a function
that gives `K`. Such code is refused (`TSL-E313`, `TSL-E314`), and so is every function that calls it, but nothing stops the client. So the
note has a second sentence, on the code of the program that is not verified: it is assumed not to write the constant either, or an object
it holds, and neither does a function it gives back. The sentence is on the write and not on a call, so it holds of every way to hand the
value over. It names each piece of such code that writes something, with file and line. The scan of the module state (§9, `TSL-E244`)
finds it, which reads every way to write: a parameter, another name of it, a closure, a member, a value of type `any`. Code that names the
constant itself has it refused. The writers of the constant's own module come first. The entry of the first constant names every writer;
a later one names ten and says which entry names the others.

Where code that is not verified hands the constant to a function of a package by the constant's name, a third sentence names the function and the package (T-P6-467): it is
assumed not to write the constant, or its code was read, with the version and the SHA-256 of the file. The package can still run code of the
program on it: a constant that such code could write is refused (EL-COMP-005 §2.1, *Code that nobody shows*). Where the constant holds only
primitives, the refusal names what the program can write instead: a copy at the place that hands it on (`[...K]`, `{ ...K }`, T-P6-511). A copy of a
constant that holds objects has the same objects in it, so none is named there and the constant stays refused. A literal under `Object.freeze` is
not refused `TSL-E244`, but its call has no translation (`TSL-E502`), so the message does not name it. Nothing is known of a library function by its name. A theorem about a declaration that reads the
constant lists the entry, as it reaches the constant. There is no entry for a constant that every use keeps: the program shows every
write of it, and refuses it. Nor for one that no type-valid code can write: a primitive, a `readonly` array of values that
cannot be written, a literal under `Object.freeze` all the way down. (A `readonly` tuple has one: the TSIR does not say which tuples
are.) A `readonly` property is no such promise, since TypeScript
assigns `{ readonly v: number }` to `{ v: number }`. That holds for code with types and no more: a text that a package runs calls `push` on a `readonly` array.
Where the program runs code that nobody read, `a:unread-code` says of each of these but the primitives and the frozen literals what is assumed (T-P6-521, EL-COMP-005 §2.1).

*A class of the program.* A class is an object too, and its members can be replaced: `m.C.make = () => 2` changes what
`read = () => C.make()` answers. A class of which the program has a static method, a method or a getter has one entry,
`a:unwritten.<class>.1`, when code outside can reach it (T-P6-466): no such code is assumed to write the class, its prototype or a class that
extends it. The entry has the second sentence of a constant, which names the refused code of the program that a client can hand the class to. A theorem
about a declaration that calls a member lists it, in any number of calls. Code outside reaches a class

- by its name: its module exports it, in any form, or is a script; a refused declaration or a refused member mentions it, or a refused member
  uses `this`; the module uses it as a value;
- through an instance, by `constructor`: one leaves the program (*What keeps a value*), in an answer, a call, a constant or a `throw`;
- through a class that extends it, which has it as its prototype; and a class is changed where one that it extends is.

A class that none of these reaches has no entry, and its members count as called by the program alone.

A construction `new C(…)` runs the constructor that the source shows, whatever was written: an imported name cannot be bound anew, and a derived
class has no construction in the model. The fields are defined on the instance, so nothing on the prototype changes them. Where the build
does not define class fields (`useDefineForClassFields` is off, or not known to be on), `this.v = v` is a write that a setter of `v` on the prototype gets: such a
construction has an entry of its own, `a:unwritten.<class>.constructor.<n>`.

The other objects that a client can write are refused where they are read, so they need no entry: a static field, a static getter, an enum, a namespace and
`instanceof` of a program's class (`TSL-E213`), a method of an instance (`TSL-E213`) unless a member of the class calls it, a property of a function and a function in an object literal
(`TSL-E214`; a constant has its entry). A `const enum` is no object.

*What keeps a value.* Code outside the program is held to reach an object unless every use of it is one of these:

- a read of a property or an element whose own type is a primitive, a test, a comparison, a place's index, or a statement that drops
  the value;
- an operand of a modelled built-in whose result shares nothing with it (`xs.length`, a copy of a list of primitives) and which hands
  it to no function, or only to functions of the program that keep it;
- an argument of a function of the program, or of a function literal, whose parameter is itself kept;
- a value bound to a local, stored in a new object, answered by a function, or held by a closure, where every use of that local, that
  object, the result of that call, or the answer of that closure keeps it.

Everything else gives the object away: an argument of a function the program does not show, an operand of a library call that no
model says anything about, a `throw`, the answer of a declaration that code outside can call, and a write into an object that another
name can reach. What a parameter can reach is found for each function, for all its calls, as the least set closed under these rules; a
function the program calls with a function of its own is judged with that function. What a function hands to a function it was given
leaves at every position, one past its own parameters included. So a use that no rule names makes an entry too many, and never a claim
with no entry.

The same default holds for what is followed: a local, or the variable of a `for...of`, is an object of the declaration, unless its value
is only what another name holds, a part of that, or the answer of code outside, which has its own entry. A caught value and a parameter
of a function literal are always held to be reachable.

Nothing is refused by this rule, and nothing is said of what happens when the assumption is broken: interleaving is not modelled.

## 10. Realm assumptions

Every verification report states the following realm assumptions verbatim:

> builtins unmodified, and no native code that is loaded into the process, whichever way it got in,
> changes them or a value of the program; no Proxies; no accessors/`valueOf` on data types; no
> cross-`await` shared mutable state; bounded recursion depth (no `RangeError` stack overflow);
> declared properties are own, enumerable data properties; a value typed `Date`, `Map`,
> `ReadonlyMap`, `Set` or `ReadonlySet` was made by the `Date`, `Map` or `Set` of this realm
> itself, not by a class that extends it and not by hand: its prototype is the one of that
> constructor, and it has no own member with the name of a built-in one, or with a well-known
> symbol as its key (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.isConcatSpreadable` and the
> others); an `Effect` from code that is not verified is as the library `effect` made it, with no member
> of its own in place of one that the library gives it, such as its iterator or its `value`; every
> local-time operation of a run reads one host time-zone offset function, which does not change
> during the run (e.g. `process.env.TZ` is not reassigned; Node 26 breaks this by itself where a
> zone changes its offset twice within 19 days: its answer in between can depend on the dates read
> before), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify; no text,
> list, `Map`, `Set` or `bigint` grows past the greatest size the JavaScript engine allows (no
> `RangeError` such as `Invalid string length`; a text has at most 536870888 UTF-16 code units in
> Node); the program runs in Node: its global object has the names that Node gives it, and none
> that only a browser has (e.g. `top` or `document.defaultView`).

Two of the ten are additionally enforced structurally where possible: a data type whose
declared member requires an accessor or exposes a `valueOf`/`toString`/`[Symbol.toPrimitive]`
coercion path is refused with `TSL-E310` (the model cannot observe the indirection), and so
is a call to a reflected realm operation (a catalogue row whose `facts.realm` is `refused`, T-BLT-05) — `Reflect.get`/`set`/`has`/`ownKeys`/
`defineProperty`/`setPrototypeOf`/`deleteProperty`, `Object.defineProperty`/
`defineProperties`/`setPrototypeOf`, and `new Proxy`/`Proxy.revocable` — whatever its operand
(a fresh temporary included: the refusal does not depend on R-ReceiverMutation's freshness
test). Both are recognised by resolved origin only (ADR-EL-005), never callee text, so a user
value shadowing a realm name (a local object called `Reflect`) is unaffected. A module-level
`let` or `var` that an async function which awaits uses is refused with `TSL-E308` (the
resumption order is not modeled in v0); every other value that another job can write and the function
reads after an `await` has a located entry (§9, *A value read after code outside*). The remaining assumptions are reported, not enforced.

**By whatever way a type reaches the member (T-P6-811).** The question is asked where a member becomes a field of a record (`types/naming.ts#fieldNameOf`), so it
holds for an interface, an instance of a generic type, each member of an intersection and of a union, and an interface that extends a class. A mapped type
(`Pick<C, "x">`, `Readonly<C>`) makes a new property of a getter, whose declaration is still the getter: it is refused too. A mapped type that leaves the getter out
(`Omit<C, "x">`) is accepted. One that only names the key (`Record<keyof C, number>`) says no more than `{ readonly x: number }`: for a value of it the realm
assumption stands, and a value of the type `C` is not taken for one (`TSL-E512`). A `#` member of a class is no field either (`TSL-E107`).

**A class with a getter (T-P6-813).** A class of the program that the lowering admits is the record of its fields, and its getters are none of them: where it stands alone,
as a member of a union with a tag, and as a member of an intersection. So the record does not say all that JavaScript finds at the value: a read of the getter by its name is refused
`TSL-E310` through each of them, a pattern and a fixed key that name it `TSL-E214`, and a conversion to a type with an optional field of its name `TSL-E305` (§6). A generic function
whose constraint has the name reads the member of the constraint; for a union or an intersection the translator refuses it, `TSL-E500`, and a conversion to a type that
requires the field `TSL-E512`. Where a subclass gives an abstract getter its value with a field, the object has the field, and so has the record. A getter that implements an abstract field is refused. A
getter that is the tag of the union is refused, and so is one whose name another member of the intersection declares (`C & { readonly x: number }`): that member says that the
value has a field `x`. An interface or an object type with a getter has no class that says what its value holds, and stays refused.

**Native code.** A native library has the whole memory of the process. Where the source shows that the program loads one, EL-COMP-005 §2.1
says what that means for its state. One that arrives by data from outside, such as the key `clientCertEngine` of a JSON text that is put
into the options of an `https.Agent`, is seen in no source. Nothing is refused for it and no entry names the place: the first assumption
excludes it for the whole run.

**Built-ins that the project changes (T-P6-490).** The first assumption, "builtins unmodified", is for what the source of the project
does not show. Where a file of the project shows a write to a built-in, each declaration that uses it is refused `TSL-E244`, and every
user of that one `TSL-E217`; the message names the file and the line of the write,
and where the project hands the built-in on, if the write is to a value that can be it. It does not matter whether the writing code is
extracted, or whether anybody seems to call it.

- *A write* is an assignment, an update, a `delete`, a store by a pattern or the head of a loop, or a call that writes its operand by the
  catalogue (`Object.assign`, `Object.defineProperty`, `Reflect.set`, `push` of a prototype, …), whose target is a namespace object
  (`Math`), a constructor, a prototype or the global object. A script that declares a global name again writes it too.
- *Where the checker fails to answer* a question about code of the project, that code counts as a write to every member that also puts code there.
- *The target* is known by origin (ADR-EL-005), never by its spelling, and is followed through names, patterns, parameters and results
  of functions of the project, conditionals, and the members that lead from one built-in object to another.
- *The member* is known where the source writes its name: a literal, a `const` that holds one, a symbol of `Symbol`. Any other key counts
  for every member, and so does a new prototype of the object.
- *Every other use counts.* A namespace object, a prototype or the global object that is used as a value counts as written in every
  member, except for what is known to do no harm:
  - a member read or called under its name. The call of a member that the library does not have hands the object on as `this`, and
    counts. (Not for the global object: what the project puts there is seen where it is put.) A tag before a text and a decorator are calls too.
  - a comparison, a test, a conversion to text, `extends`, a loop over it, a spread of its members; a name, a pattern, a parameter or a
    result that is followed. The result of an `async` function or a generator is not.
  - an argument or the `this` of a built-in that answers a primitive, writes nothing and gets nothing beside it but primitives and lists
    of them, which the source shows; and those of `Object` and `Reflect` that do not change it, do not keep it, and do not return it, anything that inherits from it or
    anything that reaches it: `keys`, `getOwnPropertyNames`, `getOwnPropertySymbols`, `ownKeys` give its names, and `is`, `has`, `hasOwn`,
    `isExtensible`, `isFrozen`, `isSealed` yes or no. `values`, `entries`, a source of `assign` and a spread copy what a loop finds: nothing of the
    language, but for the global object, whose `global` is itself; there they count. `Object.create(X)` and `Object.setPrototypeOf(o, X)` count,
    but for a prototype X: what an object gets from one, `constructor` and `__proto__`, is asked of every value.
- *A constructor* goes to a list, a field or a function in order to be called, so there it has only *escaped*. A write to a value whose
  type names a constructor counts for that one. A write of the member `m` to any value that the source does not show (a literal, a class, a
  `const` that holds one) counts for each constructor that has escaped and has `m`, whatever the type of the value says; `C.prototype` of such a
  value is the prototype of each. A store `o[k] = v` to such a value under a key that nobody knows counts for none: neither the object nor the member is
  seen, so it is a write whose target the source does not show (below). A function of the library that writes such a member (`Object.defineProperty`
  that is handed on) counts for all.
- *An unknown prototype.* `Object.getPrototypeOf(o)`, `o.__proto__` and `o.constructor`, in any form, are a prototype that nobody
  knows, whatever the type of `o` says: `new C()` can get another prototype, and the constructor of `C` can return any object. What is written there counts for
  this member of every built-in, and an unknown prototype that is handed on, for every member of every one. Where the source shows that
  `new C()` made `o`, with `C` a class of the program, they are of the program. The object can have got another prototype, so such a write is still one whose
  target is not shown (below): it refuses nothing, and the assumption has it.
- *An unknown key*, that of a `for…in` too, can be `__proto__`, `constructor` or `prototype` where the object is a value of the library. An object of the project
  is taken to hold data under it: that no key holds `"__proto__"` at run time is an assumption (see "A type is no evidence"). (`o[k].includes = f`, where nobody knows the
  type of `o[k]`, counts for `includes` of every built-in.)
- *Code on a built-in object* can get any object. The language calls what stands there for an operator, a template, `await`, a loop, a pattern or
  `Symbol.species`, and the project hands to it what it hands to the built-in. So where the project puts anything but a primitive on a prototype, a
  constructor, a namespace object or the global object, under any key, a symbol too, replaces the prototype of one, or hands on a prototype,
  every built-in object has escaped, whatever the stored code does and also where it is a built-in itself (`Math.max = Object.prototype.valueOf`
  gives `Math`). From then on no type of a value is believed where something is written to it, and no name of a built-in object that got another value, and a value that nobody knows can be the global
  object (`v.Math.abs = f`). `Function` makes code out of a text, so all module state that such code can reach is refused as for code built at run
  time (EL-COMP-005 §2.1). A constant that nothing exports can be reached too, where a statement or a declaration that names it uses a changed
  built-in: `L.includes(3)` hands `L` to what stands there now. The source has to show the primitive (a literal, an operator, a `const` that holds one); a type can say so of a
  function. An accessor is code. A `delete` stores nothing. In a script each top-level function and `var` is a
  member of the global object, and counts unless the source shows a primitive, a list, an object, or a function without `this`, `super` and `eval`.
  Two stores are no code on a built-in object:
  - a name of the global object that gets its own value back, directly or through one `const` (`const M = Map; globalThis.Map = undefined;
    globalThis.Map = M`). That the name was changed counts all the same;
  - a member of a namespace object that gets its own value back, `Intl.X = Intl.X`, directly or through one `const` (tests do this). The source
    has to name the object and the member at both places. A name that every object inherits counts: the store would make a new member of it. So
    does a member of a constructor or a prototype, which can be inherited without being in a list.
- Ways to a prototype without its name count too: `valueOf()` of one, `__lookupGetter__("__proto__")`, the description of `prototype` or of
  `__proto__`, `super.prototype`, and `new.target.prototype`, which is that of any constructor that has escaped (`Reflect.construct`). A
  prototype given to `Object.setPrototypeOf(o, p)` is not changed. With `o.__proto__ = p` it is handed on: `o` can have a setter or a field of that name.
- *A module of the project* used as an object, in any other way than `m.name`, hands on each built-in object that an exported name of
  the project holds.
- *The objects of Node's global object* (`URL`, `TextDecoder`, `Buffer`, `console`, …; T-P6-533) are followed in the same way, from their name, from an import of the module
  that exports them (`URL` of `node:url`), and from a member with such a name that nothing of the project declares (`require("node:url").URL`; a declaration file and a
  `declare` say what others give). A class of the project with the name is another one, and a member that a type of the project declares
  (`interface Deps { console: Log }`) can be one: a write there is one whose target the source does not show. What is said of a constructor holds for all of them, those
  that are none too: one that goes to a list, a field or a package has escaped, and then a write to a value
  that it fits counts where it has the member. One rule is another: given to a package (`new Logger(console)`, `patch(URL)`), it has no entry that names the package, and does not count as
  written. A package has these objects without being given one, and that it leaves them alone is the first assumption, as for the built-ins. Such a write refuses no user of the member, for none is extracted, but all module state, as EL-COMP-005 §2.1 says. A write to an unknown prototype
  can be one to theirs, and counts in the same way. One whose target the source does not show can be too, whatever member it names but an index
  and `length`, and is an assumption of each declaration that holds or reads module state (below).
- *A use* is the member by its name, where the receiver can have it (a member of `Object.prototype` or `Function.prototype`: any
  receiver); a member under a key that nobody knows; a function of a package, which may call any built-in; and, for a member that the language or
  another built-in reads without a name (every symbol and index, `next`, `then`, `toString`, `join`, `constructor`, `exec`, …;
  `READ_UNNAMED`), each piece of syntax that iterates, converts or awaits, and each call of a built-in that gets or runs on more than
  primitives. A member that the project adds under a name nobody reads refuses nothing.
- *A key that the source does not show* can be every name, whatever type it has (T-P6-692): `string`, a type parameter with or without a constraint, `keyof T`,
  `T["k"]`, a conditional or a template type, an enum, a symbol, and `"JSON"` too, which a cast or a caller can claim. Two types are believed. A number names no
  member but an index. And `Math[method](x)` with a `method` of the type `"floor" | "ceil"` is a use of these two and no change of `Math`, where each argument
  and the result are primitives by their types. A claimed name does no harm there: no member that `Math` has or inherits changes anything when it gets
  primitives alone (`constructor` makes a new object, `__defineGetter__` throws). `valueOf` gives `Math` itself, as a number: who writes to it needs a
  second cast, and one at the call is seen.
- *A constructor under `Symbol.species`* is that constructor (`Array[Symbol.species] === Array`).
- *A member that can be missing* from its object is asked of the object's prototype, so where the changed member is not known, reading one
  that the types let be `undefined` (`p?.a`, `xs[0]`) is a use too (T-P6-646). Of a change of a namespace object (`Math`, `JSON`, `Reflect`, `Atomics`,
  `Intl`, `WebAssembly`) it is one only where another object of the program can inherit from that object: where the namespace object, or the global object
  that holds it, goes where nobody follows it or gets another prototype, where something reads a member of it that the library does not have, or where
  the project puts code on a built-in object, which can get it as `this`. Its own functions keep nothing of it, so `Math[k](x)` with an `x` that is a primitive by its type is a
  change of `Math` and makes it no prototype (with a function, `__defineGetter__` puts code on it); the result can be `Math` itself (`valueOf`) and is
  followed. A constructor is asked always: `class S extends Array` reads `S.a` from `Array`.
- *An object can inherit from a changed built-in object* whatever its type says: `Object.create(Math)` is an `any` (T-P6-653). A read through it is `o[k]` or
  `k in o` where the key can be the changed member, and, where that member is not known, `o.a` for an `a` that the library does not declare.
  - *A base* is the first argument of `Object.create`, the second of `setPrototypeOf`, what a class extends, and what is written to a `prototype` or a
    `__proto__`, by `Object.assign` too, with a shorthand or a constant. It does no harm only where the source shows `null`, or an object or a class of the program, whose own base is
    read at its place.
  - Where the source shows an object of the library, `new Map()` and `[]` too, that object, and each one that the library's declarations give as a base of
    it (`Error` for `DOMException`, `Blob` for `File`), is inherited from, and such a read is refused if one of them is changed. A class over a constructor inherits
    from its prototype too.
  - Any other base can be each built-in object, and a place that can give an object a base is asked from the safe side too: it can be any base, unless its form is
    one of these. A function of `Object` or `Reflect` that gives none (`Object.keys`; `GIVES_NO_BASE` in `built-in-writes.ts` lists them). `Object.assign` and `defineProperties` with
    a literal, or a constant that holds one, whose written names are neither `prototype` nor `__proto__`. `defineProperty` and `set` with a known key that is neither. A store
    under a known key that is neither, under a number, or of a primitive. So `Object` or `Reflect` as a value, a function of them that is handed on or stands under a key that nobody
    knows, a spread, a parameter, and `F[k] = p` give an entry.
  - A function that neither the source nor its type shows (`any`, `Function`, what comes out of such a value) can be `Object.create`: a call that gives it anything but primitives
    is such a place, also through `call`, `apply` and `Reflect.apply`, or where a function of the library gets it as a callback. So is `constructor` as a value: `{}.constructor` is `Object`.
  - *Limit.* What is a primitive is read from its type. A value under a false type (`const v: number = new Map() as any; F[k] = v`) counts as one, and no entry says so.
  - No type says what the global object holds, nor what a `constructor` is: `const g: { Object: … } = globalThis as any`. So the global object as a value (`globalThis`, `window`,
    `self`, `global`, `this` of a script), and a pattern that takes `constructor` out, are such places whatever type stands there, and so is `create` or the like read out of
    `x.constructor` or of `globalThis.Object` under a type of the program. A read by a known name of the library's own type (`globalThis.Math.abs`, `x.constructor.name`) is none (T-P6-664).
  - *Limit.* A `constructor` that is read under a key that nobody knows, with a type of the program (`const o: Record<string, { create: … }>`; `o[k].create(p)`), or that a pattern takes so (`const { [k]: c } = o`; `c.create(p)`), is taken for data of
    the program. No entry says so.
  - An object of the program can inherit from a built-in object that goes out of sight too, as the global object with all its members does. Such a read has an entry (below).
  - `class E extends Error` with `Error.stackTraceLimit = 10`: where only classes of the program inherit from the changed constructor, and these are only called with `new`,
    extended, asked for with `instanceof` or read, a read has the entry and is not refused for what inherits.
  - An object that is itself a built-in one under a false type (`const o: any = new Map()`) is not asked for: that a member which a type declares is the object's own is an assumption of
    each program, `a:realm.6`, and `o[k]` has the entry of a key that nobody knows.

**Where the program runs.** The program runs in Node, and the report says so (the tenth assumption, `a:realm.10`, T-P6-514). The global object has the names that Node gives it: `globalThis`, `global`, and `window` or
`self` where a library declares them. What a browser has beside them (`document.defaultView`, `top`, `parent`, `frames`) is none of it (PRD §9.2).
"All files of the project" are those of EL-COMP-005 §2.1; a file that no other one imports is among them, since it can be the entry of the program.

**A type is no evidence.** A value that was `any` in between can have any type, also in a program that the checker accepts
(`const p: Date = new Map([["a", Number]]).get("a") as any`). So the type of a value is no reason to say that a write does not reach a built-in:
a function that gets a prototype, a namespace object or the global object is one of the library only where the source names it, an argument is a primitive only where the source shows it, and a member that is
written under its name counts as above. What nobody sees to reach a built-in refuses nothing, and is an assumption:

**A write whose target the source does not show.** A write is silent only where the source shows that the program has made its target: a literal,
`new` of a class of the project whose base is one too, a new list or `Map`, followed through constants, and through locals that nothing else
writes. One module answers that for every rule (`shown-value.ts`), and what it does not show counts: a parameter, a value of a package, what a
library function or `super()` returned, a value out of a container under an unknown key, a cast, an exported variable. In `t[a][b] = v` the target is
not shown. Such a write is

- a store, an update, a `delete`, a pattern or the head of a loop that stores; a call of a library function that writes to what it gets
  (`Object.assign`, `Reflect.set`, …) or to what it is called on (`push`, `sort`, `__defineGetter__`, …), directly, by `call` or `apply`, or by such
  a member of a value that the source does not show;
- such a function out of an object that the program has made, where the source does not show whose function it is: who made an object says nothing of what it
  inherits. That is so for a class with a base that is not one of the program, unless the class writes the member with a value (`declare static` is no such
  member); for a literal that does not write the member itself and has a `__proto__`, or can have got a prototype or a member later; and for `push` and its
  likes of a list that are called on another object. `constructor` of such a literal can be `Function`;
- such a function handed on, and any member taken out under a key that nobody knows and handed on, or called with arguments: it can be such a function.
  It is not handed on where the value ends: in an operator or a test, where a member of it is read by name, as an argument of a function of `Math` or of
  `String`, `Number`, `Boolean`, `parseInt` and their likes, as what the callback of `filter`, `some`, `every` or a `find` gives, and in a variable or the
  parameter of an arrow function whose every use is such a place. Where the project puts code on a built-in object a conversion can run it, and none of this holds;
- what the language writes for the program: a field of a class whose base is not shown to give a new object; the results of `Array.from`, `Array.of`
  and the methods of a list, which go into what a constructor gives, so a constructor that returns a value that is not shown, `Array.from` called on or
  handed to another object, a `Proxy`, and `Symbol.species` or a static member under a key that nobody knows;
- a store of anything but a primitive to a list or a class that the program has made, where the member is, or can be, `constructor` or `__proto__`: those
  decide where the language writes;
- code made out of a text: `Function`, `eval`, `import()` of a `data:` URL or of a name that nobody knows, and the `constructor` of a value that can be a function.

The shown writes to a built-in object from which something can inherit out of sight belong to the same assumption, with a sentence and a list of their own (T-P6-653).

All of them are one assumption of the program, `a:realm.1.unshown`. It names the
places, those that reach most declarations first, with their number, and the keys that are a number by their type alone: `Number(i)` around such a key shows that it is
the name of no prototype. The places are its text and not its id, so a line that moves changes no id. Each declaration that uses, itself or through a constant, a member that
would be changed if the target were one of the library rests on it; so does each that holds or reads module state which code put there could write.
It says so in an entry of its own, `a:realm.1.<name>.unshown`: what it uses, and where. A key that is shown to be a number changes an index, and only what reads one has the assumption. A function of a
package that gets an object and writes to it is not followed: that packages leave the built-ins alone is the first assumption.

**A write of an export that is shown, and still only assumed away (T-P6-609).** Three ways to write the object with the exports of a CommonJS file (EL-COMP-005 §2.1)
are not followed, though one can read them in the source. The export keeps its value under `a:unwritten.<name>.<n>`. The entry is true, for it says that no code writes the
member, and it names the place where the object goes, so whoever reads the claim finds the write:

- another object in the place of a built-in one: `(globalThis as any).Object = { keys: … }`, and then `Object.keys(r)`;
- a field of a class whose base returns its argument: `class C extends B { x = 7 }`, and then `new C(r)`;
- an accessor that `Reflect.get(C.prototype, "q", r)` runs with the object as its `this`.

**A constructor given to a package** (`expect(x).toBeInstanceOf(Date)`) is assumed not to be changed there. A package reaches `Date` without
being given it, so this is no new power, but the project shows the place: each declaration that uses the constructor has an assumption
`a:realm.1.<name>.<constructor>.<package>` of its own, which names both and the line. There is none where the package declares the parameter as a
function or a class, which is there to be called. If the package gives a value back that the project uses, or gets a function beside it, the
constructor has escaped too. A namespace object, a prototype or the global object given to a package counts as written.
The code of a package is not read, also where its types are TypeScript source: that need not be the code that runs. So a function of a package is never
followed, and what a `const` of a package holds is not known.

What stays with the first assumption: a write in the code of a package, which can also get the global object as the `this` of a function that it
puts there. A write in a file that no source file imports is no exception: such a file can be the entry of the program.
A record field with the name of an `Object.prototype` member (ECMA-262 §20.1.3 and §B.2.2:
`constructor`, `hasOwnProperty`, `toString`, `__proto__`, …) that is optional or admits
`undefined` is refused with `TSL-E310` too (T-P6-144, T-P6-147). A value without its own field
flows into the type, the model holds `none` for it, and a read in JavaScript answers the
inherited member. The rule holds for the field of an interface, a class, an object type, a
variant of a union and an intersection; the field of an intersection is the merged one, so one
member that requires it, without `undefined`, makes it the object's own. A required field that
does not admit `undefined` is mapped.

> Counterexample: JS prints `false`; a model that reads the field as absent prints `true`.
>
> ```ts
> type C = { readonly a: number } & { readonly hasOwnProperty?: (k: string) => boolean }
> const w = (c: C): boolean => c.hasOwnProperty === undefined
> console.log(w({ a: 1 })) // JS: false
> ```

*An object without a prototype* (T-P6-423). The model holds a plain object with string keys, and an ordinary
object typed `unknown`, as one whose prototype is `Object.prototype`, so `"toString" in v` is `true` of it.
A built-in whose catalogue row has `facts.nullPrototype` makes an object without one: `Object.groupBy`
(ECMA-262 §20.1.2.11, OrdinaryObjectCreate(null)). The declaration that calls it is refused with `TSL-E214`,
at the call, where that object can get to an `in` of an `unknown` value anywhere in the program
(`packages/front/src/no-prototype.ts`). The ways are over-approximated: a value has what any part of it
has, and what is given to a call that shows no body can come back from any other. A function handed to a
built-in is kept, and can be called later from anywhere (T-P6-440): by `push`, `Map.set`, `concat`, a promise, a
lazy helper of an iterator, or as the seed of a `reduce`. It is not kept only where the catalogue says that the
member calls the function at that place while its own call runs, and neither keeps it nor hands it on (`facts.onlyCalls`: `map`,
`filter`, `some`, `sort`, `Array.from`, …); a member without that mark keeps it. What such a callback answers is a value
like any other, the functions in it included. A value whose type can
hold neither such an object nor an `unknown` value stops the way. A group by a union of names is a record: it
stops the way, and the translator refuses to make a plain object or an `unknown` of it (`TSL-E512`). So the result read by key or through
`Object.entries`, answered, asked with `Object.hasOwn` or copied by `Object.fromEntries(Object.entries(g))` is
admitted. The other ways to such an object in a program are refused before this rule: `Object.create`
(`TSL-E100`), `Object.setPrototypeOf` (`TSL-E310`), `{ __proto__: null }` (`TSL-E214`), the groups of a match
(`TSL-E247`) and a module namespace (`TSL-E213`). An object that comes from code that is not
verified, a refused function of the program included, is assumed, not refused (below).

> Counterexample: JS prints `false`; the model proves `true`.
>
> ```ts
> const f = (xs: readonly number[]): boolean => {
>   const v: unknown = Object.groupBy(xs, (): string => "a")
>   return typeof v === "object" && v !== null && "toString" in v
> }
> console.log(f([1])) // JS: false
> ```

> Counterexample (T-P6-440): JS prints `false`; the model proves that it is never `false`.
>
> ```ts
> const g = (xs: readonly number[]): boolean => {
>   const fs: (() => Partial<Record<string, readonly number[]>>)[] = []
>   fs.push(() => Object.groupBy(xs, () => "a"))
>   const f = fs[0]
>   if (f === undefined) return true
>   const v: unknown = f()
>   return typeof v === "object" && v !== null && "toString" in v
> }
> console.log(g([1])) // JS: false
> ```

*The prototype of a value from outside* (T-P6-421). What comes into the program can have any prototype:
`"toString" in Object.create(null)` is `false`, and `"x" in Object.create({ x: 1 })` is `true`, where the model answers for the
own keys and those of `Object.prototype`. A read by key of a dictionary, `d[k]` or `d.x`, goes on to the prototype too
(T-P6-432): `d["x"]` is `1` for `Object.create({ x: 1 })`, where the model reads the own keys and answers `undefined`. So each
value from outside that can get to an `in` of an `unknown` value or to a read by key of a dictionary, on the ways
above, has one `external` assumption, `a:prototype.<name>.<n>`, of the declaration `<name>` it comes into: one entry
for the value, however many questions it gets to. The note names the value and each question, and says what is assumed of
every plain object in the value, however deep. For either question that is also that no own key of it is hidden (T-P6-839, below).

- for an `in`, that it has exactly `Object.prototype` as its prototype, and that `Object.prototype` has its standard members
  only. An object without a prototype breaks it, and so does one whose prototype has keys;
- for a read by key, that it gets no key from its prototype. A prototype with keys breaks it. An object without a
  prototype does not: a key it does not own is `undefined` in Node as in the model.

A read by key asks nothing of the prototype, and does not count, where

- the key is written in the program and is a name of `Object.prototype` (`d["toString"]`): Node gives the inherited member of
  every ordinary object, and the model stops, so that no answer of it is proven, and a theorem that rests on
  the stop has the boundary `stop-unseen` (EL-COMP-013 §3);
- the key is an own key of the same dictionary: the key of an entry of `Object.entries(d)` or an element of `Object.keys(d)` (T-P6-786),
  in a `for…of` over it or in the callback of an array method on it, where neither `d` nor the entry or the element is given another
  value. The list is the call itself: one that is kept in a variable, sorted, filtered or joined first is not followed, nor is a key
  that is changed or has another name.

A value comes from outside as

- a parameter of a function of the program, also of one that no code outside can reach (T-P6-839): a theorem about it speaks of every
  value of the type. The parameter of a callback of a built-in that only calls it (`facts.onlyCalls`, above) is not
  one: what the built-in hands it is known. That of a function which `push` or `Map.set` keeps is one (T-P6-440);
- what a call that shows no body answers: a function the program is given, a function of a package, an
  operation of a port, and a built-in that calls such a function;
- a constant of a library.

A call of Effect that has a model (EL-COMP-011 §4: `succeed`, `fail`, `sync`, `map`, `flatMap`, `catch`, `catchTag`, `result`, `option`,
`all`, `gen`) shows what it does (T-P6-432): the computation it answers holds what the operands hold and what their
functions answer, and nothing else. So it is no value from outside, and it hands what it holds to the functions of that call
only. `succeed` and `fail` hold a function that they are given: it is kept, as by `push` (`onlyCalls` of `EFFECT_ROWS`). A computation holds what it gives and what it fails with; `yield*` gives the first, and the block around it fails with
the second. A port is no such call: what it holds, and what its operations answer, comes from outside.

A dictionary (`Record<string, number>`) counts, as it becomes a value typed `unknown` where it is handed to
one. What `JSON.parse` answers, and what the program builds, does not. An instance of a class, a function, a
`Date`, a `Map` and a record never become a plain object of the model: the translator refuses to widen
one (`TSL-E512`), and the model holds one from outside as `TsLean.Unknown.other`, of which `in` is a model failure.

No other question that the subset admits of an `unknown` value depends on the prototype: `typeof`, `===` with
`null` or `undefined`, `Array.isArray`, `Object.hasOwn`, `Object.keys`, `Object.values` and `includes`. The last three
questions about keys depend on own keys that the model does not hold (below). `for…in`, a
spread, `==`, `String(v)`, a template literal, `instanceof` and `JSON.stringify` of one are refused.

> Counterexample: JS prints `false`; the model proves `true` of the empty object.
>
> ```ts
> const g = (d: Readonly<Record<string, unknown>>): boolean => {
>   const v: unknown = d
>   return typeof v === "object" && v !== null && "toString" in v
> }
> console.log(g(Object.create(null))) // JS: false; the caller breaks a:prototype.g.1
> ```

> Counterexample: JS prints `1`; the model proves `0` of a dictionary without own keys.
>
> ```ts
> const h = (d: Readonly<Record<string, number>>): number => d["x"] ?? 0
> console.log(h(Object.create({ x: 1 }))) // JS: 1; the caller breaks a:prototype.h.1
> ```

*Own keys that the model does not hold* (T-P6-839). The model holds a list as its elements, and a plain object as the keys
that `Object.keys` gives. Node has values with more:

- a list with further own keys: a match, `"a".match(/a/)`, has `index`, `input` and `groups` (RegExpBuiltinExec, ECMA-262 §22.2.7.2);
- an object with a hidden key, one that is not enumerable: `Object.defineProperty({}, "k", { value: 2 })`.

TypeScript takes the first for a `readonly string[]` and the second for a `Record<string, number>`, so no cast is needed.
`Object.keys` and `Object.values` of an `unknown` tell the first from the list of its elements, and `Object.hasOwn` tells both. `in` finds a
hidden key of an object, and so does a read by key of a dictionary; at the `in` of a list the model stops, so no answer of it is
proven, and a theorem that rests on the stop has the boundary `stop-unseen` (EL-COMP-013 §3).

*What the program makes is refused* (`TSL-E214`, at the call, `packages/front/src/own-keys.ts`): the result of `exec`, each list of
`matchAll`, and the result of `match` unless its regular expression is written there with `g`, where that list can get to one of these three
questions of an `unknown` (`keys`, `values`, `hasOwn`) anywhere in the program. The ways are those of an object without a prototype (above), followed for lists: what a
list is stored in, answered from, captured by, thrown as or handed to has it, in every module. `[...m]` is another list, with the elements of `m`
alone, and stops the way; so does a text out of it. A match that is read by index, by `length` or by a method of lists, or answered,
is admitted. An accepted program makes no other such value: a tagged template (`TSL-E104`), `Object.assign` on a list (`TSL-E230`),
a write of a further key (`TSL-E314`), `Object.defineProperty` and `defineProperties` (`TSL-E310`), `Object.create` (`TSL-E100`), a class that extends
`Array` (`TSL-E121`), `structuredClone` (`TSL-E213`) and the groups of a match (`TSL-E247`) are refused, and an error never becomes an `unknown` of the
model (`TSL-E512`). What a package answers is a value from outside.

*What comes from outside is assumed.* Each value from outside, as above, that can get to such a question has one `external`
assumption, `a:own-keys.<name>.<n>`, of the declaration `<name>` it comes into. It says that no list in the value, however deep, has an own key
but its elements and `length`, and, where `Object.hasOwn` asks, that no plain object in it has a hidden key. That of an `in` and of a
read by key is in `a:prototype.<name>.<n>`. A list that is handed in as `[...xs]` has no entry, nor has a dictionary that `Object.keys`, `values` or
`entries` asks: a hidden key is in none of them. A list with a member of its own in the place of a built-in one is in `c:callers` (EL-COMP-013 §4).

> Counterexample: JS prints `4`; the model proved `1`, with no caller to break an assumption.
>
> ```ts
> const keyCount = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)
> const ofMatch = (): number => keyCount("a".match(/a/)) // TSL-E214
> console.log(ofMatch()) // JS: 4
> ```

> Counterexample: JS prints `4`; the model proves `1` of every list with one element.
>
> ```ts
> const typedKeys = (xs: readonly string[]): number => keyCount(xs)
> console.log(typedKeys("a".match(/a/) ?? [])) // JS: 4; the caller breaks a:own-keys.typedKeys.1
> ```

*A hidden `then`* (T-P6-844). Node asks the object that an async function gives back for a member `then`, its own or an inherited one, and calls it
(Promise Resolve Functions, ECMA-262 §27.2.1.3.2). What that `then` hands on is the result; one that hands on nothing makes the call never
end. In the model the result is the object. TypeScript takes an object with a further member for its type, so it does not show one. The result of an async
function is the only such place in an accepted program: an `await` of anything but a call, `Promise.resolve`, `p.then(…)`, `new Promise` and
`for await` are refused (EL-COMP-011 §11). Node asks the object itself only, not one in a list or in a field of it, and a `then` that is no function is left alone.

*What the program makes is refused* (`TSL-E407`, `packages/front/src/hidden-then.ts`) in a program where an async function can give back an
object that is not in sight. In sight is only what this list names: a primitive; a list, a function, an object, `new` of a class of the program and a container that a
built-in makes, each made by the function itself with no `then` that can be called; and a local that holds one of them, is not written to, and is handed to nobody. A spread, the result of another function
or of an `await`, and a value read out of something are not. Nor is `new` of a class with a method or
an accessor `then`, its own, an inherited one or a refused one: the fields of the object do not show it. An async function that is not in the accepted program counts too, whatever it
gives back: one that is refused, one inside another function, a method. The refusal names the async function and its `return`. An object
with a member `then`, a class with a method or an accessor of that name, and a dictionary made by `Object.fromEntries` that has the key `then`, or may have it
since a key is not known there, are refused where they are made. So is each declaration with a value whose type shows such an object. Whether the
object gets to an async function is not asked. Admitted are the types whose values can never be called: number, text, boolean,
`bigint`, `null`, `undefined`, lists and tuples; also a record, a union of records, a `Map`, a `Set` and a dictionary, since no function of the program has such a type
(`TSL-E305`). Any other type, one that a later version adds too, counts as one that can be called. So does `void`:
a caller's `() => void` can give back a function or an object.

*What comes from outside is assumed.* Each `return` of an async function that can give back an object has one `external` assumption,
`a:then.<name>.<n>`, unless the value is in sight, as above. It says that the object has no member `then` that can be called, of its
own or inherited. A copy, `{ ...o }`, has the members of `o`. An object that the program made and then gave to a function has the entry: that function can
add a `then` without a cast. So has the result of an `await`, for Node asks again at the next `return`, and a getter can answer otherwise then. A
constant of a module has it, since every importer gets the object.

> Counterexample: JS gives `2`; the model proves `o.n`.
>
> ```ts
> const give = async (o: { readonly n: number }): Promise<{ readonly n: number }> => o
> const wide = { n: 1, then: (k: (v: { n: number }) => void) => k({ n: 2 }) } // TSL-E407 where the program makes it
> console.log((await give(wide)).n) // JS: 2; the caller breaks a:then.give.1
> ```

Every TSIR module carries the ten as `realm` assumptions `a:realm.1`…`a:realm.10` (T-P3-08,
T-P3-11, T-P6-52, T-P6-54, T-P6-322, T-P6-514); the structural refusals are T-P3-12/T-BUG-05 (`TSL-E310`) and P5-05 (`TSL-E308`).

The sixth (human gate H-12, option b) is about how a DECLARED property is stored, not about which
keys exist: a value may still carry excess own keys (§6). It also excludes, at the program's
boundary, a value of a record type whose runtime kind is not an object record (an array, a string,
a `Map`, a function passed where a record is declared: their `length`, `size`, `name` are not own
enumerable data properties); inside verified code such a flow is refused (§6, T-P3-15). It is what a first-position spread over
a non-exact value relies on (§6), and what a run-time test of a union with a record member relies on (§6, *The record
member of a union*, T-P6-108): there it excludes a function or a `Date` that holds the record's fields as its own
enumerable properties too. So does every question about the kind of a value (§6, *The kind of a value*, T-P6-843), of a list, a dictionary, a `Map`, a `Set` or a `Date` as well. Each declaration that relies on it names it in its own located
`a:realm.6.<name>.<n>` assumption. The input it excludes, and the only kind on which such a spread
and its model differ, is a value whose declared field is inherited or non-enumerable. In Node:

> ```ts
> const rule = Object.create({ effect: "Deny" }, { condition: { value: leaf, enumerable: true } })
> simplify({ _tag: "Rules", rules: [rule], combining: "FirstApplicable" }).rules[0].effect // undefined; the model keeps "Deny"
> ```

`withStoredReceipt(Object.create({ charges: [c] }, …)).charges` is `undefined` likewise. A class
instance's methods are prototype properties, but v0 admits no class types other than the data
classes of the Effect adapter. Their declared fields are own, enumerable data properties with one
exception the verified subset itself produces, not a hostile realm: an Error-derived one
(`Data.TaggedError`, `Schema.TaggedError`) holds a declared `message` or `cause` as an own
NON-enumerable data property (the `Error` constructor, ECMA-262 §20.5.1.1 and §20.5.8.1) and
`stack` as a non-enumerable accessor. The adapter maps such a class to a record, so its instance
flows structurally into any record declaring those names (Node: with
`class F extends Schema.TaggedError<F>()("F", { message: Schema.String }) {}` and
`const v: { _tag: string; message: string } = new F({ message: "m" })`, `v.message` is `"m"` but
`{ ...v }.message` is `undefined`). Assumption 6 is therefore never credited for those three names:
§6 condition 3 refuses a spread that would copy one (review of T-P3-11).

The fifth is about the stack, which the model does not have. A program that fills it ends in Node with a
`RangeError`, and nobody takes that for an answer, so the module-wide entry is enough. It is not enough where a
`try` makes a result of the error: `f(1e6)` is `-5` for `try { return down(n) } catch { return -5 }`, and the
model gives what `down` would. Each such `try` has a located entry `a:realm.5.<name>.<n>` at the call, and a
record in `realmReliances` (`caughtOverflows`, `packages/front/src/caught-overflow.ts`; T-P6-312). It is a `try` with
a `catch`, or with a `finally` that always leaves, and

- a function that its body calls or mentions can lead to one that calls itself, or
- its function is one that calls itself, or can be called from one, and the body calls anything or walks a
  list with `for...of`, which calls the iterator of the list.

A local that can hold a function leads to what each value that it is given names: `const g = down`,
`const g = (k) => down(k)`, a list of functions. So it does to what a call puts into it: `l.push(down)`, also
`unshift` and `splice`, and `m.set("a", down)`. The parameter of a callback leads to what its call has beside it:
`[down].map((h) => …)`, and to what the callback itself gives back, since `reduce` hands that to it the next time. A parameter of the function that the `try` stands in leads to what the calls in the program give it
(`run(n, down)`), by place. Where a call does not show which function it calls (a parameter, a function out of a list), that is what
each function can be given that the program uses as a value. A parameter of a function that the `try` only calls adds nothing: the call in the
`try` shows what it gives. What a recursion is given runs inside it, at any depth. A number that a recursion gave leads nowhere.

What a parameter is given leads to a recursion and makes none. A function that gets at itself without a name would need a type
that holds a function of that type (refused, `TSL-E109`, `TSL-E118`), or a place that it reads and that another call wrote (refused too), or
a chain of closures.

Closures that come to hold each other are a recursion too: a chain of a million of them fills the stack like a function
that calls itself (`const h = g; g = (k) => h(k) + 1` in a loop, `xs.reduce((acc, _x) => (k) => acc(k) + 1, id)`). The
program can hand them on in many ways (a loop, `reduce`, `map`, a list, a field, a function that wraps its argument), so the
way is not followed. Each closure that has a function from around it counts as one that can hold the closure before it, but

- one whose every such function is a `const` that is written as a function, since its text says what it calls, and
- one that a built-in only calls, where the result can hold no function (`xs.map((x) => h(x))` of numbers).

This can name a `try` too many: a recursion that always ends early has an entry too, and so has a local
that is given itself with more and never calls itself (`l = [...l, h]`): `g = wrap(g)` in a loop looks the same
and fills the stack. So has a closure that wraps a function once (`const twice = (h) => (k) => h(h(k))`). No entry of its own have
a deep value that a
built-in walks (`JSON.stringify`) and a list pattern (`const [a, b] = xs`)
in a function that a recursion calls: Node calls the iterator there, and the TSIR has reads of the places. The module-wide entry covers them.
An Effect needs no entry: `Effect.catch` and `Effect.option` do not answer for the `RangeError`, which goes outside, and a chain of Effects that a loop
makes does not use the stack.

The ninth (T-P6-322) is about the engine, as the fifth is, and it is module-wide only. In
the model a text, a list, a `Map`, a `Set` and a `bigint` have any size. An engine has a greatest one:
in Node 536870888 UTF-16 code units for a text, 4294967295 elements for a list, about 16.7 million
entries for a `Map` or a `Set`. An operation that would pass it throws a `RangeError`: `+`, a
template literal, `concat`, `join`, `repeat`, `padStart`, `replaceAll`, `push`, `set`. A program that
stays below them does what the model says. No operation is refused for it, with one exception: where
the arguments of a call alone show the assumption to be false (`"a".padEnd(1073741824)`,
`"ab".repeat(1073741824)`), the call can throw the `RangeError` (EL-COMP-008, `TSL-E239`), because
a theorem that rests on an assumption known to be false says nothing. The limit is
`GREATEST_TEXT_LENGTH` of `packages/tsir/src/builtins/catalogue.ts`, held to
`buffer.constants.MAX_STRING_LENGTH` by a test. A list has no such call in the subset: `new Array(n)`
and `xs.length = n` are refused, `Array.from({ length: n })` can throw anything, `xs.fill(v, a, b)`
does not lengthen the list, and `push`, `unshift`, `splice` and `concat` add the elements they are
given, whose number says nothing without the length of the list.

The tenth (T-P6-514) says for which environment the results hold. It is module-wide only. The rule on built-in objects that
the project changes rests on it (*Where the program runs*): in a browser `(top as any).Math.abs = f` changes `Math.abs`, and
nothing in the source shows it.

The seventh (human gate H-17, D-17 decision 3; T-P6-52, T-P6-846) is what admits a `Date`, a `Map` and a `Set`. The model
answers what is asked of one by its content, and Node asks the object: it calls the member that the object has. TypeScript
gives the type to an object of a class that extends `Map`, to one with an own member, and to one that is written by hand,
each without a cast. With `class Counts extends Map<string, number> { override get(k: string) { return super.get(k) ?? 0 } }`,
`m.has(k) || m.get(k) === undefined` is `false` in Node, and the model proves `true` for every `m`. So the seventh says who made
the object: a constructor of this realm, so that its prototype is the one of that constructor, and nobody has given it an own
member in the place of a built-in one. A well-known symbol counts also where the prototype has no such member: a `Map` with an own
`Symbol.isConcatSpreadable` is spread by `concat`.

- *Coverage by origin only.* It covers the types that resolve, by origin, to the ES-lib `Date`, `Map`, `ReadonlyMap`, `Set` and
  `ReadonlySet` (ADR-EL-005): every declaration of the type's symbol is in a lib file. A user type
  named `Date`, a program's augmentation of the global `Date`, an interface extending it and a
  class extending it are no `Date` (`TSL-E230`, `TSL-E121`). The model of a `Date` is the
  time-value cell `TsLean.JsDate.Cell` of `lean/TsLean/Lib/Date.lean` (EL-COMP-006 §4). Other objects of the
  library (`WeakMap`, `Error`, `RegExp`, a typed array, `ArrayLike`, `Iterable`, `PromiseLike`) have no model that a member is asked of, and
  are refused.
- *No other value becomes one.* Inside verified code a flow into `Date` from a value that is not
  one is refused: a cast `o as Date` of another type (`TSL-E305`, as §6 refuses a non-record value
  flowing into a declared record, T-P3-15), an object literal (no record type maps to `Date`,
  `TSL-E214`), a subclass instance (`TSL-E121`). The same holds for a union of primitive members
  and `Date` (`string | Date`, T-P6-57; EL-COMP-005 §3): a cast into it of a value that is neither
  a primitive nor typed `Date` or such a union (an `object`, an `unknown`, a record, a
  `string | string[]`) is `TSL-E305`; a cast into it of a primitive or of a `Date` is admitted.
  A subclass of `Map`, `Object.create(Map.prototype)`, `Object.assign` or `Object.defineProperty` on one and a write of one of its members are
  refused too, so such an object comes from code that is not verified only: a caller outside the program, or a function of the program that is refused.
- *Located reliances.* Each place that asks such an object, which may come from code that is not verified, relies on the seventh: its
  declaration carries a located `a:realm.7.<name>.<n>` there (n from 1 in source order), in the module's assumptions next
  to the module-wide `a:realm.7`, and in `ExtractResult.realmReliances`, the same way the sixth's
  spreads do. A place that asks is
  - a member (`m.get(k)`, `m.size`, `d.getTime()`), and the number-hint coercion of a `Date` (below), which is a call of its `valueOf`;
  - what asks for the iterator: `for…of`, a spread in a list, `new Map(m)`, `new Set(s)`, `Array.from`, `Object.fromEntries`;
  - another built-in that is given one: `new Date(d)`, which asks an object without the slot for its `valueOf`, and, of a built-in without a model,
    one somewhere in the value too: `ds.join()` asks each date for its text;
  - `x instanceof Date` (T-P6-57; the `typeTest` `instanceof` of EL-COMP-005 §6): the model answers `true` for the `Date` value.

  They share one numbering. A place that keeps the object and asks nothing has none: `xs.push(d)`, `m.set(k, d)`, a field, a `return`; nor has a
  `typeof` test on a union with a `Date` member.
- *Where the program makes it.* `new Date(…)`, `new Map(…)` and `new Set(…)` make an ordinary object. So no entry stands where the value
  is made by the program, by the closed list of §6 (*The program makes the value*): a local that is only given such values, each way of a conditional,
  the result of a function of the program that gives one. Where the value comes out of something, an element, a field, a value of a `Map`, the result of a
  function that is handed in, the entry stands. What the program hands out can come back changed: that is in the entry of the place where it goes out
  (`a:function-input.<name>.<n>`, `a:unwritten.<name>.<n>`, §9).
- *An `Effect`.* TypeScript takes an `Effect` with an own member too, and the library does not only run it. `Effect.succeed(1)` with an own `Symbol.iterator`
  gives another answer by `yield*`, and with an own `value` it gives 7 by `yield*`, `Effect.catch` and `Effect.result`, and 1 by `Effect.map` and
  `Effect.flatMap`; `Effect.map(e, (n) => n)` was proven equal to `e`. The last part of the seventh excludes it, with a located entry at each `yield*` and
  at each function of `Effect` that runs an `Effect`, or what a function gives back, where the program does not make that
  `Effect`. `Effect.succeed(e)` and `Effect.fail(e)` only hold it. Of an `Option` and a `Result` of a caller the program reads fields only, which the third and
  the sixth are about; an `Exit`, a `Cause` and a `Chunk` are refused. A list has no located entry: it is in `c:callers` (EL-COMP-013 §4).
- *What differential testing sees.* It hands in ordinary objects only (EL-COMP-009 §8.7), so it cannot find a place without its entry. The closed list
  of the places is tested value by value (`packages/front/test/library-object-kind.test.ts`): each is called with a subclass, with an own member, with
  a well-known symbol and with an object made by hand, and the part of the sentence that excludes it is named there.
- *Coercion.* Date's `valueOf` and `[Symbol.toPrimitive]` are ES-lib declarations, so `TSL-E310`'s
  user-type rule already skips them (1.8). Only number-hint coercion is modelled: unary `+` and
  `-`, the relational operators and every arithmetic operator but binary `+` read the time value
  (ToPrimitive with hint number calls `Date.prototype[@@toPrimitive]("number")`, §21.4.4.45, which
  calls `valueOf` first). The default and string hints stay refused: binary `+` and a template
  literal (`TSL-E219`), `==` (`TSL-E200`), `String(d)` (`TSL-E219`), `toString`, `toISOString`,
  `toJSON` and `toLocale*` (`TSL-E214`: their output carries an implementation-defined format and,
  for the local forms, zone name). Identity (`===`, a `Map` key, a `Set` element, `includes`) is
  §5's and stays refused (`TSL-E303`, `TSL-E304`).
- *Writes.* A `Date` setter writes its receiver, under R-ReceiverMutation (§4a): admitted on a
  fresh `new Date(…)`, where its result is the only thing anyone sees, and, since T-P6-53
  (CCR-EL-313), as a statement on an owned local `Date` (§4a, *The `Date` setter*), emitted as the
  local's rebinding; everywhere else `TSL-E313` (`const a = d; a.setTime(5); d.getTime()` is refused,
  never modelled as a copy). The local-time members and `new Date(s)` are the eighth's and `new Date()` is a
  clock read (both below); `new Date(y, m, …)` reads local fields and stays refused (`TSL-E214`).
- *Excluded inputs.* At the program's boundary the assumption excludes, in Node: an object of a subclass
  (`class S extends Date { getTime() { return 7 } }`); `Object.create(Date.prototype)`, whose `getTime()` throws a
  `TypeError` (no slot); an object of another realm, `vm.runInNewContext("new Date(0)") instanceof Date === false`; one whose
  prototype was changed by `Object.setPrototypeOf`; one with an own `get`, `size`, `getTime`, `Symbol.iterator`, `Symbol.toPrimitive`
  or `Symbol.isConcatSpreadable`. There Node throws, or calls a member that is not this realm's intrinsic, and the model returns a value. An
  own member with another name changes no answer, and is not excluded.

The eighth (human gate H-17, D-17; T-P6-54) is what admits LOCAL time. ECMA-262 leaves the host's
offset function implementation-defined (§21.4.1.25 LocalTime(t) = t + offset(t), §21.4.1.26 UTC(x)
picks the earliest instant in an overlap and reads a local time in a gap with the offset before the
transition); the eighth says only that a run reads ONE such function, and that LocalTime and UTC are
the specification's over it.

- *A parametric zone.* The model is `TsLean.JsDate.Zone` (`lean/TsLean/Lib/DateZone.lean`), a class
  whose instance is an offset `off` with law fields (integral milliseconds, |off t| < msPerDay), and
  nothing more: whole minutes, a ±14 h range and one transition per day are not assumed. UTC is
  derived from `off` by an exact search of a bounded window, never an independent inverse;
  `LocalTime (UTC x) = x` is proved only for an `x` that is some instant's local time (it fails in a
  gap). The local-time members, `getFullYear` … `getMilliseconds`, `getDay`, `getTimezoneOffset`
  and `setFullYear` … `setMilliseconds`, are the call forms `Date.getLocal` / `Date.setLocal`;
  `getTimezoneOffset` is `(t - LocalTime(t)) / msPerMinute` cut toward zero to whole minutes, as V8
  answers it (below). Every emitted definition of a program that reads local time takes the zone as
  an instance argument (`variable [TsLean.JsDate.Zone]`), so every theorem about it holds for every
  zone; only a test or the DRT instantiates one. `getYear`/`setYear` (Annex B) and
  `new Date(y, m, …)` stay refused (`TSL-E214`).
- *The string parse (T-P6-55, CCR-EL-351).* `new Date(s)` and `Date.parse(s)` of a string are the
  call forms `Date.new:parse` / `Date.parse` over the Date Time String Format of ECMA-262 §21.4.1.32
  (`lean/TsLean/Lib/DateParse.lean`): a date-only form is UTC and a date-time form with `Z` or
  `±HH:mm` applies that offset, so neither reads the zone (`ofString_zone_free`); a date-time form
  without an offset is local time, UTC(x) of §21.4.1.26 over the same zone instance. Whether a string
  has an offset is known only at run time, so the call reads local time as far as the program is
  concerned: it is a local-time read below. A string outside the format fails `unsupported` (the
  implementation-specific fallback of §21.4.3.2 is never modelled), and so do a day the month does not
  have and an offset hour of 24 or more, where engines answer differently.
- *Located reliances.* Every local-time member call and every string parse relies on the eighth
  whatever its receiver (a fresh `new Date(…)` included): the declaration carries a located `a:realm.8.<name>.<n>` at the call
  (n from 1 in source order), next to the module-wide `a:realm.8` and in
  `ExtractResult.realmReliances`, the way realm.6 and realm.7 name theirs.
- *The DRT rule.* The DRT runs a program once per zone of a pinned matrix (UTC, America/New_York,
  Europe/London, Australia/Lord_Howe, Asia/Kathmandu, Pacific/Apia, America/Sao_Paulo,
  Europe/Amsterdam, Africa/Monrovia, Antarctica/Troll), each run in a process of its own whose `TZ` is the zone, and
  builds the oracle's zone from that zone's offset table, exported at millisecond precision as
  `Date.UTC(local fields of t) - t` (never from `getTimezoneOffset`'s minutes), with the Node, ICU and
  tzdata versions recorded. "Its offset function is the one the oracle reports" is this rule for
  building the test model, never a proof premise: no theorem depends on a zone. The matrix and the
  derivation are `packages/drt/src/zones.ts`. `ts-lean drt --zone <name>` runs a program that reads
  local time (the oracle entry's `readsLocalTime`) in one zone of the matrix, and `--zones matrix` in
  every one: the command derives the zone's table in a child Node whose `TZ` is the zone, and runs
  the program in shard processes (one, or `--jobs`) started with that `TZ` and with `TSL_ZONE` set to
  the table. Each shard derives the table again and refuses to run when its environment is not the
  zone's (`zoneProblem`); the report records the zone (EL-COMP-013 §7), and the command prints the
  Node, ICU and tzdata versions. A run that states no zone runs such a program only in a process whose
  zone is UTC with `TSL_ZONE` unset, where the oracle's `main` also answers in UTC, and reports the
  zone as `UTC`; in any other process it is refused (a host in Europe/Berlin would otherwise report
  one spurious divergence per local-time function). `--zone` and `--zones` are refused for a program
  that reads no local time, whose run has no zone. Each refusal exits 2 before the oracle is built.
- *The window of the table (T-P6-80, CCR-EL-357).* The table covers 1800-01-01 to 2041-01-01 (UTC).
  From 2041 only the zone's final rules apply, and they repeat with the Gregorian calendar every 400
  years (146097 days). For a zone that still changes its offset after 2041, `TSL_ZONE` therefore also
  holds the table of the 400 years from 2041 (`<table>|<start>|<table>`), and the oracle repeats it
  (`Zone.withTail`); any other zone keeps its last offset. The offsets agree with Node's in every zone
  of the matrix up to the last time value (`packages/drt/test/zone-window.test.ts`). Before 1800 the
  model keeps the table's first offset, as Node does.
- *Where V8 and the standard part (T-P6-852, CCR-EL-855).* A theorem is about the program as Node
  runs it, so where V8 departs from ECMA-262 the model follows V8. In local time there is one such
  place. §21.4.4.11 gives `getTimezoneOffset` as the exact `(t - LocalTime(t)) / msPerMinute`, a
  fraction where the offset of the zone has seconds: in the local mean time of most zones before
  their first standard time, in Amsterdam until 1937 and in Liberia until 1972. V8 divides two
  integers (`DateCache::TimezoneOffset`, `src/date/date.h`), so Node answers whole minutes, cut
  toward zero on both sides of Greenwich and never `-0`: 44 in Africa/Monrovia at 0 (exactly 44.5),
  -341 in Asia/Kathmandu at -5e12 (exactly -341.27). Everything else keeps the seconds: the other
  getters, the setters, the constructor of local fields and the parse of local text use the offset
  to the millisecond, in V8 as in the standard. So `getTimezoneOffset` does not say by how much
  local time differs from UTC, and no theorem may take it for that. `toString` shows the same whole
  minutes; it is refused.
- *Excluded inputs.* The eighth excludes `process.env.TZ` reassigned during a run
  (unverified code in the same process can do it; reported, not enforced): Node then answers two
  offset functions in one run (`new Date(0).getHours()` is 0, then 19 after
  `process.env.TZ = "America/New_York"` in a process started in UTC). V8 itself departs from the
  eighth in Node 26, and not in Node 22: it keeps the offsets that it has looked up, and takes it
  that an offset changes at most once in 19 days (`DateCache::LocalOffsetInMs`). Where a zone changed
  twice within that time, the answer in between depends on what the process asked before, whether the
  zone came back to its old offset or went on to a third (Africa/El_Aaiun in April 1976):
  `new Date(1086660000000).getHours()` in America/Argentina/Tucuman (June 2004) is 22 in a fresh
  process, and 23 in one that has read a date on each side. Other such zones are America/Fortaleza
  in October 2000 and Asia/Gaza in October 2040. No zone of the matrix is one, and no offset
  function describes such a run.

**Clock reads (human gate H-18, option (a); D-17 decision 8; T-P6-60, CCR-EL-361).** `new Date()`
(ECMA-262 §21.4.2.1 step 3) and `Date.now()` (§21.4.3.1) read the host clock. A clock read is an
INPUT of the run, not an assumption about it: no entry is added to the assumptions above, and none
is located at a read.

- *One fresh value per read.* A function whose run can read the clock, itself or through a function
  it calls, takes the reads of the run as its first parameter, a `TsLean.JsDate.Clock`
  (`lean/TsLean/Lib/Clock.lean`): the sequence of the values read, indexed by position. A position is
  the path of call sites that leads to the read, then the read's own site. The translator numbers the
  sites of a function in evaluation order and hands out no number twice: a read at site `n` is
  `Clock.now c n` or `Clock.date c n`, and a callee at site `n` is given `Clock.sub c n`. The
  lexicographic order of the positions is the order in which the run reads.
- *The only constraint.* A read is a time value: an integer at most 8.64e15 in magnitude (TimeClip,
  §21.4.1.31), never NaN. Nothing relates two reads: they are not equal, not ordered (the host clock
  can be set back) and not tied to the zone. For any values a run read there is a clock that gives
  them (`Clock.realize`), so a theorem over every clock covers every run. A single shared `now` is
  excluded: it would prove `sameDay(null, null)` true, which is false when midnight falls between the
  two reads.
- *A place that runs twice is refused.* One place of the program is one position, so a read, or a call
  of a function that reads, must be evaluated at most once per activation. In the condition, the
  update or the body of a loop, in a function value (a callback) and in an Effect computation it is
  refused `TSL-E214`; so is a function that reads the clock used as a function value, whose caller
  passes no clock, and a read reached by the initialiser of a module constant. The iterable of a
  `for…of` and the initialiser of a `for` are evaluated once and are admitted, and so is recursion:
  each activation has positions of its own. The rule is `packages/tsir/src/clock.ts`; the translator
  applies it again (`TSL-E500`, `TSL-E502`) to a TSIR the front end did not make.
- *Statements.* A theorem about one call quantifies over its clock. A statement about several calls
  gives each its own clock (or its own `Clock.sub`): one clock given to two calls says that the two
  runs read the same values.
- *The DRT rule.* The oracle's reads are not Node's, so the DRT excludes a case whose run in Node
  reads the clock and reports those paths as PROVEN-only (EL-COMP-009 §8.1, EL-COMP-013 §7).

`this`-mutation of a shared receiver is the §4 rule read with `this` as the parameter: a
method body that mutates through `this` is translated only when every call site presents a
uniquely-owned receiver. The front end has no such method: a class with a field that is not
`readonly` is refused `TSL-E121`, and `TSL-E311` is reserved and nothing gives it.

## 11. Diagnostics `TSL-E300`–`TSL-E314`

The block is registered in [EL-COMP-008 §Ownership](008-tsl-diagnostics.md) with one row
per code; `TSL-E315`–`TSL-E399` are reserved and MUST NOT be emitted. Summary of the
allocation, all in the `ownership` block:

| Code | Rule | Fires when |
| --- | --- | --- |
| `TSL-E300` | R-Escape | a place is mutated after its root escaped (or after a move) |
| `TSL-E301` | R-UniqueParam | a mutating parameter lacks proven unique ownership at some call site |
| `TSL-E302` | R-Capture | a closure mutates a captured local, or is observed through another path |
| `TSL-E303` | R-Identity | `===`/`!==` on non-primitive-typed operands |
| `TSL-E304` | R-Identity | object-valued `Map`/`Set` keys or `includes`/`indexOf` membership |
| `TSL-E305` | R-Exact | a reflective operation on a type that is not exact, or a non-record value flowing into a record type |
| `TSL-E306` | R-LiveIteration | the iterated array is mutated inside its own loop |
| `TSL-E307` | R-ThrowPath | post-state on the throw path cannot be carried to a rebinding owner |
| `TSL-E308` | realm | a module-level `let`/`var` used by a function that awaits |
| `TSL-E309` | R-External | a call hands a value to an external without the matching contract clause |
| `TSL-E310` | realm | a data type requires an accessor or `valueOf` observable by the model, or has a field its objects may inherit from `Object.prototype` (§10) |
| `TSL-E311` | §10 | never (reserved): `this`-mutation without a uniquely-owned receiver at every call site is `TSL-E121` at the class |
| `TSL-E312` | §2 | never (reserved): mutation of a place rooted at a borrowed local is `TSL-E313` or `TSL-E314` |
| `TSL-E313` | §4a | a receiver-mutating built-in on anything but a fresh temporary |
| `TSL-E314` | §4a | an interior assignment (`o.f = v`, `xs[i] = v`, `xs.length = n`) |

## 12. Refusal posture

Every refusal above is a located `error`-category diagnostic; none is advisory. Where a
rule admits a weaker verified behavior via an explicit report assumption (deeply readonly
sharing per §2), the assumption is named in the report with the rule it substitutes for —
the model never silently widens. Precision refinements (per-call-site uniqueness
widening, capture-set joins, exactness derivations) belong to P8/Tier 2 and MUST NOT be
assumed by Tier-1 consumers.

## 13. Integration (T-P3-08)

`extractProgram` runs, after the effect summaries and the thrown types are final:

| Pass | Module | Codes | Enforced |
| --- | --- | --- | --- |
| R-Escape, R-LiveIteration | `packages/front/src/ownership/local.ts` | `TSL-E300`, `TSL-E306` | yes |
| R-UniqueParam, R-ThrowPath | `packages/front/src/ownership/params.ts` | `TSL-E301`, `TSL-E307` | yes |
| R-Identity (collections) | `packages/front/src/ownership/integrate.ts` | `TSL-E304` | yes |
| R-Exact | `packages/front/src/ownership/exact.ts` | `TSL-E305` | yes (T-P3-11); a first-position spread admitted under realm assumption 6 is a reliance, not a finding (§6) |
| R-External | `packages/front/src/ownership/external.ts` | `TSL-E309` | yes (T-P3-10); a contracted external judged place by place (T-P3-17, §9); a hand-off to a function the caller of an export supplies is a reliance, not a finding (T-P6-110, §9) |
| R-Identity (`===`), R-Capture | the lowering (T-P0-30, T-P0-34) | `TSL-E303`, `TSL-E302` | yes (not repeated) |
| R-Identity, the visited set of a walk (§5a) | the lowering, `packages/front/src/lower/visited-set.ts` (T-P0-75) | none: the set is dropped | yes (the shape is recognized exactly; anything else reaches `TSL-E304`) |

A finding refuses its declaration: the function or constant leaves its module (with the
externals only it used), its outcome becomes `refused` with every code found for it, a located
`error` diagnostic is added at its span, and every user of it is refused with `TSL-E217`,
transitively. Refusing can change another declaration's verdict (a call site disappears), so the
passes run to a fixpoint; the set of declarations only shrinks. The facts of §2 are then written
into every surviving function's `ownership` field, and every module receives the ten realm
assumptions of §10, then the per-declaration reliances on the sixth, those on the seventh (one per
place that asks a `Date`, a `Map`, a `Set` or an `Effect` which the program did not make, T-P6-846), those on the eighth
(one per local-time member call, T-P6-54) and the declared exact
boundaries of its surviving functions (§6).

The translator consumes the effect summary and these facts (CCR-EL-216, T-OUT-03; EL-COMP-008
`TSL-E500`, `TSL-E501`, `TSL-E505`). A function whose `mutatesParams` is empty is emitted forward. A
function whose every written parameter is in its `ownedLocals` and in none of its `escapingLocals` is
emitted as a **backward function** (§4, §8): `def f … : JsResult (E × P) (R × P)`, which returns its
written parameters with its result and carries them on its throw channel too (`throwJs (v, post)`, and
`TsLean.Backward.lift` around a throwing forward callee); each caller settles the call
(`TsLean.Backward.settle`) and writes every place argument back, on normal completion and on a throw.
Every other function with a written parameter is refused, never emitted as a forward `def` that drops
the update:

- `TSL-E501`: a written parameter that is not proven uniquely owned or that escapes, and a function that
  passes its own parameter at a written position of a backward function without being a backward
  function over it;
- `TSL-E500`: an element (index) write; a call of a backward function inside a lambda that writes back
  to the enclosing scope or to the lambda's own parameter; a lambda that can throw, built inside a
  backward function before a write to a written parameter (its throw would carry the post-state at its
  creation, where JavaScript keeps the later write); a backward call that passes the same local, or a
  place inside another, at two written positions;
- `TSL-E505`: a write-back inside a `try` that the translator cannot carry through the throw path.

The front end itself refuses the in-place writes that would make a parameter written (§4a,
`TSL-E313`/`TSL-E314`, and §4, §8: `TSL-E300`/`TSL-E301`/`TSL-E307`), so an extracted program reaches
the backward mode only once those refusals narrow (T-P2-31, P8); TSIR from another producer reaches it
today.

A whole-parameter assignment (`x = x + 1`) rebinds the callee's own name and is not a parameter
mutation (a write into a place below the parameter is). A non-primitive field or index read
(`const e = o.a`) aliases the root's interior, so the root escapes like the value would. A
module-level value written in place (`shared.push(4)`, in a function or in another constant's
initializer) has escaped by definition (§3 case 2).
