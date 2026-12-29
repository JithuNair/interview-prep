/// <reference lib="webworker" />
// Runs Pyodide off the main thread. The main thread kills this worker on timeout.
import harness from '../graders/harness.py?raw';
import { BASE_PACKAGES, PYODIDE_INDEX_URL } from './pyodideConfig';

interface PyodideLike {
  loadPackage(names: string[] | string, opts?: { messageCallback?: (m: string) => void; errorCallback?: (m: string) => void }): Promise<unknown>;
  loadPackagesFromImports(code: string, opts?: { messageCallback?: (m: string) => void }): Promise<unknown>;
  runPython(code: string): unknown;
  runPythonAsync(code: string): Promise<unknown>;
  globals: { get(name: string): unknown };
  FS: { writeFile(path: string, data: string | Uint8Array): void; mkdirTree(path: string): void };
}

declare const self: DedicatedWorkerGlobalScope;

let py: PyodideLike | null = null;
const loaded = new Set<string>();

function post(msg: unknown) {
  self.postMessage(msg);
}

async function init(extra: string[] = []) {
  if (py) return;
  post({ type: 'progress', message: 'Downloading the Python runtime…', progress: 0.05 });
  const mod = (await import(/* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`)) as {
    loadPyodide: (o: { indexURL: string; stdout?: (s: string) => void }) => Promise<PyodideLike>;
  };
  py = await mod.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
  post({ type: 'progress', message: 'Python runtime ready', progress: 0.3 });
  await ensurePackages([...BASE_PACKAGES, ...extra], 0.3, 1);
  py.runPython(harness);
  py.runPython('import os\nos.makedirs("data", exist_ok=True)');
}

async function ensurePackages(pkgs: string[], from = 0, to = 1) {
  const todo = pkgs.filter((p) => !loaded.has(p));
  for (let i = 0; i < todo.length; i++) {
    const p = todo[i];
    post({ type: 'progress', message: `Loading ${p}…`, progress: from + ((to - from) * i) / todo.length });
    await py!.loadPackage(p);
    loaded.add(p);
  }
  if (todo.length) post({ type: 'progress', message: 'Python engine ready', progress: to });
}

async function writeFiles(files: { path: string; url: string }[]) {
  for (const f of files) {
    const res = await fetch(f.url);
    if (!res.ok) throw new Error(`Could not load ${f.path}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    const dir = f.path.split('/').slice(0, -1).join('/');
    if (dir) py!.FS.mkdirTree(dir);
    py!.FS.writeFile(f.path, buf);
  }
}

self.onmessage = async (ev: MessageEvent) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') {
      await init(msg.packages ?? []);
      post({ type: 'ready' });
      return;
    }
    if (msg.type === 'run') {
      await init();
      const pkgs: string[] = msg.packages ?? [];
      if (pkgs.some((p) => !loaded.has(p))) await ensurePackages(pkgs);
      await py!.loadPackagesFromImports(`${msg.spec.setup ?? ''}\n${msg.spec.code}`);
      await writeFiles(msg.files ?? []);
      post({ type: 'started', id: msg.id });
      const runJob = py!.globals.get('run_job') as (s: string) => string;
      const out = runJob(JSON.stringify(msg.spec));
      post({ type: 'result', id: msg.id, result: JSON.parse(out) });
    }
  } catch (e) {
    post({ type: 'failed', id: msg.id, error: e instanceof Error ? e.message : String(e) });
  }
};

export {};
