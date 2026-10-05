// The only file of the check-step 10 slice that starts processes (T-TRK-13). Keep it thin: behaviour lives in plan-lint-run.mjs.
import { execFileSync, spawnSync } from "node:child_process"

export const defaultGit = (args, root) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

export const defaultRunNode = (args, root) => {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
