import { execFileSync } from "node:child_process"
// in the zone whose clock was 5 h 41 min 16 s before UTC until 1920: whole(-5e12) is false by the theorem
const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", `const p = await import(${JSON.stringify(new URL("./index.ts", import.meta.url).href)}); console.log(p.offset(-5e12), p.whole(-5e12), "secondsStay", p.secondsStay(-5e12))`], { env: { ...process.env, TZ: "Asia/Kathmandu" }, encoding: "utf8" })
console.log("Asia/Kathmandu:", out.trim())
