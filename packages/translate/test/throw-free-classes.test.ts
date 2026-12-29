import { describe, expect, it } from "vitest"
import { classReader } from "./support/throw-free-classes.ts"

/** T-P6-657: which classes give their fields no value, read from the source. What does not decide it is no such class. */

const FILES: Readonly<Record<string, string>> = {
  "d/other.ts": "export class Base { readonly id!: number }\nclass Hidden { readonly id!: number }\nexport { Hidden }\nexport default class Main { readonly id!: number }",
  "d/broken.ts": "export class {",
}
const of = async (text: string, name = "C") => {
  const files: Readonly<Record<string, string>> = { ...FILES, "d/a.ts": text }
  return (await classReader((path) => files[path]))("d/a.ts", name)
}
const BARE = "class B { readonly a!: number }\n"

describe("a class that gives its fields no value", () => {
  it.each<readonly [string, string, readonly string[]]>([
    ["with members beside its fields", "export class C { readonly a!: number; readonly 'b c'?: string; m() { return 1 } get g() { return 2 } static s() { return 3 } }", ["a", "b c"]],
    ["the default export", "export default class C { readonly a!: number }", ["a"]],
    ["one that extends another, whose fields come first", `${BARE}export class C extends B { readonly z!: number }`, ["a", "z"]],
    ["one that extends a class of another file", 'import { Base } from "./other.ts"\nexport class C extends Base { readonly z!: number }', ["id", "z"]],
    ["one that extends it by another name", 'import { Base as X } from "./other.ts"\nexport class C extends X { readonly z!: number }', ["id", "z"]],
  ])("%s", async (_, text, fields) => expect(await of(text)).toEqual({ k: "bare", fields }))

  it.each([
    ["a constructor", "class C { readonly a: number; constructor() { this.a = 1 } }"],
    ["an initialiser", "class C { readonly a!: number; readonly b = 1 }"],
    ["a constructor of the base", "class B { readonly a: number; constructor() { this.a = 1 } }\nclass C extends B { readonly b!: number }"],
    ["an initialiser of the base", "class B { readonly a = 1 }\nclass C extends B { readonly b!: number }"],
  ])("not with %s", async (_, text) => expect(await of(text)).toEqual({ k: "code" }))

  it.each([
    ["a private name", "class C { #a = 1; readonly b!: number }"],
    ["a set accessor", "class C { readonly b!: number; set a(x: number) {} }"],
    ["an accessor named like a field of the base", `${BARE}class C extends B { get a() { return 1 } }`],
    ["a method named like a field", "class C { readonly a!: number; a() { return 1 } }"],
    ["a field declared again", `${BARE}class C extends B { readonly a!: number }`],
    ["a computed name", "class C { readonly ['a']!: number }"],
    ["a static field", "class C { static a = 1; readonly b!: number }"],
    ["a static block", "class C { static {} readonly b!: number }"],
    ["a field that is declared alone", "class C { declare readonly a: number }"],
    ["an auto-accessor", "class C { accessor a!: number }"],
    ["a decorator", "@d class C { readonly a!: number }"],
    ["a decorated member", "class C { @d readonly a!: number }"],
    ["an interface of its name", "class C { readonly a!: number }\ninterface C { b: number }"],
    ["an exported interface of its name", "export class C { readonly a!: number }\nexport interface C { b: number }"],
    ["a namespace of its name", "class C { readonly a!: number }\nnamespace C { export const b = 1 }"],
    ["a mixin", `${BARE}class C extends mix(B) { readonly b!: number }`],
    ["a base with type arguments", `${BARE}class C extends B<number> { readonly b!: number }`],
    ["a base that no line declares", "class C extends Error { readonly b!: number }"],
    ["a base from a package", 'import { B } from "pkg"\nclass C extends B { readonly b!: number }'],
    ["a base that its file exports by a list", 'import { Hidden } from "./other.ts"\nclass C extends Hidden { readonly b!: number }'],
    ["a default import as the base", 'import Main from "./other.ts"\nclass C extends Main { readonly b!: number }'],
    ["a base of a file that is not there", 'import { B } from "./none.ts"\nclass C extends B { readonly b!: number }'],
    ["a base of a file that does not parse", 'import { B } from "./broken.ts"\nclass C extends B { readonly b!: number }'],
    ["itself as the base", "class C extends C { readonly b!: number }"],
    ["no class of the name", "const C = class { readonly b!: number }"],
  ])("not decided with %s", async (_, text) => expect(await of(text)).toMatchObject({ k: "unread" }))
})
