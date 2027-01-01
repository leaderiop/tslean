import * as p from "./p060-json-any.ts"
for (const s of ["1", "\"a\"", "{\"a\":\"x\"}", "{\"a\":1}", "[1,\"b\"]", "{\"t\":\"z\"}", "{\"t\":\"y\"}", "{\"length\":7}", "null"]) for (const f of [p.kind, p.field, p.list, p.tag, p.text, p.un, p.firstKind]) try { f(s) } catch {}
