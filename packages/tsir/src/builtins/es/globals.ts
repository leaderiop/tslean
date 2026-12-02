import { registerArea } from "../catalogue.ts"
import type { BuiltinFacts, RowSeed } from "../catalogue.ts"
import { GLOBAL_OWNER } from "../ref.ts"
import { classified } from "./members.ts"

// The function bindings of the global object (T-P6-18): the ES global functions (ECMA-262 §19.2) and the constructors a
// program calls WITHOUT `new` (§20–§22: `String(x)` is ToString, not a wrapper object). The owner is the global object
// (`GLOBAL_OWNER`, the id `lib:es/globalThis#parseInt`); the front end reaches a row from a bare callee only when its
// symbol is the library's own global (ADR-EL-005), never from the identifier text, and only for a row with a form.
//
// Seven rows carry forms (`forms.ts`): `parseInt`, `parseFloat`, `isNaN`, `isFinite` over the argument types the lib
// declares, and `String` / `Number` / `Boolean` over one number, string or boolean. On those arguments each is pure,
// throws nothing (ToString / ToNumber / ToBoolean of a primitive other than a Symbol run no user code and never throw;
// a Symbol has no TSIR type) and keeps no argument; its result is a primitive value. An object argument of `String` /
// `Number` runs its own `toString` / `valueOf` and is refused by the front end (TSL-E219), so it never reaches a row.
//
// Every other global function binding the lib declares is listed with the conservative facts and no form (D-03 §3:
// "each owner lists its lib members exhaustively"); a call of one stays `TSL-E213` (no origin is built for it).
const PRIMITIVE: Partial<BuiltinFacts> = { result: { k: "value" }, retainsArgs: false, throws: { k: "never" } }

const fn = (member: string, spec: string): RowSeed => ({ owner: GLOBAL_OWNER, member, placement: "static", facts: PRIMITIVE, forms: [`${GLOBAL_OWNER}.${member}`], spec })

const rows: RowSeed[] = [
  fn("parseInt", "ECMA-262 §19.2.5 parseInt ( string, radix )"),
  fn("parseFloat", "ECMA-262 §19.2.4 parseFloat ( string )"),
  fn("isNaN", "ECMA-262 §19.2.3 isNaN ( number )"),
  fn("isFinite", "ECMA-262 §19.2.2 isFinite ( number )"),
  fn("String", "ECMA-262 §22.1.1.1 String ( value ), called as a function"),
  fn("Number", "ECMA-262 §21.1.1.1 Number ( value ), called as a function"),
  fn("Boolean", "ECMA-262 §20.3.1.1 Boolean ( value ), called as a function"),
]

registerArea(
  classified(rows, [
    { owner: GLOBAL_OWNER, placement: "static", spec: "ECMA-262 §19.2 Function Properties of the Global Object", names: "eval decodeURI decodeURIComponent encodeURI encodeURIComponent" },
    { owner: GLOBAL_OWNER, placement: "static", spec: "ECMA-262 §B.2.1 Additional Properties of the Global Object (escape, unescape)", names: "escape unescape" },
    {
      owner: GLOBAL_OWNER,
      placement: "static",
      spec: "ECMA-262 §19.3 Constructor Properties of the Global Object, called as a function",
      names: "AggregateError Array BigInt Date Error EvalError Function Object RangeError ReferenceError RegExp SuppressedError Symbol SyntaxError TypeError URIError",
    },
  ]),
)
