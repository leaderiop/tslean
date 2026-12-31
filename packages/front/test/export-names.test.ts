import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { exportNameOf } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-643: under which name a module exports a declaration that does not say `export` itself. */

async function extracted(files: Readonly<Record<string, string>>) {
  const dir = mkdtempSync(join(tmpdir(), "tslean-export-names-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }, include: ["./**/*.ts"] }))
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
    return await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const F = (...names: readonly string[]): string => names.map((name) => `const ${name} = (n: number): number => n\n`).join("")

describe("the names that a module gives to its declarations (T-P6-643)", () => {
  it("a list and `export default f` name a declaration; another module, a type export and `export` before a declaration do not", async () => {
    const { listedExports } = await extracted({
      "lists.ts": `${F("a", "b", "c", "d", "e", "g")}export { a, b as x, c as a2 }\nexport { b as y }\nexport { d as default }\nexport { e as "not a name" }\nexport { g as "a.b" }\n`,
      "assigned.ts": `${F("f", "g")}export default f\nexport { g as f }\n`,
      "others.ts": "export const own = (n: number): number => n\nexport const f = own\nexport const g = own\n",
      "taken.ts": `${F("f", "g", "h", "i")}export * from "./others.ts"\nexport { f as g2, g } from "./others.ts"\nexport * as all from "./others.ts"\nexport type { h }\nexport { type i }\n`,
      "value.ts": "export default 4\n",
    })
    expect(Object.fromEntries([...listedExports].map(([module, names]) => [module, Object.fromEntries(names)]))).toEqual({
      "lists.ts": { a: "a", b: "x", c: "a2", d: "default", e: "not a name" },
      "assigned.ts": { f: "default", g: "f" },
    })
  })

  it("a member of a class that is the default export is marked like a function that is", async () => {
    const body = "{ readonly n: number; constructor(n: number) { this.n = n } m(): number { return this.n } get g(): number { return this.n } static s(n: number): number { return n } }"
    const { program } = await extracted({ "c.ts": `export default class C ${body}\nexport class D ${body}\nclass E ${body}\nexport { E as C }\n` })
    const names = Object.fromEntries(program.modules.flatMap((m) => m.functions).map((f) => [f.name, [f.defaultExport ?? null, exportNameOf(f)]]))
    const of = (name: string, mark: true | null, exported: string) => Object.fromEntries(["constructor", "g", "m", "s"].map((key) => [`${name}.${key}`, [mark, `${exported}.${key}`]]))
    expect(names).toEqual({ ...of("C", true, "default"), ...of("D", null, "D"), ...of("E", null, "E") })
  })
})

describe("the members of a class that other code can call (T-P6-648)", () => {
  it("neither private nor protected ones, nor the constructor of an abstract class or one that a class has from a base that hides it", async () => {
    const { callableMembers } = await extracted({
      "base.ts": "export class Far { protected constructor() {} }\nexport class Near { readonly n: number = 1 }\n",
      "a.ts": `import { Far, Near } from "./base.ts"
export class Open { constructor(n: number) { void n } static of(): Open { return new Open(1) } kept(): number { return 1 } get read(): number { return 1 } set wrote(n: number) { void n } field = (): number => 1; private own(): number { return 1 } protected get near(): number { return 1 } #hash(): number { return 1 } }
export class Shut { private constructor() {} static of(): Shut { return new Shut() } private static no(): Shut { return new Shut() } protected static nor(): Shut { return new Shut() } }
export abstract class Bare { readonly n: number = 1; static of(): number { return 1 } }
export class FromFar extends Far {}
export class OwnFar extends Far { constructor() { super() } }
export class FromNear extends Near {}
export class FromFrom extends FromFar {}
export class FromAny extends (Near as typeof Near) {}
export const Named = class { static of(): number { return 1 } }, Hidden = class { private constructor() {} }, other = 1
`,
      "none.ts": "export const n = 1\n",
    })
    expect(Object.fromEntries([...callableMembers].map(([module, names]) => [module, [...names].sort()]))).toEqual({
      "a.ts": ["Bare.of", "FromNear.constructor", "Named.constructor", "Named.of", "Open#kept", "Open#read", "Open.constructor", "Open.of", "OwnFar.constructor", "Shut.of"],
      "base.ts": ["Near.constructor"],
    })
  })
})
