import type { TransferableResponse, WasmTrapKind } from "@cfasim-ui/shared";
import {
  unwrapResponse,
  describeWorkerError,
  MESSAGEERROR_TEXT,
} from "@cfasim-ui/shared";
import type { WorkerMessage } from "./messages.js";

let lastId = 0;

interface Pending {
  message: WorkerMessage;
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

// In-flight calls keyed by request id. `cancelWasm` fails them when it
// terminates the worker mid-run, worker-level errors drain them all at once,
// and a trap re-sends the survivors to the replacement worker.
const pending = new Map<number, Pending>();

// Set when the worker fires an `error` / `messageerror` event, which fails
// every pending call. A `runWasm` after `WORKER_RETRY_MS` starts a fresh
// worker; sooner ones get the same rejection, so a worker script that never
// loads costs one spawn per retry window, not one per slider tick.
let workerDeadError: Error | null = null;
let workerDiedAt = 0;
const WORKER_RETRY_MS = 2000;

// Models whose initialization trapped, with the same retry window: each
// retry costs a worker and a module load.
const initTraps = new Map<string, { error: Error; at: number }>();

function newWorker(): Worker {
  const w = new Worker(new URL("./wasm.worker.ts", import.meta.url), {
    type: "module",
  });
  function failAll(message: string) {
    if (workerDeadError) return;
    workerDeadError = new Error(message);
    workerDiedAt = Date.now();
    const entries = Array.from(pending.values());
    pending.clear();
    for (const entry of entries) entry.reject(workerDeadError);
  }
  // Events from a worker that has since been replaced are stale: its
  // requests were re-sent to, or failed with, the current worker.
  w.addEventListener("error", (e: ErrorEvent) => {
    if (w !== worker) return;
    failAll(describeWorkerError(e));
  });
  w.addEventListener("messageerror", () => {
    if (w !== worker) return;
    failAll(MESSAGEERROR_TEXT);
  });
  w.addEventListener("message", (event: MessageEvent<TransferableResponse>) => {
    if (w !== worker) return;
    const data = event.data;
    const entry = data && pending.get(data.id);
    if (!entry) return;
    pending.delete(data.id);
    if (data.error !== undefined) {
      const error = new Error(data.error);
      if (data.trap) replaceWorker(entry.message, data.trap, error);
      entry.reject(error);
    } else {
      entry.resolve(unwrapResponse(data));
    }
  });
  return w;
}

let worker: Worker | null = null;

function getWorker(): Worker {
  worker ??= newWorker();
  return worker;
}

function restartWorker(): void {
  worker?.terminate();
  workerDeadError = null;
  worker = newWorker();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Structural equality of call arguments or inputs. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object") return false;
  if (a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => key in right && sameValue(left[key], right[key]));
}

function sameCall(a: WorkerMessage, b: WorkerMessage): boolean {
  return (
    a.model === b.model &&
    a.fn === b.fn &&
    sameValue(a.args, b.args) &&
    sameValue(a.inputs, b.inputs)
  );
}

/**
 * Replace the worker after a trap, since the old instance may be poisoned
 * (a panic never unwinds). Other in-flight calls move to the new worker,
 * except those that would trap the same way: the same call again, or any
 * call into a model whose init trapped. Calls with other inputs are re-sent
 * even though they may trap too, each costing another replacement: failing
 * them would report an error for inputs that might work and never retry.
 */
function replaceWorker(
  trapped: WorkerMessage,
  kind: WasmTrapKind,
  error: Error,
): void {
  if (kind === "init") {
    initTraps.set(trapped.model, { error, at: Date.now() });
  }
  restartWorker();
  for (const [id, entry] of Array.from(pending)) {
    const doomed =
      kind === "init"
        ? entry.message.model === trapped.model
        : sameCall(entry.message, trapped);
    if (doomed) {
      pending.delete(id);
      entry.reject(error);
    } else {
      getWorker().postMessage(entry.message);
    }
  }
}

function post(call: Omit<WorkerMessage, "id">): Promise<unknown> {
  if (workerDeadError) {
    // The worker's module failed to load or it posted something unreadable.
    // That can be transient (a dev server restart), so try a fresh one
    // rather than failing every call for the rest of the page's life.
    if (Date.now() - workerDiedAt < WORKER_RETRY_MS) {
      return Promise.reject(workerDeadError);
    }
    restartWorker();
  }
  const initTrap = initTraps.get(call.model);
  if (initTrap) {
    if (Date.now() - initTrap.at < WORKER_RETRY_MS) {
      return Promise.reject(initTrap.error);
    }
    initTraps.delete(call.model);
  }
  return new Promise((resolve, reject) => {
    const message: WorkerMessage = { id: ++lastId, ...call };
    pending.set(message.id, { message, resolve, reject });
    try {
      getWorker().postMessage(message);
    } catch (error) {
      // A value that cannot be cloned, such as a function.
      pending.delete(message.id);
      reject(error);
    }
  });
}

/**
 * A copy made of plain objects and arrays. Vue's reactive proxies cannot be
 * posted to a worker; typed arrays are kept as they are.
 */
function plainCopy(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => plainCopy(item));
  if (!isPlainObject(value)) return value;
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    copy[key] = plainCopy(value[key]);
  }
  return copy;
}

/**
 * Call a model function with named inputs. A function exported with
 * `cfasim_model::export!` receives them as one object, matched to its inputs
 * struct by name; they can hold numbers, booleans, strings, arrays, typed
 * arrays and nested objects. A function exported with plain `#[wasm_bindgen]`
 * still gets the values positionally, in key order, as strings.
 *
 * Inputs that cannot be sent to the worker reject the returned promise.
 */
export async function callWasm(
  model: string,
  fn: string,
  inputs: Record<string, unknown>,
): Promise<unknown> {
  const copy = plainCopy(inputs) as Record<string, unknown>;
  return post({ model, fn, inputs: copy });
}

/** Call a model function with positional string arguments. */
export function runWasm(
  model: string,
  fn: string,
  ...args: string[]
): Promise<unknown> {
  return post({ model, fn, args });
}

/**
 * Terminate the worker and reject any in-flight calls with
 * `Error("cancelled")`. A fresh worker is spawned for subsequent calls,
 * which means the wasm module cache is lost and the next call pays the
 * one-time module init cost. Use only when the running computation is
 * known to be obsolete (e.g. the user has changed inputs).
 */
export function cancelWasm(): void {
  if (pending.size === 0) return;
  const entries = Array.from(pending.values());
  pending.clear();
  restartWorker();
  for (const entry of entries) {
    entry.reject(new Error("cancelled"));
  }
}
