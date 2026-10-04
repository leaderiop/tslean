import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { emitBackwardCall, emitBackwardFunction as emitBackward } from "../src/backward.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"

/** The bump fixture: the smallest owned-parameter mutation — `n := n + 1`
 * translated as a backward function returning the updated parameter. */

const names = leanNames(indexProgram([]), DEFAULT_LEAN_ROOT)
const emitBackwardFunction = (fn: TsirFunction, mutated: readonly never[] | readonly string[]) => emitBackward(fn, mutated as never, names)

const NUM = { k: "num" } as never
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const meta = { type: NUM, span: SPAN }

function bump(): TsirFunction {
  return {
    id: "v:input.ts#bump",
    name: "bump",
    exported: false,
    typeParams: [],
    params: [{ id: "l:n", name: "n", type: NUM }],
    result: NUM,
    throws: null,
    effects: { throws: false, mutatesParams: ["l:n"], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body: [
      {
        k: "assign",
        target: { k: "local", local: "l:n" },
        value: { ...meta, k: "num", op: "add", args: [{ ...meta, k: "var", ref: "l:n" }, { ...meta, k: "lit", value: 1 }] } as never,
      },
      { k: "return", value: { ...meta, k: "var", ref: "l:n" } as never },
    ],
    span: SPAN,
    specs: null,
  } as TsirFunction
}

describe("backward-function emission (T-P3-05)", () => {
  it("returns the result paired with the updated parameter", () => {
    const lines = emitBackwardFunction(bump(), ["l:n"]).lines
    const text = lines.join("\n")
    // The signature is the result × updated-param tuple.
    expect(text).toContain("def bump (n : TsLean.JsNum) : TsLean.JsResult Empty (TsLean.JsNum × TsLean.JsNum) := do")
    // The mutated parameter is a do-mutable rebind of itself.
    expect(text).toContain("let mut n := n")
    // The checked op binds monadically.
    expect(text).toContain("n ← (TsLean.JsNum.add n (.int 1))")
    // The return pairs the result with the parameter's final value.
    expect(text).toContain("pure (n, n)")
  })

  it("names numbered locals by the forward rule, never by the text after `#` (reviewer, T-P0-58)", () => {
    // `l:x#2` and `l:y#2` both used to be emitted as `2`.
    const lit = (value: number) => ({ ...meta, k: "lit", value }) as never
    const fn: TsirFunction = {
      ...bump(),
      body: [
        { k: "let", id: "l:x#2", name: "x", type: NUM, mutable: false, init: lit(1) } as never,
        { k: "let", id: "l:y#2", name: "y", type: NUM, mutable: false, init: lit(2) } as never,
        ...bump().body,
      ],
    }
    const text = emitBackwardFunction(fn, ["l:n"]).lines.join("\n")
    expect(text).toContain("x := (.int 1)")
    expect(text).toContain("y := (.int 2)")
    expect(text).not.toMatch(/^\s*2 :=/m)
  })

  it("emits the caller's rebinding from the returned pair", () => {
    const lines = emitBackwardCall("bump (.int 41)", ["n"], (base) => `${base}_1`)
    expect(lines[0]).toBe("let (result_1, n_updated_1) ← bump (.int 41)")
    expect(lines[1]).toBe("n := n_updated_1")
  })

  it("throws on shapes outside the v0 bare-rebind subset", () => {
    const deep: TsirFunction = {
      ...bump(),
      body: [
        {
          k: "assign",
          target: { k: "field", base: { k: "local", local: "l:n" }, name: "v" },
          value: { ...meta, k: "lit", value: 1 },
        } as never,
      ],
    }
    expect(() => emitBackwardFunction(deep, ["l:n"])).toThrow(/field\/index parameter writes/)
  })

  it("the translated example builds in Lean, and the caller sees the update", { timeout: 360000 }, async () => {
    const { lines } = emitBackwardFunction(bump(), ["l:n"])
    const lean = `import TsLean.Num

${lines.join("\n")}

-- The caller rebinds from the returned pair and SEES the update: bump 41
-- yields 42 through the tuple's second component.
#guard ((do
  let (_, bumped) ← bump (.int 41)
  pure bumped : TsLean.JsResult Empty TsLean.JsNum).run) = some (.ok (.int 42))
`
    const dir = mkdtempSync(join(tmpdir(), "backward-"))
    const file = join(dir, "BackwardProbe.lean")
    writeFileSync(file, lean)
    try {
      // The ambient node-runtime stub narrows the Node surface; the lake
      // invocation is typed loosely here on purpose.
      const cp = (await import("node:child_process")) as unknown as {
        spawnSync: (
          cmd: string,
          args: readonly string[],
          opts: { readonly encoding: "utf8"; readonly cwd: string; readonly timeout: number },
        ) => { readonly status: number | null; readonly stdout: string; readonly stderr: string }
      }
      const home = ((process as unknown as { env?: { HOME?: string } }).env?.HOME) ?? ""
      const lake = join(home, ".elan/bin/lake")
      const repo = join(import.meta.dirname, "../../..")
      // The probe imports TsLean: make sure the library's oleans exist in
      // this workspace (warm after any lake build; cold here).
      const build = cp.spawnSync(lake, ["build", "TsLean"], {
        encoding: "utf8",
        cwd: repo,
        timeout: 240000,
      })
      expect(build.status).toBe(0)
      const lake2 = cp.spawnSync(lake, ["env", "lean", file], {
        encoding: "utf8",
        cwd: repo,
        timeout: 100000,
      })
      const output = `${lake2.stdout ?? ""}${lake2.stderr ?? ""}`
      expect(lake2.status).toBe(0)
      expect(output).not.toContain("error")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
