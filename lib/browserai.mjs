// AIs that run through the owner's own browser (Puter for now). Puter signs the
// owner in with a free Puter account in a popup, and only a web page can talk to
// it. So the server keeps a small queue: a request waits here, Sprout's page in
// the owner's browser picks it up, asks Puter, and posts the answer back.
// Nothing is kept: jobs live in memory and are gone once answered or timed out.
import { randomUUID } from "node:crypto";

export function makeBrowserAi({ timeoutMs = 180_000, seenWithinMs = 30_000 } = {}) {
  const jobs = new Map(); // id -> { id, kind, model, messages, taken, resolve, reject, timer }
  const waiters = new Set(); // pages waiting for the next job
  let lastSeen = 0; // when a page last asked for work

  const pending = () => [...jobs.values()].find((j) => !j.taken);

  function hand(job, waiter) {
    job.taken = Date.now();
    waiters.delete(waiter);
    clearTimeout(waiter.timer);
    waiter.resolve({ id: job.id, kind: job.kind, model: job.model, messages: job.messages });
  }

  // Called by ai.mjs. Resolves with the reply text.
  function ask({ kind, model, messages }) {
    if (Date.now() - lastSeen > seenWithinMs)
      return Promise.reject(Object.assign(new Error("This AI runs in your browser, so keep Sprout's page open there and sign in to Puter on it (the Puter bar at the bottom of the page). Then try again."), { browserMissing: true }));
    return new Promise((resolve, reject) => {
      const id = randomUUID();
      const job = { id, kind, model, messages, taken: 0, resolve, reject };
      job.timer = setTimeout(() => {
        jobs.delete(id);
        reject(new Error("The AI in your browser didn't answer in time. Check the Puter bar on Sprout's page (you may need to sign in again), then try again."));
      }, timeoutMs);
      jobs.set(id, job);
      const w = waiters.values().next().value;
      if (w) hand(job, w);
    });
  }

  // Called by the page. Waits up to waitMs for a job, then returns it or null.
  function next(waitMs = 20_000) {
    lastSeen = Date.now();
    const job = pending();
    return new Promise((resolve) => {
      const waiter = { resolve };
      if (job) return hand(job, waiter);
      waiter.timer = setTimeout(() => {
        waiters.delete(waiter);
        lastSeen = Date.now();
        resolve(null);
      }, waitMs);
      waiters.add(waiter);
    });
  }

  // Called by the page with Puter's reply, or with what went wrong.
  function answer(id, { text, error } = {}) {
    lastSeen = Date.now();
    const job = jobs.get(String(id || ""));
    if (!job) return false;
    jobs.delete(job.id);
    clearTimeout(job.timer);
    if (error) job.reject(new Error(`Puter said: ${String(error).slice(0, 300)}`));
    else job.resolve(String(text || ""));
    return true;
  }

  const connected = () => Date.now() - lastSeen <= seenWithinMs;
  return { ask, next, answer, connected };
}
