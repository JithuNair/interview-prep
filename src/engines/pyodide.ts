import { pyStatus } from './status';
import { PY_TIMEOUT_MS } from './pyodideConfig';

export interface PyTestResult {
  name: string;
  hidden: boolean;
  passed: boolean;
  message?: string;
  code?: string;
}

export interface PyRunResult {
  stdout: string;
  error: string | null;
  tests: PyTestResult[];
  score: number;
  kind: 'function' | 'stdout';
  stdout_compare?: {
    score: number;
    matched: number;
    total: number;
    first_diff: { line: number; got: string | null; expected: string | null } | null;
  };
  timedOut?: boolean;
  ms?: number;
}

export interface PySpec {
  code: string;
  setup?: string;
  kind: 'function' | 'stdout';
  tests?: { name: string; code: string; hidden?: boolean }[];
  expected_stdout?: string;
  grade: boolean;
  compare_on_run?: boolean;
}

type Pending = { resolve: (r: PyRunResult) => void; reject: (e: Error) => void; timer?: ReturnType<typeof setTimeout>; t0?: number };

let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
const pending = new Map<number, Pending>();
let nextId = 1;
let queue: Promise<unknown> = Promise.resolve();

function spawn(): Worker {
  const w = new Worker(new URL('./pyodide.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'progress') pyStatus.set({ state: 'loading', message: m.message, progress: m.progress });
    else if (m.type === 'ready') pyStatus.set({ state: 'ready', message: 'Python engine ready', progress: 1 });
    else if (m.type === 'started') {
      const p = pending.get(m.id);
      if (p) {
        pyStatus.set({ state: 'ready', message: 'Running…', progress: 1 });
        p.t0 = performance.now();
        p.timer = setTimeout(() => timeout(m.id), PY_TIMEOUT_MS);
      }
    } else if (m.type === 'result' || m.type === 'failed') {
      const p = pending.get(m.id);
      if (!p) return;
      clearTimeout(p.timer);
      pending.delete(m.id);
      pyStatus.set({ state: 'ready', message: 'Python engine ready', progress: 1 });
      if (m.type === 'result') p.resolve({ ...m.result, ms: p.t0 ? performance.now() - p.t0 : undefined });
      else p.reject(new Error(m.error));
    }
  };
  w.onerror = (e) => {
    pyStatus.set({ state: 'error', message: `Python engine error: ${e.message}`, progress: 0 });
  };
  return w;
}

function timeout(id: number) {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  restart();
  p.resolve({
    stdout: '',
    error: `Stopped after ${PY_TIMEOUT_MS / 1000} seconds. Look for an infinite loop or a very slow step. The Python engine has been restarted.`,
    tests: [],
    score: 0,
    kind: 'function',
    timedOut: true,
  });
}

export function restart() {
  worker?.terminate();
  worker = null;
  readyPromise = null;
  for (const [, p] of pending) {
    clearTimeout(p.timer);
    p.reject(new Error('The Python engine was restarted.'));
  }
  pending.clear();
  pyStatus.set({ state: 'idle', message: 'Python engine stopped', progress: 0 });
}

/** Start Pyodide (and the base packages) in the background. */
export function initPython(packages: string[] = []): Promise<void> {
  if (!readyPromise) {
    worker = spawn();
    pyStatus.set({ state: 'loading', message: 'Starting Python…', progress: 0.02 });
    readyPromise = new Promise<void>((resolve, reject) => {
      const w = worker!;
      const onMsg = (ev: MessageEvent) => {
        if (ev.data.type === 'ready') {
          w.removeEventListener('message', onMsg);
          resolve();
        } else if (ev.data.type === 'failed' && ev.data.id === undefined) {
          w.removeEventListener('message', onMsg);
          pyStatus.set({ state: 'error', message: `Python failed to start: ${ev.data.error}`, progress: 0 });
          readyPromise = null;
          reject(new Error(ev.data.error));
        }
      };
      w.addEventListener('message', onMsg);
      w.postMessage({ type: 'init', packages });
    });
  }
  return readyPromise;
}

export function runPython(spec: PySpec, opts: { packages?: string[]; files?: { path: string; url: string }[] } = {}): Promise<PyRunResult> {
  const job = queue.then(async () => {
    await initPython();
    const id = nextId++;
    return new Promise<PyRunResult>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker!.postMessage({ type: 'run', id, spec, packages: opts.packages ?? [], files: opts.files ?? [] });
    });
  });
  queue = job.catch(() => undefined);
  return job;
}
