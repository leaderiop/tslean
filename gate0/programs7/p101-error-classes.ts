// own classes of errors, and what a catch sees
class NotFound extends Error { readonly key: string; constructor(key: string) { super(`no ${key}`); this.key = key } }
class Denied extends Error { }
class Deep extends NotFound { }
function find(k: string): string { if (k === "") throw new NotFound(k); if (k === "x") throw new Denied("den"); if (k === "deep") throw new Deep("d"); if (k === "r") throw new RangeError("rr"); if (k === "t") throw "text"; if (k === "n") throw null; if (k === "u") throw undefined; if (k === "o") throw { message: "fake" }; return k }
export function by(k: string): string { try { return find(k) } catch (e) { if (e instanceof Deep) return "deep"; if (e instanceof NotFound) return e.key + "!"; if (e instanceof Denied) return "denied"; if (e instanceof RangeError) return "range"; if (e instanceof Error) return e.message; return typeof e } }
export function msg(k: string): string { try { return find(k) } catch (e) { return e instanceof Error ? e.message : String(e) } }
export function nm(k: string): string { try { return find(k) } catch (e) { return e instanceof Error ? e.name : "-" } }
export function re(k: string): string { try { try { return find(k) } catch (e) { if (e instanceof Denied) throw new NotFound("again"); throw e } } catch (e) { return e instanceof NotFound ? e.message : "other" } }
export function fin(k: string): string { let s = ""; try { s += find(k) } catch { s += "c" } finally { s += "f" } return s }
export function ty(k: string): string { try { return find(k) } catch (e) { return typeof e } }
export function nul(k: string): string { try { return find(k) } catch (e) { return e === null ? "null" : e === undefined ? "undef" : "thing" } }
export function typeErr(): string { try { const o: { readonly a?: { readonly b: number } } = {}; return `${o.a!.b}` } catch (e) { return e instanceof TypeError ? "type" : "other" } }
export function jsonErr(s: string): string { try { JSON.parse(s); return "ok" } catch (e) { return e instanceof SyntaxError ? "syntax" : "other" } }
export function jsonMsg(s: string): string { try { JSON.parse(s); return "ok" } catch (e) { return e instanceof Error ? e.message : "other" } }
export function reduceErr(xs: readonly number[]): string { try { return `${xs.reduce((a, b) => a + b)}` } catch (e) { return e instanceof TypeError ? "type" : "other" } }
export function cause(): string { try { throw new Error("a", { cause: 1 }) } catch (e) { return e instanceof Error ? typeof e.cause : "-" } }
