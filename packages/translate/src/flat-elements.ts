import { allFields, isDateMember } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import type { TypeDecls } from "./types.ts"

/* What `xs.flat()` does with an element of `xs` (T-P6-642): JavaScript asks the value whether it is a list, and the emission has only its type. */

/** A list may have a record type: `[[1, 2]]` is a correct `readonly { readonly length: number }[]`, and `flat` takes its lists apart. It may where
 * every field that has to be there is a member of each list, or an index. */
const fieldOfAList = (name: string): boolean => name in [] || /^\d+$/.test(name)

/** Why an element of the type may be a list, or undefined when no value of the type is one. */
export function mayBeAList(type: TsirType, decls: TypeDecls, met: ReadonlySet<string> = new Set()): string | undefined {
  switch (type.k) {
    case "num":
    case "bigint":
    case "str":
    case "bool":
    case "undef":
    case "null":
    case "void":
    case "lit":
    case "map":
    case "set":
    case "fn":
      return undefined
    case "option":
      return mayBeAList(type.some, decls, met)
    case "array":
    case "tuple":
      return "a list"
    case "lib":
    case "opaque":
      return isDateMember(type) ? undefined : "a value of a type that the translation does not know"
    case "ref": {
      const decl = decls.get(type.decl)
      if (decl === undefined || met.has(type.decl)) return "a value of a type that the translation does not know"
      const seen = new Set(met).add(type.decl)
      switch (decl.k) {
        case "alias":
          return mayBeAList(decl.target, decls, seen)
        case "enum":
          return undefined
        // Every variant has the tag. A tuple may have one at an index: `{ 0: "a" } | { 0: "b" }`.
        case "union":
          return fieldOfAList(decl.tagField) ? `a \`${decl.name}\`, whose tag a list may have` : undefined
        case "typeofUnion":
          return decl.members.map((member) => mayBeAList(member, decls, seen)).find((why) => why !== undefined)
        case "record":
          return allFields(decl).some((field) => !field.optional && !fieldOfAList(field.name)) ? undefined : `a \`${decl.name}\`, whose required fields every list has`
      }
    }
  }
}
