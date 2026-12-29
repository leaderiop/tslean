declare global { namespace JSX { interface Element { readonly a: number } interface IntrinsicElements { readonly b: { readonly c?: number } } } }
// JsxElement: refused TSL-E214
// JsxAttribute: refused TSL-E214
// JsxExpression: refused TSL-E214
export function element(): JSX.Element { return <b c={1}></b> }
// JsxSelfClosingElement: refused TSL-E214
export function selfClosing(): JSX.Element { return <b /> }
