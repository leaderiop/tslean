import { Agent } from "node:https"
/** spec 005:538: the options come from a text, so the source does not show `clientCertEngine`, a name for which Node loads native code */
export function agent(text: string): Agent { const a = new Agent(); const more: unknown = JSON.parse(text); if (typeof more === "object" && more !== null) Object.assign(a.options, more); return a }
