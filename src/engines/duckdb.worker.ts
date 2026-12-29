// DuckDB-WASM's own worker runtime (exception-handling build). Importing it here
// lets Vite bundle it as a module worker that this app owns, so the engine can
// terminate it on a timeout and start a fresh one.
// The package is marked side-effect free, so keep a reference to stop the
// bundler from dropping the import; the script registers globalThis.onmessage.
import * as runtime from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js';

(globalThis as unknown as { __duckdbRuntime: unknown }).__duckdbRuntime = runtime;
