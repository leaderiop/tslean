# EL-COMP-007 — Tier-1 ownership and identity semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-007 |
> | Revision | 1.62 |
> | Effective Date | 2026-10-06 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.62 (2026-12-28): CCR-EL-493 — T-P6-466 (soundness; TSL-S2; EL-COMP-013 revision 1.40) adds to §9 *A class of the program*: a class that code outside can reach has the entry `a:unwritten.<class>.1`, since a client can replace a member that the program calls (`m.C.make = () => 2`), and says what is assumed of a construction. A member of a class that nobody outside reaches counts no longer as called from outside. |
> | Change History | 1.61 (2026-12-27): CCR-EL-472 — T-P6-441 (soundness; TSL-S2) adds to §9 *A module constant*: the entry of a constant names each function of the program that is not verified and can write it. It spoke only of code outside the program, so a client that calls `w(K)` made a proven claim false and broke no word of the report. |
> | Change History | 1.60 (2026-12-27): CCR-EL-468 — T-P6-432 (soundness; TSL-S2; EL-COMP-013 revision 1.35) §10 *The prototype of a value from outside*: a read by key of a dictionary (`d[k]`, `d.x`) counts beside the `in`, in the same entry `a:prototype.<name>.<n>`. `d["x"] ?? 0` was proven `0` of a dictionary without the own key `x`, with no entry, and Node answers `1` for `Object.create({ x: 1 })`. Nothing more is refused. |
> | Change History | 1.59 (2026-12-27): CCR-EL-460 — T-P6-421 (soundness; TSL-S2; EL-COMP-013 revision 1.34) adds to §10 *The prototype of a value from outside*: each value that comes into the program and can get to an `in` of an `unknown` value is a located `external` assumption, `a:prototype.<name>.<n>`. The report named none, and `Object.create(null)` broke the claim. Nothing more is refused. |
> | Change History | 1.58 (2026-12-28): CCR-EL-478 — T-P6-451 (soundness; TSL-S2) §6 *One absence for the other*: only the left operand of `??` and `\|\|` is not asked for its absences, and the flow site says so by its node. It was read from the end of the path of the site, which holds the names of fields, so a field named `l` was taken for one, and `{ ...x, l: null }.l === undefined` of `x: T` was `true` in Lean and is `false` in Node. |
> | Change History | 1.57 (2026-12-27): CCR-EL-471 — T-P6-440 (soundness; TSL-S2) §10 *An object without a prototype*: a function handed to a built-in counts as kept, and as called from anywhere, unless the catalogue says that the built-in only calls it. `fs.push(() => Object.groupBy(xs, k))` was taken for a callback of that call, and `"toString" in v` of what `fs[0]()` answers was proven never `false`, where Node answers `false`. |
> | Change History | 1.56 (2026-12-27): CCR-EL-462 — T-P6-425 (soundness; TSL-S2) adds to §6 *One absence for the other*: a value whose type admits `null` or `undefined`, where the type of its place admits only the other one, is refused `TSL-E305`. `(s as string \| null) === null` of `s: string \| undefined` was `true` in Lean and is `false` in Node, and so was `{ ...x, b: null }.b === undefined` of `x: T`. |
> | Change History | 1.55 (2026-12-27): CCR-EL-459 — T-P6-423 (soundness; TSL-S2) adds to §10 *An object without a prototype*: a declaration that calls `Object.groupBy` is refused `TSL-E214` where the object it makes can get to an `in` of an `unknown` value. It was accepted, and `"toString" in v` was proven `true` where Node answers `false`. |
> | Change History | 1.54 (2026-12-27): CCR-EL-436 — T-P6-302 (soundness; TSL-S2) §9 *A value read after code outside*: a function literal calls the parameters of the function it is in, not the operands of its own call. |
> | Change History | 1.53 (2026-12-27): CCR-EL-431 — T-P6-322 (TSL-C3) §8: whether a built-in called after a mutation is a throw site is judged on the call (`n.toFixed(2)` throws nothing, `n.toFixed(d)` can throw a `RangeError`), by the same answer as the thrown types of the function. §10 states the ninth realm assumption: no text, list, `Map`, `Set` or `bigint` grows past the greatest size the engine allows. |
> | Change History | 1.52 (2026-12-27): CCR-EL-436 — T-P6-302 (soundness; TSL-S2; EL-COMP-011 revision 1.23, EL-COMP-013 revision 1.30) adds to §9 *A value read after code outside*: a value that a declaration reads after code the program does not show can have run, and that a name outside the declaration can reach, is a located `external` assumption `a:unwritten.<name>.<n>`, and so is each module constant such code can write. `twice = (o, f) => { const a = o.v; f(); return o.v - a }` was 0 for every `f`, with no entry that says what `f` must not do. §10 and `TSL-E308` no longer say that every shared mutable value live across an `await` is refused: a module-level `let` or `var` is, the rest is assumed. Nothing more is refused. |
> | Change History | 1.51 (2026-12-27): CCR-EL-433 — T-P6-344 (TSL-C3): §6 *A key without a value*, what a library call builds of its receiver, its arguments and what its callback returns is known as if it were written in place (`BuiltinFacts.elements`), so `bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))` is admitted at `readonly U[]`. CCR-EL-434 — T-P6-299 (TSL-C3): §4a *The owned local builder*, `return Object.freeze(out)`, `Object.seal(out)` and `Object.preventExtensions(out)` move the builder out as `return out` does, and the result is restricted storage for the caller. |
> | Change History | 1.50 (2026-12-26): CCR-EL-406 — T-P6-277 (TSL-C3; EL-COMP-005 revision 1.45) states in §6 at which other types an exact value stays exact: those that declare the same keys in the same order, nested values included for `JSON.stringify`. `{ n?: T }` and `{ n?: T \| undefined }` written in place are two records since `tsir/0.19`, so `const b: { n?: number \| undefined } = made(s); JSON.stringify(b)` would have been refused, which it was not. Two interfaces of the same fields follow from the same rule. An instance of a class is excepted for `JSON.stringify`: the other record does not say that the instance has a `toJSON` |
> | Change History | 1.49 (2026-12-26): CCR-EL-424 — T-P6-296 (TSL-C3; EL-COMP-008 revision 1.130) states in §4a, R-InteriorAssignment, which field write is carried and how: the write into the one record a `let` is known to hold, which for a `let` of a union is the rebuild of that record. |
> | Change History | 1.48 (2026-12-26): CCR-EL-423 — T-P6-337 (TSL-C3; EL-COMP-018 revision 1.16) states in §6 *Widening* that the tag of a variant is not a missing field: the value has it, and the translation writes it. A list of variants, or a function over one, is no longer refused `TSL-E305` where a record with an optional tag is asked. A record whose tag may be absent, or is any text, may land in any variant. |
> | Change History | 1.47 (2026-12-26): CCR-EL-410 — T-P6-297 (TSL-S2) adds *A key without a value* to §6: a record that may hold a key with `undefined` or `null` is refused `TSL-E305` where it flows into records with no tag, or is built at them, unless every member requires the field or what the program writes there shows a value. It was accepted and its key lost, so `"b" in u` was `false` where Node answers `true`, and a read that throws in Node returned. *The presence test* no longer says that verified code makes no such value because of exactness alone. |
> | Change History | 1.46 (2026-12-26): CCR-EL-412 — T-P6-300 (TSL-S2) adds *A tuple is no list* to §1 and asks for it in §4a: a member of `Array` that writes its receiver is refused `TSL-E313` on a tuple (a local builder, the element it takes, an entry of a map, a temporary), optional or not; an optional array stays one. The write-back of a map entry needs an entry known to be there. It was emitted as a list update that the length and the members, read from the type, did not see. |
> | Change History | 1.45 (2026-12-26): CCR-EL-409 — T-P6-294 (TSL-S2) adds *Writable storage* to §1 and asks for it in §4a: a value that `Object.freeze`, `Object.seal` or `Object.preventExtensions` returned is fresh, but not storage the program can still extend and write, so a write of it is refused `TSL-E313` (a local builder it initialises, a temporary, an array stored in a map entry, the result of a user function that returns one). It was emitted as an update that completes where JavaScript throws a `TypeError`. A `Map`, a `Set` and a `Date` are updated in an internal slot, which no integrity level reaches: they stay admitted. |
> | Change History | 1.44 (2026-12-25): CCR-EL-394 — T-P6-178 (TSL-C3; EL-COMP-018 revision 1.10) admits in §6 *Records with no tag* the presence test `"date" in x` and the read of the field it, an assignment or a type predicate narrows, each with a located `a:realm.6` reliance unless the value is exact. The narrowed value itself stays `TSL-E305`, in an object spread too. |
> | Change History | 1.43 (2026-12-25): CCR-EL-393 — T-P6-195 (TSL-C3) admits in §4a, *The write-back of a map entry*, a key of a string enum or of a union of string literals beside a key of a primitive type. |
> | Change History | 1.42 (2026-12-25): CCR-EL-387 — T-P6-160 (TSL-C3; EL-COMP-005 revision 1.42 §3, EL-COMP-018 revision 1.9) adds §6 *Records with no tag*: a field that a member of such a union leaves out is never read at the type another member gives it, `TSL-E305`. |
> | Change History | 1.41 (2026-12-25): CCR-EL-383 — T-P6-147 (TSL-C1; ADR-EL-005) states in §10 the rule of T-P6-144 and T-P6-147: a record field with the name of an `Object.prototype` member that is optional or admits `undefined` is refused `TSL-E310`, whatever type spells it. |
> | Change History | 1.40 (2026-12-24): CCR-EL-382 — T-P6-151 states in §6, *A member on the prototype*, the refusal T-P6-141 added: a widening whose missing optional field is a method or a get accessor of the value's class, or of a base, is `TSL-E305` whether or not the value is exact, because JavaScript finds the member on the prototype and the translation fills the field with its absent value. Text only: the code is unchanged. |
> | Change History | 1.39 (2026-12-24): CCR-EL-379 — T-P6-110 (D-30; TSL-C3; EL-COMP-008 revision 1.111, EL-COMP-013 revision 1.27) states in §9, *A supplied function*, what admits a value handed to a function parameter. Of a function its module does not export, and whose every call the program holds, the bodies those calls hand it decide, with no assumption. Of an exported one, the function comes from code outside the program: the call is admitted under a located reliance, that the function writes nothing it is handed and keeps none of it, stated in the entry `a:function-input.<name>.<n>` of the call. Every other function value of unknown body stays `TSL-E309`. Before, both were refused. |
> | Change History | 1.38 (2026-12-24): CCR-EL-376 — T-P6-108 (TSL-C3; EL-COMP-005 revision 1.40 §3 and §6) adds §6 *The record member of a union*: what `typeof`, `instanceof Date` and `Array.isArray` rely on when a member of the union is a record (`string \| Options`, `DateInput \| FormatOptions`). Each such test carries a located `a:realm.6.<name>.<n>`; a flow into the record member of a value that is no object record is `TSL-E305`, as into the record itself. §10 names the tests among the sixth assumption's reliances. The statement of realm.6 is unchanged |
> | Change History | 1.37 (2026-12-23): CCR-EL-362 — T-P6-81 states what the code does since T-P6-57 (CCR-EL-360; EL-COMP-005 §6; realm.7). §10 *Located reliances*: each test `x instanceof Date` relies on the seventh assumption, next to the member calls and numbered with them in source order, and the two are its whole trusted surface; *No other value becomes one*: a cast into a union with a `Date` member (`string \| Date`) of a value that is neither a primitive nor typed with that `Date` is refused `TSL-E305`, as a cast into `Date`; *Excluded inputs* states the answer of the test on each. §13 names the tests among the per-declaration reliances. The statement of realm.7, the rules and the code are unchanged. |
> | Change History | 1.36 (2026-12-22): CCR-EL-361 — T-P6-60 (H-18 option (a), D-17; EL-COMP-006 §4, EL-COMP-008, EL-COMP-009 §8.1). §10 adds *Clock reads*: `new Date()` and `Date.now()` are inputs of the run, not an assumption about it, so the assumptions stay eight. A function that reads the clock takes the reads of its run as a `TsLean.JsDate.Clock`, one value per position, each a time value and otherwise unconstrained; a read with no position of its own (in a loop, a function value, an Effect computation or a module constant) stays refused `TSL-E214`. The seventh's *Writes* no longer lists `new Date()` and `new Date(s)` among the refused calls. |
> | Change History | 1.35 (2026-12-22): CCR-EL-357 — T-P6-80 (realm.8). §10 *The window of the table*: the zone of a DRT run is right after 2041. A zone that still changes its offset there is given with the table of the 400 years from 2041, which the oracle repeats, so a drawn instant past the table is no longer a false divergence. *Excluded inputs and a finding* states how a DRT run reports V8's truncated `getTimezoneOffset`: as a divergence that fails the run. realm.8 and every theorem are unchanged. |
> | Change History | 1.34 (2026-12-22): CCR-EL-356 — T-P6-77 (realm.8). §10 *The DRT rule*: the product run has zones. `ts-lean drt --zone <name>` runs a program that reads local time in one zone of the matrix and `--zones matrix` in each, in processes started with that `TZ` and `TSL_ZONE`, the table derived by `packages/drt/src/zones.ts`; a run that states no zone outside UTC, and a zone for a program that reads no local time, exit 2. The window of the table (1800 to 2041) and what a run reports outside it are stated. |
> | Change History | 1.33 (2026-12-21): CCR-EL-351 — T-P6-55 (D-17; realm.8). §10 adds *The string parse*: `new Date(s)` and `Date.parse(s)` of a string are the call forms `Date.new:parse` / `Date.parse` over the Date Time String Format (ECMA-262 §21.4.1.32, `lean/TsLean/Lib/DateParse.lean`); a date-time string without an offset is local time over the parametric zone, so each such call carries a located `a:realm.8.<name>.<n>` like a local getter; a string outside the format, a day the month does not have and an offset hour of 24 fail `unsupported`. |
> | Change History | 1.32 (2026-12-19): CCR-EL-314 — T-P6-54 carries out human gate H-17 for its second half (D-17, owner-delegated panel). §10 states an EIGHTH realm assumption verbatim, "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify", and the realm.8 paragraph: the local-time members of `Date` (`getFullYear` … `getMilliseconds`, `getDay`, `getTimezoneOffset`, `setFullYear` … `setMilliseconds`) are the call forms `Date.getLocal` / `Date.setLocal` over the lawful zone `TsLean.JsDate.Zone` of `lean/TsLean/Lib/DateZone.lean`, which every emitted definition that reads local time takes as an instance argument (`variable [TsLean.JsDate.Zone]`), so every theorem quantifies over all zones and only the DRT instantiates one; each such call carries a located `a:realm.8.<name>.<n>`; `process.env.TZ` reassigned mid-run joins the excluded inputs (reported, not enforced); "its offset function is the one the oracle reports" is a DRT rule, never a premise; V8's whole-minute (truncated) `getTimezoneOffset` for an offset with seconds is a finding against the assumption's engine half (the model keeps §21.4.4.11's exact value). The DRT harness runs the zone matrix; the product run (`ts-lean drt`, no zone stated) runs a program that reads local time only in a UTC process with `TSL_ZONE` unset and refuses it elsewhere (the per-zone product run is T-P6-77). Every module now carries `a:realm.1`…`a:realm.8`. §4a: a local-time setter on an owned local `Date` is a rebinding like a UTC one (tempo's `addDay` and `monthEnd` are admitted). `getYear`/`setYear` (Annex B) and `new Date(y, m, …)` stay refused. |
> | Change History | 1.31 (2026-12-18): CCR-EL-345 — T-P6-75 states when the result of a user call is fresh storage (§1 *Fresh result*): a call of a function of the program whose every own `return` hands back a uniquely owned value (or `undefined`), or a bare local it owns and only returns (locally allocated, no escape anywhere in its body, holding nothing another name reaches), a call of such a function counting as uniquely owned: the greatest fixpoint over the program, sound by induction on the depth of the calls that return; never an async function, a function value or a function the program does not hold. Such a call allocates and holds nothing, so a local it initialises is locally allocated (§1, §3) and its arguments are no part of its result (the parameter-mutation summary). `new Date(x)` holds no reference to its operand (ECMA-262 §21.4.2.1 reads a `Date` argument's slot): uniquely owned. §4a *A user call's fresh result*: such a local is an owned local builder (tempo's `const d = date(x); d.setUTCDate(n); return d`, `const xs = range(n); xs.push(m)`); the lowering reads every user call's result as fresh provisionally and the extraction re-judges every body on the whole program's fact (`TSL-E313` when the callee is not fresh). Refused rows: a callee returning a parameter (on any path, nested blocks included), a module constant, a captured, aliased, thrown or stored value, fresh storage holding an argument, an async callee, a function value; a record field write on a call result stays `TSL-E314`. Tests: `packages/front/test/call-result-provenance.test.ts`; Node-vs-Lean and the alias grid: `packages/translate/test/call-result-provenance.test.ts`. |
> | Change History | 1.30 (2026-12-18): CCR-EL-313 — T-P6-53 carries out D-17 decision 4 (H-17, owner-delegated panel): "ownership is enforced, not assumed". §4a moves the `Date` writers the value model has (`setTime`, `setUTC*`) out of R-ReceiverMutation's fresh-only list: such a setter statement on a LOCAL `Date` is admitted exactly where §4a admits the write of an owned local builder of the same provenance (*The `Date` setter*: declared in its frame by fresh storage, never assigned, every other occurrence a read or `return d`), and emitted as the rebinding of the local to the cell of the new time value, `d ← TsLean.JsDate.ofTime =<< TsLean.JsDate.setUTCDate d n`, never a value copy. The time-value getters (`getTime`, `getUTC*`) are reads of the receiver (their catalogue result is a value), so `d.setUTCDate(d.getUTCDate() + n)` keeps `d` owned. Every other operand keeps `TSL-E313` with its freshness witness: a parameter, a field, an alias (`const a = d; a.setUTCDate(5); d.getUTCDate()`), a capture, a module constant, the result of a user call (tempo's `const d = date(x)`: T-P6-75), a stored, kept or `finally`-written `Date`; the number-hint coercion and `new Date(d)` of the local are conservative refusals (both take `d` as a bare operand). §10's *Writes* bullet follows. Local-time setters stay `TSL-E214` (realm.8, T-P6-54); typed arrays, `DataView`, `ArrayBuffer`, `Map`/`Set` writers are unchanged. Tests: `packages/front/test/date-setters-local.test.ts`; Node-vs-Lean and the alias grid: `packages/translate/test/date-setters-local.test.ts`. |
> | Change History | 1.29 (2026-12-18): CCR-EL-342 — T-P6-46 (EL-COMP-015 revision 1.7 §5) states in §6 that `Object.entries(o)` of a string-keyed plain object, the call form `Object.entries:record`, is no R-Exact finding: a `Record<string, V>` declares every string key, its carrier holds every own enumerable key of the object, never a declared subset, and no record value flows into one (the translation has no conversion, `TSL-E512`). `Object.keys`/`values` of such an object and every other reflective read keep the rule. |
> | Change History | 1.28 (2026-12-18): CCR-EL-312 — T-P6-52 carries out human gate H-17 for its first half (D-17 decision 3, owner-delegated panel). §10 states a SEVENTH realm assumption verbatim, "a value typed `Date` is an object with a [[DateValue]] internal slot whose prototype chain includes this realm's %Date.prototype% (`instanceof Date` holds)", and the realm.7 paragraph: coverage by origin only (ADR-EL-005), a flow into `Date` from a value that is not one refused (a cast `TSL-E305`, as T-P3-15 refuses a non-record flow), a located `a:realm.7.<name>.<n>` on every member call (the number-hint coercion's `valueOf` included) on a `Date` that is not a fresh `new Date(…)` of verified code, only number-hint coercion modelled (default and string hints stay refused), and the Node inputs the assumption excludes. Every module now carries `a:realm.1`…`a:realm.7`. A `Date` setter stays under R-ReceiverMutation (§4a): admitted on a fresh `new Date(…)` only. |
> | Change History | 1.27 (2026-12-17): CCR-EL-331 — T-P6-72 gives a port operation call an R-External contract (§9, *A port operation*; EL-COMP-011 revision 1.10 §5): it neither modifies nor captures a place. A port operation is the implementation a Layer binds to the port, code whose body is not in the program, so nothing holds the handler to the contract: it is the Layer binding's ASSUMED contract (EL-COMP-011 §5), and it applies only to a call at whose own span the TSIR records it as an `external` assumption, which the Effect adapter writes at every port operation call that hands an operand a writable slot could be in (`packages/front/src/adapters/effect.ts`), so the assumption is in the register of every claim that rests on it. A port operation read out of the port as a value, a parameter, a local and every other function value of unknown body stay uncontracted (`TSL-E309`). `readonly` is still no contract. Status changes: `SignatureHistory.signaturesFor` (was `TSL-E309`) and `signatureCount` (was `TSL-E217`) are extracted. |
> | Change History | 1.26 (2026-12-17): CCR-EL-327 — T-P5-13 gives the Effect rows an R-External contract (§9, *The Effect rows*): every `pkg:effect/Effect#…` row the adapter lowers to a `libCall` (and `Effect.gen`) captures every argument place and modifies none, and the capture is modelled (the row's result holds the operand, in JavaScript and in the Lean encoding of EL-COMP-011 §10), so a record handed to `Effect.fail`/`Effect.succeed` that another name reaches is accepted (T-P5-03b finding F6: `Effect.fail(e)` of a parameter was `TSL-E309`). A later write stays refused by the write rules (`TSL-E314`, `TSL-E313`, `TSL-E300`); and an Effect value is now a writable operand of an uncontracted call when its success or error channel can hold a writable slot (it was never one, T-P5-03b): code whose body is not in the program could run it and write what it fails or succeeds with (`TSL-E309`). The port forms stay uncontracted. No new diagnostic code. |
> | Change History | 1.25 (2026-12-16): CCR-EL-321 — T-P2-140 narrows `TSL-E313` (§4a, *The owned local builder*, *A lambda's own builder*): a builder declared, updated and returned inside one lambda block body is judged in the lambda's own frame, with the same conditions as a function body's, and emitted as a `let mut` rebinding inside the lambda's `do` block (`xs.map((x) => { const out = []; out.push(x); return out })` extracts, `#guard`ed against Node). A builder of an enclosing frame that a lambda updates, reads or captures stays `TSL-E313` (the lambda may run any number of times, or never), as do a lambda's own builder read by a nested closure or stored, the map write-back inside a lambda, and a generator block's locals. No new diagnostic code. |
> | Change History | 1.24 (2026-12-15): CCR-EL-316 — T-P2-139 narrows `TSL-E313` (§4a, *The owned local builder*, *The splice rebinding*): `Array#splice(start, deleteCount, ...items)` as a statement on an owned local builder is admitted and emitted as the fallible rebinding `out ← TsLean.Array.splice out start deleteCount items` (`lean/TsLean/Array.lean`), whose clamping of a negative, NaN, infinite or out-of-range `start` and `deleteCount` is ECMA-262 §23.1.3.31's (`#guard`ed against Node; an omitted `deleteCount` deletes to the end; a fractional bound, which the model erased, is a model failure `nonIntegral`, never a value). Admitted only when `start` is given and `start` and `deleteCount` are typed `number` or a numeric literal: a `deleteCount` that may be `undefined` (`+0` when passed, to-the-end when omitted) stays `TSL-E313`, as does a kept result (`const removed = out.splice(0, 1)`). `sort`, `reverse`, `fill`, `copyWithin` and every other writer stay `TSL-E313`. No new diagnostic code. |
> | Change History | 1.23 (2026-12-12): CCR-EL-304 — T-P0-75 narrows `TSL-E304` (§5a, *The visited set of an explicit-stack walk*): in a last-in-first-out walk `while (stack.length > 0) { const current = stack.pop(); if (current === undefined) continue; if (seen.has(current)) continue; seen.add(current); <visit> }` whose visit only adds string or boolean values computed from `current` to result sets and pushes strict sub-values of `current`, the identity-keyed `seen` changes nothing the function returns on an acyclic argument graph, so the lowering drops it (`packages/front/src/lower/visited-set.ts`). `iterative-role-names.ts#roleNames`, `#flattenPermissions` and `#flattenAll` extract. A cyclic argument graph is outside the contract (the model has no cyclic value; the introduction's statement that an admitted declaration cannot observe argument aliasing gains this one bounded exception). Every other `Map` key or `Set` element of a non-primitive type stays `TSL-E304`. No new code. |
> | Change History | 1.22 (2026-12-12): CCR-EL-301 — T-P0-79 narrows `TSL-E313` (§4a, *The taking call*): a `pop()` or `shift()` on an owned local builder whose result is the whole initialiser of a `let`/`const` (`const frame = stack.pop()`) is admitted like the statement form, and emitted as the element read (`List.getLast?` / `List.head?` of the builder's value, an option) followed by the rebinding. `fixtures/apps/iterative-json-depth-guard.ts#exceedsJsonDepth` extracts; the explicit stacks of `iterative-role-names.ts` now stop at their identity-keyed `Set<Role>` (`TSL-E304`, §5). Every other use of the result of a writer stays `TSL-E313`. No new diagnostic code. |
> | Change History | 1.21 (2026-12-12): CCR-EL-302 — T-P2-31 narrows `TSL-E313` (§4a, *The owned local builder*): a receiver-mutating call statement (`push`, `unshift`, `pop`, `shift`, `Map#set`/`delete`/`clear`, `Set#add`/`delete`/`clear`) on a local of the function's own body, initialised with fresh storage, never assigned, and otherwise only read (field/element reads, value-returning built-in receivers, spread items, a `for…of` it does not update, `return`), is admitted and emitted as a rebinding of the local; the get-then-push idiom over such a `Map` builder (`const e = m.get(k); … e.push(v)`) is lowered to `m.set(k, [...e, v])` under the stated path and holder conditions (no other `get` local, iteration or callback can hold a stored array). `fixtures/apps/group-by-head.ts#groupByHead` and its copy in `field-path-project.ts` extract. Every other operand, `splice` and the other writers stay `TSL-E313`. No new diagnostic code. |
> | Change History | 1.20 (2026-12-12): CCR-EL-299 — T-P5-09 (H-14, plan amendment 2026-12-01) states, after the rule table of §6, why the vacuous relation of R6 and R8 for a value passed at an `unknown` position stays sound once a declared record can be recovered from `unknown`: the one admitted recovery, the ASSUMED cast `JSON.parse(s) as T` (EL-COMP-011 §12), holds no program value (its operand is the parse of a string, so the record is a fresh value the parse builds, aliased by nothing a call received), and the model decodes it at `T` (a JSON array or primitive never lands at a declared record: a model failure); it is not exact. A cast of any other `unknown` value and a type predicate `x is DeclaredRecord` on one stay refused (`TSL-E101`). No rule and no diagnostic code changes. |
> | Change History | 1.19 (2026-12-11): CCR-EL-290 — T-P6-24: §6 *The exact origins* adds an exact module constant: a module-level `const` initialised by an object literal (no spread, no `__proto__` member, at its own type, nested values exact for the deep reading) that no code of the program writes. A helper returning one has an exact result, a spread over one needs no realm assumption 6. §6 *Listed reflection* lowers `Object.keys`/`values`/`entries` of one to the list they return, in OrdinaryOwnPropertyKeys order, on the final program. |
> | Change History | 1.18 (2026-12-03): CCR-EL-285 — T-P3-17 gives R-External (§9) the contract its precondition names: the TSIR external record carries an optional `contract` (`modifies`, `captures`: argument places, `"receiver"` or an argument index; EL-COMP-005 §2, `tsir/0.9`), copied from the external's library registry entry. A contracted external is judged place by place: an operand at a place its contract neither modifies nor captures is accepted whatever it is (`peek(b)` with `peek: { modifies: [], captures: [] }` and `b` a parameter record is extracted, `TSL-E309` uncontracted); a `captures` place is refused unless the operand is uniquely owned, as before; a `modifies` place too, `TSL-E309` naming the declared write, because the translator does not carry an external's write back to the call site (an external is an opaque Lean constant: there is no post-state to settle as a backward callee's, §13). An uncontracted external, a `libCall` of a `pkg:` model and the other two shapes are judged as before. §13's R-External row no longer says that no external carries a contract. Behaviour change: an acceptance widening only where a registry contract exists (none in the corpus). |
> | Change History | 1.17 (2026-12-03): CCR-EL-284 — T-P4-15 (ADR-EL-014 amended): the introduction no longer names "DRT heap-graph generators, which exercise every refusal" as a consumer. The DRT inputs are trees (EL-COMP-009 §8.7): a declaration these rules admit cannot observe argument aliasing within its contract (no parameter write reaches an extracted declaration, §4a/§8; identity on non-primitives is refused, §5; a backward function's written parameter is uniquely owned, §4), and a refused declaration is never run, so the refusals are enforced at extraction only. No rule changes. |
> | Change History | 1.16 (2026-12-02): CCR-EL-270 — T-P3-10 (a) enforces §9 R-External: `TSL-E309` is produced by a new §13 pass (`ownership/external.ts`) over an uncontracted external (a package export, a host global outside ECMA-262), a call of a function value whose body is not in the program, and a built-in that calls such a function value with what it hands its callback; §9 states the three shapes, which function values are known, and that no external carries a contract clause yet. (b) Rewrites the last paragraph of §13: its sentence that a function with a non-empty `mutatesParams` stays refused as long as no backward function is emitted for it was superseded by CCR-EL-216 (T-OUT-03, EL-COMP-008 revision 1.36), which emits a function whose written parameters are all proven uniquely owned as a backward function. §13 now states which functions are emitted forward, which backward, and which are refused with `TSL-E500`, `TSL-E501` or `TSL-E505`, as the translator does today. Review round 2 (same revision): a union of primitives (EL-COMP-005's `typeofUnion`, T-P6-08) holds no writable slot, like an enum. |
> | Change History | 1.15 (2026-10-11): CCR-EL-237 — T-FLOW-22 (C01.16; D-02, D-09) closes the limit §6 *Non-record values* recorded: a parameter whose declared type is a type parameter of the callee's own signature (`<T extends Iterable<Len>>(x: T)`) is related through the base constraint of that type parameter, not through the instantiated type (which is the argument's own: R1 saw nothing to find). The checker adapter gains `declaredSignature`, `baseConstraint` and `declaresConstraint`, all read through `certain`. A declared constraint the checker cannot answer (`T extends U, U extends T`) is a residual (R9b), never the instantiated type; a constraint the relation answers but cannot take apart, an unconstrained and a class's type parameter are related as before. A type parameter nested in a parameter type (`ReadonlyArray<T>`) stays a filed gap (T-FLOW-29). The catalogue DOES have constrained type-parameter parameters (`Object.assign`, `Object.freeze`, `Promise.all`); their constraints hold no declared record, so none is newly refused. |
> | Change History | 1.14 (2026-10-11): CCR-EL-235 — T-P3-13: §6 *Declared exact boundary* records the ASSUMED boundary `a:exact.<fn>.<param>` with the assumption kind `exact` (EL-COMP-005 revision 1.20 §7, `tsir/0.4`) instead of `cast`. The rule itself (which reads it admits, `TSL-E262`, the caller obligation) does not change; the report already lists the boundary as the register kind `exact-boundary` (EL-COMP-013 §4). It is unrelated to the solver-exactness flag `QueryEvidence.exact` (deleted by T-CLAIM-07). |
> | Change History | 1.13 (2026-10-06): CCR-EL-217 — T-SRC-04 (C11.1, C11.4; D-09, D-10 §7, D-11) defines the freshness of a value by ONE rule and widens acceptance to match. §1 gains **fresh storage** and **uniquely owned**; **locally allocated** is now "every reaching definition is fresh storage". §4 (R-UniqueParam) accepts an argument that is uniquely owned, and §4a (R-ReceiverMutation) a mutated operand that is fresh storage, where each listed its own cases (`isAllocation` had no conditional, logical expression, cast or fresh-container result; `isFreshTemporary` no logical expression and no opaque constructor; `isFreshAllocation` no constructor, conditional, cast or fresh-container result). Behaviour change, an acceptance widening and never a new refusal: `const t = c ? [] : []; t.push(1)`, `const t = xs.slice(); t.push(1)`, `const t = [1, 2] as number[]; t.push(3)` (TSL-E300); `(xs.slice() || [1]).push(2)` (TSL-E313); `touch(new Map())`, `touch(c ? [] : [1])`, `touch([1] as number[])` (TSL-E301) are no longer refused for freshness. Every one is a fresh top-level allocation (and, for §4, one that holds only fresh or primitive values) and agrees with Node (`packages/translate/test/fresh-shapes.test.ts`). Not widened: `touch({ inner: a })` and every fresh value that holds a shared one (`new Map().set(k, a)`, `[].fill(a)`, `[b].concat(a)`, `xs.slice()`: the copy holds its source's elements), which stay refused (55baac12). A closure is fresh storage holding its captures; a container built by a callback that returns a reference holds a value of unknown origin. A `when` test, a conditional's test and an index key are read, not held. No diagnostic code is added. |
> | Change History | 1.12 (2026-10-05): CCR-EL-208 — T-FLOW-11 (C01.7, C03.1; D-02, D-10 §7) makes the relation at an opaque call site total. §6 *Non-record values* replaces the open-ended list of constructors ("a parameter type none of these … is not related; such a call's argument is then an opaque value to the model") by the rule table R1 to R9 over the checker adapter's decoded types, the catalogue's `libTypeFacts` replacing the `ELEMENT_CONTAINERS` name table: a union, an intersection, an iterable-like reference, a tuple, a callable type and an index-signature type are related by a named rule, a type no declared record is reachable in is related vacuously (R8), and any other parameter type is a residual that is related vacuously when the argument holds no non-record value (R9a) and otherwise refused `TSL-E305` (R9b); no residual kind is ASSUMED (R9c has no producer). Behaviour change: a call whose parameter type was silently left unrelated (an intersection or tuple the mapper refuses, a type parameter, a mapped or conditional type) is now related or refused. No diagnostic code is added. Review round 2 (same revision): the characters of a string-like argument are typed `string`, never the argument's literal or enum type (an equal union constituent no longer absorbs their flow); a `Set`'s and a generator's element and a `Map`'s entry tuple have checker types, so such arguments are related, not over-refused; two containers of different kinds at R1 are a residual; the catalogue's `libTypeFacts` also names `Set`, `ReadonlySet`, `MapIterator` and `Generator`. Known limit: a generic constraint (`<T extends Iterable<Len>>(x: T)`) is related through the instantiated parameter, the argument's own type; only a package callee can have one and relating through it needs the uninstantiated signature and the base constraint of its type parameter, which the closed adapter does not offer. Review round 1 (same revision): an argument union is split into its own constituents and a union parameter's constituents the value is not assignable to never absorb a flow (nested sites carry checker types; elsewhere every constituent must be related); a value the callee passes that the mapper does not take is related to the function's parameter at any depth (`reachesRecord`), and a rest parameter's element is modelled; template-literal and string-mapping parameters are inert. |
> | Change History | 1.11 (2026-10-05): CCR-EL-201 — T-BLT-05 (C03.9, C03.10, C03.2; D-03 §7, D-10 §3) re-expresses R-Exact's reflective list (§6) and the refused realm operations (§10) as catalogue facts and deletes the text-keyed tables. §4a names the built-in catalogue (`packages/tsir/src/builtins/`, `facts.writes`) instead of the receiver-mutation table T-BLT-02 deleted from `packages/front/src`. §6's reflective reads are the catalogue rows whose `facts.reflects` is set — `Object.keys`/`values`/`entries`/`getOwnPropertyNames`/`getOwnPropertyDescriptors`/`getOwnPropertyDescriptor`/`getOwnPropertySymbols`/`hasOwn`, `Object.assign` (its sources), `Object.prototype.hasOwnProperty`/`propertyIsEnumerable`, `Reflect.has`/`get`/`ownKeys`/`getOwnPropertyDescriptor` and `JSON.stringify` (deep) — read by `ownership/exact.ts#reflectiveReads` through `builtinCallOf`; `ownership/exact.ts` no longer keeps `OWN_KEY_READERS`, the loose `Object`/`JSON` owner test or T-BUG-05's `REFLECTIVE_READERS`. §10's refused operations are the rows whose `facts.realm` is `refused` (twelve: `Reflect.get`/`set`/`has`/`ownKeys`/`defineProperty`/`setPrototypeOf`/`deleteProperty`, `Object.defineProperty`/`defineProperties`/`setPrototypeOf`, `new Proxy`, `Proxy.revocable`), recognised in `lower/expr.ts#lowerCall` by resolved origin; `ownership/realm.ts#realmOperationRefusal(ref)` spells the message from the ref and `REALM_REFUSED`/`REFLECTED_OPERATIONS`/`reflectedOperationRefusal` are gone. No rule changes: the refused set and the diagnostics are T-BUG-05's. `structuredClone` is a global function with no catalogue member (a bare global identifier has no owner symbol); it is refused earlier (TSL-E213) and is not a row. |
> | Change History | 1.10 (2026-10-05): CCR-EL-202 — T-FLOW-07 (C01.5; D-02 Decision 8) replaces the black-box `widening-flows.test.ts` with the source guard `conversion-point-guard.test.ts`; §6 now names the guard, which keeps the translator to one conversion point (`convert.ts`, applied once in `emitExpr`). No rule changes.
> | Change History | 1.9 (2026-10-04): CCR-EL-192 — T-FLOW-04 (C01.1, C01.2, C01.4, C01.9; D-02 Decision 5) makes §6 read the flow-position table of EL-COMP-005 §6.1 instead of two hand-kept enumerations. The *Widening* list (a `let`, a `return`, a lambda body, a required field, a same-program argument, a conditional arm, a cast, a thrown value) and the *Non-record values* list (a whole-local assignment, every literal field and item, a logical operand, a local function value, the flows inside array, `Map` and `Set` calls) are replaced by one rule: both predicates (`missingOnWidening`, `nonRecordFlow`) run at EVERY flow site, `checkOnly` ones included. The positions the lists skipped are now visited: an assignment to a field or element place (`box.f = xs`, `a[i] = r`; C01.9), a logical operand, an array item, an optional record slot, a `spreadMerge` props field, and an argument of a local function value or a modelled library call for the widening predicate. `missingOnWidening` also mirrors the variant injection from a separately declared record into a union (every absent optional field of the matching variant) and functions with variance. The *Non-record values* paragraph is kept for the opaque sites, related at lowering. No diagnostic code changes. |
> | Change History | 1.8 (2026-10-01): CCR-EL-182 — T-BUG-05/T-P3-12 enforces two of the six §10 realm assumptions structurally: §6's reflective-read list grows from five entries to the full D-03 list (`hasOwn`, `hasOwnProperty`, `propertyIsEnumerable`, `getOwnPropertyDescriptor(s)`, `getOwnPropertySymbols`, `Reflect.has`/`get`/`ownKeys`/`getOwnPropertyDescriptor`, `structuredClone`), each refusing a non-exact operand with `TSL-E305`; §10 now names the reflected realm operations refused with `TSL-E310` whatever their operand (`Reflect.get`/`set`/`has`/`ownKeys`/`defineProperty`/`setPrototypeOf`/`deleteProperty`, `Object.defineProperty`/`defineProperties`/`setPrototypeOf`, `new Proxy`/`Proxy.revocable`) and the accessor/`valueOf`/`toString`/`[Symbol.toPrimitive]` rule for user data types, both recognised by resolved origin only (ADR-EL-005), never callee text — a user value shadowing a realm name is unaffected. `ownership/exact.ts`'s loose `Object`/`JSON` owner test is kept (a false match refuses more, never less) beside a new exact-id table; `ownership/realm.ts`'s `reflectedOperationRefusal(calleeText)` is replaced by `realmOperationRefusal(originId)` over an origin-keyed set; `lower/expr.ts#lowerCall` checks it immediately after resolving the callee's origin, before any other refusal, so `Reflect.get` reports `TSL-E310` rather than an `any`-result or TSL-E101 refusal, and `Reflect.set` reports it rather than TSL-E313; `types.ts` refuses a named interface/type-literal/class whose declared member is an accessor or named realm member (excluding ES-lib declarations: `Map.prototype.size` stays modelled), with the transitive type-mention closure the `refusedEnums` pattern already gives named declarations. `Object.getOwnPropertyDescriptor` and `getOwnPropertySymbols` keep their pre-existing, independent refusal codes (`TSL-E100`: the lib signature's first parameter is typed `any`; `TSL-E102`: `symbol` is outside v0) rather than becoming `TSL-E305`, since those gates run before the reflective-read check reaches them (probed, not guessed; handoff). `__proto__` needs no new rule: an object-literal `__proto__: v` already refuses with `TSL-E214`, and a read through it needs `unknown`, already `TSL-E101` (probed). `fixtures/golden/tsir/**` unchanged (48 goldens, 0 diff) and the Lean corpus unchanged (129 files byte-identical): no corpus declaration uses a realm operation or an accessor/valueOf type. |
> | Change History | 1.7 (2026-09-30): CCR-EL-177 — T-P3-15 refuses the structural flow of a value whose runtime kind is not an object record into a declared record type. TypeScript lets an array, a string, a `Map`, a `Set`, a function or a number flow into a record type naming only properties it has (`const v: Len = xs` with `interface Len { readonly length: number }`); the T-P3-11 review's probes (`{ ...v }` after such a flow) were extracted and relied on realm assumption 6, although a spread copies none of those properties (`length` and `name` are own but non-enumerable, `size` and `toFixed` inherited; Node: `{ ...[1, 2] }.length` is `undefined`), and the translation had no conversion (ill-typed Lean). §6 now refuses such a flow with `TSL-E305` wherever a value lands in a declared type (the widening flows, a whole-local assignment, every field and item of a literal, a logical operand, a call of a local function value, and the flows inside an array, `Map` or `Set` method call), whatever the value's origin, also below a field, an element, an option, a `Map`/`Set` component or a function's parameter or result; condition 2 of the assumption-6 admission states that the spread value's runtime kind is then an object record, and §10 that assumption 6 excludes a non-record argument at the program's boundary. A test places an array probe at every place the translation converts a record (`packages/translate/test/widening-flows.test.ts`). No outcome of `fixtures/apps` changes. Review amendment: a non-record value handed to a library, external or adapter call (or a `new` on a library constructor) whose resolved signature expects a record compiled in Lean, because an external's Lean signature follows the call site (`Array.from(xss, (l: Len) => ({ ...l }))`, `Array.of<Len>(xs)`, `[{ length: 1 }].fill(xs)`, `new Map<string, Len>().set("a", xs)`); the lowering now relates each argument to the checker's instantiated parameter type and refuses it with `TSL-E305` at the argument, and §6 no longer claims such a flow fails to type-check. Second review amendment: a parameter type the mapper does not take whole is also taken apart by the elements a string (its characters), a `Map` (its entries) or an array-like record supplies to an iterable-like parameter, a tuple element type element by element, a function type by its call signature and an index-signature type by its value type (`Array.from<Len>(s)`, `Array.from(m, (l: Len) => l)`, `new Map<string, Len>(m)`, `Object.values<Len>({ a: xs })`, `s.replace("a", (m: Len) => …)` compiled and credited assumption 6); the §6 residual names what is still not related. |
> | Change History | 1.6 (2026-09-30): CCR-EL-173 — T-P3-14 ties §6's widening flow list to the translation's record conversions. A test places one non-exact probe record in every TSIR position (the shared position tables, under every block host and statement position, at the record type with an extra optional field and with the tables' own types) and requires an R-Exact widening finding wherever the translation rebuilds it with the field absent. It found three conversions the list missed, now refused with `TSL-E305` like the others: the operand of an `as` cast or non-null assertion (`(r as Noted).note` with `r: Rule` was extracted and read `none` where JavaScript reads the excess own key), a thrown value converted to the function's thrown type (lambda bodies included), and a `return` in a lambda whose type is not a function type (it inherits the enclosing result). Reviewer amendment: an exact origin was wrong for a spread construction narrowed to a record without one of its own type's fields (`const r: Rule = { ...noted }` keeps `note`: TypeScript does not check a spread's keys for excess); the widening of such a value back to a record with `note` was extracted and read `none` where Node reads the copied key. Such a spread is now exact only at a type whose record names every field of its own type (nested values at the slot of the type the literal flows into), so the widening and reflection over it are refused with `TSL-E305`. |
> | Change History | 1.5 (2026-09-30): CCR-EL-162 — T-P3-11 carries out human gate H-12, option (b). §10 states a SIXTH realm assumption verbatim, "declared properties are own, enumerable data properties", and records the `Object.create` witness as the input it excludes. §6 admits under it a spread in FIRST position (nothing before it in the literal) over a non-exact value whose type is a declared record, when every field of the literal's type is a declared field of that record or set by an explicit property after the spread; the declaration carries a located reliance `a:realm.6.<name>.<n>` (and every declaration that uses it one naming it), its result is still not exact, and every other R-Exact finding refuses its declaration (`TSL-E305` is enforced; the `enforceExactness` option is removed). §6 also refuses a widening conversion of a non-exact value to a record type that names a field the value's type does not declare (an excess own key supplies it in JavaScript; the translation rebuilt the record with the field absent), R-Exact now also checks module constants, and `//@ exact <param>` is scanned (an ASSUMED boundary, `a:exact.<fn>.<param>`). §13 moves R-Exact to enforced. On `fixtures/apps` no outcome changes: `simplify-policy#simplify` and `payment-service#withStoredReceipt` stay extracted and are the only declarations relying on assumption 6 (the 25 theorems about `simplify` hold under it). Reviewer amendment: §6 condition 3 also refuses a spread that would copy `message`, `cause` or `stack`, which an instance of the Effect adapter's Error-derived data classes (`Data.TaggedError`, `Schema.TaggedError`) holds as own NON-enumerable properties and which flows structurally into any record declaring them (§10, Node witness); the assumption is never credited for those names. |
> | Change History | 1.4 (2026-09-29): CCR-EL-152 — T-P3-08 runs the ownership passes in extraction (§13). R-Escape, R-LiveIteration (`TSL-E300`, `TSL-E306`), R-UniqueParam, R-ThrowPath (`TSL-E301`, `TSL-E307`) and the collection half of R-Identity (`TSL-E304`, now enforced) refuse their declaration after lowering, with a located diagnostic, a `refused` outcome and the `TSL-E217` closure over its users; every surviving function carries its §2 facts in TSIR and every module the §10 realm assumptions. §6 is sharpened: exactness is a property of the reflected VALUE (a same-program function whose every return is exact is an exact origin, a greatest fixpoint; a conditional or logical choice between exact values is exact; a value that is not a fresh literal is exact only at its own declared type), `JSON.stringify` requires every nested value exact, and `Object.getOwnPropertyNames`, `getOwnPropertyDescriptors` and the sources of `Object.assign` are reflective reads. R-Exact is computed on every extraction but NOT yet enforced: on `fixtures/apps` it refuses `simplify-policy#simplify` (25 merged theorems) and `payment-service#withStoredReceipt`, which is human gate H-12 (T-P3-11). Two escape-rule gaps the lowering's `TSL-E313`/`TSL-E314` masked are closed (a non-primitive field read aliases its root; a module-level value written in place has escaped), a whole-parameter rebinding is no longer a parameter mutation, and `TSL-E313` does not narrow here (T-P2-31). |
> | Change History | 1.3 (2026-09-29): CCR-EL-151 — T-P0-47 adds §4a (receiver-mutating built-ins) and the `TSL-E313` row. `Map#set`, `Array#push`, `sort`, `Object.assign(target, …)` and the rest of the ECMA-262 table change the value they are called on; the value semantics of the emitted Lean has no such update, so the mutation vanished (`fixtures/apps/group-by-head.ts` extracted to a function that could only return the empty map). Until backward functions carry the update (T-P3-05, T-P3-08), the lowering refuses the enclosing declaration unless the mutated operand is a fresh temporary. Reviewer amendment: §4a also states R-InteriorAssignment (`TSL-E314`): an interior assignment `o.f = v` / `xs[i] = v` rebinds only the root name, so an aliased `let` local kept the stale value in Lean. |
> | Change History | 1.2 (2026-09-29): CCR-EL-147 — T-P0-34: §9 R-Capture states which half is enforced where. The write half (a closure assigning a capture, or writing through one) and the read half (an enclosing-function assignment the closure would observe differently, `lateCapturedWrite`) are both enforced at the lowering (`lowerLambda`) as `TSL-E302`; the read half refuses an assignment textually after the closure or in a loop that also creates it, exempting a callback consumed in place. T-P3-08 must not duplicate either check. |
> | Change History | 1.1 (2026-09-29): CCR-EL-146 — T-P0-30 wires two rules into the lowering ahead of T-P3-08: R-Identity for `===`/`!==` (`TSL-E303`, `packages/front/src/lower/expr.ts` through `checkIdentityEquality`) and the write half of R-Capture for block-bodied lambdas (`TSL-E302`). The `Map`/`Set` key and `includes`/`indexOf` halves (`TSL-E304`) stay with T-P3-08; the array `includes`/`indexOf` rows model number elements only, so an object-typed membership test is the opaque external until then. |
> | Change History | 1.0 (2026-09-28): CCR-EL-132 — T-P3-01 establishes the Tier-1 rule set: the place/allocation/escape model over TSIR, the uniqueness obligation for mutating parameters, the identity rule on primitives only, exactness for reflective operations, the live-iteration rule, the throw-path rule, the callback/capture and external-contract rules, the realm assumptions, and the `TSL-E300`–`TSL-E312` diagnostic block registered in EL-COMP-008 (revision 1.6). |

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
`borrowedLocals` local is refused with `TSL-E312`; mutation after escape is refused with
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
  `for…of` whose body does not update it (JavaScript's iteration is live, §7), and `return out`,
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
`deleteCount`, which JavaScript truncates but the model's `JsNum` erased, is a model failure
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
exactness obligations of the reflective forms that v0 admits) — is applied to a value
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
value.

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
   type or set by an explicit property that follows the spread on every path (a top-level
   property group after it; a property inside a `when` branch does not count), and none of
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
the model knows). The exactness analysis keeps no list of positions of its own, so a position the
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
residual for that type, and a walk deeper than eight levels is a residual too. A residual is
handled as follows:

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

A parameter whose declared type is a type parameter of the callee's own signature (`<T extends Iterable<Len>>(x: T)`) is related through the BASE CONSTRAINT of that type parameter, not through the instantiated type: the instantiated parameter is the argument's own type, so relating it says nothing about what the callee can do with the value, which it knows only as its constraint (T-FLOW-22). `f(xss)` with `xss: ReadonlyArray<ReadonlyArray<number>>` is a flow of an array into `Len` (R4 through `Iterable<Len>`) and is refused. A constraint chain (`T extends U, U extends V`) is followed to its base; a constraint the checker cannot answer (`T extends U, U extends T`) is declared but unanswered, so the type parameter itself is related, which is a residual (R9b: refused unless the argument holds no non-record value, R9a), never the instantiated type. A constraint the relation answers but cannot take apart (a residual: `Effect<any, any, any>`, `object`, a second type parameter of the callee as in `Object.freeze`'s `{ [idx: string]: U | null | undefined | object }`) is no finding about the argument: the call is related as instantiated, as before. The same holds when the constraint relates the argument (`T extends {}` with an explicit `f<Len>(xs)` still flows an array into `Len`): the constraint only ADDS flows, it never lifts a refusal the instantiated reading gave and never refuses a call T-FLOW-11 accepted. An unconstrained type parameter, a class's (`ReadonlyArray<Len>#includes`, fixed by the receiver's type) and a parameter that merely mentions one are related as instantiated (the last is a filed gap, T-FLOW-29). The catalogue has constrained parameters too (`Object.assign<T extends {}, U>`, `Object.freeze`, `Promise.all<T extends readonly unknown[] | []>`); their constraints hold no declared record, so they relate vacuously (R8).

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
  `x instanceof Date` records its `a:realm.7.<name>.<n>` as well. A test for truthiness or for `undefined` or `null` answers
  the same for every object and relies on nothing.

A conversion into the record member follows *Widening*: the record's missing optional fields are paths, and a literal is
exact there. A cast of the union to its own record (`x as Options`) is the ASSUMED projection of any `as` cast: a value of
another member is a model failure.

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
  (`undefined`, `null`, `S | undefined`), or is optional. The TSIR has one form for `f?: S` under `exactOptionalPropertyTypes`,
  which excludes the nil, and for any other optional field, so both are refused (T-P6-298);
* where an object literal, an update or a merge is built at the union itself, which no flow shows
  (`{ a: 0, ...(c ? { b: undefined } : {}) }`).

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
requires is none of this: its key is in every value. Nor is an optional field of a value whose type is itself an open record,
since the rule held where that value was built.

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
parameter's type, as it does for the plain-object read `o[k]` (T-P2-158). `Object.keys` and `Object.values` of such an
object, which stay opaque externals, and every other reflective read keep the rule.

*Declared exact boundary.* `//@ exact <param>` directly above an extracted function (the
spec-annotation syntax, EL-COMP-008 `TSL-E260`–`TSL-E263`) declares that the argument's runtime
own-key set is exactly its declared type's: a reflective read of that parameter itself is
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

*Where each half is enforced (the lowering, `lowerLambda`).* The **write half** — the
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
- an assignment **before** the closure is created, outside such a loop, is accepted: the
  model captures the value JavaScript will read;
- a callback **consumed in place** (an argument of an `Array`/`ReadonlyArray` method, or
  an immediately invoked lambda) has finished before the next statement, so only an
  assignment inside the closure itself is refused. A closure handed to any other function
  may be kept by it and is not in place.

Module-level `let` and function declarations inside a body are refused earlier
(`TSL-E231`, `TSL-E232`) and never reach this check.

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
a later one names ten and says which entry names the others. A theorem about a declaration that reads the
constant lists the entry, as it reaches the constant. There is no entry for a constant that every use keeps: the program shows every
write of it, and refuses it. Nor for one that no type-valid code can write: a primitive, a `readonly` array of values that
cannot be written, a literal under `Object.freeze` all the way down. (A `readonly` tuple has one: the TSIR does not say which tuples
are.) A `readonly` property is no such promise, since TypeScript
assigns `{ readonly v: number }` to `{ v: number }`.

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

> builtins unmodified; no Proxies; no accessors/`valueOf` on data types; no cross-`await`
> shared mutable state; bounded recursion depth (no `RangeError` stack overflow); declared
> properties are own, enumerable data properties; a value typed `Date` is an object with a
> [[DateValue]] internal slot whose prototype chain includes this realm's %Date.prototype%
> (`instanceof Date` holds); every local-time operation of a run reads one host time-zone offset
> function, which does not change during the run (e.g. `process.env.TZ` is not reassigned), and
> LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify; no text, list, `Map`,
> `Set` or `bigint` grows past the greatest size the JavaScript engine allows (no `RangeError` such
> as `Invalid string length`; a text has at most 536870888 UTF-16 code units in Node).

Two of the nine are additionally enforced structurally where possible: a data type whose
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
(`TSL-E247`) and a module namespace (`TSL-E213`). An object that comes from outside the program is assumed, not refused (below).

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
every plain object in the value, however deep:

- for an `in`, that it has exactly `Object.prototype` as its prototype, and that `Object.prototype` has its standard members
  only. An object without a prototype breaks it, and so does one whose prototype has keys;
- for a read by key, that it gets no key from its prototype. A prototype with keys breaks it. An object without a
  prototype does not: a key it does not own is `undefined` in Node as in the model.

A read by key asks nothing of the prototype, and does not count, where

- the key is written in the program and is a name of `Object.prototype` (`d["toString"]`): Node gives the inherited member of
  every ordinary object, and the model stops, so that nothing is proven of it;
- the key is an own key of the same dictionary: the key of an entry of `Object.entries(d)`, in a `for…of` over it or in the
  callback of an array method on it, where neither `d` nor the entry is given another value.

A value comes from outside as

- a parameter of a function that code outside the program can reach by its name, or of one that the program
  holds as a value. The parameter of a callback of a built-in that only calls it (`facts.onlyCalls`, above) is not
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
`null` or `undefined`, `Array.isArray`, `Object.hasOwn`, `Object.keys`, `Object.values` and `includes`. `for…in`, a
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

Every TSIR module carries the nine as `realm` assumptions `a:realm.1`…`a:realm.9` (T-P3-08,
T-P3-11, T-P6-52, T-P6-54, T-P6-322); the structural refusals are T-P3-12/T-BUG-05 (`TSL-E310`) and P5-05 (`TSL-E308`).

The sixth (human gate H-12, option b) is about how a DECLARED property is stored, not about which
keys exist: a value may still carry excess own keys (§6). It also excludes, at the program's
boundary, a value of a record type whose runtime kind is not an object record (an array, a string,
a `Map`, a function passed where a record is declared: their `length`, `size`, `name` are not own
enumerable data properties); inside verified code such a flow is refused (§6, T-P3-15). It is what a first-position spread over
a non-exact value relies on (§6), and what a run-time test of a union with a record member relies on (§6, *The record
member of a union*, T-P6-108): there it excludes a function or a `Date` that holds the record's fields as its own
enumerable properties too. Each declaration that relies on it names it in its own located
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

The ninth (T-P6-322) is about the engine, as the fifth is, and like the fifth it is module-wide only. In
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

The seventh (human gate H-17, D-17 decision 3; T-P6-52) is what admits a `Date` object. Method
identity comes from the first ("builtins unmodified") and is not repeated; the seventh says that a
value typed `Date` HAS the slot and the intrinsic prototype chain those members read.

- *Coverage by origin only.* It covers the types that resolve, by origin, to the ES-lib `Date`
  interface (ADR-EL-005): every declaration of the type's symbol is in a lib file. A user type
  named `Date`, a program's augmentation of the global `Date`, an interface extending it and a
  class extending it are no `Date` (`TSL-E230`, `TSL-E121`). The model of such a value is the
  time-value cell `TsLean.JsDate.Cell` of `lean/TsLean/Lib/Date.lean` (EL-COMP-006 §4).
- *No other value becomes one.* Inside verified code a flow into `Date` from a value that is not
  one is refused: a cast `o as Date` of another type (`TSL-E305`, as §6 refuses a non-record value
  flowing into a declared record, T-P3-15), an object literal (no record type maps to `Date`,
  `TSL-E214`), a subclass instance (`TSL-E121`). The same holds for a union of primitive members
  and `Date` (`string | Date`, T-P6-57; EL-COMP-005 §3): a cast into it of a value that is neither
  a primitive nor typed `Date` or such a union (an `object`, an `unknown`, a record, a
  `string | string[]`) is `TSL-E305`; a cast into it of a primitive or of a `Date` is admitted.
- *Located reliances.* A member call on a `Date`-typed receiver that is not a fresh intrinsic
  `Date` of verified code (`new Date(…)`, which builds its slot directly, §21.4.2.1, and never
  calls an overridable member) relies on the seventh: the declaration carries a located
  `a:realm.7.<name>.<n>` at the call (n from 1 in source order), in the module's assumptions next
  to the module-wide `a:realm.7`, and in `ExtractResult.realmReliances`, the same way the sixth's
  spreads do. The number-hint coercion of a `Date` (below) is a call of its `valueOf` and relies on
  it likewise. So does every test `x instanceof Date` (T-P6-57; the `typeTest` `instanceof` of
  EL-COMP-005 §6), whatever its operand, a fresh `Date` included: the model answers `true` for the
  `Date` value because %Date.prototype% of this realm is assumed on its prototype chain. The
  declaration carries a located `a:realm.7.<name>.<n>` at the test, and tests and member calls share
  one numbering, in source order: `a instanceof Date`, then `a.getTime()`, then `b instanceof Date`
  are `.1`, `.2` and `.3`. A `typeof` test on a union with a `Date` member relies on nothing, and
  neither does `new Date(d)`, which reads `d`'s slot directly. These calls and tests are the
  assumption's whole trusted surface: realm.7 is not falsifiable by the DRT (a generator only
  produces real Dates, and a `Date` has no tsl-value/0 codec), so they are kept exact.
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
- *Excluded inputs.* At the program's boundary the assumption excludes, in Node: a subclass
  instance whose override is reached without a copy (`class S extends Date { getTime() { return 7 } }`);
  `Object.create(Date.prototype)`, whose `getTime()` throws a `TypeError` (no slot); a cross-realm
  Date, `vm.runInNewContext("new Date(0)") instanceof Date === false`; a Date whose prototype was
  changed by `Object.setPrototypeOf`. On a member call Node throws, or calls a member that is not
  this realm's intrinsic, and the model returns a value. On the test `x instanceof Date`, Node answers `false` for a cross-realm
  Date and for one whose changed prototype chain no longer holds %Date.prototype%, where the model
  answers `true`.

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
  `getTimezoneOffset` is §21.4.4.11's exact `(t - LocalTime(t)) / msPerMinute`, non-integral for an
  offset with seconds. Every emitted definition of a program that reads local time takes the zone as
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
  Europe/Amsterdam, Antarctica/Troll), each run in a process of its own whose `TZ` is the zone, and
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
- *Excluded inputs and a finding.* The eighth excludes `process.env.TZ` reassigned during a run
  (unverified code in the same process can do it; reported, not enforced): Node then answers two
  offset functions in one run (`new Date(0).getHours()` is 0, then 19 after
  `process.env.TZ = "America/New_York"` in a process started in UTC). V8 truncates `getTimezoneOffset`
  toward zero to whole minutes where the offset has seconds (the local mean time offsets of New York,
  London, Amsterdam and others before their first standard time): §21.4.4.11's value is not an integer there, so the engine departs from the
  assumption's second half; the model keeps the exact value and the grid rows record the difference
  as a finding. A DRT run reports it like any divergence, and the run fails: Node really answers
  another number than the one the theorems are about, and the run cannot tell which part of a result
  comes from the offset. It is recognised by its minimal input, an instant before the zone's first
  standard time, and by its two answers: where the function returns the offset itself, a whole number
  in Node and a fraction (`{"frac": ""}`) in Lean.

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
uniquely-owned receiver, refused with `TSL-E311` otherwise (the v0 module shape admits
records with methods only, so this rule guards the record-method form).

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
| `TSL-E311` | §10 | `this`-mutation without a uniquely-owned receiver at every call site |
| `TSL-E312` | §2 | mutation of a place rooted at a borrowed local |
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
into every surviving function's `ownership` field, and every module receives the nine realm
assumptions of §10, then the per-declaration reliances on the sixth, those on the seventh (one per
`Date` member call on a receiver that is not a fresh `new Date(…)`, T-P6-52, and one per test
`x instanceof Date`, T-P6-57), those on the eighth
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
