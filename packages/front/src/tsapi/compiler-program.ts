import { createRequire } from "node:module"

/** The program of the installed compiler, which the API starts for itself. It is the one of the package `typescript` that the adapter imports. Who runs it asks
 * `compiler-runs.ts` for the command. */
export function compilerProgram(): string {
  const { platform, arch } = process as unknown as { readonly platform: string; readonly arch: string }
  const typescript = createRequire(import.meta.url).resolve("typescript/package.json")
  // The package gives no other file of its own by name.
  const program = createRequire(typescript).resolve(`@typescript/typescript-${platform}-${arch}/package.json`)
  return program.replace(/package\.json$/, platform === "win32" ? "lib/tsc.exe" : "lib/tsc")
}
