import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

const recorded = recordings(import.meta.url)

/** T-P6-813: a class with a getter as a member of a union with a tag and of an intersection. The record leaves the getter out, and the object in
 * Node has it on its prototype. What is accepted gives in real Lean what Node gives; each program of `refused.ts` asks for the getter, or for the keys. */

const DIR = "packages/translate/test/fixtures/getter-of-a-variant"
const INPUT = ["ofNew", "ofLocal", "ofLiteral", "ofList", "ofSwitch", "ofOther", "toPlain", "toClass", "inherited", "together", "togetherLiteral", "twoClasses", "spreadOver", "toLess", "twoViews", "ofThree", "ofPrivate", "implemented"]
/** What is refused: the function itself, or the one that it calls. */
const REFUSED: Readonly<Record<string, readonly [by: string, code: string]>> = {
  read: ["read", "TSL-E310"],
  readCommon: ["common", "TSL-E310"],
  readCommonKey: ["commonKey", "TSL-E310"],
  readMaybe: ["maybe", "TSL-E310"],
  readPattern: ["pattern", "TSL-E214"],
  readLocalPattern: ["readLocalPattern", "TSL-E230"],
  readNested: ["nested", "TSL-E214"],
  readTogether: ["readTogether", "TSL-E310"],
  readTogetherKey: ["togetherKey", "TSL-E214"],
  readTogetherPattern: ["togetherPattern", "TSL-E214"],
  askUnion: ["askUnion", "TSL-E305"],
  askLocal: ["askLocal", "TSL-E305"],
  askOne: ["askOne", "TSL-E305"],
  askList: ["askList", "TSL-E305"],
  askTogether: ["askTogether", "TSL-E305"],
  askTogetherGiven: ["askGiven", "TSL-E305"],
  askLiteral: ["askLiteral", "TSL-E305"],
  literalOfUnion: ["literalOfUnion", "TSL-E214"],
  asksIn: ["isIn", "TSL-E201"],
  asksInTogether: ["isInTogether", "TSL-E201"],
  alsoField: ["hasOwnX", "TSL-E310"],
  twoViewsRead: ["twoViewsRead", "TSL-E310"],
  backToClass: ["backToClass", "TSL-E310"],
  keys: ["keysOf", "TSL-E305"],
  text: ["textOf", "TSL-E305"],
  own: ["ownOf", "TSL-E305"],
  spread: ["spreadOf", "TSL-E216"],
  askBelow: ["askWithin", "TSL-E305"],
  equal: ["sameValue", "TSL-E401"],
  equalTogether: ["sameTogether", "TSL-E401"],
  equalText: ["sameText", "TSL-E305"],
}
/** What the front end extracts and the translator refuses: a generic function that reads the member of its constraint, and a field that the record lacks. */
const BY_TRANSLATOR: Readonly<Record<string, readonly [by: string, code: string]>> = {
  byOptional: ["optional", "TSL-E500"],
  byRequired: ["required", "TSL-E500"],
  byUnion: ["tagged", "TSL-E500"],
  toRequired: ["toRequired", "TSL-E512"],
}

describe("a class with a getter in a union or an intersection (T-P6-813)", () => {
  it("has in Lean the value of Node where nothing asks for the getter", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { ran, agrees, wrong } = await runsAsNode(program.modules.filter((m) => m.path !== `${DIR}/refused.ts`), DIR, ["classes", "input"], { input: INPUT })
    expect(ran).toHaveLength(INPUT.length)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("is refused where the getter, or the keys of the value, are asked for", async () => {
    const { outcomes, program } = await recorded(`${DIR}/tsconfig.json`)
    const translated = [...translate(program.modules).declarations].map(([decl, of]) => ({ name: decl.slice(decl.indexOf("#") + 1).split("__")[0]!, file: decl.slice(0, decl.indexOf("#")), status: of.status, code: of.status === "refused" ? of.code : undefined }))
    const functions = Object.entries((await import(pathToFileURL(join(REPO, DIR, "refused.ts")).href)) as Record<string, (arg: number) => number>)
    expect(functions.map(([name]) => name).sort()).toEqual([...Object.keys(REFUSED), ...Object.keys(BY_TRANSLATOR)].sort())
    const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)
    for (const [name, run] of functions) {
      expect({ name, found: run(1) !== 7 }).toEqual({ name, found: true })
      const late = BY_TRANSLATOR[name]
      if (late !== undefined) {
        const [by, code] = late
        const inLean = (wanted: string) => translated.find((of) => of.file === `v:${DIR}/refused.ts` && of.name === wanted)
        expect(inLean(name)).toMatchObject({ status: "refused", code: by === name ? code : "TSL-E507" })
        expect(inLean(by)).toMatchObject({ status: "refused", code })
        continue
      }
      const [by, code] = REFUSED[name]!
      expect({ name, ...outcome(name) }).toMatchObject({ name, status: "refused", codes: [by === name ? code : "TSL-E217"] })
      expect({ by, ...outcome(by) }).toMatchObject({ by, status: "refused", codes: [code] })
    }
  })
})
