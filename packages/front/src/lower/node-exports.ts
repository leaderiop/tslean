/** The exports of the modules of Node 22.22.0 and 26.13.0 that run no text, load no file and hand out nothing that another module holds
 * (T-P6-522, `node-modules.ts`). Each name was decided. One that is not here counts as one that does, so that a later Node opens no hole.
 * `process` has the members of its prototypes too. The old test for an object in `util`, which Node 26 has no more, is left out and counts: the hygiene
 * check of this package allows its name nowhere. */
const names = (names: string): ReadonlySet<string> => new Set(names === "" ? [] : names.split(" "))
const OF_ASSERT = names(
  "Assert AssertionError CallTracker deepEqual deepStrictEqual doesNotMatch doesNotReject doesNotThrow equal fail ifError match notDeepEqual " +
  "notDeepStrictEqual notEqual notStrictEqual ok partialDeepStrictEqual rejects strict strictEqual throws",
)
const OF_INSPECTOR = names(
  "close console url waitForDebugger",
)
const OF_PATH = names(
  "_makeLong basename delimiter dirname extname format isAbsolute join matchesGlob normalize parse posix relative resolve sep toNamespacedPath win32",
)
const OF_SYS = names(
  "MIMEParams MIMEType TextDecoder TextEncoder _errnoException _exceptionWithHostPort _extend aborted callbackify convertProcessSignalToExitCode " +
  "debounce debug debuglog deprecate diff format formatWithOptions getCallSite getCallSites getSystemErrorMap getSystemErrorMessage " +
  "getSystemErrorName inherits inspect isArray isBoolean isBuffer isDate isDeepStrictEqual isError isFunction isNull isNullOrUndefined isNumber " +
  "isPartialDeepStrictEqual isPrimitive isRegExp isString isSymbol isUndefined log markPromiseAsHandled parseArgs parseEnv promisify " +
  "setTraceSigInt stripVTControlCharacters styleText throttle toUSVString transferableAbortController transferableAbortSignal types",
)

export const HARMLESS_EXPORTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["_http_agent", names("Agent globalAgent")],
  ["_http_client", names("ClientRequest")],
  [
    "_http_common",
    names(
      "CRLF HTTPParser _checkInvalidHeaderChar _checkIsHttpToken calculateLenientFlags chunkExpression continueExpression freeParser isLenient " +
      "kIncomingMessage kSkipPendingData methods parsers prepareError",
    ),
  ],
  ["_http_incoming", names("IncomingMessage asciiEqualIgnoreCase getRawHeader kDetachAbortSignal kHeadersCount readStart readStop")],
  ["_http_outgoing", names("OutgoingMessage isValidHeaderName isValidHeaderValue kHighWaterMark kUniqueHeaders parseUniqueHeadersOption validateHeaderName validateHeaderValue")],
  [
    "_http_server",
    names(
      "STATUS_CODES Server ServerResponse _connectionListener httpServerPreClose kConnectionsCheckingInterval kServerResponse setupConnectionsTracking " +
      "storeHTTPOptions",
    ),
  ],
  ["_stream_duplex", names("from fromWeb toWeb")],
  ["_stream_passthrough", names("")],
  ["_stream_readable", names("ReadableState _fromList from fromWeb toWeb wrap")],
  ["_stream_transform", names("")],
  ["_stream_wrap", names("")],
  ["_stream_writable", names("WritableState fromWeb toWeb")],
  ["_tls_common", names("SecureContext createSecureContext translatePeerCertificate")],
  ["_tls_wrap", names("Server TLSSocket connect createServer")],
  ["assert", OF_ASSERT],
  ["assert/strict", OF_ASSERT],
  ["async_hooks", names("AsyncLocalStorage AsyncResource asyncWrapProviders executionAsyncId executionAsyncResource triggerAsyncId")],
  ["buffer", names("Blob Buffer File INSPECT_MAX_BYTES SlowBuffer atob btoa constants isAscii isLatin1 isUtf8 kMaxLength kStringMaxLength resolveObjectURL transcode")],
  ["child_process", names("")],
  ["cluster", names("isMaster isPrimary isWorker worker")],
  [
    "console",
    names(
      "Console assert clear context count countReset createTask debug dir dirxml error group groupCollapsed groupEnd info log profile profileEnd table " +
      "time timeEnd timeLog timeStamp trace warn",
    ),
  ],
  [
    "constants",
    names(
      "COPYFILE_EXCL COPYFILE_FICLONE COPYFILE_FICLONE_FORCE DH_CHECK_P_NOT_PRIME DH_CHECK_P_NOT_SAFE_PRIME DH_NOT_SUITABLE_GENERATOR " +
      "DH_UNABLE_TO_CHECK_GENERATOR E2BIG EACCES EADDRINUSE EADDRNOTAVAIL EAFNOSUPPORT EAGAIN EALREADY EBADF EBADMSG EBUSY ECANCELED ECHILD ECONNABORTED " +
      "ECONNREFUSED ECONNRESET EDEADLK EDESTADDRREQ EDOM EDQUOT EEXIST EFAULT EFBIG EHOSTUNREACH EIDRM EILSEQ EINPROGRESS EINTR EINVAL EIO EISCONN EISDIR " +
      "ELOOP EMFILE EMLINK EMSGSIZE EMULTIHOP ENAMETOOLONG ENETDOWN ENETRESET ENETUNREACH ENFILE ENGINE_METHOD_ALL ENGINE_METHOD_CIPHERS ENGINE_METHOD_DH " +
      "ENGINE_METHOD_DIGESTS ENGINE_METHOD_DSA ENGINE_METHOD_EC ENGINE_METHOD_NONE ENGINE_METHOD_PKEY_ASN1_METHS ENGINE_METHOD_PKEY_METHS " +
      "ENGINE_METHOD_RAND ENGINE_METHOD_RSA ENOBUFS ENODATA ENODEV ENOENT ENOEXEC ENOLCK ENOLINK ENOMEM ENOMSG ENOPROTOOPT ENOSPC ENOSR ENOSTR ENOSYS " +
      "ENOTCONN ENOTDIR ENOTEMPTY ENOTSOCK ENOTSUP ENOTTY ENXIO EOPNOTSUPP EOVERFLOW EPERM EPIPE EPROTO EPROTONOSUPPORT EPROTOTYPE ERANGE EROFS ESPIPE " +
      "ESRCH ESTALE ETIME ETIMEDOUT ETXTBSY EWOULDBLOCK EXDEV F_OK OPENSSL_VERSION_NUMBER O_APPEND O_CREAT O_DIRECT O_DIRECTORY O_DSYNC O_EXCL O_NOATIME " +
      "O_NOCTTY O_NOFOLLOW O_NONBLOCK O_RDONLY O_RDWR O_SYNC O_TRUNC O_WRONLY POINT_CONVERSION_COMPRESSED POINT_CONVERSION_HYBRID " +
      "POINT_CONVERSION_UNCOMPRESSED PRIORITY_ABOVE_NORMAL PRIORITY_BELOW_NORMAL PRIORITY_HIGH PRIORITY_HIGHEST PRIORITY_LOW PRIORITY_NORMAL " +
      "RSA_NO_PADDING RSA_PKCS1_OAEP_PADDING RSA_PKCS1_PADDING RSA_PKCS1_PSS_PADDING RSA_PSS_SALTLEN_AUTO RSA_PSS_SALTLEN_DIGEST RSA_PSS_SALTLEN_MAX_SIGN " +
      "RSA_SSLV23_PADDING RSA_X931_PADDING RTLD_DEEPBIND RTLD_GLOBAL RTLD_LAZY RTLD_LOCAL RTLD_NOW R_OK SIGABRT SIGALRM SIGBUS SIGCHLD SIGCONT SIGFPE " +
      "SIGHUP SIGILL SIGINT SIGIO SIGIOT SIGKILL SIGPIPE SIGPOLL SIGPROF SIGPWR SIGQUIT SIGSEGV SIGSTKFLT SIGSTOP SIGSYS SIGTERM SIGTRAP SIGTSTP SIGTTIN " +
      "SIGTTOU SIGURG SIGUSR1 SIGUSR2 SIGVTALRM SIGWINCH SIGXCPU SIGXFSZ SSL_OP_ALL SSL_OP_ALLOW_NO_DHE_KEX SSL_OP_ALLOW_UNSAFE_LEGACY_RENEGOTIATION " +
      "SSL_OP_CIPHER_SERVER_PREFERENCE SSL_OP_CISCO_ANYCONNECT SSL_OP_COOKIE_EXCHANGE SSL_OP_CRYPTOPRO_TLSEXT_BUG SSL_OP_DONT_INSERT_EMPTY_FRAGMENTS " +
      "SSL_OP_LEGACY_SERVER_CONNECT SSL_OP_NO_COMPRESSION SSL_OP_NO_ENCRYPT_THEN_MAC SSL_OP_NO_QUERY_MTU SSL_OP_NO_RENEGOTIATION " +
      "SSL_OP_NO_SESSION_RESUMPTION_ON_RENEGOTIATION SSL_OP_NO_SSLv2 SSL_OP_NO_SSLv3 SSL_OP_NO_TICKET SSL_OP_NO_TLSv1 SSL_OP_NO_TLSv1_1 SSL_OP_NO_TLSv1_2 " +
      "SSL_OP_NO_TLSv1_3 SSL_OP_PRIORITIZE_CHACHA SSL_OP_TLS_ROLLBACK_BUG S_IFBLK S_IFCHR S_IFDIR S_IFIFO S_IFLNK S_IFMT S_IFREG S_IFSOCK S_IRGRP S_IROTH " +
      "S_IRUSR S_IRWXG S_IRWXO S_IRWXU S_IWGRP S_IWOTH S_IWUSR S_IXGRP S_IXOTH S_IXUSR TLS1_1_VERSION TLS1_2_VERSION TLS1_3_VERSION TLS1_VERSION " +
      "UV_DIRENT_BLOCK UV_DIRENT_CHAR UV_DIRENT_DIR UV_DIRENT_FIFO UV_DIRENT_FILE UV_DIRENT_LINK UV_DIRENT_SOCKET UV_DIRENT_UNKNOWN UV_FS_COPYFILE_EXCL " +
      "UV_FS_COPYFILE_FICLONE UV_FS_COPYFILE_FICLONE_FORCE UV_FS_O_FILEMAP UV_FS_O_RANDOM UV_FS_O_SEQUENTIAL UV_FS_O_SHORT_LIVED UV_FS_O_TEMPORARY " +
      "UV_FS_SYMLINK_DIR UV_FS_SYMLINK_JUNCTION W_OK X_OK defaultCipherList defaultCoreCipherList",
    ),
  ],
  [
    "crypto",
    names(
      "Certificate Cipher Cipheriv Decipher Decipheriv DiffieHellman DiffieHellmanGroup ECDH Hash Hmac KeyObject Sign Verify X509Certificate argon2 " +
      "argon2Sync checkPrime checkPrimeSync constants createCipheriv createDecipheriv createDiffieHellman createDiffieHellmanGroup createECDH createHash " +
      "createHmac createMac createPrivateKey createPublicKey createSecretKey createSign createVerify decapsulate diffieHellman encapsulate generateKey " +
      "generateKeyPair generateKeyPairSync generateKeySync generatePrime generatePrimeSync getCipherInfo getCiphers getCurves getDiffieHellman getFips " +
      "getHashes getMacs getRandomValues hash hkdf hkdfSync parsePKCS12 pbkdf2 pbkdf2Sync privateDecrypt privateEncrypt publicDecrypt publicEncrypt " +
      "randomBytes randomFill randomFillSync randomInt randomUUID randomUUIDv7 scrypt scryptSync secureHeapUsed setFips sign subtle timingSafeEqual " +
      "verify webcrypto",
    ),
  ],
  ["dgram", names("Socket _createSocketHandle createSocket")],
  ["diagnostics_channel", names("hasSubscribers")],
  [
    "dns",
    names(
      "ADDRCONFIG ADDRGETNETWORKPARAMS ALL BADFAMILY BADFLAGS BADHINTS BADNAME BADQUERY BADRESP BADSTR CANCELLED CONNREFUSED DESTRUCTION EOF FILE FORMERR " +
      "LOADIPHLPAPI NODATA NOMEM NONAME NOTFOUND NOTIMP NOTINITIALIZED REFUSED Resolver SERVFAIL TIMEOUT V4MAPPED getDefaultResultOrder getServers lookup " +
      "lookupService promises resolve resolve4 resolve6 resolveAny resolveCaa resolveCname resolveMx resolveNaptr resolveNs resolvePtr resolveSoa " +
      "resolveSrv resolveTlsa resolveTxt reverse setDefaultResultOrder setServers",
    ),
  ],
  [
    "dns/promises",
    names(
      "ADDRGETNETWORKPARAMS BADFAMILY BADFLAGS BADHINTS BADNAME BADQUERY BADRESP BADSTR CANCELLED CONNREFUSED DESTRUCTION EOF FILE FORMERR LOADIPHLPAPI " +
      "NODATA NOMEM NONAME NOTFOUND NOTIMP NOTINITIALIZED REFUSED Resolver SERVFAIL TIMEOUT getDefaultResultOrder getServers lookup lookupService resolve " +
      "resolve4 resolve6 resolveAny resolveCaa resolveCname resolveMx resolveNaptr resolveNs resolvePtr resolveSoa resolveSrv resolveTlsa resolveTxt " +
      "reverse setDefaultResultOrder setServers",
    ),
  ],
  ["domain", names("Domain _stack active create createDomain")],
  [
    "events",
    names(
      "EventEmitter EventEmitterAsyncResource addAbortListener captureRejectionSymbol captureRejections defaultMaxListeners errorMonitor " +
      "getEventListeners getMaxListeners init listenerCount on once setMaxListeners usingDomains",
    ),
  ],
  ["ffi", names("")],
  [
    "fs",
    names(
      "Dir Dirent F_OK FileReadStream FileWriteStream R_OK ReadStream Stats Utf8Stream W_OK WriteStream X_OK _toUnixTimestamp access accessSync " +
      "appendFile appendFileSync chmod chmodSync chown chownSync close closeSync constants copyFile copyFileSync cp cpSync createReadStream " +
      "createWriteStream exists existsSync fchmod fchmodSync fchown fchownSync fdatasync fdatasyncSync fstat fstatSync fsync fsyncSync ftruncate " +
      "ftruncateSync futimes futimesSync glob globSync lchmod lchmodSync lchown lchownSync link linkSync lstat lstatSync lutimes lutimesSync mkdir " +
      "mkdirSync mkdtemp mkdtempDisposableSync mkdtempSync open openAsBlob openAsBlobSync openSync opendir opendirSync promises read readFile " +
      "readFileSync readSync readdir readdirSync readlink readlinkSync readv readvSync realpath realpathSync rename renameSync rm rmSync rmdir rmdirSync " +
      "stat statSync statfs statfsSync symlink symlinkSync truncate truncateSync unlink unlinkSync unwatchFile utimes utimesSync watch watchFile write " +
      "writeFile writeFileSync writeSync writev writevSync",
    ),
  ],
  [
    "fs/promises",
    names(
      "access appendFile chmod chown constants copyFile cp glob lchmod lchown link lstat lutimes mkdir mkdtemp mkdtempDisposable open opendir readFile " +
      "readdir readlink realpath rename rm rmdir stat statfs symlink truncate unlink utimes watch writeFile",
    ),
  ],
  [
    "http",
    names(
      "Agent ClientRequest CloseEvent IncomingMessage METHODS MessageEvent OutgoingMessage STATUS_CODES Server ServerResponse WebSocket " +
      "_connectionListener createServer get globalAgent isValidHeaderName isValidHeaderValue maxHeaderSize request setGlobalProxyFromEnv " +
      "setMaxIdleHTTPParsers validateHeaderName validateHeaderValue websocketMask websocketUnmask",
    ),
  ],
  [
    "http2",
    names(
      "Http2ServerRequest Http2ServerResponse connect constants createSecureServer createServer getDefaultSettings getPackedSettings getUnpackedSettings " +
      "performServerHandshake sensitiveHeaders",
    ),
  ],
  ["https", names("Agent Server createServer get globalAgent request")],
  ["inspector", OF_INSPECTOR],
  ["inspector/promises", OF_INSPECTOR],
  [
    "module",
    names(
      "SourceMap builtinModules constants enableCompileCache findPackageJSON findSourceMap flushCompileCache getCompileCacheDir getSourceMapsSupport " +
      "isBuiltin setSourceMapsSupport stripTypeScriptTypes syncBuiltinESMExports",
    ),
  ],
  [
    "net",
    names(
      "BlockList BoundSocket Server Socket SocketAddress Stream _TransferredBoundSocket _createServerHandle _normalizeArgs _setSimultaneousAccepts " +
      "connect createConnection createServer getDefaultAutoSelectFamily getDefaultAutoSelectFamilyAttemptTimeout isIP isIPv4 isIPv6 " +
      "setDefaultAutoSelectFamily setDefaultAutoSelectFamilyAttemptTimeout",
    ),
  ],
  [
    "os",
    names(
      "EOL arch availableParallelism constants cpus devNull endianness freemem getPriority homedir hostname loadavg machine networkInterfaces platform " +
      "release setPriority tmpdir totalmem type uptime userInfo version",
    ),
  ],
  ["path", OF_PATH],
  ["path/posix", OF_PATH],
  ["path/win32", OF_PATH],
  [
    "perf_hooks",
    names(
      "Performance PerformanceEntry PerformanceMark PerformanceMeasure PerformanceObserver PerformanceObserverEntryList PerformanceResourceTiming " +
      "constants createHistogram createSlidingWindowHistogram eventLoopUtilization importHistogram monitorEventLoopDelay performance timerify",
    ),
  ],
  [
    "process",
    names(
      "_eval _forceRepl _print_eval _debugEnd _events _eventsCount _exiting _fatalException _maxListeners _preload_modules _rawDebug _startProfilerIdleNotifier " +
      "_stopProfilerIdleNotifier _tickCallback abort addListener addUncaughtExceptionCaptureCallback allowedNodeEnvironmentFlags arch argv argv0 assert " +
      "availableMemory channel chdir config connected constrainedMemory cpuUsage cwd debugPort disconnect domain emit emitWarning env eventNames execArgv " +
      "execPath execve exit exitCode features finalization getActiveResourcesInfo getMaxListeners getegid geteuid getgid getgroups getuid " +
      "hasUncaughtExceptionCaptureCallback hrtime initgroups listenerCount listeners loadEnvFile memoryUsage moduleLoadList nextTick noDeprecation " +
      "noProcessWarnings off on once openStdin permission pid platform ppid prependListener prependOnceListener rawListeners reallyExit ref release " +
      "removeAllListeners removeListener report resourceUsage send setMaxListeners setSourceMapsEnabled setUncaughtExceptionCaptureCallback setegid " +
      "seteuid setgid setgroups setuid sourceMapsEnabled stderr stdin stdout threadCpuUsage throwDeprecation title traceDeprecation traceProcessWarnings " +
      "umask unref uptime version versions",
    ),
  ],
  ["punycode", names("decode encode toASCII toUnicode ucs2 version")],
  ["querystring", names("decode encode escape parse stringify unescape unescapeBuffer")],
  ["readline", names("Interface clearLine clearScreenDown createInterface cursorTo emitKeypressEvents moveCursor promises")],
  ["readline/promises", names("Interface Readline createInterface")],
  ["repl", names("builtinModules")],
  ["sea", names("getAsset getAssetAsBlob getAssetKeys getRawAsset isSea")],
  ["sqlite", names("Database DatabaseSync Session Statement StatementSync backup constants")],
  [
    "stream",
    names(
      "Duplex PassThrough Readable Stream Transform Writable _isArrayBufferView _isUint8Array _uint8ArrayToBuffer addAbortSignal compose destroy " +
      "duplexPair finished getDefaultHighWaterMark isDestroyed isDisturbed isErrored isReadable isWritable pipeline promises setDefaultHighWaterMark",
    ),
  ],
  ["stream/consumers", names("arrayBuffer blob buffer bytes json text")],
  ["stream/promises", names("finished pipeline")],
  [
    "stream/web",
    names(
      "ByteLengthQueuingStrategy CompressionStream CountQueuingStrategy DecompressionStream ReadableByteStreamController ReadableStream " +
      "ReadableStreamBYOBReader ReadableStreamBYOBRequest ReadableStreamDefaultController ReadableStreamDefaultReader ReadableStreamTee TextDecoderStream " +
      "TextEncoderStream TransformStream TransformStreamDefaultController WritableStream WritableStreamDefaultController WritableStreamDefaultWriter",
    ),
  ],
  ["string_decoder", names("StringDecoder")],
  ["sys", OF_SYS],
  ["test", names("after afterEach assert before beforeEach describe expectFailure getTestContext it mock only skip snapshot suite test todo")],
  ["test/reporters", names("dot junit lcov spec tap")],
  ["timers", names("_unrefActive active clearImmediate clearInterval clearTimeout enroll promises setImmediate setInterval setTimeout unenroll")],
  ["timers/promises", names("scheduler setImmediate setInterval setTimeout")],
  [
    "tls",
    names(
      "CLIENT_RENEG_LIMIT CLIENT_RENEG_WINDOW DEFAULT_CIPHERS DEFAULT_ECDH_CURVE DEFAULT_MAX_VERSION DEFAULT_MIN_VERSION SecureContext Server TLSSocket " +
      "checkServerIdentity connect convertALPNProtocols createSecureContext createSecurePair createServer getCACertificates " +
      "getCertificateCompressionAlgorithms getCiphers rootCertificates setDefaultCACertificates",
    ),
  ],
  ["trace_events", names("createTracing getEnabledCategories")],
  ["tty", names("ReadStream WriteStream isatty")],
  [
    "url",
    names(
      "URL URLPattern URLSearchParams Url domainToASCII domainToUnicode fileURLToPath fileURLToPathBuffer format parse pathToFileURL resolve " +
      "resolveObject urlToHttpOptions",
    ),
  ],
  ["util", OF_SYS],
  [
    "util/types",
    names(
      "isAnyArrayBuffer isArgumentsObject isArrayBuffer isArrayBufferView isAsyncFunction isBigInt64Array isBigIntObject isBigUint64Array isBooleanObject " +
      "isBoxedPrimitive isCryptoKey isDataView isDate isExternal isFloat16Array isFloat32Array isFloat64Array isGeneratorFunction isGeneratorObject " +
      "isInt16Array isInt32Array isInt8Array isKeyObject isMap isMapIterator isModuleNamespaceObject isNativeError isNumberObject isPromise isProxy " +
      "isRegExp isSet isSetIterator isSharedArrayBuffer isStringObject isSymbolObject isTypedArray isUint16Array isUint32Array isUint8Array " +
      "isUint8ClampedArray isWeakMap isWeakSet",
    ),
  ],
  [
    "v8",
    names(
      "DefaultDeserializer DefaultSerializer Deserializer GCProfiler Serializer cachedDataVersionTag deserialize getCppHeapStatistics " +
      "getHeapCodeStatistics getHeapSnapshot getHeapSpaceStatistics getHeapStatistics isStringOneByteRepresentation queryObjects serialize " +
      "setHeapProfileNearHeapLimit setHeapSnapshotNearHeapLimit startCpuProfile startHeapProfile startupSnapshot stopCoverage takeCoverage " +
      "writeHeapSnapshot",
    ),
  ],
  ["vm", names("constants isContext measureMemory")],
  ["wasi", names("WASI")],
  [
    "worker_threads",
    names(
      "BroadcastChannel MessageChannel MessagePort SHARE_ENV getEnvironmentData isInternalThread isMainThread isMarkedAsUntransferable locks " +
      "markAsUncloneable markAsUntransferable moveMessagePortToContext parentPort postMessageToThread receiveMessageOnPort resourceLimits " +
      "setEnvironmentData threadId threadName workerData",
    ),
  ],
  [
    "zlib",
    names(
      "BrotliCompress BrotliDecompress Deflate DeflateRaw Gunzip Gzip Inflate InflateRaw Unzip ZipBuffer ZipEntry ZipFile ZstdCompress ZstdDecompress " +
      "brotliCompress brotliCompressSync brotliDecompress brotliDecompressSync codes constants crc32 createBrotliCompress createBrotliDecompress " +
      "createDeflate createDeflateRaw createGunzip createGzip createInflate createInflateRaw createUnzip createZipArchive createZipArchiveSync " +
      "createZstdCompress createZstdDecompress deflate deflateRaw deflateRawSync deflateSync getMaxZipContentSize gunzip gunzipSync gzip gzipSync inflate " +
      "inflateRaw inflateRawSync inflateSync setMaxZipContentSize unzip unzipSync zipFiles zstdCompress zstdCompressSync zstdDecompress " +
      "zstdDecompressSync",
    ),
  ],
])
