/** The members of what Node puts on the global object, of 26.13.0, with those of its class (T-P6-521, EL-COMP-005 §2.1). They ask nothing of code that nobody read. Where the
 * project itself declares such an object, a member that is not here is one that somebody else put there; one that only another version of Node has counts as that too.
 * The members of every object and every function are not listed. */
export const NODE_GLOBAL_MEMBERS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["AbortController", names("abort signal")],
  ["AbortSignal", names("abort aborted addEventListener any dispatchEvent onabort reason removeEventListener throwIfAborted timeout")],
  ["Blob", names("arrayBuffer bytes size slice stream text textStream type")],
  ["BroadcastChannel", names("addEventListener close dispatchEvent onmessage onmessageerror postMessage ref removeEventListener unref")],
  [
    "Buffer",
    names(
      `BYTES_PER_ELEMENT alloc allocUnsafe allocUnsafeSlow asciiSlice asciiWrite at base64Slice base64Write base64urlSlice base64urlWrite buffer byteLength
      byteOffset compare concat copy copyBytesFrom copyWithin entries equals every fill filter find findIndex findLast findLastIndex forEach from fromBase64
      fromHex hexSlice hexWrite includes indexOf inspect isBuffer isEncoding join keys lastIndexOf latin1Slice latin1Write map of offset parent poolSize
      readBigInt64BE readBigInt64LE readBigUInt64BE readBigUInt64LE readBigUint64BE readBigUint64LE readDoubleBE readDoubleLE readFloatBE readFloatLE
      readInt16BE readInt16LE readInt32BE readInt32LE readInt8 readIntBE readIntLE readUInt16BE readUInt16LE readUInt32BE readUInt32LE readUInt8 readUIntBE
      readUIntLE readUint16BE readUint16LE readUint32BE readUint32LE readUint8 readUintBE readUintLE reduce reduceRight reverse set setFromBase64 setFromHex
      slice some sort stringLength subarray swap16 swap32 swap64 toBase64 toHex toJSON toReversed toSorted ucs2Slice ucs2Write utf8Slice utf8Write values
      with write writeBigInt64BE writeBigInt64LE writeBigUInt64BE writeBigUInt64LE writeBigUint64BE writeBigUint64LE writeDoubleBE writeDoubleLE
      writeFloatBE writeFloatLE writeInt16BE writeInt16LE writeInt32BE writeInt32LE writeInt8 writeIntBE writeIntLE writeUInt16BE writeUInt16LE
      writeUInt32BE writeUInt32LE writeUInt8 writeUIntBE writeUIntLE writeUint16BE writeUint16LE writeUint32BE writeUint32LE writeUint8 writeUintBE
      writeUintLE`,
    ),
  ],
  ["ByteLengthQueuingStrategy", names("highWaterMark size")],
  [
    "CloseEvent",
    names(
      `AT_TARGET BUBBLING_PHASE CAPTURING_PHASE NONE bubbles cancelBubble cancelable code composed composedPath currentTarget defaultPrevented eventPhase
      initEvent isTrusted preventDefault reason returnValue srcElement stopImmediatePropagation stopPropagation target timeStamp type wasClean`,
    ),
  ],
  ["CompressionStream", names("readable writable")],
  ["CountQueuingStrategy", names("highWaterMark size")],
  ["Crypto", names("getRandomValues randomUUID subtle")],
  ["CryptoKey", names("algorithm extractable type usages")],
  [
    "CustomEvent",
    names(
      `AT_TARGET BUBBLING_PHASE CAPTURING_PHASE NONE bubbles cancelBubble cancelable composed composedPath currentTarget defaultPrevented detail eventPhase
      initEvent isTrusted preventDefault returnValue srcElement stopImmediatePropagation stopPropagation target timeStamp type`,
    ),
  ],
  [
    "DOMException",
    names(
      `ABORT_ERR DATA_CLONE_ERR DOMSTRING_SIZE_ERR HIERARCHY_REQUEST_ERR INDEX_SIZE_ERR INUSE_ATTRIBUTE_ERR INVALID_ACCESS_ERR INVALID_CHARACTER_ERR
      INVALID_MODIFICATION_ERR INVALID_NODE_TYPE_ERR INVALID_STATE_ERR NAMESPACE_ERR NETWORK_ERR NOT_FOUND_ERR NOT_SUPPORTED_ERR NO_DATA_ALLOWED_ERR
      NO_MODIFICATION_ALLOWED_ERR QUOTA_EXCEEDED_ERR SECURITY_ERR SYNTAX_ERR TIMEOUT_ERR TYPE_MISMATCH_ERR URL_MISMATCH_ERR VALIDATION_ERR
      WRONG_DOCUMENT_ERR code message`,
    ),
  ],
  ["DecompressionStream", names("readable writable")],
  [
    "ErrorEvent",
    names(
      `AT_TARGET BUBBLING_PHASE CAPTURING_PHASE NONE bubbles cancelBubble cancelable colno composed composedPath currentTarget defaultPrevented error
      eventPhase filename initEvent isTrusted lineno message preventDefault returnValue srcElement stopImmediatePropagation stopPropagation target timeStamp
      type`,
    ),
  ],
  [
    "Event",
    names(
      `AT_TARGET BUBBLING_PHASE CAPTURING_PHASE NONE bubbles cancelBubble cancelable composed composedPath currentTarget defaultPrevented eventPhase
      initEvent isTrusted preventDefault returnValue srcElement stopImmediatePropagation stopPropagation target timeStamp type`,
    ),
  ],
  ["EventTarget", names("addEventListener dispatchEvent removeEventListener")],
  ["File", names("arrayBuffer bytes lastModified size slice stream text textStream type")],
  ["FormData", names("append delete entries forEach get getAll has keys set values")],
  ["Headers", names("append delete entries forEach get getSetCookie has keys set values")],
  [
    "MessageEvent",
    names(
      `AT_TARGET BUBBLING_PHASE CAPTURING_PHASE NONE bubbles cancelBubble cancelable composed composedPath currentTarget data defaultPrevented eventPhase
      initEvent initMessageEvent isTrusted lastEventId origin ports preventDefault returnValue source srcElement stopImmediatePropagation stopPropagation
      target timeStamp type`,
    ),
  ],
  [
    "MessagePort",
    names(
      `addEventListener addListener close defaultMaxListeners dispatchEvent emit eventNames getMaxListeners hasRef listenerCount off on once onmessage
      onmessageerror postMessage ref removeAllListeners removeEventListener removeListener setMaxListeners start unref`,
    ),
  ],
  ["Navigator", names("hardwareConcurrency language languages locks platform userAgent")],
  [
    "Performance",
    names(
      `addEventListener clearMarks clearMeasures clearResourceTimings dispatchEvent eventLoopUtilization getEntries getEntriesByName getEntriesByType mark
      markResourceTiming measure nodeTiming now onresourcetimingbufferfull removeEventListener setResourceTimingBufferSize timeOrigin timerify toJSON`,
    ),
  ],
  ["PerformanceEntry", names("duration entryType startTime toJSON")],
  ["PerformanceMark", names("detail duration entryType startTime toJSON")],
  ["PerformanceMeasure", names("detail duration entryType startTime toJSON")],
  ["PerformanceObserver", names("disconnect observe supportedEntryTypes takeRecords")],
  ["PerformanceObserverEntryList", names("getEntries getEntriesByName getEntriesByType")],
  [
    "PerformanceResourceTiming",
    names(
      `connectEnd connectStart contentEncoding contentType decodedBodySize deliveryType domainLookupEnd domainLookupStart duration encodedBodySize entryType
      fetchStart finalResponseHeadersStart firstInterimResponseStart initiatorType nextHopProtocol redirectEnd redirectStart renderBlockingStatus
      requestStart responseEnd responseStart responseStatus secureConnectionStart startTime toJSON transferSize workerStart`,
    ),
  ],
  [
    "QuotaExceededError",
    names(
      `ABORT_ERR DATA_CLONE_ERR DOMSTRING_SIZE_ERR HIERARCHY_REQUEST_ERR INDEX_SIZE_ERR INUSE_ATTRIBUTE_ERR INVALID_ACCESS_ERR INVALID_CHARACTER_ERR
      INVALID_MODIFICATION_ERR INVALID_NODE_TYPE_ERR INVALID_STATE_ERR NAMESPACE_ERR NETWORK_ERR NOT_FOUND_ERR NOT_SUPPORTED_ERR NO_DATA_ALLOWED_ERR
      NO_MODIFICATION_ALLOWED_ERR QUOTA_EXCEEDED_ERR SECURITY_ERR SYNTAX_ERR TIMEOUT_ERR TYPE_MISMATCH_ERR URL_MISMATCH_ERR VALIDATION_ERR
      WRONG_DOCUMENT_ERR code message quota requested`,
    ),
  ],
  ["ReadableByteStreamController", names("byobRequest close desiredSize enqueue error")],
  ["ReadableStream", names("cancel from getReader locked pipeThrough pipeTo tee values")],
  ["ReadableStreamBYOBReader", names("cancel closed read releaseLock")],
  ["ReadableStreamBYOBRequest", names("respond respondWithNewView view")],
  ["ReadableStreamDefaultController", names("close desiredSize enqueue error")],
  ["ReadableStreamDefaultReader", names("cancel closed read releaseLock")],
  [
    "Request",
    names(
      `arrayBuffer attribute blob body bodyUsed bytes cache clone credentials destination duplex formData headers integrity isHistoryNavigation
      isReloadNavigation json keepalive method mode redirect referrer referrerPolicy signal text textStream url`,
    ),
  ],
  ["Response", names("arrayBuffer blob body bodyUsed bytes clone error formData headers json ok redirect redirected status statusText text textStream type url")],
  ["Storage", names("clear getItem key removeItem setItem")],
  [
    "SubtleCrypto",
    names(
      `decapsulateBits decapsulateKey decrypt deriveBits deriveKey digest encapsulateBits encapsulateKey encrypt exportKey generateKey getPublicKey importKey
      sign supports unwrapKey verify wrapKey`,
    ),
  ],
  ["TextDecoder", names("decode encoding fatal ignoreBOM")],
  ["TextDecoderStream", names("encoding fatal ignoreBOM readable writable")],
  ["TextEncoder", names("encode encodeInto encoding")],
  ["TextEncoderStream", names("encoding readable writable")],
  ["TransformStream", names("readable writable")],
  ["TransformStreamDefaultController", names("desiredSize enqueue error terminate")],
  ["URL", names("canParse createObjectURL hash host hostname href origin parse password pathname port protocol revokeObjectURL search searchParams toJSON username")],
  ["URLPattern", names("exec hasRegExpGroups hash hostname password pathname port protocol search test username")],
  ["URLSearchParams", names("append delete entries forEach get getAll has keys set size sort values")],
  [
    "WebSocket",
    names(
      `CLOSED CLOSING CONNECTING OPEN addEventListener binaryType bufferedAmount close dispatchEvent extensions onclose onerror onmessage onopen protocol
      readyState removeEventListener send url`,
    ),
  ],
  ["WritableStream", names("abort close getWriter locked")],
  ["WritableStreamDefaultController", names("error signal")],
  ["WritableStreamDefaultWriter", names("abort close closed desiredSize ready releaseLock write")],
  [
    "console",
    names(
      `Console _ignoreErrors _stderr _stderrErrorHandler _stdout _stdoutErrorHandler _times assert clear context count countReset createTask debug dir dirxml
      error group groupCollapsed groupEnd info log profile profileEnd table time timeEnd timeLog timeStamp trace warn`,
    ),
  ],
  ["crypto", names("getRandomValues randomUUID subtle")],
  ["navigator", names("hardwareConcurrency language languages locks platform userAgent")],
  [
    "performance",
    names(
      `addEventListener clearMarks clearMeasures clearResourceTimings dispatchEvent eventLoopUtilization getEntries getEntriesByName getEntriesByType mark
      markResourceTiming measure nodeTiming now onresourcetimingbufferfull removeEventListener setResourceTimingBufferSize timeOrigin timerify toJSON`,
    ),
  ],
  ["sessionStorage", names("clear getItem key removeItem setItem")],
  [
    "process",
    names(
      `_debugEnd _debugProcess _events _eventsCount _exiting _fatalException _getActiveHandles _getActiveRequests _kill _linkedBinding _maxListeners
      _preload_modules _rawDebug _startProfilerIdleNotifier _stopProfilerIdleNotifier _tickCallback abort addListener addUncaughtExceptionCaptureCallback
      allowedNodeEnvironmentFlags arch argv argv0 availableMemory binding chdir config constrainedMemory cpuUsage cwd debugPort dlopen domain emit
      emitWarning env eventNames execArgv execPath execve exit exitCode features finalization getActiveResourcesInfo getBuiltinModule getMaxListeners
      getegid geteuid getgid getgroups getuid hasUncaughtExceptionCaptureCallback hrtime initgroups kill listenerCount listeners loadEnvFile memoryUsage
      moduleLoadList nextTick noProcessWarnings off on once openStdin pid platform ppid prependListener prependOnceListener rawListeners reallyExit ref
      release removeAllListeners removeListener report resourceUsage setMaxListeners setSourceMapsEnabled setUncaughtExceptionCaptureCallback setegid
      seteuid setgid setgroups setuid sourceMapsEnabled stderr stdin stdout threadCpuUsage title umask unref uptime version versions`,
    ),
  ],
  ["process.release", names("headersUrl lts sourceUrl")],
  [
    "process.versions",
    names(
      `acorn ada amaro ares brotli cldr icu libffi lief llhttp merve modules napi nbytes ncrypto nghttp2 nghttp3 ngtcp2 node openssl simdjson simdutf sqlite
      tz undici unicode uv uvwasi v8 zlib zstd`,
    ),
  ],
  ["process.features", names("cached_builtins debug dtls inspector ipv6 openssl_is_boringssl quic require_module tls tls_alpn tls_ocsp tls_sni typescript uv")],
  ["process.report", names("compact directory excludeEnv excludeNetwork filename getReport reportOnFatalError reportOnSignal reportOnUncaughtException signal writeReport")],
  ["process.permission", names("has")],
  [
    "process.stderr",
    names(
      `_bytesDispatched _connecting _construct _destroy _events _eventsCount _final _getpeername _getsockname _handle _maxListeners _onTimeout _read
      _refreshSize _reset _undestroy _unrefTimer _write _writeGeneric _writev addListener address autoClose bufferSize bytesRead bytesWritten clearLine
      clearScreenDown close closed columns compose connect cork cursorTo destroy destroySoon destroyed drop emit end errored eventNames every fd filter find
      flatMap forEach getColorDepth getMaxListeners getTypeOfService getWindowSize hasColors isPaused isTTY iterator listenerCount listeners localAddress
      localFamily localPort map moveCursor off on once pause pending pipe prependListener prependOnceListener push rawListeners read readable
      readableAborted readableBuffer readableDidRead readableEncoding readableEnded readableFlowing readableHighWaterMark readableLength readableObjectMode
      readyState reduce ref remoteAddress remoteFamily remotePort removeAllListeners removeListener resetAndDestroy resume rows setDefaultEncoding
      setEncoding setKeepAlive setMaxListeners setNoDelay setTimeout setTypeOfService some take toArray uncork unpipe unref unshift wrap writable
      writableAborted writableBuffer writableCorked writableEnded writableFinished writableHighWaterMark writableLength writableNeedDrain writableObjectMode
      write`,
    ),
  ],
  [
    "process.stdin",
    names(
      `_bytesDispatched _connecting _construct _destroy _events _eventsCount _final _getpeername _getsockname _handle _maxListeners _onTimeout _read _reset
      _undestroy _unrefTimer _write _writeGeneric _writev addListener address autoClose bufferSize bytesRead bytesWritten close closed compose connect cork
      destroy destroySoon destroyed drop emit end errored eventNames every fd filter find flatMap forEach getMaxListeners getTypeOfService isPaused isRaw
      isTTY iterator listenerCount listeners localAddress localFamily localPort map off on once pause pending pipe prependListener prependOnceListener push
      rawListeners read readable readableAborted readableBuffer readableDidRead readableEncoding readableEnded readableFlowing readableHighWaterMark
      readableLength readableObjectMode readyState reduce ref remoteAddress remoteFamily remotePort removeAllListeners removeListener resetAndDestroy resume
      setDefaultEncoding setEncoding setKeepAlive setMaxListeners setNoDelay setRawMode setTimeout setTypeOfService some take toArray uncork unpipe unref
      unshift wrap writable writableBuffer writableCorked writableEnded writableFinished writableHighWaterMark writableLength writableNeedDrain
      writableObjectMode write`,
    ),
  ],
  ["process.memoryUsage", names("rss")],
  ["process.hrtime", names("bigint")],
  ["process.finalization", names("register registerBeforeExit unregister")],
  ["process.config", names("target_defaults variables")],
  ["import.meta", names("dirname filename main resolve url")],
])

function names(text: string): ReadonlySet<string> {
  return new Set(text.split(/\s+/))
}
