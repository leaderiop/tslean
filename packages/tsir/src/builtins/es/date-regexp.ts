import { registerArea, type BuiltinFacts } from "../catalogue.ts"
import { classified, VALUE_OF_OPERAND } from "./members.ts"

// `Date` (T-P6-32): the static `Date.UTC` (`Date.UTC`) runs the time-value model of `lean/TsLean/Lib/Date.lean`, reading no
// host state. `Date` objects (T-P6-52, realm.7): `new Date(t)`, `new Date(d)`, the time value, the UTC getters, `setTime`
// and the `setUTC*` setters run the time-value cell of the same module. The local-time getters, `getTimezoneOffset` and
// the local setters (T-P6-54, realm.8) run over the parametric zone of `lean/TsLean/Lib/DateZone.lean`. The rest stays
// refused: `new Date(y, m, …)` reads its fields in the host zone, and the string conversions carry an
// implementation-defined format. `new Date()` and `Date.now()` (T-P6-60, H-18) read the clock: each evaluation is a fresh
// input of the run (`lean/TsLean/Lib/Clock.lean`). `new Date(s)` and `Date.parse(s)` of a string (T-P6-55) read
// the Date Time String Format (§21.4.1.32) of `lean/TsLean/Lib/DateParse.lean`, local time over the same zone. `RegExp` (T-P6-07): the literal (the constructor row's
// `RegExp.literal` form, built only by the front end's literal lowering; `new RegExp(…)` itself stays refused) and
// `RegExp#test` (`RegExp.test`, selected only where `lastIndex` is unobservable, `LASTINDEX_FREE_FORMS`) run the
// modelled engine of `lean/TsLean/Regex.lean` (EL-COMP-012 §6.1). The mutating members (the `Date#set*` table,
// `RegExp#compile`/`exec`/`test`) are ported into `catalogue.ts`'s cross-cutting tables; every lib member is still
// listed (D-03 §3).
/** The result of `getTime` and of the UTC getters (T-P6-53): a Number computed from the receiver's [[DateValue]] slot
 * (ECMA-262 §21.4.4.10, §21.4.4.12-19), a primitive that shares no storage with the receiver. The ownership passes read
 * such a call as a READ of its receiver (`isReceiverRead`, spec 007 §4a), so `d.setUTCDate(d.getUTCDate() + 1)` keeps
 * `d` an owned local builder. `valueOf` keeps `VALUE_OF_OPERAND` (the catalogue's one reading of every `valueOf`). */
const TIME_VALUE_RESULT: Partial<BuiltinFacts> = { result: { k: "value" } }

registerArea(
  classified(
    [
      { owner: "RegExp", member: "constructor", placement: "constructor", facts: {}, forms: ["RegExp.literal"], spec: "ECMA-262 §22.2.4 The RegExp Constructor; §13.2.7.3 a RegularExpressionLiteral evaluates to a new RegExp object" },
      { owner: "RegExp", member: "test", placement: "instance", facts: {}, forms: ["RegExp.test"], spec: "ECMA-262 §22.2.6.16 RegExp.prototype.test" },
      // T-P6-44: the match array of the modelled engine, under `RegExp.test`'s receiver rule (`LASTINDEX_FREE_FORMS`).
      { owner: "RegExp", member: "exec", placement: "instance", facts: {}, forms: ["RegExp.exec"], spec: "ECMA-262 §22.2.6.2 RegExp.prototype.exec" },
      { owner: "Date", member: "UTC", placement: "static", facts: {}, forms: ["Date.UTC"], spec: "ECMA-262 §21.4.3.4 Date.UTC" },
      // T-P6-52 (realm.7, spec 007 §10): `new Date(t)` of a plain number and `new Date(d)` of a `Date` (the slot read of
      // §21.4.2.1 step 4.a), the time value, the UTC fields and the setters that read no host time zone, over the
      // time-value cell of `lean/TsLean/Lib/Date.lean`. A setter writes its receiver (the `Date#set*` row of `catalogue.ts`'s
      // writers): R-ReceiverMutation admits it on fresh storage only (`TSL-E313`).
      { owner: "Date", member: "constructor", placement: "constructor", facts: {}, forms: ["Date.new:now", "Date.new:time", "Date.new:copy", "Date.new:parse"], spec: "ECMA-262 §21.4.2.1 Date ( ...values ) (step 3: no argument reads the clock; step 4.a reads a Date argument's [[DateValue]] slot; step 4.b.ii parses a string as Date.parse does, §21.4.1.32; step 4.b-c TimeClip(ToNumber(v)))" },
      // T-P6-55 (realm.8 for a local date-time, spec 007 §10): `Date.parse(s)` of a string, the Date Time String Format
      // (§21.4.1.32) of `lean/TsLean/Lib/DateParse.lean`; a string outside the format fails `unsupported` at run time.
      { owner: "Date", member: "parse", placement: "static", facts: {}, forms: ["Date.parse"], spec: "ECMA-262 §21.4.3.2 Date.parse ( string ) (the Date Time String Format, §21.4.1.32; no implementation-specific fallback)" },
      // T-P6-60 (H-18 option (a)): a read of the host clock, a fresh input of the run at every evaluation (`../../clock.ts`).
      { owner: "Date", member: "now", placement: "static", facts: {}, forms: ["Date.now"], spec: "ECMA-262 §21.4.3.1 Date.now ( ) (the time value of the current time)" },
      { owner: "Date", member: "getTime", placement: "instance", facts: TIME_VALUE_RESULT, forms: ["Date.timeValue"], spec: "ECMA-262 §21.4.4.10 Date.prototype.getTime" },
      { owner: "Date", member: "valueOf", placement: "instance", facts: VALUE_OF_OPERAND, forms: ["Date.timeValue"], spec: "ECMA-262 §21.4.4.44 Date.prototype.valueOf" },
      ...["FullYear", "Month", "Date", "Day", "Hours", "Minutes", "Seconds", "Milliseconds"].map((field) => ({ owner: "Date", member: `getUTC${field}`, placement: "instance" as const, facts: TIME_VALUE_RESULT, forms: ["Date.getUTC" as const], spec: `ECMA-262 §21.4.4 Date.prototype.getUTC${field}` })),
      { owner: "Date", member: "setTime", placement: "instance", facts: {}, forms: ["Date.setUTC"], spec: "ECMA-262 §21.4.4.27 Date.prototype.setTime" },
      ...["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds"].map((field) => ({ owner: "Date", member: `setUTC${field}`, placement: "instance" as const, facts: {}, forms: ["Date.setUTC" as const], spec: `ECMA-262 §21.4.4 Date.prototype.setUTC${field}` })),
      // T-P6-54 (realm.8, spec 007 §10): the local-time fields, `getTimezoneOffset` and the local setters, over the
      // parametric zone (`LocalTime` / `UTC`, §21.4.1.25-26). A getter's result is a Number computed from the slot (a READ
      // of the receiver, like the UTC getters); a setter writes its receiver like the UTC ones.
      ...["FullYear", "Month", "Date", "Day", "Hours", "Minutes", "Seconds", "Milliseconds"].map((field) => ({ owner: "Date", member: `get${field}`, placement: "instance" as const, facts: TIME_VALUE_RESULT, forms: ["Date.getLocal" as const], spec: `ECMA-262 §21.4.4 Date.prototype.get${field}` })),
      { owner: "Date", member: "getTimezoneOffset", placement: "instance", facts: TIME_VALUE_RESULT, forms: ["Date.getLocal"], spec: "ECMA-262 §21.4.4.11 Date.prototype.getTimezoneOffset" },
      ...["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds"].map((field) => ({ owner: "Date", member: `set${field}`, placement: "instance" as const, facts: {}, forms: ["Date.setLocal" as const], spec: `ECMA-262 §21.4.4 Date.prototype.set${field}` })),
    ],
    [
      {
        owner: "Date",
        placement: "instance",
        spec: "ECMA-262 §21.4.4 Properties of the Date Prototype Object",
        names:
          "getDate getDay getFullYear getHours getMilliseconds getMinutes getMonth getSeconds getTime getTimezoneOffset getUTCDate getUTCDay getUTCFullYear getUTCHours getUTCMilliseconds getUTCMinutes getUTCMonth getUTCSeconds setDate setFullYear setHours setMilliseconds setMinutes setMonth setSeconds setTime setUTCDate setUTCFullYear setUTCHours setUTCMilliseconds setUTCMinutes setUTCMonth setUTCSeconds toDateString toISOString toJSON toLocaleDateString toLocaleString toLocaleTimeString toString toTimeString toUTCString",
      },
      { owner: "Date", placement: "instance", spec: "ECMA-262 §B.2.3.2 Date.prototype.setYear (Annex B; the TypeScript lib does not declare it, the module-state scan matches it by name)", names: "setYear" },
      { owner: "Date", placement: "instance", spec: "ECMA-262 §B.2.3.1 Date.prototype.getYear (Annex B; the TypeScript lib does not declare it, listed beside `setYear` for its `readsLocalTime` fact)", names: "getYear" },
      { owner: "Date", placement: "instance", spec: "ECMA-262 §21.4.4 Date.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
      { owner: "Date", placement: "instance", spec: "TC39 Temporal proposal (Date.prototype.toTemporalInstant); getVarDate is a JScript-only lib declaration with no ECMA-262 clause", names: "toTemporalInstant getVarDate" },
      { owner: "Date", placement: "static", spec: "ECMA-262 §21.4.3 Properties of the Date Constructor", names: "now" },
      { owner: "Date", placement: "constructor", spec: "ECMA-262 §21.4.2 The Date Constructor", names: "constructor" },
      { owner: "RegExp", placement: "instance", spec: "ECMA-262 §22.2.6 Properties of the RegExp Prototype Object", names: "dotAll exec flags global hasIndices ignoreCase multiline source sticky test unicode unicodeSets" },
      { owner: "RegExp", placement: "instance", spec: "ECMA-262 §22.2.7 Properties of RegExp Instances (lastIndex); §B.2.4.1 RegExp.prototype.compile", names: "lastIndex compile" },
      { owner: "RegExp", placement: "static", spec: "TC39 proposal-regex-escaping (RegExp.escape)", names: "escape" },
      { owner: "RegExp", placement: "constructor", spec: "ECMA-262 §22.2.4 The RegExp Constructor", names: "constructor" },
    ],
  ),
)
