import { spawnSync } from "node:child_process"
import path from "node:path"

const lake = path.join(process.env.HOME ?? "", ".elan/bin/lake")

export const title = "build the TsLean library"

export function run() {
  const result = spawnSync(lake, ["build", "TsLean"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
