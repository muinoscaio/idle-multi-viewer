import * as fs from 'node:fs';
import * as path from 'node:path';
import { app } from 'electron';

/**
 * PID lock file guarding against two hubs sharing the same profiles at once.
 *
 * Electron's own single-instance lock is not enough on its own: a running hub
 * that gets its windows closed (tray hide, updater handoff) can release the
 * Electron lock while the process stays alive with no window. A second hub
 * then starts over the same partitions and corrupts the saved sessions.
 * This lock records the owning PID (plus its start time, to defeat PID reuse);
 * a new launch that finds a live hub holding it either yields or, when the
 * holder is a windowless hub process, replaces it.
 */

const LOCK_FILENAME = 'instance.lock';

function sleepSync(ms: number): void {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // Fallback busy-wait when Atomics.wait is unavailable.
    }
  }
}

function processStartTime(pid: number): string | null {
  if (process.platform !== 'linux') return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const afterComm = stat.slice(stat.lastIndexOf(')') + 2);
    return afterComm.split(' ')[19] ?? null;
  } catch {
    return null;
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
  // A zombie (dead, awaiting reaping by its parent) holds no resources and
  // must count as gone, otherwise a blocked event loop never reaps it and
  // the wait loops below spin until timeout.
  if (process.platform === 'linux') {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const state = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0];
      if (state === 'Z') return false;
    } catch {
      return false;
    }
  }
  return true;
}

function looksLikeHub(pid: number): boolean {
  if (process.platform !== 'linux') return false;
  try {
    const cmdline = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ');
    return cmdline.includes('idle-multi-viewer');
  } catch {
    return false;
  }
}

function terminateProcess(pid: number): void {
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    return;
  }
  for (let waited = 0; waited < 3000 && isAlive(pid); waited += 100) sleepSync(100);
  if (isAlive(pid)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Already gone.
    }
    for (let waited = 0; waited < 2000 && isAlive(pid); waited += 100) sleepSync(100);
  }
}

interface LockHolder {
  pid: number;
  startTime: string | null;
}

function readHolder(lockPath: string): LockHolder | null {
  try {
    const [pidRaw, startRaw] = fs.readFileSync(lockPath, 'utf8').trim().split(/\s+/);
    const pid = Number(pidRaw);
    if (!Number.isInteger(pid) || pid <= 0) return null;
    return { pid, startTime: startRaw || null };
  } catch {
    return null;
  }
}

function isSameProcessInstance(holder: LockHolder): boolean {
  if (!isAlive(holder.pid)) return false;
  if (holder.startTime && processStartTime(holder.pid) !== holder.startTime) return false;
  return true;
}

let heldLockPath: string | null = null;

export function releaseInstanceLock(): void {
  if (!heldLockPath) return;
  const holder = readHolder(heldLockPath);
  if (holder && holder.pid === process.pid) {
    try {
      fs.unlinkSync(heldLockPath);
    } catch {
      // Already removed.
    }
  }
  heldLockPath = null;
}

/**
 * Tries to become the only hub. Returns false when another live hub owns the
 * lock and this launch must yield. A windowless zombie hub (alive, holding no
 * Electron lock, ours by cmdline) is terminated so this launch replaces it.
 */
export function acquireInstanceLock(userDataDir: string): boolean {
  const lockPath = path.join(userDataDir, LOCK_FILENAME);
  const myStartTime = processStartTime(process.pid);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try {
        fs.writeSync(fd, `${process.pid} ${myStartTime ?? ''}\n`);
      } finally {
        fs.closeSync(fd);
      }
      heldLockPath = lockPath;
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') return true;
    }

    const holder = readHolder(lockPath);
    if (!holder) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        return false;
      }
      continue;
    }
    if (holder.pid === process.pid) {
      heldLockPath = lockPath;
      return true;
    }
    if (!isSameProcessInstance(holder)) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        return false;
      }
      continue;
    }
    // A live hub owns the lock. Only replace it when it is provably a hub
    // process on Linux (the windowless tray-zombie case); otherwise yield.
    if (!looksLikeHub(holder.pid)) return false;
    terminateProcess(holder.pid);
    if (readHolder(lockPath)?.pid === holder.pid) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        return false;
      }
    }
  }
  return false;
}

if (app && typeof app.on === 'function') {
  app.on('will-quit', releaseInstanceLock);
}
