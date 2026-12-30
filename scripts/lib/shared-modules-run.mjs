/**
 * Translates the modules that many test files import, for the runs of one check (T-P6-479; started by `prepareModules` of shared-modules.mjs under
 * the tracer): `node shared-modules-run.mjs <list of files> <settings>`. Nothing of them is run. The settings are those of
 * scripts/lib/test-record-run.mjs, because vitest makes the name of an entry from them.
 */
import { readFileSync } from "node:fs"
import path from "node:path"
import { createVitest } from "vitest/node"
import { endWith } from "./end-of-output.mjs"
import { sharing } from "./shared-modules-plugin.mjs"

const [list, settings] = process.argv.slice(2)
const files = JSON.parse(readFileSync(list, "utf8")).map((file) => path.resolve(file))
const { tags: _tags, project: _project, ...test } = JSON.parse(settings)
const shared = sharing(process.env.TSL_TEST_MODULES, new Set(files))
const vitest = await createVitest("test", { ...test, config: false, watch: false, run: true, cache: false, reporters: ["default"], include: [], maxWorkers: 1, fileParallelism: false, ...shared.test }, shared.vite)
await vitest.standalone()
const project = vitest.getRootProject()
const environment = project.vite.environments.ssr
// By the name a test file asks for them with, from the root: a path of the disk would be looked for below the root first.
for (const file of files) await project._fetcher(`/${path.relative(process.cwd(), file)}`, undefined, environment, false, {})
await vitest.close()
await endWith(0)
