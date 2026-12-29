// DuckDB-WASM's own worker runtime (exception-handling build). Importing it here
// lets Vite bundle it as a module worker that this app owns, so the engine can
// terminate it on a timeout and start a fresh one.
import '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js';
