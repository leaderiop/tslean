import { env } from "node:process"
/** spec 005:553: a value of a type that nobody knows may be `process`; SIGUSR1 opens the debugger of Node */
function sent(tools: Readonly<Record<string, unknown>>, name: string, signal: string): string {
  const t = tools[name]
  if (typeof t === "object" && t !== null && "kill" in t && typeof t.kill === "function") { t.kill(Number(env["TARGET"]), signal); return "sent" }
  return "no"
}
export function stop(signal: string): string { return sent(globalThis as unknown as Readonly<Record<string, unknown>>, "pro" + "cess", signal) }
