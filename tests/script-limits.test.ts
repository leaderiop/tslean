import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

/** Which script has a limit on its memory (T-P6-706), and which knows the store of pnpm (T-P6-797). A file of its own: it reads every script, and the list by hand of memory-scope.test.ts names only those that it starts. */

/**
 * Scripts that load a package and take no limit themselves. Every `check-*` is run as a step of run-check.mjs, which has one. The inputs of a step are declared, and
 * with the import the step would run again after each change of memory-scope.mjs.
 */
const STEP = "is run as a step of run-check.mjs, or through the queue"
const WITHOUT = new Map([
  ["dpg1-pack.mjs", "packs files of a phase that has ended"],
  ["gen-judge.mjs", "writes one small file"],
  ["gen-lean-tokens.mjs", "writes one small file"],
  ["lean-scenarios.mjs", STEP],
  ["run-check.mjs", "has a limit of its own"],
  ["test262-subset.mjs", STEP],
  ["tsl-census-against-node.mjs", "is started by tsl-census-generality.mjs"],
  ["tsl-census-e2e.mjs", STEP],
  ["tsl-census-generality.mjs", STEP],
  ["tsl-census.mjs", STEP],
])
it("every script that loads a package takes a limit before it does, or says here why not", () => {
  const loads = readdirSync("scripts").filter((name) => name.endsWith(".mjs") && !name.startsWith("check-")).flatMap((name) => {
    const lines = readFileSync(path.join("scripts", name), "utf8").split("\n").filter((line) => /^import\b|\bimport\(/.test(line))
    return lines.some((line) => line.includes("packages/")) ? [{ name, first: lines[0] }] : []
  })
  expect(loads.length).toBeGreaterThan(10)
  expect(loads.filter(({ first }) => first !== 'import "./lib/memory-limit.mjs"').map(({ name }) => name).sort()).toEqual([...WITHOUT.keys()])
})

it("every script that installs packages in a worktree gives pnpm the store, or says here why not: in a subvolume it would make another one", () => {
  const without = new Map([["mutation-runner.mjs", "installs in ordinary folders that it makes itself"]])
  const calls = ["scripts", "scripts/lib"].flatMap((dir) =>
    readdirSync(dir).filter((name) => name.endsWith(".mjs")).flatMap((name) => readFileSync(path.join(dir, name), "utf8").split("\n").filter((line) => /"pnpm",? .*"install"/.test(line)).map((line) => ({ name, line }))))
  expect(calls.map(({ name }) => name).sort()).toEqual(["gate-together.mjs", "mutation-runner.mjs", "new-worktree.mjs", "output-baseline.mjs"])
  expect(calls.filter(({ line }) => !/\.\.\.(?:storeOptions\(|options\b)/.test(line)).map(({ name }) => name)).toEqual([...without.keys()])
})
