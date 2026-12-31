import { describe, expect, it } from "vitest"

import type { Diagnostic } from "@ts-lean/tsir"
import { ProjectErrors, extractProgram, extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { ANY_ORIGIN_TEXT } from "../src/types.ts"

/**
 * T-P6-04 (ADR-EL-006 clauses (b) and (d), H-14).
 * (d) `any` is never verified, whatever its origin; TSL-E100 names the origin, so the generality census separates a
 *     written `any` from an untyped JavaScript binding (`constructOf` keys on the detail after the title).
 * (b) A JavaScript file that the checker did not check refuses the project (TSL-E007), so none of its declarations may
 *     be extracted. Which files count: `unchecked-javascript.test.ts` (T-P6-538).
 */

const FIXTURES = "packages/front/test/fixtures/any-typed-boundaries"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const tsconfigOf = (name: string): string => `${FIXTURES}/${name}/tsconfig.json`

interface Extracted {
  readonly outcomes: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[] }>
  readonly anyMessages: ReadonlyMap<number, string>
  readonly projectErrors: readonly string[]
}

/** The untyped door: lowers whatever the project's errors are, so an origin no admitted project reaches is observable. */
async function extract(name: string, file: string): Promise<Extracted> {
  const projectErrors: string[] = []
  const { program, outcomes } = await extractProgram(tsconfigOf(name), {
    repoRoot: repositoryRoot(),
    onLoaded: (project) => {
      for (const error of project.errors) projectErrors.push(`${error.code}${error.typescriptCode === undefined ? "" : ` TS${error.typescriptCode}`}`)
    },
  })
  const module = `${FIXTURES}/${name}/${file}`
  const anyMessages = new Map(
    program.diagnostics
      .filter((d: Diagnostic) => d.code === "TSL-E100" && d.span.file === module)
      .map((d: Diagnostic) => [d.span.line, d.message] as const),
  )
  return {
    outcomes: new Map(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), { status: o.status, codes: o.codes }])),
    anyMessages,
    projectErrors,
  }
}

const message = (origin: keyof typeof ANY_ORIGIN_TEXT): string => `A value typed \`any\` cannot be verified: ${ANY_ORIGIN_TEXT[origin]}`

describe("TSL-E100 names the origin of the `any` (ADR-EL-006 clause (d))", () => {
  it("spells each origin as the census construct key", () => {
    expect(ANY_ORIGIN_TEXT).toEqual({
      explicit: "explicit `any`",
      jsdoc: "`any` written in JSDoc",
      declarationFile: "`any` from a declaration file",
      implicit: "implicit `any` of an untyped JavaScript binding",
      implicitVariable: "implicit `any` of a variable declared without a type or an initializer",
      indirect: "`any` reached through another declaration",
      error: "the checker's error type",
    })
  })

  it("an `any` written in TypeScript is explicit: a parameter, a return type, an interface field, an alias field", async () => {
    const { outcomes, anyMessages, projectErrors } = await extract("written", "input.ts")
    expect(projectErrors).toEqual([])
    for (const name of ["takesAny", "returnsAny", "Box", "Ctx"]) expect(outcomes.get(name)).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(4)).toBe(message("explicit"))
    expect(anyMessages.get(8)).toBe(message("explicit"))
    expect(anyMessages.get(12)).toBe(`interface Box is refused, field value: ${message("explicit")}`)
    expect(anyMessages.get(16)).toBe(message("explicit"))
    expect(outcomes.get("clean")?.status).toBe("extracted")
  })

  it("an `any` the value takes from a declaration file is named so: `JSON.parse` of the bundled lib", async () => {
    const { outcomes, anyMessages } = await extract("written", "input.ts")
    expect(outcomes.get("fromLib")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(39)).toBe(message("declarationFile"))
  })

  it("an `any` no annotation at the site writes is reached through another declaration: an inferred return, an ambient interface's field, a local", async () => {
    const { outcomes, anyMessages } = await extract("written", "input.ts")
    for (const name of ["parse", "readsBox", "localParse"]) expect(outcomes.get(name)).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(26)).toBe(message("indirect"))
    expect(anyMessages.get(30)).toBe(message("indirect"))
    expect(anyMessages.get(35)).toBe(message("indirect"))
  })

  it("a field typed `any` in an imported declaration file is reached through another declaration: the mapper never maps a site inside a `.d.ts`", async () => {
    const { outcomes, anyMessages } = await extract("written", "input.ts")
    expect(outcomes.get("readsDeclBox")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(outcomes.get("FromDeclFile")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(41)).toBe(message("indirect"))
    expect(anyMessages.get(45)).toBe(message("indirect"))
    expect([...anyMessages.keys()].sort((a, b) => a - b)).toEqual([4, 8, 12, 16, 26, 30, 35, 39, 41, 45, 54, 57, 64])
  })

  it("an unannotated TypeScript parameter the lib types `any` by context is reached through another declaration, never implicit", async () => {
    const { outcomes, anyMessages } = await extract("written", "input.ts")
    expect(outcomes.get("revives")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(64)).toBe(message("indirect"))
  })

  it("a member declared in the lib and augmented in the module is not only a declaration file's: reached through another declaration", async () => {
    const { outcomes, anyMessages } = await extract("written", "input.ts")
    expect(outcomes.get("fromMergedMember")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(54)).toBe(message("indirect"))
  })

  it("a variable declared without a type or an initializer and assigned an `any` is the implicit `any`, which noImplicitAny admits: TypeScript and checked JavaScript", async () => {
    const ts = await extract("written", "input.ts")
    expect(ts.outcomes.get("untypedLocalTs")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(ts.anyMessages.get(57)).toBe(message("implicitVariable"))
    const js = await extract("jsdoc", "input.js")
    expect(js.projectErrors).toEqual([])
    expect(js.outcomes.get("untypedLocal")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(js.anyMessages.get(29)).toBe(message("implicitVariable"))
  })

  it("a JSDoc `*` or `any` in checked JavaScript is named JSDoc; a JSDoc-typed function the checker checked extracts", async () => {
    const { outcomes, anyMessages, projectErrors } = await extract("jsdoc", "input.js")
    expect(projectErrors).toEqual([])
    expect(outcomes.get("star")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(outcomes.get("anyTag")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(7)).toBe(message("jsdoc"))
    expect(anyMessages.get(15)).toBe(message("jsdoc"))
    expect(outcomes.get("typed")?.status).toBe("extracted")
  })

  it("an untyped JavaScript parameter is implicit, and no admitted project reaches it: under checkJs it is TS7006 (noImplicitAny)", async () => {
    const { outcomes, anyMessages, projectErrors } = await extract("implicit", "input.js")
    expect(projectErrors).toEqual(["TSL-E001 TS7006"])
    expect(outcomes.get("untypedParam")).toEqual({ status: "refused", codes: ["TSL-E100"] })
    expect(anyMessages.get(4)).toBe(message("implicit"))
    expect(anyMessages.get(9)).toBe(message("implicitVariable"))
    await expect(extractTypeValid(tsconfigOf("implicit"), { repoRoot: repositoryRoot() })).rejects.toBeInstanceOf(ProjectErrors)
  })
})

describe("an unchecked JavaScript file refuses the project (ADR-EL-006 clause (b), TSL-E007)", () => {
  it("refuses the configuration at the tsconfig, located, with the registered title and hint", () => {
    const errors = withProject({ repoRoot: repositoryRoot(), tsconfig: tsconfigOf("unchecked") }, ({ errors }) => errors)
    expect(errors).toEqual([
      {
        code: "TSL-E007",
        category: "error",
        message: `JavaScript sources are not type-checked: checkJs is off, so the checker reports no error in ${FIXTURES}/unchecked/input.js, and the types there are not evidence.`,
        span: { file: tsconfigOf("unchecked"), start: 0, end: 0, line: 1, column: 1 },
        hint: 'Set "checkJs": true in tsconfig.json, or write // @ts-check at the top of each named file, and fix what the checker reports; or leave the files out of the project.',
      },
    ])
  })

  it("never yields an extracted JavaScript declaration: the type-valid door refuses before lowering", async () => {
    let refusal: unknown
    try {
      await extractTypeValid(tsconfigOf("unchecked"), { repoRoot: repositoryRoot() })
    } catch (error) {
      refusal = error
    }
    expect(refusal).toBeInstanceOf(ProjectErrors)
    expect((refusal as ProjectErrors).errors.map((e) => e.code)).toEqual(["TSL-E007"])
  })

  it("the unchecked file is the hazard the refusal closes: read through the untyped door, an ill-typed constant extracts", async () => {
    // `/** @type {number} */ ("not a number")` is TS2352-free only because checkJs is off; the untyped door (the caller's
    // own type-validity job) lowers it, which is why the loader refuses the configuration itself.
    const { outcomes, anyMessages, projectErrors } = await extract("unchecked", "input.js")
    expect(projectErrors).toEqual(["TSL-E007"])
    expect(outcomes.get("wrongButUnchecked")?.status).toBe("extracted")
    expect(anyMessages.get(3)).toBe(message("implicit"))
  })

  it("admits allowJs with checkJs on, and a project without allowJs", () => {
    const repoRoot = repositoryRoot()
    expect(withProject({ repoRoot, tsconfig: tsconfigOf("jsdoc") }, ({ errors }) => errors)).toEqual([])
    expect(withProject({ repoRoot, tsconfig: tsconfigOf("written") }, ({ errors }) => errors)).toEqual([])
  })
})
