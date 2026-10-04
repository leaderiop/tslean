import { registerArea } from "../catalogue.ts"
import { classified, VALUE_OF_OPERAND } from "./members.ts"

// `Date`, `RegExp`: no member has a translator facade row today. Their
// mutating members (the `Date#set*` table, `RegExp#compile`/`exec`/`test`)
// are ported into `catalogue.ts`'s cross-cutting tables; every lib member is
// still listed (D-03 §3).
registerArea(
  classified(
    [],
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
      { owner: "Date", placement: "static", spec: "ECMA-262 §21.4.3 Properties of the Date Constructor", names: "UTC now parse" },
      { owner: "Date", placement: "constructor", spec: "ECMA-262 §21.4.2 The Date Constructor", names: "constructor" },
      { owner: "RegExp", placement: "instance", spec: "ECMA-262 §22.2.6 Properties of the RegExp Prototype Object", names: "dotAll exec flags global hasIndices ignoreCase multiline source sticky test unicode unicodeSets" },
      { owner: "RegExp", placement: "instance", spec: "ECMA-262 §22.2.7 Properties of RegExp Instances (lastIndex); §B.2.4.1 RegExp.prototype.compile", names: "lastIndex compile" },
      { owner: "RegExp", placement: "static", spec: "TC39 proposal-regex-escaping (RegExp.escape)", names: "escape" },
      { owner: "RegExp", placement: "constructor", spec: "ECMA-262 §22.2.4 The RegExp Constructor", names: "constructor" },
    ],
  ),
)
