# EL-COMP-009 — `tsl-value/0` canonical value encoding

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-009 |
> | Revision | 1.46 |
> | Effective Date | 2026-10-01 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.46 (2026-12-27): CCR-EL-455 — T-P6-412 (ADR-EL-014, TSL-S3): §4 *A value typed `unknown`* (new): such a value has a form, where it had none and no function with one was ever compared with Node. The encodings are the ones of §1; which of them says what is new, and no encoding that was written before changes its meaning. §1: `null` inhabits `unknown` too. §7.3 says where it still has no codec (an element of a set, a key of a map, a function or library type, a thrown value). §8.7: how the generator draws one, and ties a string to a key |
> | Change History | 1.45 (2026-12-27): CCR-EL-467 — T-P6-430 (soundness; TSL-S2; ADR-EL-014): §7.3, a string-keyed plain object that is thrown under the opaque carrier is written as the object it is, `{rec}`, and no longer as a `Map`: `throw { a: 1 }` of a `Record<string, number>` and `throw new Map([["a", 1]])` were proved to throw one value. §1, §4: a name of a `{rec}` row that holds a lone surrogate, which only such an object can have, is written `{utf16}`. Every other encoding is as it was |
> | Change History | 1.44 (2026-12-27): CCR-EL-454 — T-P6-411 (ADR-EL-014, TSL-S3): §8.6 *What was compared* (new): a run says how many of the exported functions it compared, and has the verdict `nothing-compared` and exit 3 when that is none; the report is `tsl-drt-report/2`. *The ceilings* (new) hold what is not compared to one committed file. §8.7: the summary of the mutation check names every status, and the kill rate is over all mutants; the score, which left out what was not compared, is gone. No encoding changes |
> | Change History | 1.43 (2026-12-27): CCR-EL-435 — T-P6-262 (ADR-EL-014, TSL-S3; EL-COMP-005 revision 1.47 §4): a `void` may be any value and the model holds none. §7.3: its codec is `TsLean.JsVoid`'s. §8.3: a value there is left out of the comparison, and §8.6 counts the cases (`dropped`) and names the blind spot. Before, a right program whose `void` function gives a value was reported as a divergence. The wire text does not change |
> | Change History | 1.42 (2026-12-27): CCR-EL-450 — T-P6-405 (ADR-EL-014, D-06 A1): §8.3 *What is observed*: a timer that an earlier call left behind and that blocks a shared worker is a runner fault, also when the next case was sent already or is an `async` case that waits. That case got the timeout, the re-run of §8.5 its answer, and the gate passed with nothing reported. The faults of such a re-run are reported too. No encoding and no report key changes. |
> | Change History | 1.41 (2026-12-27): CCR-EL-447 — T-P6-408 (ADR-EL-014, TSL-S3): §8.5 *Cases that have no end* (new) and *The time of the oracle* (new). An answer that took more than the short budget counts as none, whenever it is read. The limit on the Lean side is processor time of the oracle, as that on the Node side is; an oracle that stands still is a `harness` failure. Once three cases of a declaration are confirmed to have no end, its other cases get a tenth of the limit and no second try; the report counts those that had none (`cutShort`), and the outside pin fails on a declaration that has more of them than its pin (§8.6). An `unscripted` answer to an Effect request for which Node had no answer in time is `timeout/unscripted` (§8.1), no fault of the model's port call. A report without such a case has the same bytes. |
> | Change History | 1.40 (2026-12-27): CCR-EL-449 — T-P6-402 (ADR-EL-014, TSL-S3; D-35): §8.7 *What a result holds for*: a run of the mutation check gets a copy of the TSIR goldens without the assumptions, and the key is made of that copy, so a change of an assumption alone leaves every result as it is. No encoding, no verdict and no format changes |
> | Change History | 1.39 (2026-12-27): CCR-EL-429 — T-P6-352 (ADR-EL-014, TSL-S2): §4 *The constants of a record* (new). The record of a variant leaves its tag out, and so does each record its constants (EL-COMP-018), and the codec did not compare them: `{ _tag: "Q", v: 1 }` read at the variant `A` had the encoding of an `A`, so a model that was wrong in the tag alone agreed with Node, and Node was called with a variant that had no tag. The value now must have every constant, and a decoded or drawn one has them. No encoding of a value of its type changes. §8.7 *What a result holds for* (new; D-35, with the format `tsl-drt-mutation/1` of T-P6-402): the keys of the results of the harness mutation report, what a run repeats and what `--check-fresh` accepts; a report of the format `tsl-drt-mutation/0` is no longer accepted (K6). |
> | Change History | 1.38 (2026-12-27): CCR-EL-425 — T-P6-279 (soundness; ADR-EL-014; EL-COMP-018 revision 1.17, `tsir/0.20`): §7.3, the encoding of a value thrown under the opaque carrier has each constant that a record's structure leaves out, at every depth. `throw [{ type: "a", v }]` and the same with `"b"` were one value in Lean and are two in Node. The typed encoder, the decoder and the wire form do not change. Tests: `packages/translate/test/throw-values.test.ts`, `packages/cli/test/drt-thrown-constants.test.ts` |
> | Change History | 1.37 (2026-12-26): CCR-EL-406 — T-P6-277 (TSL-S3; ADR-EL-014; EL-COMP-005 revision 1.45, `tsir/0.19`): §8.7 states how an optional record field is drawn. A present key held `undefined` in half the cases whatever its type, so a right translation of a spread of `{ k?: T }` was reported as a divergence under `exactOptionalPropertyTypes`; it now holds `undefined` only where the declared type admits it. No encoding, bucket or equivalence changes |
> | Change History | 1.36 (2026-12-26): CCR-EL-419 — T-P6-315 (ADR-EL-014, ADR-EL-010): §7.2 *A compiled answer and the model* (new) states what the DRT may conclude from the oracle's answer. Lean's compiler takes a `partial_fixpoint` for a function that always ends, and drops a call whose value is not used (Lean issue 16887, present in 4.34.0): the compiled code then answers where the generated definition is `none`. An agreement therefore says that the model gives this value or none. §8.6 names the blind spot. No answer, bucket or report key changes. |
> | Change History | 1.35 (2026-12-26): CCR-EL-407 — T-P6-281 (ADR-EL-014, D-06 A1): §8.1, §8.3 *What is observed*, §8.5 *Time the machine withholds*: the runner blames a module for the time the module was given, not for the time the machine took. A budget that has passed by the clock on the wall was a `timeout/ok` or `fault` divergence also when the system had not run the worker (a false `fault` of `bulkTotal` in a full check of `main` at a load of 70 to 100). A worker that is not seen to use its budget within a longer limit on the wall is a `harness` failure. No encoding or report format changes. |
> | Change History | 1.34 (2026-12-25): CCR-EL-395 — T-P6-196 (ADR-EL-014, D-06 A1): §8.3 *What is observed*: the death of a shared worker while it is idle, between its last reply and the final settle, is the same runner fault as a death in the settle. The gate asks for the settle once the oracle has answered, so an exit that came earlier was dropped and the gate passed. No verdict, bucket or encoding changes. |
> | Change History | 1.33 (2026-12-24): CCR-EL-380 — T-P6-135 (§7.3, §8.2, §8.7): a union of primitive members with a record member (`string \| Options`, `tsir/0.18`) has a `tsl-value/0` form, so the DRT runs the functions that take, hold or return one. Its value has no wire form of its own (§1 is unchanged): it is its member's own encoding, a record the record's `{rec}`, the member chosen by the value's kind. The record may hold the union. A union with a `bigint` or a `Date` member keeps its refusal, and a refusal of the record refuses the union. This replaces the refusal of revision 1.32 |
> | Change History | 1.32 (2026-12-24): CCR-EL-376 — T-P6-108 (EL-COMP-005 revision 1.40, `tsir/0.18`): a union of primitive members with a record member (`string \| Options`) has no `tsl-value/0` form, so the DRT runs no function that takes or returns one. No encoding changes |
> | Change History | 1.31 (2026-12-23): CCR-EL-371 — T-P6-91 (EL-COMP-013 revision 1.25 §3): §8.6 names one more blind spot of a report, a given function or a port operation that answers two equal calls differently: no case holds one. No encoding, bucket or report key changes. |
> | Change History | 1.30 (2026-12-22): CCR-EL-361 — T-P6-60 (H-18, D-17; EL-COMP-007 §10 *Clock reads*): §8.1 adds the `outside` reason `clock-read`: a case whose run in Node reads the host clock is excluded, for a declaration whose translation reads it, and §8.6 states the report's PROVEN-only warning. No encoding and no report key changes. |
> | Change History | 1.29 (2026-12-22): CCR-EL-360 — T-P6-57 (EL-COMP-005 revision 1.36, `tsir/0.17`): a union of primitive members with a `Date` member (`string \| Date`) has no `tsl-value/0` form, like one with a `bigint` member: a `Date` has no encoding (§1 is unchanged). A declaration with such a parameter or result has no oracle, and the entry's reason names the member; no case is drawn for it. |
> | Change History | 1.28 (2026-12-21): CCR-EL-350 — T-P5-19 (ADR-EL-014, ADR-EL-016; EL-COMP-011 §2; follows T-P5-11, which wired Effect functions into the DRT gate without a spec change because T-P5-18 and T-P4-28/T-P4-29 held this file): §8 states how the gate compares an Effect function's run, as `packages/drt/src/effect-gate.ts` and `compare.ts` do; nothing new is specified. §8.1 *Effect functions*: a case is the arguments, one sampled reply per port operation and one value per required data field; Node runs first under one-reply stubs and no Layer and records its port calls; the oracle is asked with the argument-checked script built from them; the runs are compared channel by channel. New divergence kinds: `<node>/<lean>` over the channels (Node `throw`, `error`, `success`, `failure`, `defect`; Lean `throw`, `success`, `failure`, `defect`), `timeout/<lean>` and `unencodable/<lean>` for an Effect channel, the same-channel kinds `success/success`, `failure/failure`, `defect/defect`, and `unscripted` (the model called a declared operation with an argument list Node did not use). An agreement counts `success` with `ok` and `failure`/`defect` with `throw`. Harness rows: an ill-typed reply or data field, an interruption, an empty cause, a runner cause (`uncloneable` is `unencodable`), a call of an operation no stub binds, an `ok`/`okPost`/`throwPost` answer to an Effect request, an Effect answer to a plain request, an `unscripted` call naming no declared operation. *What is judged outside*: the arguments, the data fields and the scripted rows only; a reply of an operation Node did not call is not in the request. §8.3: a port call's arity or argument leaving its declared parameters is `unencodable`, an erased fact under a port-call argument and a cause with further reasons after the first are `shape`. §8.6: the blind spot "Effect functions run under sampled port stubs, never the module's own Layers; …" that every report states. `tsl-drt-report/1` keeps its shape (new divergence kinds and a blind spot only). |
> | Change History | 1.27 (2026-12-19): CCR-EL-349 — T-P4-29 (ADR-EL-014, TSL-S3; follows T-P4-28, which changed `scripts/drt-mutation.mjs` without a spec change because T-P6-63 held this file): §8.7 states the harness mutation check as the script runs it. Under the PR profile a corpus mutant that survives the PR run is escalated to the nightly profile (the same seed, the case stream extended to the nightly count), judged against an unmutated nightly run of the same modules built from the unmutated sources (a failed rebuild, or an unmutated oracle that fails the nightly gate, is exit 2); a nightly kill or error takes the nightly record with `profile: "nightly"` and the PR run as `pr`, the totals count `killedNightly`, and a mutant the nightly run does not kill stays `survived` with the nightly status as `nightly`; registered equivalences are escalated too, so a claim the nightly run refutes fails the run. `uncompared` for a translator mutant is also judged per declaration: no compared case among its declaration and every corpus declaration whose body names a reaching one (transitively, whole-word match); every other corpus mutant stays at the module level. The score formula, the statuses and `tsl-drt-mutation/0` are unchanged. |
> | Change History | 1.26 (2026-12-19): CCR-EL-347 — T-P6-22 (EL-COMP-005 revision 1.35, `tsir/0.16`): a union of primitive members may hold an array of strings (`string \| string[]`, of tag `object`); its value has no wire form of its own (§1 is unchanged): a string is `{str}`, an array is the array's own `{arr}` at the member's element (the match array's member keeps an absent capture as `{undef}`). §3: the Lean decoder takes `{arr}` to the `.object` constructor at the member's list codec, and the Node side reads an array (`Array.isArray`) as that member. |
> | Change History | 1.25 (2026-12-18): CCR-EL-346 — T-P6-56 (ADR-EL-001, ADR-EL-004; EL-COMP-005 revision 1.33 §3, §8.1) adds the value `{ "null": true }` (§1): `null`, encoded only as a nil of a value whose type is `T \| null \| undefined` (the TSIR option whose `none` is `both`, the value form `nilable`: `{undef}`, `{null}` or the payload's own encoding). Both decoders accept it (the payload is exactly `true`), the Lean side as `TslValue.null` (`TsLean.Oracle.encNilable` / `decNilable` over the carrier `TsLean.Nilable`), and `inhabits` admits it at that option only. `null` stays refused at every other type (an option whose `none` is `null`, the `null` type, an untyped capture): the DRT generator draws `undefined` and `null` for the option of both nils, and the comparator keeps the two nils apart (`null` against `undefined` is a mismatch). |
> | Change History | 1.24 (2026-12-18): CCR-EL-343 — T-P5-22 (ADR-EL-014, ADR-EL-016; EL-COMP-005 revision 1.33, EL-COMP-011 revision 1.14, EL-COMP-013 revision 1.17) states what T-P5-12 shipped without a spec change: §8.6 *The input domains*, the report's `inputDomains` (one raw record `{decl, param, schemaId, drawn, cases, outside}` per schema input domain of a declaration the run read, sorted by declaration then parameter, no claim level; a declaration not run records 0 cases), and §8.7 *Schema-drawn parameters*: a parameter whose schema the harness loads is drawn from the schema (`schemaArgumentsArbitrary`), every other parameter of that declaration from its TSIR type with the module's literal pools, with no directed pool and no tie. |
> | Change History | 1.23 (2026-12-18): CCR-EL-339 — T-P5-21 (ADR-EL-014, ADR-EL-016; EL-COMP-011 §5): §7.6 admits a port whose operations record has a field that is no required operation. A required data field is a value of the services script (the port's record carries it, the oracle decodes it into `R`, the Node stub binds the same value; sampled per case, judged `outside` like an argument); an optional field, data or operation, is absent on both sides (`none` in the oracle's `R`, unbound on Node, not in the script); a data field with no value form refuses the entry, naming the field. `SignatureHistory.signaturesFor` and `signatureCount` of the corpus, refused before ("not a required function"), are answered, and `signatureCount` runs under the PR profile. |
> | Change History | 1.22 (2026-12-17): CCR-EL-333 — T-P5-18 (ADR-EL-014, ADR-EL-016; EL-COMP-011 §4, §6): §7.6 states the wire form of an Effect `Option`/`Result` value on an Effect run's channel, which 1.21 refused (`EFFECT_DATA_NO_CODEC`): the **tagged record** `{rec: [["_tag", "None"]]}`, `{rec: [["_tag", "Some"], ["value", v]]}`, `{rec: [["_tag", "Success"], ["success", v]]}`, `{rec: [["_tag", "Failure"], ["failure", e]]}`, the tag first and the payload encoded at its own type (an `Option`/`Result` nested directly in one is encoded the same way). The Lean oracle encodes `Option A` / `TsLean.Lib.Effect.Either E A` so (`TsLean.Lib.EffectOracle.encOption` / `encResult`); the Node runner reads the runtime value inside an Effect outcome as that record (its `_tag` is on the prototype in effect 4.0.0-rc.117, so a structured clone kept only `value` / `success` / `failure`, and `Option.some(undefined)` and `Option.none()` captured almost alike), and `encodeEffectChannel` (`packages/drt/src/effect.ts`) encodes the capture at the channel's declared type. `optionRow` and `resultRow` of the corpus are answered. Still refused: an Effect `Option`/`Result` inside another value on a channel (an array, a tuple, a record field) and on a port operation's channel (a scripted reply would reach the Node program as a plain record, not an instance). |
> | Change History | 1.21 (2026-12-17): CCR-EL-332 — T-P5-14 (ADR-EL-014, ADR-EL-016; EL-COMP-011 §2, §5, §10): §7.6 (new) states how the Lean oracle answers an Effect function (a declaration, or a constant, typed `Effect<A, E, R>`, `TsLean.Lib.Effect.EffM R E A` in the model): the request carries one more value after the arguments, the **services script** (per port key of `R`, per operation, scripted replies keyed by argument list plus a default, each reply the Node stub's `StubReply` shape); the oracle builds a pure `R` from it and answers the run on the three channels of EL-COMP-011 §2, `{"success"}` at `A`, `{"failure"}` at `E`, `{"defect"}`, plus `{"unscripted"}` for a port call the script has no reply for; `{"throw"}`, `{"fail"}`, `{"none"}` keep their §7.2 meaning. Two decisions, soundness first: (1) the Node stub's reply **sequence** has no pure-`R` counterpart, so the script answers one reply per argument list's model image (a sequence of one reply, or rows keyed by argument), and a call's reply never depends on call order or count; (2) the oracle keeps **no port-call log**: in the pure model the calls a run makes are not part of its meaning except through their replies, and a compiled pure call may be shared or reordered, so a log would compare compiler choices; argument-sensitivity is observed through the script instead: an operation is argument-checked when its script has no default and its rows are exactly the calls Node made to it in the same case, and an `{"unscripted"}` naming an argument-checked operation is a `divergence` (the model called the port with an argument list Node did not use), while one naming any other operation is a gap in the harness's script, a `harness` failure, never an agreement or a silent skip (the §7.2 row and Decision 2 say the same). §7.2 gains the four answers; §7.1 points to §7.6 for the one more request value. An Effect value is still refused where it is not the run's result (an argument, a record field, an Effect `Option`/`Result` on a channel: no wire form). The Effect half of the oracle runtime is its own module, `lean/TsLean/Lib/EffectOracle.lean` (namespace `TsLean.Lib.EffectOracle`), beside the Effect adapter, so the core runtime `lean/TsLean/Oracle.lean` imports no library (INV-EL-021); the core keeps the channel outcomes and the `never` channel's decoder. |
> | Change History | 1.20 (2026-12-17): CCR-EL-326 — T-P6-69 (ADR-EL-014, TSL-C3): §8.3: in the result and in the thrown value, a plain object at a declared plain record type (an interface, an alias, an object type) is compared by its declared fields; an own key its record does not declare is no divergence. TypeScript does not excess-check a value that is not a fresh literal, the translation converts such a value to the record at the flow (D-02), and R-Exact (EL-COMP-007 §6) refuses every reflective read of a value that is not exact, so no verified code reads the keys the record drops. An instance of a class admitted as a record (CCR-EL-320) and an argument after the call are still held to their declared keys. §8.6 lists the blind spot. |
> | Change History | 1.19 (2026-12-16): CCR-EL-323 — T-P6-63 (ADR-EL-014, TSL-C3): §8.3: the runner reports a class instance and then looks inside it as inside a plain object (except a typed array or `DataView`, whose clone keeps its elements), so a fact inside an instance whose own `instance` fact is dropped (an admitted record class at its record) is still a Node-side observation: a nested instance, an own accessor, symbol keys and an array hole each make the case a `shape` divergence naming its path. §8.6: the blind spot of 1.18 is narrowed to the prototype being checked by the class name, not by identity. Where nothing is nested, the facts, their wording and order are unchanged. |
> | Change History | 1.18 (2026-12-16): CCR-EL-320 — T-P6-49 (ADR-EL-014, TSL-C3): programs with classes the front end admits as records (T-P6-05, T-P6-09) run under DRT. §8.3: an instance of a class is still a `divergence`, except where the declared type, walked along the Node value with the runner's own path spelling, reads a record whose name is the instance's constructor name (the root of the result, of a thrown value at its declared thrown type, or of an argument after the call at its parameter type): there the instance is the model's record and is compared by its own enumerable data properties under §8.2; an extra own property is still an undeclared field, the prototype is checked by the class name only, and every other instance (another class name, an anonymous class, a position typed by another record, a non-record, opaque or unguided position) still diverges. §8: a declaration named `Class.member` (the constructor, a method, a get accessor or a static of a class) is not a module export: its oracle entry says `exported: false` even when the class is exported, and it is listed as not run with a reason naming the member; it runs through the module functions that use the class. §8.6: two blind spots are added (class members not run on their own; an admitted-record instance compared by its own data properties, its prototype by name, with no erased-fact walk inside it). Before this, every returned instance of an admitted record class was a spurious `shape` divergence and every class member a harness failure. No input, count or verdict of the PR profile changes (no corpus declaration is a class member or returns an instance). |
> | Change History | 1.17 (2026-12-12): CCR-EL-300 — T-P4-18 (EL-COMP-005 revision 1.30, `tsir/0.12`; ADR-EL-014, TSL-S3): §8 states that Node calls a plain function declared `export default function f(..)` (a TSIR function with `defaultExport`) through the module's `default` export, its oracle entry's `exportName`. The runner looked up an export named `f`, which such a module does not have, so every case would have been a harness failure. No input, count or verdict of the PR profile changes (no corpus function is default-exported). |
> | Change History | 1.16 (2026-12-12): CCR-EL-297 — T-P4-17 (EL-COMP-005 revision 1.29, `tsir/0.11`; ADR-EL-014, TSL-S3): §8 states what Node calls for a monomorphized instance `f__<key>` (a TSIR function with `instanceOf`): the module's export of its generic (`f`, or `default` for a default-exported generic) with the instance's arguments, compared with the instance's oracle entry; type arguments are erased at run time, so that call is the instance. The runner looked up an export named `f__<key>`, which no module has, and every case was a harness failure. The oracle entry carries the export name (`exportName`); a plain function and a constant keep their own name. No input, count or verdict of the PR profile changes (no corpus function is an instance yet). |
> | Change History | 1.15 (2026-12-03): CCR-EL-284 — T-P4-15 (ADR-EL-014 amended by the same CCR, TSL-S3): §8.7 states that the inputs are trees (no case holds two references to one object; a tie copies a structure, never shares it) and why no shared reference is drawn (under EL-COMP-007 a runnable declaration cannot observe argument aliasing within its contract), and that a declaration with a function-typed parameter is not run (a function value has no form, §7.3) and is listed under `notRun`; §8.6 names the two blind spots every report now states ("argument aliasing: …", "function-typed parameters: …"); §5 says the envelope is not a generator shape. The uncalled array-aliasing generator (`heapShapedFor`) is deleted. No input, count or verdict of the PR profile changes: `.reports/tsl/drt/pr.json` is regenerated and differs in `blindSpots` only. |
> | Change History | 1.14 (2026-12-02): CCR-EL-277 — T-P6-14 (EL-COMP-005 revision 1.25, `tsir/0.8`): a union discriminated by a boolean literal property (`success: true \| false`) is encoded like any discriminated union, as `{variant: [name, v]}` (§1 is unchanged: the `{variant}` payload's first element is a string): the name is the variant's tag as a string (`"true"`, `"false"`), and the Node side reads the variant from the boolean in the value's tag field and decodes back to the boolean, not to the string. A string-tagged union is unchanged, and so is the discriminant's property name, which never appears in `{variant}`. §7.3: the structural encoding of a thrown union value puts the boolean back in the tag field (`TsLean.Oracle.encTaggedWith`; `encTagged` is its string-tag case). |
> | Change History | 1.13 (2026-12-02): CCR-EL-276 — T-P6-08 (EL-COMP-005 revision 1.24, `tsir/0.7`): a value of a union of primitive members (`typeofUnion`, `string \| number`) has no wire form of its own (§1 is unchanged): it is its member's own encoding, the member chosen by the value's `typeof` on the Node side and by the encoding's kind on the Lean side (a string or `utf16` string is the `string` member, `int`, `negZero`, `frac` and the sentinels the `number` member, `true`/`false` the `boolean` member). §7.3: the Lean decoder matches the encoding's kind and builds the member's constructor, anything else is malformed; the encoder matches the constructor. A union with a `bigint` member has no form (a `bigint` has none), so its declarations have no oracle and DRT does not run them. The DRT generator draws a member, then a value of it; a correlation tie treats a position as one of the member its value holds. |
> | Change History | 1.12 (2026-11-30): CCR-EL-251 — T-P4-14 (ADR-EL-014, TSL-S3): the outside pin stays fresh. §8.6: the pin is **fresh** only when its `modules` are the run's, path for path and `tsirHash` for `tsirHash`; a module whose TSIR changed since the pin, a module the pin does not have and a module the run does not have are each a **stale** module, named by the run (`STALE PIN <path>`), and fail the gate (exit 1) under `--pin`, with no flag that waives it; so a change that changes the corpus TSIR (a golden regeneration, a new or removed corpus module) re-pins `.reports/tsl/drt/pr.json` in the same change, after the TSIR goldens, the Lean corpus and the digest. `--only` never makes a pin stale (`modules` is the corpus scope). The blind spot "a declaration of a module whose TSIR changed stays unpinned until the next re-pin" is closed: such a declaration is still unpinned in the run that changes it, which fails until it re-pins. `pr.json` stays outside the regenerated-artifact class (D-11), so a task that re-pins lists it in `touches`. `outsideDrift` gains `stale`; `tsl-drt-report/1` is unchanged. 1.11 (2026-11-30): CCR-EL-249 — T-P4-13 (ADR-EL-014, TSL-S3): the outside pin. §8.6: the PR gate is held to the committed PR report of the same run parameters (`.reports/tsl/drt/pr.json`, `ts-lean drt --pin`); a declaration whose outside count of a reason rises above its pinned count fails the gate (`outsideDrift`), so a translation defect whose only effect is a model failure where the translator used to answer is caught, not counted. A declaration is held only when the pin has it at the same case count and its module's TSIR hash is the pinned one; `div?`, `crash` and `node-stack` are not held; a pin of other run parameters is refused; re-pinning is regenerating the report, justified in the handoff; the blind spots are stated, including that a declaration of a module whose TSIR changed stays unpinned until the next re-pin (pin freshness: T-P4-14). §8.1: the `outside` row's gate names the pin. §8.7: such a mutant is killed (`outside-drift`); `outside-only` is now only a change of the outside counts that rose for no held reason. `tsl-drt-report/1` is unchanged. 1.10 (2026-10-08): CCR-EL-220 — T-RUN-06 (C06.7; D-05, D-06, D-10; ADR-EL-012, ADR-EL-014): the oracle protocol carries post-state. §7.2: two new answers, `{"okPost": [v, [p…]]}` and `{"throwPost": [e, [p…]]}` (the result or thrown value, then the post-state of each mutated parameter in parameter order), emitted for a backward-mode declaration (EL-COMP-007 §4, T-OUT-03), compared on both paths; a model fault and a returned `none` carry none; every existing answer is unchanged, and an answer still has exactly one key. §7.3: the post codecs are the mutated parameters' own value forms. §8.1/§8.2: the post-state is compared with the §8.2 rules, a difference is a `divergence` of kind `post/ok` or `post/throw` naming the argument, and a missing, an unexpected or a wrongly sized post-state is a `harness` failure (the row that made every declaration with a declared-mutated parameter a harness failure, "not run", is deleted). §8.3: only an undeclared argument mutation is still a Node-side observation. §8.6: the blind-spot entry for post-state is rewritten. `tsl-drt-report/1` keeps its shape (a new divergence kind and a reworded blind spot only). 1.9 (2026-10-06): CCR-EL-212 — T-CLAIM-04 (C08.4, C08.7; D-08 Decisions 4, 7 and 8): §8.6 — the report is `tsl-drt-report/1`: it records `modules` (`{path, tsirHash}` for every TSIR module of the corpus scope the run read, sorted by path, the same under `--only`, `--jobs` and `--shard`), and `mergeReports` refuses shards whose `modules` differ; TESTED(K, seed) is defined: K is the declaration's agreeing cases (`ok + throw`), never out-of-model ones, judged by `claims.judgeFidelity`; the report itself names no claim level. Nothing else of the report moves (counts, divergences and warnings are byte-identical to `tsl-drt-report/0`). 1.8 (2026-10-05): CCR-EL-198 — T-RUN-03 (D-06 Decisions 6, 7 and Amendment A1): §7.5 states the differential probe, the one "one input on both sides" operation, used by DRT confirmation, shrinking and the time-sensitive retry and by SMT replay (EL-COMP-010 revision 1.6 §7); §8.3 adds the observation "the module left a runner fault" (an unhandled promise rejection or an uncaught exception from a timer, which the runner reports out of band because it belongs to no call), a divergence of kind `fault` that fails the gate (§8.6 is unchanged), with the attribution caveat, the §8.5 confirmation rule and the observability limit (a fault is observed when it surfaces before the reply or within the runner's 100 ms settle bound, measured from the start of the settle, which never changes a call's outcome; a later timer, an `unref()`ed timer and anything after the run ends are not observable; a module that still holds a pending timer or request at the bound gets a `warnings` entry); `tsl-drt-report/0` keeps its shape (a new divergence kind only). 1.7 (2026-10-05): CCR-EL-200 — §7.3: the Lean codecs are rendered from the value forms (`@ts-lean/tsir` `ValueCodec.form`), emitted in the declaring module's own file as `<Module>.Codec`, and used by both the oracle and thrown values; §7.4: compared without a declared record (an opaque throw), a Node field holding `undefined` that the Lean record lacks equals absent. 1.6 (2026-10-04): §1, §3, §5, §6 — a string is one in-memory value (any UTF-16 unit sequence) and `{utf16}` is only its wire form; both decoders are strict and agree on a shared reject list; the two wire laws and the one ref substitution are stated normatively; the golden corpus pins both decoders with a `rejects` list mirrored into Lean; established by CCR-EL-186 (T-VAL-02). 1.5 (2026-10-04): §8.4 rewritten and the §8.1 harness row for an answer whose meaning the encoding leaves open deleted — the DRT harness no longer works around the sentinel spellings: the canonical encoding (§3) separates strings from numbers, so every JSON value has one reading and the comparator reads Lean answers without a type; there is no harness bucket for encoding ambiguity; the blind-spot entry about sentinel spellings is removed; established by CCR-EL-183 (T-VAL-01). 1.4 (2026-10-01): §8.7 — generator power (directed literal pools, correlated values, small integers, composite and high-BMP strings) and the harness mutation check (`scripts/drt-mutation.mjs`, `tsl-drt-mutation/0`); §8.5 — a confirmation that times out or crashes is re-run with six times the budget; established by CCR-EL-180 (T-P4-07). 1.3 (2026-10-01): §1, §3 — a string spelled exactly `"NaN"`, `"+Inf"` or `"-Inf"` canonically encodes as `{utf16}`, never the plain JSON string, so it no longer shares its bare JSON with the matching number sentinel; a version policy paragraph distinguishes a canonical-form move (same name) from a decode-meaning change (`tsl-value/1`); §8.4 restricts the harness's typed re-reading to pre-1.3 artifacts. Established by CCR-EL-181 (T-BUG-03/T-P4-12). 1.2 (2026-09-30): §8 — the comparator and the DRT gate (the four buckets, value comparison rules, the Node-side observations, the sentinel-spelling reading, retry, confirmation and shrinking, the report and the gate verdict) are established by CCR-EL-174 (T-P4-05). 1.1 (2026-09-29): §7 — the Lean oracle protocol (request line, the five outcome shapes, the codec obligations and what the model cannot represent) is established by CCR-EL-153 (T-P4-02). 1.0 (2026-09-27): The `tsl-value/0` value forms, the number/string/comparison alignment with EL-COMP-006 and EL-COMP-014, the shared-reference envelope, and the comparator signed-zero rule are established by CCR-EL-109. |

This document is the normative contract for the JSON encoding that carries
captured TypeScript values between the differential-testing (DRT) TS runner,
the Lean oracle, and the comparator (ADR-EL-014). Plain `JSON.stringify`
erases `-0`, collapses NaN and the infinities to `null`, cannot express
`undefined` or identity, and mangles lone surrogates; `tsl-value/0` exists so
those differences stay visible to the comparison. The reference encoders and
decoders are `packages/tsir/src/value.ts` (TS) and `lean/TsLean/Value.lean`
(Lean); the shared golden corpus `packages/tsir/test/value.golden.json` pins
both to the same cases.

## 1. Value forms

A canonical encoding is exactly one of:

| Encoding | Meaning |
| --- | --- |
| `{ "int": "<digits>" }` | an integral number, exact base-10 digits `-?(0\|[1-9][0-9]*)` (§6); never `-0` |
| `{ "negZero": true }` | negative zero (the payload is exactly `true`) |
| `{ "frac": "<decimal>" }` | a finite non-integral number, shortest decimal |
| `"NaN"`, `"+Inf"`, `"-Inf"` | the IEEE sentinels |
| `true`, `false` | booleans |
| `{ "undef": true }` | `undefined` (the payload is exactly `true`) |
| `{ "null": true }` | `null` (the payload is exactly `true`), a value only as a nil of a `T \| null \| undefined` value (the TSIR option whose `none` is `both`, rev 1.25, T-P6-56), or a value typed `unknown` (§4) |
| a JSON string | a string with no lone surrogate, not spelled `"NaN"`, `"+Inf"` or `"-Inf"` |
| `{ "utf16": [units…] }` | a string containing a lone surrogate, or spelled exactly `"NaN"`, `"+Inf"` or `"-Inf"` (§3 rev 1.3), as UTF-16 code units — a wire form of a string, not a separate value (§3) |
| `{ "arr": [v…] }` | an array / list |
| `{ "rec": [[k, v]…] }` | a record, fields in declaration order, or a plain object that no type guides, its own keys in [[OwnPropertyKeys]] order; `k` is a JSON string, or `{ "utf16": … }` for a name that holds a lone surrogate (rev 1.44; no declared field has one) |
| `{ "map": [[k, v]…] }` | a `Map`, insertion-ordered entries |
| `{ "set": [v…] }` | a `Set`, insertion-ordered distinct values |
| `{ "variant": [tag, v] }` | a discriminated-union value, dispatched by tag (a boolean tag is named `"true"` / `"false"`, EL-COMP-005 §3) |
| `{ "ref": n }` | a shared reference to slot `n` of the nearest enclosing `{ "shared": … }` envelope |
| `{ "shared": { "slots": [v…], "root": v } }` | a captured root with shared identity slots |

JSON `null`, bare JSON numbers, and bare JSON arrays are not modeled values and
MUST be rejected by both decoders. The value `null` travels as `{ "null": true }`
and inhabits only an option whose `none` is `both` (a `T | null | undefined`)
and the type `unknown`; at any other type it has no encoding. JSON numbers occur only for UTF-16 code
units and slot indices — never for modeled values — so no encoding depends on
float precision. A tagged object MUST hold exactly one key; an unknown tag is
rejected.

## 2. Numbers, negative zero, and `frac`

Integral numbers travel as exact base-10 digit strings, so values beyond the
safe-integer range (for example `2^70`) survive byte-exact. Non-integral
numbers carry their shortest decimal. On the TS side both decode back to the
identical double.

Both ECMAScript zeros decode as `int 0` in the Lean value model (EL-COMP-006
§2). The TS encoder therefore emits `{ "negZero": true }` where a captured
value is `-0`, and **the comparator treats `negZero` as equal to `int 0`**:
sign-observing operations (`Object.is`, division by a zero divisor,
`Math.atan2`, `Math.sign` feeding a sign observation) are outside the verified
model per EL-COMP-006 §2 and are refused before they can produce a value whose
comparison would need a zero's sign. A `frac` is a value whose magnitude is
deliberately erased on the Lean side; the TS side keeps the decimal so its own
decoding is exact, and a golden `frac` case uses the empty decimal so the
canonical forms agree on both sides.

## 3. Strings

A string without lone surrogates, and not spelled exactly `"NaN"`, `"+Inf"`
or `"-Inf"`, encodes as a plain JSON string (any valid Unicode scalar
content, including astral characters). A string containing an unpaired
surrogate, or spelled exactly like one of the three IEEE sentinel strings
above (rev 1.3), encodes as `{ "utf16": … }` with one JSON number per UTF-16
code unit: a lone surrogate because JSON tooling cannot be relied upon to
carry it intact, and a sentinel-spelled string because its bare JSON form is
also the encoding of the matching number sentinel (§1) — a plain `"NaN"` is
ambiguous between the string and the number without external typing, and an
untyped reader (`fromJson`, the Lean decoder) always resolves that ambiguity
as the number. The unit values MUST be integers in `[0, 0xFFFF]`. Decoding
the plain form yields a scalar-value string view; decoding the `{utf16}`
form yields the exact code-unit sequence (EL-COMP-014 §1).

**One in-memory string (rev 1.6).** A decoded string is one value, whatever
wire form carried it: any UTF-16 code-unit sequence, lone surrogates included
(ADR-EL-009). `{utf16}` is only the canonical *wire* form of a string that
needs it; it is not a second kind of value, so `{"utf16": [97]}` and `"a"`
decode to the same string, and no reader unifies two string kinds. The
reference implementations hold it as a JS `string` (TS) and a `JsString`
(Lean), and each has one place where a string becomes units (`utf16Units` in
`packages/tsir/src/value.ts`). The encoder chooses the wire form: `{utf16}`
exactly when the string has a lone surrogate or is spelled like a sentinel,
the plain JSON string otherwise.

**Version policy.** A revision that only moves which of two already-valid
encodings is canonical — as this one does — keeps the name `tsl-value/0`:
every artifact either encoder has ever written for a sentinel-spelled string
(the bare string, or `{utf16}`) decodes to that exact string under both
revisions, so no committed artifact becomes unreadable. A revision that
makes an encoding decode *differently* than before — changing what a
previously emitted document means — is `tsl-value/1` and needs an
ADR-EL-014 amendment.

## 4. Records, maps, and sets

Records keep declaration order; the type-guided TS encoder omits an optional
field that is absent and encodes a present `undefined` field as
`{ "undef": true }`, so absence and `undefined` remain distinct. Map entries
and set members keep insertion order. Map and set keys are primitive values
encoded with the same value forms (ADR-EL-012's identity rule: primitives
only). Keys that decode to `-0` fold to `int 0` in the Lean key vocabulary
(EL-COMP-006 §2, EL-COMP-015 SameValueZero).

**The constants of a record.** A record leaves out each property that its type fixes to one string or boolean (EL-COMP-005 §3, EL-COMP-018),
one tag for each union that has it, and so does its encoding. At a union, `{variant}` names one of them, the tag of that union, which tells
the variant. The encoding has no place for the others, nor for any at the record alone, so the codec answers for them:

- a JavaScript value MUST have every one of them, of the same kind (`false` is not `"false"`), at the record and at each union that has it.
  A value with another, or without one, is no value of the type and has no encoding;
- a value decoded at the record or at a union of it, a value the DRT draws there, and an argument made from a counterexample (EL-COMP-010)
  MUST have every one;
- a declaration table that cannot say which unions have a record MUST NOT encode at it.

So a result or a thrown value of Node with another constant than its type says is `unencodable`, a divergence (§8.1), and never agreement with
the variant the model answers; an argument whose constant the call changed is a mutation (§8.3).

**A value typed `unknown` (T-P6-412).** Its form is read from the value, for no
type says more (`encodeUnknownAt` in `packages/tsir/src/value.ts`, `encUnknown`
and `decUnknown` in `lean/TsLean/Oracle.lean`; the carrier is
`TsLean.Unknown`):

| Value | Encoding |
| --- | --- |
| `undefined`, `null`, a boolean, a number, a string | as in §1 |
| an array | `{arr}`, each element a value typed `unknown` |
| a plain object, one whose prototype is `Object.prototype` | `{map}`: a string key and a value typed `unknown` for each own property, in the order of `Object.keys` |
| any other: a function, a symbol, a `bigint`, a `Date`, a `Map`, a `Set`, an instance of a class, an object without a prototype | none; the refusal names what it is |

- The form has what the model has: the own enumerable properties with a string
  key, and the elements of an array. What it leaves out of a value that Node
  returns (an accessor, a symbol key, a hole of an array) the runner observes
  (§8.3).
- `__proto__` and `constructor` are keys like others, and a decoder makes own
  properties of them. Two equal keys are refused.
- Key order is part of the value, integer keys first, since `Object.keys`
  shows it.
- `"toString" in v` is true of an object with `Object.prototype` and false of
  one without a prototype, so the codec gives only the first a form. A run does
  not see the second: the copy that the runner's worker sends has
  `Object.prototype` (§8.6, blind spots; T-P6-421).
- The carrier has a value `other`, of which it knows the `typeof` tag only. No
  decoder makes one. The encoder writes
  `{variant: ["TsLean.Unknown.other", tag]}`, which Node never writes, so a
  model that answers with one diverges.

So `{map}` stands for an object at `unknown` and at a dictionary type, and for a
`Map` at the type `Map`. The type at the position says which. Where no type
does, no value typed `unknown` is encoded (§7.3).

## 5. Shared references

A `{ "shared": … }` envelope resolves identity: `slots` are decoded and
resolved left to right, and a `{ "ref": n }` names the `n`-th resolved slot.
A slot MAY reference earlier slots only (the root any slot); a forward or
out-of-range reference MUST fail the decode on both sides. An envelope holds
exactly the keys `slots` and `root` and does not nest inside another
envelope. After resolution the root carries the values with references
substituted; the comparator compares the resolved root.

The TS decoder (`fromJson`) validates references but returns the envelope
**unsubstituted**; `resolveShared` (`@ts-lean/tsir`) is the one substitution.
The Lean decoder returns the resolved root directly (its documented
behaviour), so a Lean encoder never emits an envelope.

The DRT generators never draw a shared reference (§8.7): the envelope is a
form of the encoding, pinned by the golden corpus (§6), not a shape of the
generated inputs.

## 6. Round-trip and validation obligations

**Strict decoding.** Both decoders MUST reject malformed encodings instead of
guessing. In addition to the shape rules of §1, §3 and §5, the canonical
rules are:

- `int` digits match `-?(0|[1-9][0-9]*)` — no leading zeros, no `+`, no bare
  `-`, no empty body — and are never `-0`: negative zero is `{"negZero": true}`
  only (§2);
- the `{negZero}` and `{undef}` payloads are exactly `true`;
- the `{frac}` payload is a string (`""` from Lean, the shortest decimal from
  TS);
- `{utf16}` is an array of integers in `[0, 0xFFFF]`;
- a tagged object holds exactly one key; a `{rec}` key is a string, or the `{utf16}`
  form of one (rev 1.44); a
  `{variant}` payload is `[tag, v]` with a string tag.

**Laws.** For every value `v` and every canonical document `j`:

- **P1** `fromJson(toJson(v)) ≡ v` (structurally, `{shared}` envelopes kept);
- **P2** `toJson(fromJson(j))` is byte-equal to `j`.

A document is *canonical* when it decodes and re-encodes to itself
(`isCanonical`): a `{utf16}` spelling of an ordinary string, or a plain string
holding a lone surrogate, decodes but is not canonical. Both laws are pinned
by fast-check property tests (`packages/tsir/test/value.property.test.ts`).

**Reject list.** The golden corpus carries a `rejects` list of documents that
both decoders MUST refuse (TS: a `TslValueError`; Lean: `none`); the Lean
mirror holds one `#guard … isNone` per entry. The list includes
`{"int":"007"}`, `{"int":"-0"}`, `{"int":"+1"}`, `{"int":""}`,
`{"negZero":1}`, `{"undef":false}`, `{"utf16":[70000]}`, `{"utf16":[1.5]}`,
`{"int":"1","x":2}`, `null`, `[1]`, `3`, `{"ref":-1}`, a forward `{shared}`
reference and `{"rec":[["a"]]}`.

The golden corpus MUST keep both decoders aligned: every case decodes and
re-encodes to the same canonical form on each side, and the committed Lean
mirror `lean/TsLean/Tests/Value.lean` is checked against the corpus by
`pnpm check` (vitest freshness plus `lake build`). Every committed tsl-value
artifact decodes under the strict `fromJson`.

## 7. The Lean oracle protocol

The Lean side of a DRT comparison is the executable `tsl-oracle`
(`lake build tsl-oracle`, root `lean/TsLeanCorpus/Oracle.lean`). It runs the
**generated definitions themselves** — the constants the proofs are about, with
no `implemented_by` substitute and no re-implementation — on decoded
`tsl-value/0` arguments. The per-module oracles
`lean/TsLeanCorpus/<Module>/Oracle.lean` and the root are generated with the
corpus by `scripts/gen-corpus-lean.mjs` (`packages/translate/src/oracle.ts`);
the shared runtime is `lean/TsLean/Oracle.lean`, and its Effect half (§7.6) is
`lean/TsLean/Lib/EffectOracle.lean`, beside the Effect adapter: the core
runtime never imports `TsLean.Lib.Effect` (INV-EL-021).

### 7.1 Requests

One process serves many requests. Each stdin line is one JSON object
`{"fn": "<id>", "args": [v…]}` where `<id>` is the TSIR declaration id of a
function or module constant (`v:<module path>#<name>`) and each `v` is a
`tsl-value/0` value (§1), one per declared parameter (none for a constant), and,
for an Effect function or constant, one more: its services script (§7.6). The
oracle answers every request line with exactly one stdout line and flushes it;
blank lines are ignored and end of input ends the process.

### 7.2 Outcomes

An answer line is exactly one of:

| Answer | Meaning | Compared? |
| --- | --- | --- |
| `{"ok": v}` | normal completion with the encoded result | yes |
| `{"throw": v}` | a JavaScript exception (`JsFault.thrown`) with the encoded thrown value | yes |
| `{"okPost": [v, [p₁, …, pₖ]]}` | normal completion of a **backward-mode** declaration (one that writes parameters it uniquely owns, EL-COMP-007 §4; `JsResult (E × P) (R × P)`): the encoded result `v`, then the post-state of each of its `k` mutated parameters (the parameters its effect summary declares mutated), in parameter order, each encoded by that parameter's own value form (§7.3) | yes — the result and every `pᵢ` |
| `{"throwPost": [e, [p₁, …, pₖ]]}` | a JavaScript exception thrown by a backward-mode declaration: the encoded thrown value, then the same post-state **as it is at the throw** (JavaScript preserves a partial mutation; the post-state on the throw path is part of the backward function, ADR-EL-012) | yes — the thrown value and every `pᵢ` |
| `{"fail": "<reason>"}` | execution left the verified model (`JsFault.model`): `unsafeNumber`, `nonIntegral`, `signOfZero`, `unsupported`; or `input:<reason>` when an argument cannot enter the model faithfully (§7.4) | no — outside the model |
| `{"none": "external" \| "divergence"}` | the run returned `none`: `external` when the function's call closure reaches an unmodelled library operation (an `opaque` whose compiled default is `none`; the model leaves the value undetermined), `divergence` otherwise (the model denotes ⊥) | no — outside the model |
| `{"error": "<message>"}` | the request itself is wrong (unknown id, wrong arity, a malformed or ill-typed argument, a declaration with no oracle and why); nothing ran | never — a harness defect |
| `{"success": v}` | an **Effect function**'s run (§7.6) succeeded with `v`, encoded at `A` | yes |
| `{"failure": e}` | an Effect function's run failed **typed** (`EffFault.fail`) with `e`, encoded at `E` | yes |
| `{"defect": d}` | an Effect function's run died (`EffFault.die`) with the untyped payload `d` | yes |
| `{"unscripted": c}` | an Effect function's run called a port operation with an argument list its services script has no reply for; `c` is `{rec: [["key", k], ["op", o], ["args", {arr: …}]]}` | yes, never an agreement — when `c` names an **argument-checked** operation (§7.6 Decision 2: no default, rows exactly the calls Node made to it in the same case) it is a `divergence` (§8.1): the model called the port with an argument list Node did not use; for any other operation it is a gap in the script the harness built, a `harness` failure (§8.1), never a silent skip |

A declaration is answered with `okPost` / `throwPost` exactly when it is a
backward-mode declaration, and with `ok` / `throw` otherwise; the two never mix
for one declaration, and the post-state is always `k ≥ 1` values (one per
mutated parameter). The payload of a post answer is a two-element JSON array,
`[value, [post…]]`, not a `tsl-value/0` value: each element of it is a value
(§1). A `fail` and a `none` carry **no** post-state, on either path: a model
fault or a divergence leaves the verified model, so the post-state of the
partial run is not part of the model (ADR-EL-007, ADR-EL-014), and their absence
is never a harness defect. The one-key rule holds for the new answers as for the
old: `okPost` and `throwPost` are two more keys, never a second key beside `ok`.

These shapes MUST stay distinct: a model failure, a returned `none` or a
request error is never reported as a value. A divergence that the compiled
code performs (a `partial_fixpoint` recursion that never returns) produces no
answer; the runner's per-call timeout classifies it `div?` (outside the model)
and restarts the process. A process that dies (an exhausted native stack)
answers nothing for that request and is classified and restarted the same way.
A function that cannot throw is run at `ε := Empty`, so no `throw` answer can be
fabricated for it.

**A compiled answer and the model (T-P6-315).** The oracle runs compiled code,
and the compiler of the pinned Lean (4.34.0) takes a `partial_fixpoint` for a
function that always ends ([Lean issue 16887](https://github.com/leanprover/lean4/issues/16887)).
Where it infers that such a recursion can only give `some (ok _)`, it removes
the other branches at each call, and then may remove the call. So the oracle can answer
with a value where the generated definition is `none`. Measured on emitted
programs, the call is removed when its value is not used, its arguments are
constants and the recursion holds no operation that can fail: as a statement,
in an unused constant, and in a `for`, a `try`, a loop body or the callback of
a library call. The call stays when its value is used, when an argument is not a
constant, when the recursion holds an operation that can fail, and for
`TsLean.Loop.run`, whose body the compiler does not know. These are
measurements, not a rule to rely on: the compiler may inline a call and then
remove one that stays today.

What may be concluded:

- **From an answer.** If the generated definition has a value for these
  arguments, it is the answer. It is not known that it has one. An answer
  never shows that a run ends.
- **From an agreement.** Node and the model do not give two different values.
  A translation defect that only makes the model run for ever may count as an
  agreement; the report names this blind spot (§8.6).
- **From an answer where Node does not end.** Never an agreement. A Node call
  that exhausts its stack, which is how a JavaScript recursion that never ends
  finishes, is `outside`; one that uses its whole budget is a `divergence`
  (§8.1). The second fails the gate also when the model is `none` and only the
  compiled code answers: such a divergence is examined, never waived by this
  rule.
- **For a proof, nothing.** The kernel computes with the definition, not with
  compiled code. `native_decide`, `bv_decide` and `Lean.ofReduceBool` would
  carry a compiled answer into a theorem, and the Lean audit refuses each
  (INV-EL-003): on this Lean, `native_decide` proves the opposite of a theorem
  the kernel accepts.

`packages/cli/test/compiled-fixpoint.test.ts` pins each of these on a
translated program. A change of `lean-toolchain` that turns a row red changes
this section.

### 7.3 Codecs

Decoding is guided by the TSIR types of the declaration, not by the Lean type,
and the guide is the type's **value form** (`@ts-lean/tsir` `ValueCodec.form`,
the one place that decides whether a type has a `tsl-value/0` encoding): the
translator does not decide encodability, it renders the form. Numbers,
strings, booleans and `undefined` decode into `JsNum`, `JsString`, `Bool` and
`Unit`; a `void` decodes from `undefined` into `TsLean.JsVoid`, which says nothing of the value, and
`JsVoid` encodes as `undefined`; arrays, tuples, `T | undefined`, `Map` and `Set` into `List`,
products, `Option`, `JsMap` and `JsSet`; string-literal unions and literal
types accept only their members; a record decodes from `{rec}` with declared
fields only, each at most once and every required field present; a
discriminated union decodes from `{variant}` by tag; a union of primitive members (`typeofUnion`, EL-COMP-005 §3)
decodes by the encoding's kind (a string, a number encoding, a boolean, a list `{arr}` for its array member, `tsir/0.16`, a `{rec}` for its record member, `tsir/0.18`)
to the constructor of the member of that kind, at that member's own codec (an enum member accepts its members only, a literal member its value, a record member its declared fields), and encodes as the
member it holds, with no wrapper; a `lib`/`opaque` value
passes through as `TslValue`. Encoding is the exact inverse and emits a record
in the declaration's field order (§4). The Lean primitives (`encNum`/`decNum`
..., the tuple combinators, `KeyKind`) are hand-written in
`lean/TsLean/Oracle.lean`; `packages/translate/src/codec.ts` renders a form to
terms over them.

The record and union codecs are emitted **in the module's own Lean file**, in
`namespace <Module>.Codec` after the module's types and before its functions:
a plain `def` outside a recursive type group (so a proof over a throw path can
unfold it), one `mutual` block of `partial def`s per recursive group
(`@ts-lean/tsir` `groups.ts`). Because two record declarations of one
structural shape are one Lean type (the canonical record shapes of
`lean/TsLeanCorpus/Shapes.lean`) while their field orders may differ, the
codecs are named per declaration (`<Module>.Codec.enc_<decl>`, `dec_<decl>`),
not type-class instances per Lean type. The per-module oracle file references
them and defines none. A declaration whose own codec is refused gets a
`-- no codec for <name>: <reason>` line in the block, the reason being
`ValueCodec`'s text byte for byte, and so does every declaration that mentions
it. A Lean `String` cannot hold a lone surrogate, so a field name, a tag or a
member holding one is the one refusal the Lean spelling adds to the form's.

**Post codecs.** The post-state of a mutated parameter is encoded by the
codec of that parameter's declared type, the same term that decodes the
argument (`TsLean.Oracle.observeBackward`'s `encPost` is the mutated parameters'
encoders in parameter order, one value for one parameter and a tuple pattern for
several). A mutated parameter whose type has no form refuses the declaration's
entry with the form's refusal text, like any other parameter (below). The Node
side encodes `argsAfter[i]` (the structured clone of the argument after the
call, on the return and on the throw path alike) at the same type.

A declaration whose type has no `tsl-value/0` form (`null`, `bigint`, a union of primitive members with a `bigint` or a `Date` member,
function values, an option whose `none` is `null` (an option whose `none` is `both` has the form `nilable`), an alias-only cycle, a
refused declaration, `unknown` where no codec reaches it) has no oracle: its entry answers `{"error": "no oracle
for <id>: <reason>"}`, and the generated dispatch table reports the reason. `unknown` has a
codec alone, in a list, a tuple, an option, a record and a union, and as the
value of a map. It has none as an element of a `Set` or a key of a `Map`, where
the identity of an object would count, nor in a function or a library type.

A value thrown under the opaque error carrier `TsLean.TslValue` is encoded by
the same terms (a thrown record, a union, or a list, tuple, option or map of
them is not refused). The Node side captures such a throw without a type
(`ValueCodec.encodeUntyped`), so the Lean encoder is the structural flavour: a
record is written with the constants that its structure leaves out (EL-COMP-018, *The constants of a type*), at every
depth, and a union value is its variant's record, the tag among its constants, not `{variant}`. Two values that differ
in a constant only are two thrown values. A string-keyed plain object (`Record<string, V>`) is written
as the object it is, `{rec}` of its own entries (`TsLean.Oracle.encDict`), at every depth, since no type says there that it is no `Map`;
at its type both are `{map}`. Lean holds a name with a lone surrogate in `TslValue.dictV`, as a field name of `recV` is a `String`; an
object with no such name is always a `recV`, so one value has one term. The typed encoder and the decoder have the fields only: the type says the
constants. Where two unions give one record two tags in one field, the union puts its own back
(`TsLean.Oracle.encTagged`, `encTaggedWith` for a boolean). A type with no form is `TSL-E509`,
and so is one that holds an `unknown`: `TsLean.Oracle.encUnknown` writes a plain object as `{map}`, and Node's encoder without a type as `{rec}`.

### 7.4 What the model cannot represent

The comparator applies these equivalences, and only these, when it compares an
`ok`/`throw` answer with the TypeScript capture:

- `{"negZero": true}` equals `{"int": "0"}` (§2).
- A Lean `frac` answers `{"frac": ""}`: a fraction on the TS side agrees with
  it whatever its decimal (the model erased the magnitude; EL-COMP-006 §1).
- An optional record field (`name?: T`) is one `Option` in Lean: an absent
  field and a present `undefined` both decode to `none`, and `none` encodes as
  an absent field. The comparator treats an optional field that is absent as
  equal to one holding `{"undef": true}`. Compared **without** a declared
  record (a value thrown under the opaque error carrier has no type to read the
  optional fields from), the same equivalence is read from the Lean side's
  encoding: Lean omits an optional field that is `none`, so a field holding
  `{"undef": true}` on the Node side that the Lean record lacks equals absent.
  The converse (a Lean `undef` the Node record lacks) and any other one-sided
  field are mismatches. What this admits that a typed comparison would not is
  a Node-only `undefined` field the Lean record does not declare at all: the
  same model value (`undefined` is absence, in JSON and in Lean).
  **A thrown dictionary** (§7.3) is such a `{rec}` too, and there the two rules
  are a blind spot of the gate: rows are compared by name, so a Lean answer with
  the keys in another order agrees, and so does one that lacks an entry which is
  `undefined` in Node. For a dictionary neither is the same model value. The
  exact JSON guards of `packages/translate/test/thrown-dictionary.test.ts` hold
  both instead.
- Two map keys or set members that are both fractions cannot be told apart in
  the model; such an argument answers `{"fail": "input:nonIntegral"}`.
- An engine limit on the TS side (a `RangeError` for an exhausted call stack)
  is not ECMAScript semantics and is classified outside the model, like `div?`.

### 7.5 The differential probe

`packages/drt/src/probe.ts` is the one operation "run one input on both
sides and classify the pair": the real TypeScript on the one runner
(`tsrunner.ts`) and the Lean oracle (one long-lived process per probe,
pipelined, with the timeout and restart rules of §7.2), compared by the §8
comparator. `run(fn, args)` takes the JS arguments the real call receives,
encodes the request line from them at the declared parameter types, and
never rejects. The Lean side is skipped, with its reason, when the function
has no oracle entry, when an argument has no `tsl-value/0` form (the
argument is named; the TS side still runs and returns) and when the oracle is
unavailable; `runCase(fn, c)` is the DRT form (one generated case, both sides
receiving its own encoding). The probe's isolation (`per-call`: a fresh
module for every call; `per-module`: calls share it) governs the TypeScript
module state; a run also reports an oracle process that wrote an answer line
with no request pending (§7.2: answers cannot be paired with requests), once,
on the call it was read with; a fresh oracle process is a fresh probe. DRT's confirmation,
shrinking and time-sensitive re-run (§8.5) open a probe with per-call
isolation and a fresh oracle process per re-run; SMT replay (EL-COMP-010 §7)
opens one probe for a run and maps its two sides onto its own port. A run of
the probe also carries the runner faults that surfaced while its call ran
(§8.3, with the limit stated there); they are never part of the verdict. An
oracle executable that cannot be started at all (missing, not executable) is
a `crash` answer whose detail begins `oracle could not start:`; the probe keeps
that answer, so DRT counts it as `outside: crash`, and a consumer that must tell
"the oracle never ran" from "the oracle died" (SMT replay, EL-COMP-010 §7) reads
the detail.

### 7.6 Effect functions

A function whose result is `Effect<A, E, R>` (a module constant of that type
alike) is `JsResult ε (TsLean.Lib.Effect.EffM R E A)` in the model
(EL-COMP-011 §2, §10): the call may throw before an Effect exists, and the
Effect is a function of the **services record** `R` (one field per port key,
each an operations record; `R = never` is `Unit`). Its oracle entry answers the
**run** of that Effect, not the Effect as a value (an Effect has no
`tsl-value/0` form). `translate().oracle` marks the entry with `effect`
(`success` = `A`, `failure` = `E`, and the ports of `R` with each operation's
parameter types and channels, and each port's data fields), which is what the
harness samples replies and data values from.

**Request.** The arguments as in §7.1, then one more value, the **services
script**: a record holding exactly the port keys of `R` (the empty record when
`R` is `never`); each port a record holding exactly its operations and its
required data fields (below); each operation a script `{rec: [["replies", {arr: [row…]}], ["default", r]]}` (both
fields optional), a row `{rec: [["args", {arr: [v…]}], ["reply", r]]}`. A reply
`r` is the Node stub's `StubReply` (`packages/drt/src/effect.ts`) as a value:
`{rec: [["k", "succeed"], ["value", v]]}` (at the operation's `A`), `{rec:
[["k", "fail"], ["error", e]]}` (at its `E`) or `{rec: [["k", "die"],
["defect", d]]}` (untyped). A port or an operation the script does not bind, an
undeclared one, a reply at a `never` channel and a row whose arguments do not
inhabit the operation's parameter types are malformed (`{"error"}`): on Node a
port the stubs do not bind is the runtime's own `Service not found` defect, so
the two sides would not run the same `R`. An operation is admitted only as a
required function returning `Effect<A, E>` with no requirement of its own;
any other port shape is refused (`{"error": "no oracle …"}`).

**Port data fields (T-P5-21).** A field of a port's operations record that is
not a required function is a **data field**. A required data field is part of
the script: the port's record carries its value under the field's name, encoded
at the field's type; the oracle decodes it into `R` (a value that does not
inhabit the type, or a missing one, is malformed), and the Node stub binds the
same value, decoded by the codec, in the port's record. The harness samples one
value per case, as for an argument; it is in every request, so it is judged
`outside` like an argument (§8.6). A data field with no value form (§7.3: a
function, an Effect, a `bigint`, …) refuses the entry, the reason naming the
field. An **optional** field (`name?: T`, a data field or an operation) is
**absent on both sides**: the oracle's `R` holds `none`, no Node stub binds it
(reading it gives `undefined`), and the script carries nothing for it (a script
that does is malformed, like an undeclared operation). Absence is one sound
point of the quantification over `R`: the model's proofs hold for every
handler, and a handler that leaves an optional field out is one of them; a
computation that reads the field sees `none` and `undefined` alike. Before
T-P5-21 every such port was refused ("not a required function"), so
`SignatureHistory.signaturesFor` and `signatureCount`
(`fixtures/apps/signature-history.ts`, the optional `name` of
`SignatureHistoryShape`) had no run.

**The pure `R`.** The oracle builds `R` from the script: an operation called
with an argument list encodes it at its parameter types and answers the reply
of the row with the same **model image** (a row's arguments are decoded at the
parameter types and encoded again, so `-0` keys the call at `0`, §2), else the
default. Two rows with one model image and different replies are outside the
model (`{"fail": "input:portReplyAmbiguous"}`). A call that no row and no
default scripts dies with a sentinel defect (a `variant` tagged
`tsl:unscripted-port-call`, which no translated thrown value has: those are
structural, §7.3) that no combinator catches (a defect propagates, EL-COMP-011
§2), and the run answers `{"unscripted"}` naming the call. The script's
decoding, the pure `R` and the classification of the run are
`TsLean.Lib.EffectOracle` (`decOpScript`, `callOp`, `observeEffect`); a
per-module oracle with an Effect entry imports it, any other does not.

**Answer.** `{"throw"}` when the call throws before an Effect exists (Node's
`threw`); else the run's `{"success"}`, `{"failure"}` or `{"defect"}` (§7.2),
never coerced into one another; a model failure or a returned `none` at either
stage is `{"fail"}` / `{"none"}` as in §7.2. A typed failure is encoded at `E`
like any value (a tagged error is the record of its fields plus `_tag`, as the
Node runner reads it, EL-COMP-011 §6).

**An Effect `Option` or `Result` on a channel (T-P5-18).** When the success
channel `A` or the failure channel `E` is an Effect `Option<T>` or
`Result<T, F>` (`Option T` and `TsLean.Lib.Effect.Either F T` in the model,
EL-COMP-011 §4), through aliases, the value is encoded as the **tagged
record** the Node runner reads the runtime value as: `{rec: [["_tag",
"None"]]}`, `{rec: [["_tag", "Some"], ["value", v]]}` (`v` at `T`), `{rec:
[["_tag", "Success"], ["success", v]]}` (at `T`) or `{rec: [["_tag",
"Failure"], ["failure", f]]}` (at `F`), the tag first. A payload that is itself
an Effect `Option`/`Result` is encoded the same way; any other payload by its
own value form (§7.3), a `never` payload by the empty carrier. The Lean
encoders are `TsLean.Lib.EffectOracle.encOption` and `encResult`. On Node an
`Option`/`Result` instance keeps its `_tag` on its prototype (effect
4.0.0-rc.117), so a structured clone would keep only the own key (`value`,
`success`, `failure`) and `Option.some(undefined)` would capture as
`Option.none()` plus one key; the runner therefore reads every `Option`/`Result`
inside an Effect outcome (the success, the failure, a defect value, an argument
after the call, a port call's argument) as its tagged record in the worker, at
any depth, and reports no erased fact for it. `encodeEffectChannel`
(`packages/drt/src/effect.ts`) encodes such a capture at the channel's declared
type and rejects (`TslValueError`) a value that is not exactly the tagged record
the type needs (an unknown tag, a missing or extra key). `Some(undefined)` and
`None` never encode alike: the tag differs.

**Decision 1: reply sequences (T-P5-14).** A Node stub answers a scripted
**sequence** of replies, the last repeating; a field of the model's `R` is a
pure function, which answers the same reply to the same arguments however
often and in whichever order it is called. A sequence of more than one reply
therefore has no faithful counterpart in the model, and the script answers one
reply per argument list's model image. A comparison runs Node with one-reply
sequences (or, when a reply must depend on the arguments, rows keyed by
argument) and the oracle with the same replies: the two `R` agree on every
call. The alternative, an `R` that threads a call counter, would change the
type of every translated port operation and the meaning the proofs are about.

**Decision 2: the port-call log (T-P5-14).** Node records `portCalls`; the
oracle keeps **no log**. In the pure model the calls a run makes to `R` are
not part of its meaning except through their replies (`EffM R E A = R → …`),
and the compiled oracle may share or reorder pure calls, so a log read from it
would compare compiler choices, not the model: a source of spurious
divergences, with no model statement to back it. The arguments of the calls
are observed through the script instead. An operation is **argument-checked**
in a case when its script has **no default** and its rows are exactly the calls
Node made to that operation in the same case (each row's arguments the call's
`portCalls` arguments, its reply the reply Node's stub gave; an operation Node
never called has no rows). A call the model makes to an argument-checked
operation with an argument list Node did not use is then `{"unscripted"}`
naming it, and that answer is a **divergence** of the arguments (§8.1
`divergence`), never skipped (when Node did not finish, a divergence of the
timeout, §8.1). An `{"unscripted"}` naming an operation that is
not argument-checked (it has no default, and its rows were not built from
Node's calls of the case) says only that the harness's script did not cover the
run: it is a **gap in the script**, a `harness` failure (§8.1), never an
agreement and never a silent skip. An operation with a default never answers
`{"unscripted"}`. A call Node made that the model does not make leaves that
reply unread (seen when its reply is varied). Call order and multiplicity stay
out of the oracle's reach, as they are out of the model's.

**Still refused.** An Effect value where it is not the run's result has no
form: an argument or a record field typed `Effect` (`codecOf`'s
`EFFECT_NO_CODEC`); an Effect `Option`/`Result` value inside another value on
a channel (an array, a tuple, a record field: those positions are read by the
value forms of §7.3, which have no `Option`/`Result` form) and on a port
operation's channel (a scripted reply would reach the Node program as a plain
record, not as an `Option`/`Result` instance), both `EFFECT_DATA_NO_CODEC`. A backward-mode
Effect function is refused too.

## 8. The comparator and the DRT gate

`ts-lean drt` (`packages/cli/src/commands/drt.ts`; engine
`packages/drt/src/run.ts`, comparator `packages/drt/src/compare.ts`) runs
every exported declaration that has an oracle entry on seeded inputs, in
Node (the real TypeScript module) and in the `tsl-oracle`, and puts each case
in exactly one bucket. A declaration that is not exported, has no oracle
entry (§7.3) or no generator is listed as not run, with the reason; it is
never counted. A member of a class (the front end names it `Class.member`: the
constructor `Class.constructor`, a method, a get accessor or a static, T-P6-09)
is not a module export, even when its class is exported: the module exports
the class, and no export name holds a dot. Its oracle entry says
`exported: false`, and the run lists it as not run with a reason that names
the member (`a class member (C.m)`, or `the constructor of C`), whatever the
flag it is given; it runs through the module functions that use the class
(CCR-EL-320).

Node calls a declaration through the module export named by its oracle entry's
`exportName`: its own name, except for a plain function declared `export default
function f(..)` (a TSIR function with `defaultExport`, `tsir/0.12`, EL-COMP-005 §2),
which the module exports only as `default`, so Node calls `default`; and except for a monomorphized instance `f__<key>`
(a TSIR function with `instanceOf`, `tsir/0.11`, EL-COMP-005 §2), which the
module never exports: Node calls the export of its generic, `f`, or `default`
when the module exports the generic as its default export, with the
instance's arguments, and the answer is compared with the instance's own
oracle entry (`v:<module>#f__<key>`). Type arguments are erased at run time, so
the generic called with arguments of the instance's types is the instance. An
instance is exported exactly when its generic's statement is; a generic
exported only through a list or under an alias (`export { f as g }`) leaves
its instances not exported, listed as not run like any such declaration.

### 8.1 Buckets

| Bucket | When | Gate |
| --- | --- | --- |
| `agree` | both sides completed the same way (`ok`/`ok`, `throw`/`throw`) with values equal under §8.2 and, for a backward-mode declaration, the post-state of every declared-mutated parameter equal under §8.2, and Node showed nothing §8.3 lists; for an Effect function, both runs on the same channel (`success`/`success`, `failure`/`failure`, `defect`/`defect`, or `throw`/`throw` before an Effect exists) with values equal under §8.2 (*Effect functions*, below) | counted |
| `outside` | the Lean answer is `fail`, `none`, no answer within the timeout (`div?`) or a dead process (`crash`), whatever Node did; or Lean answered and Node exhausted its call stack (`RangeError: Maximum call stack size exceeded`, §7.4); or Node's run read the host clock (`clock-read`, *Clock reads*, below) | counted, never a pass; a count above the outside pin fails (§8.6) |
| `divergence` | any other outcome pair: `ok`/`throw` either way; unequal values; a JavaScript `Error` object thrown by Node (the model has no Error value, so it equals no Lean value); a Node call that does not finish while Lean answers; a Node result, thrown value or post-state with no `tsl-value/0` form at its declared type; equal values whose post-state of a declared-mutated parameter differs (`post/ok`, `post/throw`, §8.2); equal values with a §8.3 observation; for an Effect function, the two runs on different channels, unequal values on one channel, or an `unscripted` answer naming a declared operation (below) | fails |
| `harness` | the oracle answered `error`, or a line that is not one of the §7.2 shapes; the Node runner could not run the call (module load, missing export), or gave up a call or a settle whose worker was not seen to use its budget (§8.5); the sample does not inhabit its declared types; an oracle answer whose post-state does not match what the declaration declares (below); an Effect run answer (`success`, `failure`, `defect`, `unscripted`) to a plain request; for an Effect function, the harness rows below | fails |

**Clock reads (H-18, T-P6-60).** A declaration whose run can read the host clock
(`new Date()`, `Date.now()`; EL-COMP-007 §10) has `readsClock` in its oracle
entry. The oracle runs it with one fixed clock (`TsLean.JsDate.Clock.epoch`),
whose reads are not Node's, so a case is compared only when its run in Node read
no clock. The runner observes the reads (`TsRunnerOptions.observeClock`: the
worker's `Date` reports `new Date()`, `Date()` and `Date.now()`, and is the
engine's in every other respect the module can see). A case that made one is
`outside` with the reason `clock-read`, whatever either side answered (a throw
after the read included), before the other `outside` reasons; every other case
of the declaration is compared as usual. The rule applies only to a declaration
with `readsClock`: a clock read that the translation does not have is no reason
to exclude anything. The reason is held by the outside pin (§8.6): it depends
only on the inputs. An Effect function that reads the clock has no oracle.

**Effect functions (T-P5-11).** A function or constant whose oracle entry
carries `effect` (§7.6) is compared by what **running** its Effect produces,
never by the call's result (a lazy Effect has no `tsl-value/0` form); the
engine is `packages/drt/src/effect-gate.ts`. One case is the arguments,
sampled as for any declaration, one **reply** per port operation of `R`,
sampled from the operation's declared channels (`succeed` at its success type
and `fail` at its failure type, each only when that type is not `never`, and
`die` with a string defect; weighted 4, 2 and 1), and one value per required
data field of a port (§7.6). Node runs first, under `TsRunner.runEffect`, with
each reply as a one-reply stub and **no** Layer of the module (a Layer would
bind a port to code the oracle's `R` does not run), and records its port
calls. The oracle is then asked with the **argument-checked** script built
from those calls (§7.6 Decision 2): no operation has a default, an operation's
rows are the distinct argument lists Node called it with, each with the
operation's sampled reply, and an operation Node never called has no row. (The
request a case records, `DrtCase.request`, carries the script the case was
sampled as: every operation scripted by its reply as its default.)

The two runs are compared **channel by channel** (EL-COMP-011 §2: a failure is
never a defect, and neither is ever a success). Node's outcome is `throw` (the
call threw a value before an Effect existed), `error` (it threw a JavaScript
`Error` so), or the run's channel, `success`, `failure` or `defect`; Lean's is
`throw`, `success`, `failure` or `defect` (§7.2). After the harness rows below
(all but the last, an `unscripted` that names no declared operation) and the
`outside` row above (a Lean `fail`, `none`, timeout or crash; a Node
call-stack `RangeError`), in this order:

- `{"unscripted"}` naming an operation the services record declares is a
  `divergence` of kind **`unscripted`** (the model called that operation with
  an argument list Node did not use), whatever Node did, an `unencodable`
  outcome included; never an agreement, never a skip. One exception: when Node
  did not finish, its port calls are not known, the script has no rows, and any
  call of the model is answered so. The kind is then **`timeout/unscripted`**:
  what differs is that Node has no end, and the case is tried again as every
  `timeout/…` (§8.5).
- Node did not finish while Lean answered: **`timeout/<lean>`**. Node's channel
  value or one of its port-call arguments leaves its declared type, or a value
  cannot be copied between the runner and its worker (the runner's
  `uncloneable` cause): **`unencodable/<lean>`** (§8.3). `<lean>` is `throw`,
  `success`, `failure` or `defect`.
- The two outcomes on different channels: **`<node>/<lean>`**, `<node>` one of
  `throw`, `error`, `success`, `failure`, `defect` and `<lean>` one of `throw`,
  `success`, `failure`, `defect`, the two different (`throw/success`,
  `error/failure`, `success/throw`, `success/failure`, `failure/defect`,
  `defect/success`, …). A Node `throw` or `error` against a Lean `throw` is the
  same outcome (both threw before an Effect existed) and is compared as a plain
  thrown value (§8.2; `throw/throw`, `error/throw`, `shape`).
- Both on one channel: the value is compared under §8.2 at the channel's
  declared type, by the plain comparator, so every equivalence, the error rule
  and the §8.3 observations are those of a returned or thrown value: a
  `success` at `A` as a result, a `failure` at `E` as a thrown value at a
  declared thrown type, a `defect` untyped as an opaque thrown value (a
  JavaScript `Error` defect compared with the model's error record
  `{name, message}` exactly as a thrown one is, T-P6-43). An unequal value is
  the same-channel kind **`success/success`**, **`failure/failure`** or
  **`defect/defect`**; a §8.3 observation stays `shape`.

An agreement records its channel; the report counts a `success` agreement with
the agreeing `ok` cases and a `failure` or `defect` agreement with the agreeing
`throw` cases (§8.6), so TESTED(K, seed) counts them alike. The `…/ok` kinds
stay the plain call's.

*Harness rows of an Effect function* (each a `harness` failure, never a pass):
a sampled reply or data field that does not encode at its type, or that the
oracle's decoders reject (the case is ill-typed, a generator defect, as for an
argument); the run was **interrupted** (interruption is not modelled, EL-COMP-011 §2) or
failed with an **empty cause** (no reason): neither is one of the three
channels; a **runner cause**: the export is not callable or did not produce an
Effect, the run needs an asynchronous boundary (the admitted surface is
synchronous, EL-COMP-011 §7), the module or its `effect` runtime does not load,
the worker died (an `uncloneable` cause is `unencodable`, above); the runner
recorded a call of an operation no stub binds; the oracle answered `ok`,
`okPost` or `throwPost` to an Effect request (an Effect entry answers its run,
§7.6); and an `{"unscripted"}` answer that names no operation of the services
record (a gap in the script the harness built, §7.2). This last row alone is
judged after the `outside` row, with the `unscripted` kind above: when Node
exhausted its call stack, the case is `outside` (`node-stack`), not `harness`.

*What is judged outside.* Whether the input is outside the model, which the
oracle must answer alike (`{"fail": "input:nonIntegral"}`, §7.4), is judged
over what the compared request carries: the arguments, the required data
fields (in every request), and the rows of the argument-checked script, their
argument lists and the reply of each operation that has a row. The reply of an
operation Node did not call is not in the request: the oracle never reads it,
and it is never judged. A disagreement either way is a `harness` failure, with
one exception: an oracle that timed out or crashed on an input the codec calls
outside gave no answer to disagree with, and the case is `outside` (`div?` or
`crash`).

### 8.2 Value comparison

Values are compared at the declared type (result, declared thrown record, or
none for an opaque thrown value). The only equivalences are those of §2 and
§7.4: `negZero` equals `int 0`; a Lean `{"frac": ""}` equals any TS
fraction (a Lean fraction with digits equals only the same double); an
absent optional field equals one holding `{"undef": true}`. Everything else
is strict: NaN equals only NaN and each infinity only itself; integers are
exact; strings are compared by UTF-16 code unit (the plain and `{utf16}`
forms of one string are equal; a lone surrogate equals nothing else); map
entries and set members are compared in insertion order; record fields are
compared by name (both encoders emit declaration order, §4), an undeclared,
duplicated or one-sided field is a mismatch, and without a declared record
an absent field never equals `{"undef": true}`; a record value at a union
with a record member (`string | Options`) is compared at that record; a `{shared}` envelope is
compared by its resolved root and an unresolved `{ref}` never agrees.

**Post-state.** For a declaration whose effect summary declares the parameters
`M` mutated, a case agrees only if both sides completed the same way, the values
are equal, and for every `i ∈ M` the post-state of parameter `i` is equal under
the rules above, at that parameter's declared type. The post-state is compared
on the return path and on the throw path, after the value comparison (an
unequal value is `ok/ok` or `throw/throw` first). A difference is a
`divergence` of kind `post/ok` (both returned) or `post/throw` (both threw),
whose detail names the argument and the path below it (`post-state $arg1.n:
number …`). The comparison is the §8.2 one and nothing else: `-0` equals `0`,
a Lean fraction without digits equals any fraction, an absent optional field
equals one holding `undefined`. Three protocol defects are `harness` failures,
never agreement: the oracle answered **no** post-state for a declaration with
declared-mutated parameters ("the oracle answered no post-state for a
declaration with declared-mutated parameters"); the oracle answered a
post-state for a declaration with none ("… no declared-mutated parameter"); or
the oracle's or Node's post-state does not have one value per declared-mutated
parameter. A Lean `fail`, `none`, timeout or crash is outside the model with no
post-state comparison, whatever Node did. A Node post-state with no
`tsl-value/0` form at its parameter's type is an `unencodable` divergence (the
program left its declared type, as for a result).

### 8.3 Node-side observations

The model's records are exact and its values plain. A Node value (result,
thrown value, or argument after the call) that holds an own field its
declared record does not declare, an instance of a class, a function, a
symbol key, an accessor or an array hole is a `divergence` even when the
encoded values agree. The one own field that is not (CCR-EL-326): in the
result and in the thrown value, a plain object (no admitted instance, below)
at a declared record type is compared by its declared fields, and an own key
its record does not declare is not observed. TypeScript does not
excess-check a value that is not a fresh literal, so a value of a wider record
type flows to an interface, alias or object record type, and the translation
converts it to the record at the flow (D-02); the model claims no key set for
it: R-Exact (EL-COMP-007 §6) makes such a value not exact and refuses every
reflective read of it, so no verified code reads the keys the record drops (a
blind spot, §8.6). An argument after the call is still held to its declared
keys: a key there was written by the call, and no post-state holds it. The one exception is an instance of a class the front
end admitted as a record (CCR-EL-320): where the declared type, walked along
the value with the runner's own path spelling (`$`, `.<field>`, `[i]`,
`<key #i>`, `<value #i>`, `{#i}`, through options, arrays, tuples, maps, sets,
record fields, the variant a union's tag names and the record member of a
`string | Options`), reads a record whose name
is the instance's constructor name, the instance is the model's record, and
it is compared by its own enumerable data properties (what the structured
clone keeps; a getter or a method lives on the prototype, which the record
never holds) under §8.2. The walk starts at the result (`$`) on a return, at
the thrown value (`$<thrown>`) only at a declared thrown type, and at each
argument after the call (`$arg<i>`) at its parameter type. An extra own
property of such an instance is still an undeclared field, and its prototype is
checked by the class name only (a blind spot, §8.6). The runner reports an
instance and then looks inside it as inside a plain object (a typed array or
`DataView` excepted: the clone keeps its elements), so a nested instance, an
own accessor, symbol keys or an array hole inside an admitted instance is
still an erased fact at its own path, and a `shape` divergence (CCR-EL-323). Any other instance (another class
name, an anonymous class, a position typed by a record of another name, by a
non-record or opaque type, or not guided by the type) is still a `shape`
divergence. The front end maps a class type to a record exactly when it
admits the class, and translated code builds an instance only through an
admitted class's constructor, so the model's value at such a position is that
record. A place of type `void` may hold any value in Node, and the model holds none
of them (`TsLean.JsVoid`, EL-COMP-005 §4, T-P6-262). Such a value has no encoding: the
gate leaves it out of the comparison, with every fact at or inside it (a class instance, a
`bigint`, a function that cannot be copied out of the worker), in the result, the thrown value, an Effect channel
and the post-state, and compares everything beside it. An agreeing case in which one was left out is
counted (`dropped`, §8.6), so an agreement never stands for a value that nobody compared.
A value inside a larger result that cannot be copied out of the worker is still `unencodable`, a
`divergence`. Every argument the effect summary does **not** declare
mutated must be unchanged by the call (compared kind-exactly): the model has no
post-state for it, so a mutation of it is a `shape` divergence, as it always
was. A parameter the summary declares mutated is not unchanged by design: its
post-state is compared (§8.2) and its erased facts (an undeclared field, a class
instance, an accessor) are the same `shape` observations as for a result. A
module whose function mutates captured
state runs every call in a fresh worker; other modules share one worker per
module.

A module that leaves a **runner fault**, an unhandled promise rejection or an
uncaught exception from a timer (for example `Promise.reject(new Error(...))`
in a function that returns normally, or a `setTimeout` callback that
throws), is a `divergence` of kind `fault`, with the message as its reason.
The runner reports such a fault out of band (`TsRunner.faults()`, D-06 A1),
never as the outcome of a call, because it belongs to none: the model has no
stray asynchronous exception, so a module that raises one differs from its
translation even when every case's value agrees. The gate treats it like
every other observation here (a warning would let such a module pass). The
report names the case whose window it surfaced in (the case after the one
that replied last before the fault; a fault after the last case belongs to
the module's last case) and says it may originate from an earlier call or a
timer: the runner cannot attribute it any better. A fault never changes the
verdict of any case, so the case counts and the agreeing totals are those of
a run without it; the `fault` divergence is an additional record of the
function, confirmed under §8.5 (the re-run on a fresh worker reproduces a
fault the module raises on every run, which is `confirmed`, or does not, which
is `flaky` and fails the gate all the same).

*What is observed, and the limit.* The runner observes a fault when it is
raised before the reply of the call that left it, or by a timer, immediate or
I/O request that the module still holds when a call returns and that completes
within the runner's **settle bound** (100 ms, measured from the start of the
settle, time in which the machine did not run the worker left out, §8.5: a chain of timers is observed while its total stays within the bound
and is cut where the bound falls, so a 60 ms timer that arms another 60 ms
timer is not observed). A module whose function mutates captured state runs
every call in a fresh worker, which settles after the call's reply is
finished; a module that shares a worker is settled once, after its last case
(a fault is then placed on the last case). **The settle never changes a
call's outcome**: the worker posts the finished reply first and the runner
holds it, so a timer of the module that exits the worker or blocks it during
the settle leaves the case as `returned` (or `threw`) exactly as without the
settle, and the death or the block (the module used the processor for a bounded
time beyond the settle bound, §8.5) is a runner fault, placed like every fault raised
while that call's worker settles; the same death or block during the one final settle of a shared worker is the same runner fault (placed on the last case), so a module that exits or spins from a timer after its last case fails the gate in both isolations. The gate asks for that final settle once
the oracle has answered too, so a shared worker can die **idle**, between its last reply and the settle: that death is the same runner fault
with the same text, placed on the last case before it, whatever the time the oracle took. A shared worker can also **block** then, or end or block after the next case was sent and before it began: that is the same fault,
and a fresh worker makes the case (T-P6-405). A block while an `async` case waits, in a worker that held a timer or request before that
case began, may be the work of either. The runner makes the case once more in a fresh worker with the same budget: with an answer there,
the answer is the case's outcome and the block is a runner fault; without one, the timeout is the case's own. Before, the time-sensitive
re-run (§8.5) gave such a case its answer and the block was reported nowhere. For the same reason the runner faults of a time-sensitive
re-run are faults of the declaration. A worker that *ends* while an `async` case waits is still that case's `harness` failure. The text of
a block names the settle bound, whichever limit found it. Where Node cannot tell a worker's processor time (§8.5), a block found by
the next case or by the repetition is a `harness` record: it may be the machine. A block by an `unref()`ed timer while an `async` case
waits stays hidden, as below.
A worker the runner stops itself (the end of the
run, a fresh worker per call, a timeout) leaves no fault. The settle waits for what the event loop still holds, so it does not
depend on scheduling unless a timer's delay is within a few milliseconds of the
bound. What is **not** observable, and therefore not a failure of the gate: a
timer or request that completes later than the settle bound (for example
`setTimeout(() => { throw … }, 600)`), a timer the module `unref()`s (the event
loop does not hold it), and anything the module raises after its run ends (the
runner is closed). A module that still holds a pending timer or I/O request
when the settle gives up (an interval, an open server) is **reported**: the
report's `warnings` carry one deterministic line for it, `<module>: still holds
N pending timer(s)/request(s) after the 100 ms settle bound; a fault they raise
later is not observable` (N is the largest count any settle of that module
saw; a shared worker accumulates the timers of every case), and the `drt:`
summary line says how many modules do. This is a warning, not a verdict: the
gate and every count are those of a run without it, and no corpus module holds
a pending resource, so the committed reports do not carry it. An `unref()`ed
timer is not held by the event loop and is not counted. The same limits apply to SMT replay (EL-COMP-010 §7). "The
gate fails on a runner fault" therefore means a runner fault the runner
observes.

*An Effect run (T-P5-11).* The channel value of an Effect run is captured
where a result (`success`) or a thrown value (`failure`, `defect`) is, so the
observations above apply to it unchanged, and every argument is still held to
being unchanged by the call. Three more are the run's own. A **port call**
whose arity is not the operation's declared parameter count, or one of whose
arguments does not encode at, or does not inhabit, the parameter's declared
type, is the program leaving its declared types: an `unencodable` divergence
(§8.1, `unencodable/<lean>`). A wrong arity is named `$port<i>` (the `i`-th
call of the run, from 0; no argument index), an argument `$port<i>.arg<j>`
(its `j`-th argument, from 0). An **erased fact** under a port-call argument
(an instance of a class, an accessor, symbol keys, a hole, at
`$port<i>.arg<j>…`) is a `shape` divergence, except an instance of a class
admitted as a record where the parameter's type reads that record (the same
walk as for an argument, above). A **function** under a port-call argument (the
argument itself, a field, an element) is no erased fact: the structured clone
refuses it, so the outcome cannot be copied out of the worker (the runner's
`uncloneable` cause) and the divergence is `unencodable/<lean>`, with no
`$port` name. Such a run leaves no record of its port calls, so the
argument-checked script has no row, and a model that calls a port answers
`unscripted`, which is judged first (§8.1). A **cause that holds more reasons** than the
first (a cause that combines several failures or defects) is a `shape`
divergence naming the count: the model's run ends at its first fault, so the
further reasons have no counterpart. An Effect `Option`/`Result` inside the
outcome is read as its tagged record (§7.6) and is no erased fact.

### 8.4 The sentinel spellings

The canonical encoding (§3) spells a string whose units are `NaN`, `+Inf`
or `-Inf` as `{ "utf16": … }`, so every JSON value has one reading. The
harness sends inputs as `toJson` writes them and the comparator reads Lean
answers without a type: a bare `"NaN"` is only ever the number, and a Node
string `"NaN"` against it is a `divergence` at every position, an opaque
thrown value included. There is no harness bucket for encoding ambiguity.
Node values are encoded from their JavaScript types, never re-read from JSON.

### 8.5 Timeouts, confirmation and shrinking

A case whose first verdict involves a timeout or a crash on either side is
re-run once, on fresh processes, with six times the per-call budget, and
that verdict is the case's: machine load does not change a report, and a
program that does not terminate times out again. Each `(declaration,
divergence kind)` is confirmed by re-running its first case on a fresh
worker and oracle process (a confirmation that times out or crashes is
re-run once with six times the budget, like a case); a divergence that does
not reproduce is `flaky` and fails the gate. A confirmed divergence is shrunk by fast-check replay of
its case (the declaration's seed and the case index as the replay path)
under a property that fails exactly when the same divergence kind recurs, so
every accepted shrink step is itself a re-run divergence; the minimal input
is re-run once more before it is reported.

*Time the machine withholds (T-P6-281).* A budget (a call's, or the settle's
bound and its slack, §8.3) is time the worker is **given**, not time on the
clock. When it has passed by the clock on the wall, the runner reads what the
worker was given since the call or the settle started: the processor time it
used and, while an `async` call or a settle waits, the time its event loop
waited. The worker looks at its clocks every 10 ms while it waits, and of a
longer gap without processor time only 20 ms count: the machine withheld the
rest. A module that was given its budget is at fault, exactly as before (a
loop, a promise that never settles, a timer that spins in the settle); one that
was not gets the rest of it. A second limit, the budget and 60 s more on the
wall, ends every wait. A worker that was not seen to use its budget by then is
one the machine did not run, or one whose module blocks without the processor
(`Atomics.wait`), or one inside a single native call that answers no question,
and the runner cannot tell which. The text of the report names this limit, and
nothing in it is a measured time. It is a failure of the run and no statement about
the module: a call given up so is a `harness` case; a settle given up so is a
`harness` record of the declaration it is placed on (like a fault, §8.3), which
fails the gate and changes no case and no count of the declaration. Neither is a
divergence, and neither passes. The reading is `Worker.cpuUsage`, which Node
has from 24.6; on an older Node the clock on the wall is the only measure and a
worker the machine does not run is still reported as a timeout or a fault. The
budget on the Lean side is measured on the process, as follows.

*The time of the oracle (T-P6-408).* The per-call budget of the oracle is the
processor time, user and system, that its process uses from the moment the
request is at the head of the queue, summed over all its threads and all its
descendants (`/proc/<pid>/stat` and `task/*/children`), those that ended
included when their parent awaited them. So the load of the machine takes
nothing from it, and the oracle may be a script that starts the real one. An
oracle that used its budget and gave no answer is `div?`: `outside`, never a
divergence. An oracle of which no process runs or waits for a processor for 60 s in all (it was stopped, or waits
for the disk or for memory) is one the machine failed: the case is a `harness`
failure, never `div?`. Time spent waiting for a processor does not count towards
those 60 s, and they are read from a clock that nobody sets. A command that has
its work done by a process it did not start (a service, a container) ends so
too, since its time cannot be seen; the failure names this cause. On
a system with no `/proc` the clock on the wall is the only measure.

*Cases that have no end (T-P6-408).* A case with no answer costs its budget and
then six times that. When three cases of one declaration were confirmed by the
second try to have the same verdict of no answer (`div?`, or one kind of
`timeout/…`), the declaration's other cases with that verdict keep it with no
second try, and once three of its cases had no answer on one side at the first
try, the next ones get a tenth of the budget on that side. A case that ends
within it is compared as every other. The three are counted in the order of the
cases, so lanes and `--jobs` change nothing. A case with the tenth of the budget has no second try to correct its verdict,
so that verdict depends on the time the case took and not on when the gate looks: an answer that took the
budget or more counts as none, also when it has arrived already. For this the oracle gets such a request alone, after it has answered
another one since its start (its start is not the case's time), and its time is read again with the answer. The
TypeScript worker states with its reply what the call was given. An oracle or a worker that
ended and was not stopped by the gate has crashed, whatever time was read, and has its second try: no crash is hidden by a time. *How exact this is.* A verdict can differ between two runs only for a case near the budget and in two cases that are said below. The time of the
same work varies from run to run on any machine. On the Lean side the system counts in units of 10 ms, for user and for system
time and for each process, so a reading is at most 20 ms off for one process, and what the oracle does right after its answer counts
as far as it is done when the answer is read. The time of the worker is counted in microseconds. The one: an `async` call that waits. Its waiting
is counted in steps of the worker's clock (above), so under load it counts for less, and a call that waits for about the
short budget or longer can be compared in one run and cut in another. The other: a side that would crash between
the short budget and the full one is normally stopped before and has no answer in time; if the gate is kept from looking until
after the crash, the crash is reported. This errs towards the finding. With fewer than three, every such
case has its second try. The report gives the number of cases that kept the
verdict so as `cutShort` of the declaration (absent: none) and says it in a
warning. They count as `div?` or as a divergence as well: a case that would have
ended later than the short budget is among them, so the number is part of the
result. The example of a divergence is always a confirmed case, and the
confirmation and the last run of the shrunk input of a `timeout/…` divergence
have the six-fold budget. `--full-limits` gives every case the full limits.

### 8.6 Seeds, report and verdict

Each declaration's inputs are drawn from its own seed, derived from the run
seed and the declaration id, so they do not depend on which declarations ran,
in which order or on how many lanes. The report `<profile>.json`
(`tsl-drt-report/2`) states the TSIR it tested (`modules`, below), the seed,
cases per declaration, the per-declaration counts (cases, distinct inputs, agreeing `ok` and `throw`,
of these the cases where a value at a place of type `void` was not compared, `dropped`, absent for 0,
outside by reason, the out-of-model ratio, divergences, harness failures),
the declarations not run (each with its reason and whether it is `exported`), warnings (an out-of-model ratio above 50 %, or
nothing compared) and the blind spots (among them: "post-state is compared only
for the parameters the effect summary declares mutated; any other argument
mutation is a shape divergence", since a backward-mode declaration's post-state is
compared and nothing else of an argument is; "a compiled answer where the model has none", §7.2,
T-P6-315; "argument aliasing", since the
inputs are trees; "function-typed parameters", since such a declaration is
not run, §8.7; "class members are not run on their own", §8; and "an instance
of a class admitted as a record is compared by its own enumerable data
properties … the prototype is checked by the class name, not by identity", §8.3; and "an extra own property of a plain
object at a declared plain record type … in the result or the thrown value is not compared", §8.3; and "Effect functions run under sampled port
stubs, never the module's own Layers; each port operation answers one reply per case, whatever its arguments; the
arguments of the model's port calls are checked against Node's, but their order and multiplicity, and a call Node
made that the model does not make, are not compared", §8.1 and §7.6 Decisions 1 and 2, T-P5-11; and "a function or a port
operation that answers two equal calls differently", since a declaration with a function-typed parameter is not run and a
port stub answers one reply: no run tests the reliance `a:function-input.<name>.<n>` of EL-COMP-013 §3, T-P6-91; and "a value at a place of type void", §8.3, T-P6-262); `divergences.json` lists each
divergence with its kind, status, occurrences, first input, minimal input,
both sides' outcomes and a replay command (the run seed, the cases per
declaration and the declaration: a declaration's cases per profile are
computed over the whole corpus, so `--only` re-runs exactly them). Neither file holds a timing, so
both are byte-identical for one seed and corpus (`--bench` writes timings to
`bench.json`). The gate passes only with zero divergences, zero flaky
divergences and zero harness failures; the nightly profile also requires at
least 10⁶ cases.

**What was compared (T-P6-411).** No divergence in a function that never ran is
no agreement. A function is **compared** when at least one of its cases has an
answer on both sides, equal or not. `totals.exported` counts the exported
functions of the run, those of `notRun` with `exported: true` included, and
`totals.compared` those that were compared. The last line of a run gives both
numbers ("compared n of N extracted exported functions"), a line before it names
the modules in which nothing was compared, and each declaration that did not run
is printed with its reason. A function that the front end refused is in no TSIR
and so in neither number: a line says how many functions and constants are
missing for that reason, exported or not. When nothing failed, `exported` is not 0 and `compared`
is 0, the verdict is `nothing-compared`: the run does not say PASS, and `ts-lean
drt` exits 3. A failure is a failure whatever was compared (exit 1), and with
`--zones matrix` it outweighs a zone in which nothing was compared. Without
an extracted exported function the verdict is `nothing-compared` too when `--only`
names a declaration (whoever names one asked for its comparison) or when the front
end refused a function or constant of the selection (it may be exported; when it
refused all of the selection, no report is written). Only a run over whole modules
that export nothing has nothing to compare: it says NOTHING TO COMPARE, not PASS,
and exits 0.
A declaration that is not exported is compared only where a compared function
calls it, and its reason in `notRun` says that.

**The ceilings (T-P6-411).** `.reports/tsl/drt/ceilings.json`
(`tsl-drt-ceilings/1`) holds, for the corpus, the names of the exported functions that
are not compared and of the modules in which nothing is, and three counts of mutants that no
comparison caught (§8.7): those not compared, those seen only as cases that lost
their answer (`outside-only`), and those of a definition that the corpus does not use (`unreachable`).
Check-step 80 holds the names and check-step 86 the counts. A new name or a higher
number fails: something that was compared or caught no longer is. A name that is
compared now or a lower number fails too, until the file is changed in the same
commit. Names, since one function won would hide one lost.

**The outside pin.** An outside case is not compared (§8.1), so a translation
defect whose only effect is a model failure where the translator used to
answer (a negated tag test whose fall-through is `getDM (failModel
unsupported)`, an index read past the end that fails `unsupported`) would
pass the gate. The report is deterministic for one seed and corpus, so a
committed report is a baseline: `ts-lean drt --pin <report>` holds the run to
it, and the PR gate (check-step 80) pins `.reports/tsl/drt/pr.json`. The pin
must have the run's `profile`, `seed`, `casesPerFunction` and `timeoutMs`
(otherwise it is refused, exit 2). A declaration is **held** when the pin
lists it at the same case count and its module's `tsirHash` is the pinned
one; it is **unpinned** otherwise (new, or its module's TSIR changed, so it
draws other inputs, or its case count differs), and the run lists it as such.
The pin is **fresh** only when its `modules` are the run's, path for path and
`tsirHash` for `tsirHash` (T-P4-14). A module whose TSIR changed since the
pin, a module the pin does not have and a module the pin has and the run
does not are each **stale**: the run names each (`STALE PIN <path>`) and
fails the gate (exit 1). No flag waives it. `modules` is the corpus scope
whatever `--only` selects (below), so `--only` never makes a pin stale. For a held declaration,
an outside count of any reason above its pinned count (a missing reason
counts 0) is **outside drift** and fails the gate. A count that falls is not
drift. `div?`, `crash` and `node-stack` are not held: they depend on the
machine's load and on engine limits, not only on the seed and the corpus.
**Re-pinning** is regenerating the PR report (`ts-lean drt --profile pr`) and
committing it; it is required with any change that legitimately raises an
outside count (a documented model change, a generator change: inputs depend
on the generators, §8.7), and the change states each rise and its reason. It
is also required with any change that changes the TSIR of a corpus module
(a TSIR golden regeneration that moves a module of the scope, a new or a
removed corpus module): the pin is then stale, so the change re-pins after it
regenerates the TSIR goldens, the Lean corpus and the digest, and states the
outside counts that rose in the modules it changed. `pr.json` is not a
regenerated artifact (D-11: its outside counts of the exempt reasons depend
on the machine's load), so a change that re-pins lists it in its `touches`,
and two changes that re-pin are ordered; on a rebase onto a `main` that
re-pinned, the pin is regenerated on the rebased tree, never merged by hand.
A case that was cut short (§8.5) might have been outside the model for a held
reason. A held declaration with more such cases than its pin has is therefore
**not decided** and fails the gate: the line (`PIN NOT DECIDED <id>`) has both
numbers and names `--full-limits`, which decides. With no more than the pin has,
the declaration is held, and a count above the pinned one by more than the cases
the pin cut is a rise; the run says how many those are.
The pin is checked by `outsideDrift` (`packages/drt/src/run.ts`). Blind spots of the pin: a defect that turns an
outside case of one reason into another reason whose pinned count was
higher; a defect whose only effect is a timeout; and a defect made in the
same change that moves its module's TSIR: that change re-pins (the stale pin
fails it otherwise), and the re-pin takes the defect's outside counts as the
baseline, so its outside counts are held from the next change on, and the
change's own rises in its modules are caught only by the review of the
re-pinned report against the previous one. (Until T-P4-14 a declaration of a
module whose TSIR changed stayed unpinned across every later change until
someone re-pinned; a stale pin now fails the gate, so it is unpinned only in
the change that moves it.)

**Clock paths (T-P6-60).** For each declaration with a `clock-read` count the
report's `warnings` say how many of its cases read the host clock and that those
paths are PROVEN-only: a theorem over every clock can cover them, this run does
not. They are no agreeing cases, so TESTED(K, seed) never counts them.

**The modules.** `modules` is `[{path, tsirHash}]`, sorted by `path`: one entry
for each TSIR module the run read, whose `tsirHash` is `moduleHash` of that
module (EL-COMP-005, `packages/tsir/src/canonical.ts`). The scope is the
corpus scope (`apps/`, every module of `fixtures/golden/tsir` below it), the
same whatever `--only`, `--jobs` or `--shard` selects: `--only` narrows the
declarations run, never the scope, so a replay records the list of the full
run. `mergeReports` refuses shards whose `modules` differ, like any other
difference of run parameters. A consumer that combines the report with
evidence about other TSIR (EL-COMP-013 §7, `claims.freshness`) compares the
hashes per module path, so a path in one list and not the other is a scope
difference, never a stale hash.

**The input domains (T-P5-12).** A parameter declared with an Effect schema's
decoded type has a narrower domain than the TSIR type the model keeps (the
schema's checks are dropped, EL-COMP-011 §6); the manifest lists each one
(`schemaDomains`, EL-COMP-005 §8.2). The report's `inputDomains` holds one
record `{ decl, param, schemaId, drawn, cases, outside }` per such domain of a
declaration the run read, run or not run, sorted by `decl` (code-unit order)
then `param`: `schemaId` is `<module>#<name>` of the schema const; `drawn` is
`schema` when the harness loaded the schema (the const is exported and
`Schema.isSchema` holds of it, `loadSchema`) and drew the parameter from it
(§8.7), `type` when it did not and drew it from its TSIR type; `cases` is the
number of cases whose argument at `param` was checked against the schema's
validator (`Schema.is`, refinements and brands included; the argument is the
value Node is called with, an ill-typed case's placeholder `undefined`), and
`outside` how many of them the validator rejected. A domain drawn from its
type, and every domain of a declaration that was not run, records `cases: 0`
and `outside: 0`. The record is raw evidence and names no level (D-08):
whether it discharges the input-domain assumption is judged where the report
is read (`claims.judgeInputDomain`, EL-COMP-013 §4). `mergeReports` keeps one
record per `(decl, param)`. The records are not held by the pin (§8.6, *The
outside pin*), and a report written before T-P5-12, without the key, records
no domain. `ts-lean drt` prints one line per record (`drt: input domain <decl>
#<param>: drawn from <schemaId> | its TSIR type (…), <cases> argument(s)
checked by Schema.is, <outside> outside`).

**TESTED(K, seed).** The claim a DRT run supports for one declaration, judged
by `claims.judgeFidelity` (`packages/cli/src/claims.ts`; the level is defined
in EL-COMP-013 §3 and §7 and ADR-EL-015): K is the declaration's agreeing cases
(`ok + throw`), never its out-of-model ones (those are printed as a
parameter of the claim); the seed is the run seed; it requires K ≥ 1 and no
confirmed or flaky divergence and no harness failure for that declaration. A
confirmed divergence makes the declaration's fidelity REFUTED. The report
itself names no claim level: it holds the counts, `modules` and the gate
verdict (`pass`/`fail`, which is about the health of the harness), and the
judgement is made where the evidence is combined (EL-COMP-013 §7).

### 8.7 Generator power and the harness mutation check

A translation defect is visible only on an input that reaches it: a
boundary operator (`<` emitted as `<=`) differs from its sibling only where
its operands are equal, a literal-guarded branch only where a field holds
that literal. Independent draws almost never meet either, so the inputs of
every declaration (`argumentsArbitrary`, `packages/drt/src/arbitrary.ts`)
are drawn as follows, under the declaration's seed (§8.6), and every sample
still inhabits its declared types (a sample that does not is a `harness`
failure, §8.1):

- **Directed literal pools.** For every comparison in a declaration's
  module of a record field or a parameter with a literal (`self.tag ===
  "compare"`, `op === "Eq"`, `t.level >= 3`), the literal joins that field's
  pool (by field name) or that parameter's pool; a number joins with its
  neighbours ±1, and a string pool also holds one string equal to none of
  its literals (the fall-through branch). A `string`/`number` position with a
  directed pool draws from it in 85 % of the samples; every other leaf keeps
  the module pool (every literal of the module, 25 %; for strings, half of
  those are composites: one or two literals and a last part, mostly a literal
  the module compares anything against, joined by a one-character
  punctuation literal of the module, e.g. `"a.b.*"` for `split(".")` and
  `=== "*"`) and the random draw. An optional value is present in two
  samples out of three.
- **An optional record field.** The key is absent, or there with a value of
  the field's type. A key that is there holds `undefined` only where the
  declared type admits it (`admitsUndefined`, EL-COMP-005 §3: `k?: T |
  undefined`, or `exactOptionalPropertyTypes` off), then in one sample out of
  three. Elsewhere such an input is ill-typed, and a spread of the record
  would report a divergence no typed caller sees. Where the type admits it the
  draw stays: the front end refuses each construct that tells a present
  `undefined` from an absent key (`TSL-E216`, `TSL-E246`), and these inputs
  check that it refuses all of them.
- **A union with a record member** (`string | Options`). Each member is drawn
  equally often; at the depth bound, only a member other than the record, so a
  record that holds the union has a smallest value. A record member with no
  finite value is never drawn.
- **A value typed `unknown` (T-P6-412).** What a caller may pass and the wire can
  carry (§4), JSON or not: `undefined`, `null`, booleans, the numbers and strings
  above with `NaN`, the infinities and `-0`, and lists and objects of them,
  empty ones included, to the depth bound. The keys of an object are short
  names, the names the module reads, `__proto__`, `constructor` and the other
  members of `Object.prototype`, integer keys, and random strings. A function, a
  symbol, a `bigint` and an instance of a class are not drawn: they have no
  form, and no run compares them.
- **Strings that name a key (T-P6-412).** A function that reads an object at a
  string from its caller almost never finds the key. In most cases of a
  declaration with both a value typed `unknown` and strings, a string outside
  that value takes the name of a key in it, or, where the module has a separator
  as a literal, a path of such names. A second string may share the start of the
  path and end in a literal the module compares with (`"a.b"` and `"a.*"`).
- **Two values typed `unknown` (T-P6-412).** A tie between them copies one, or
  writes the value next to it that a wrong comparison confuses: `null` for
  `undefined` and back, `"1"` for 1.
- **Correlated values (ties).** In 75 % of the cases, one to four ties are
  applied to a copy of the drawn arguments: a tie picks a group of
  positions of one type across all parameters, fields and elements (numbers
  weigh most), and gives a target the value of a source in the group, a
  number shifted by 0 or ±1; a broadcast tie gives every position of a leaf
  group the source's value. A tie never writes a literal-typed position, a
  union's tag, a map key, a set member, or a string field with a directed
  pool.
- **Numbers and strings.** Numbers mix the special and boundary values
  (30 %), small integers (30 %: a random double is almost never integral,
  and the model compares no fraction with an integer) and doubles; strings
  mix ASCII, astral, lone-surrogate and high-BMP characters (a code-unit
  and a code-point order disagree only where an astral character meets one
  above the surrogate block, EV-11).
- **Schema-drawn parameters (T-P5-12).** A declaration with at least one
  input domain whose schema the harness loaded (§8.6, *The input domains*)
  draws its argument tuple with `schemaArgumentsArbitrary`
  (`packages/drt/src/schema.ts`; `caseArbitrary` in `packages/drt/src/run.ts`
  chooses it): each such parameter from its schema (`schemaArbitrary`: Effect's
  schema arbitrary sampled under a seed fast-check draws, so the case stays
  reproducible from the declaration's seed), every other parameter from its TSIR type with the module's
  literal pools. Neither the parameter-directed pools nor the ties apply to
  that declaration, since either would replace a schema-drawn value by one the
  schema never produced. A declaration whose domains all failed to load draws
  as every other declaration does.
- **Trees, and no function values.** Every case is a tree: no object is
  reachable twice, across parameters, fields, elements and map values (a
  tie copies a structure, never shares it). No shared reference is drawn,
  because under EL-COMP-007 a runnable declaration cannot observe argument
  aliasing within its contract: an extracted declaration writes no
  parameter (`TSL-E313`, `TSL-E314`, `TSL-E300`, `TSL-E301`, `TSL-E307`),
  identity on non-primitive operands is refused (`TSL-E303`, `TSL-E304`),
  and a backward declaration's written parameter is uniquely owned by its
  caller precondition (R-UniqueParam), so an aliased argument there is
  outside its contract. Those refusals are static and are not exercised by
  inputs; the run-time counterparts are the undeclared-argument-mutation
  observation (§8.3) and the ties, which make two positions equal but
  distinct. A function value has no form (§7.3), so a declaration with a
  function-typed parameter is not run and is listed under `notRun` with the
  form's refusal; a form for function values (for instance a tabulated
  finite function) is added with the first declaration that needs one.
  Both are blind spots of every report (§8.6; ADR-EL-014, amended by
  CCR-EL-284).

`node scripts/drt-mutation.mjs` measures whether the gate catches the
defects it exists to catch (TSL-S3, the P4 harness mutation score). It
seeds one defect at a time into a scratch copy of the Lean tree — never the
repository —, rebuilds `tsl-oracle` there and runs the chosen profile
(§8.6; by default the PR profile) on every declaration of the modules that
can reach the defect; a confirmed divergence kills the mutant, and so does
outside drift against the unmutated run of the same profile (§8.6, kind
`outside-drift`). **Nightly escalation.** TSL-S3 is the nightly
configuration (KPI-GATES P4 row 1), so under the PR profile a corpus mutant
that survives the PR run is run again under the nightly profile: the same
seed, each declaration's case stream extended to the nightly case count,
judged by the same rules against an unmutated nightly run of the modules of
the escalated mutants (the scratch oracle is rebuilt from the unmutated
sources first; if that rebuild fails, or the unmutated oracle fails the
nightly gate, the run is a baseline error, exit 2). A mutant killed there,
or whose nightly run is an error, takes its nightly record, marked
`profile: "nightly"`, with the PR run kept as `pr`; the totals count the
nightly kills apart (`killedNightly`, included in `killed`). A mutant that
the nightly run does not kill keeps its PR status, `survived`, with the
nightly status and run recorded as `nightly`. Registered equivalent mutants
(below) survive the PR run and are escalated like any survivor, so a claim
the nightly run refutes is a killed registered mutant and fails the run.
Translator mutants rewrite one site of the
generated corpus: a relational operator flipped to its strict/non-strict
sibling and reversed, an integer literal ±1, one `if` negated, a number
`===` emitted as `!==`, a string `==` outside an `if` condition as `!=`, one
operand of `&&`/`||` dropped. Model mutants redirect every corpus reference
of one `TsLean` definition to a buggy copy: number as `Nat` (subtraction,
addition and negation saturating at 0, EV-04), code-point string order
(EV-11), `Int.emod` for `%`, an off-by-one `slice` end, `includes` with
strict NaN, `includes` of `unknown` values that misses NaN or takes `null` for
`undefined`, `??` lowered like `||`, right-to-left `find`. The report
`.reports/tsl/drt/mutation.json` (`tsl-drt-mutation/1`, no timings) states
each mutant's status: `killed` (with the first divergence and the case
index that found it), `survived`, `uncompared` (in the unmutated run no
case of the modules that can reach it is compared: every case is outside
the model, e.g. `none:external`, or the module has no runnable
declaration; and, for a translator mutant, also when no case of the
declarations that can reach its declaration is compared: the declaration
itself and every corpus declaration whose generated body names a reaching
one, transitively, by whole-word match, which over-approximates the calls,
so a declaration the gate does not run and that no compared declaration
calls leaves its mutants `uncompared`; every other corpus mutant is judged at the
module level only), `outside-only` (it changed only which cases fall outside the
model and no held outside count rose: a count fell, or a `div?`/`crash`
count rose; a model failure where the original answered is outside drift and
kills; a result of this status or of `survived` whose run cut cases short, §8.5,
states their number, since the difference may be in one of them), `unreachable` (its target does not occur in the
corpus) or `stillborn` (it does not compile). A survivor fails the
run unless the script's equivalence register gives the argument that no
input distinguishes it; a registered mutant that is killed, or a register
entry that names no current mutant, fails the run. The summary
names every status with its count, which add up to all mutants, and then the
kill rate over all of them (T-P6-411): a mutant that was not compared was not
caught. There is no score over the compared ones alone. The number of
`uncompared` mutants has a ceiling (§8.6).

**What a result holds for (D-35).** Each result has a `key` of three hashes:
`mutation` (the edit, and the modules and declarations of its run), `program`
(what differs by module: the generated Lean of those modules and of the modules
they import, their oracles, their TSIR without its assumptions, their
declarations as the gate sees them, their TypeScript) and `shared` (what all results have: the modules of
`lean/TsLean` that are imported, the frame of the oracle, the Lean version and
the lake files, the harness with this codec, its npm packages, Node, the seed,
the profile and the case count). `inputs` names every input behind each hash. A
result is what the default run gives its mutant under the inputs its key names;
the results need not come from one run. `claim` says so in the report, and
`olderThanShared` lists the results that a run with `--scope program` kept
although an input all results share had changed, with those inputs. The default
run repeats the mutants whose key changed and those that ended in `error`, and
keeps the others; `--all` repeats every one. An input that changes during a run
stops it, and nothing is written.

The gate of such a run MUST NOT read the committed goldens. It gets a copy, and
the TSIR in the key is the digest of the text of that copy. The copy leaves out
the `assumptions` of a module, which `ts-lean verify` reports and no run
evaluates, and what the manifest says of the project beside its versions, its
modules and the schemas an argument is drawn from. It names what is left out
and not what is kept, so a field that the TSIR gets later is in the key.

`--check-fresh` compares the key of every result with the current one, and
fails on each that differs, on a report that is partial, failed or not of the
default run, and on a report of another format. With `--scope program`, as
check-step 86 runs it, a result that is older only than a shared input is
counted and named and does not fail; before a phase exit and before a release
the check without `--scope` MUST pass.
