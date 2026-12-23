import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"
import { classified, THROWS_ALWAYS, VALUE_OF_OPERAND } from "./members.ts"

const rows: RowSeed[] = [
  // T-P6-07: a regular-expression separator is `String.split:regexp` (RegExp.prototype[@@split], ECMA-262 §22.2.6.14).
  { owner: "String", member: "split", placement: "instance", facts: {}, forms: ["String.split", "String.split:regexp"], spec: "ECMA-262 §22.1.3.22" },
  // T-P6-07: a regular expression and a string replacement (RegExp.prototype[@@replace], §22.2.6.11); a string pattern
  // has no form (it stays the opaque external).
  // T-P6-73: a function replacement (`String.replace:regexp:fn`, GetSubstitution's function branch, §22.2.6.11 step 14.k).
  { owner: "String", member: "replace", placement: "instance", facts: {}, forms: ["String.replace:regexp", "String.replace:regexp:fn"], spec: "ECMA-262 §22.1.3.19" },
  // T-P6-44: a regular-expression argument runs the modelled engine (RegExp.prototype[@@match] §22.2.6.8, [@@search]
  // §22.2.6.12, `replaceAll` with a `g` literal §22.1.3.20); a string argument has no form (it stays the opaque external).
  { owner: "String", member: "match", placement: "instance", facts: {}, forms: ["String.match:regexp"], spec: "ECMA-262 §22.1.3.13" },
  { owner: "String", member: "search", placement: "instance", facts: {}, forms: ["String.search:regexp"], spec: "ECMA-262 §22.1.3.21" },
  { owner: "String", member: "replaceAll", placement: "instance", facts: {}, forms: ["String.replaceAll:regexp", "String.replaceAll:regexp:fn"], spec: "ECMA-262 §22.1.3.20" },
  // T-P6-73: the list of every match array where the iterator is consumed at once (`for…of`, an array spread).
  { owner: "String", member: "matchAll", placement: "instance", facts: {}, forms: ["String.matchAll:regexp"], spec: "ECMA-262 §22.1.3.14" },
  { owner: "String", member: "at", placement: "instance", facts: {}, forms: ["String.at"], spec: "ECMA-262 §22.1.3.2" },
  // T-P0-78: a search over UTF-16 code units, `TsLean.JsString.includes` (EL-COMP-012 §6, §8).
  { owner: "String", member: "includes", placement: "instance", facts: {}, forms: ["String.includes"], spec: "ECMA-262 §22.1.3.8" },
  // T-P6-99: the white space of ECMA-262 §22.1.3.32.1 off the ends, `TsLean.JsString.trim` and its halves (EL-COMP-012 §9).
  { owner: "String", member: "trim", placement: "instance", facts: {}, forms: ["String.trim"], spec: "ECMA-262 §22.1.3.32" },
  { owner: "String", member: "trimEnd", placement: "instance", facts: {}, forms: ["String.trimEnd"], spec: "ECMA-262 §22.1.3.33" },
  { owner: "String", member: "trimStart", placement: "instance", facts: {}, forms: ["String.trimStart"], spec: "ECMA-262 §22.1.3.34" },
]

registerArea(
  classified(rows, [
    {
      owner: "String",
      placement: "instance",
      spec: "ECMA-262 §22.1.3 Properties of the String Prototype Object",
      names:
        "charAt charCodeAt codePointAt concat endsWith includes indexOf isWellFormed lastIndexOf localeCompare match matchAll normalize padEnd padStart repeat replace replaceAll search slice split startsWith substring toLocaleLowerCase toLocaleUpperCase toLowerCase toString toUpperCase toWellFormed trim trimEnd trimStart",
    },
    { owner: "String", placement: "instance", spec: "ECMA-262 §22.1.3 String.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "String", placement: "instance", spec: "ECMA-262 §22.1.4 Properties of String Instances", names: "length" },
    {
      owner: "String",
      placement: "instance",
      spec: "ECMA-262 §B.2.2 Additional Properties of the String.prototype Object",
      names: "anchor big blink bold fixed fontcolor fontsize italics link small strike sub substr sup trimLeft trimRight",
    },
    { owner: "String", placement: "static", spec: "ECMA-262 §22.1.2 Properties of the String Constructor", names: "fromCharCode raw" },
    // `String.fromCodePoint` throws a RangeError for a non-integral or out-of-range code point, and the
    // constructor can throw (ToString of a Symbol): the old `THROWING_READS` lists both for `StringConstructor`.
    { owner: "String", placement: "static", spec: "ECMA-262 §22.1.2.2 String.fromCodePoint (RangeError)", names: "fromCodePoint", facts: THROWS_ALWAYS },
    { owner: "String", placement: "constructor", spec: "ECMA-262 §22.1.1 The String Constructor", names: "constructor", facts: THROWS_ALWAYS },
  ]),
)
