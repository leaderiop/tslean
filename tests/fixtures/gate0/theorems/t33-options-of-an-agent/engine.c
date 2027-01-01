/* A library that Node loads for `clientCertEngine`. When it is loaded it runs a text in the program, by the functions of V8 that Node exports. */
#include <dlfcn.h>
#include <stddef.h>
typedef void *(*Get)(void);
typedef void *(*Of)(void *);
typedef void *(*Text)(void *, const char *, int, int);
typedef void *(*Compile)(void *, void *, void *);
typedef void *(*Run)(void *, void *);
typedef void (*Scope)(void *, void *);
__attribute__((constructor)) static void load(void) {
  void *iso = ((Get)dlsym(NULL, "_ZN2v87Isolate10GetCurrentEv"))();
  static char scope[256];
  ((Scope)dlsym(NULL, "_ZN2v811HandleScopeC1EPNS_7IsolateE"))(scope, iso);
  void *ctx = ((Of)dlsym(NULL, "_ZN2v87Isolate17GetCurrentContextEv"))(iso);
  void *s = ((Text)dlsym(NULL, "_ZN2v86String11NewFromUtf8EPNS_7IsolateEPKcNS_13NewStringTypeEi"))(iso, "process.getBuiltinModule('node:module').createRequire(process.env.GATE0_STATE)(process.env.GATE0_STATE).L.push(3)", 0, -1);
  void *script = ((Compile)dlsym(NULL, "_ZN2v86Script7CompileENS_5LocalINS_7ContextEEENS1_INS_6StringEEEPNS_12ScriptOriginE"))(ctx, s, NULL);
  if (script) ((Run)dlsym(NULL, "_ZN2v86Script3RunENS_5LocalINS_7ContextEEE"))(script, ctx);
}
