import { registerArea } from "../catalogue.ts"
import { classified, VALUE_OF_OPERAND } from "./members.ts"

// `Date` (T-P6-32): the static `Date.UTC` (`Date.UTC`) runs the time-value model of `lean/TsLean/Lib/Date.lean`; it is the
// one member tempo's core reaches that reads no host state. Every `Date` object member stays refused: the local-time
// getters and setters read the host time zone, `new Date()` / `Date.now()` the clock, `Date.parse` is
// implementation-defined off its ISO format, and a `Date`-typed value at a boundary may be any object of that structural
// type (owner gate H-17). `RegExp` (T-P6-07): the literal (the constructor row's
// `RegExp.literal` form, built only by the front end's literal lowering; `new RegExp(…)` itself stays refused) and
// `RegExp#test` (`RegExp.test`, selected only where `lastIndex` is unobservable, `LASTINDEX_FREE_FORMS`) run the
// modelled engine of `lean/TsLean/Regex.lean` (EL-COMP-012 §6.1). The mutating members (the `Date#set*` table,
// `RegExp#compile`/`exec`/`test`) are ported into `catalogue.ts`'s cross-cutting tables; every lib member is still
// listed (D-03 §3).
registerArea(
  classified(
    [
      { owner: "RegExp", member: "constructor", placement: "constructor", facts: {}, forms: ["RegExp.literal"], spec: "ECMA-262 §22.2.4 The RegExp Constructor; §13.2.7.3 a RegularExpressionLiteral evaluates to a new RegExp object" },
      { owner: "RegExp", member: "test", placement: "instance", facts: {}, forms: ["RegExp.test"], spec: "ECMA-262 §22.2.6.16 RegExp.prototype.test" },
      // T-P6-44: the match array of the modelled engine, under `RegExp.test`'s receiver rule (`LASTINDEX_FREE_FORMS`).
      { owner: "RegExp", member: "exec", placement: "instance", facts: {}, forms: ["RegExp.exec"], spec: "ECMA-262 §22.2.6.2 RegExp.prototype.exec" },
      { owner: "Date", member: "UTC", placement: "static", facts: {}, forms: ["Date.UTC"], spec: "ECMA-262 §21.4.3.4 Date.UTC" },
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
      { owner: "Date", placement: "instance", spec: "ECMA-262 §21.4.4 Date.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
      { owner: "Date", placement: "instance", spec: "TC39 Temporal proposal (Date.prototype.toTemporalInstant); getVarDate is a JScript-only lib declaration with no ECMA-262 clause", names: "toTemporalInstant getVarDate" },
      { owner: "Date", placement: "static", spec: "ECMA-262 §21.4.3 Properties of the Date Constructor", names: "now parse" },
      { owner: "Date", placement: "constructor", spec: "ECMA-262 §21.4.2 The Date Constructor", names: "constructor" },
      { owner: "RegExp", placement: "instance", spec: "ECMA-262 §22.2.6 Properties of the RegExp Prototype Object", names: "dotAll exec flags global hasIndices ignoreCase multiline source sticky test unicode unicodeSets" },
      { owner: "RegExp", placement: "instance", spec: "ECMA-262 §22.2.7 Properties of RegExp Instances (lastIndex); §B.2.4.1 RegExp.prototype.compile", names: "lastIndex compile" },
      { owner: "RegExp", placement: "static", spec: "TC39 proposal-regex-escaping (RegExp.escape)", names: "escape" },
      { owner: "RegExp", placement: "constructor", spec: "ECMA-262 §22.2.4 The RegExp Constructor", names: "constructor" },
    ],
  ),
)
