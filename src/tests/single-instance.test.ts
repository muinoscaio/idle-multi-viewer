import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { acquireInstanceLock, releaseInstanceLock } from '../main/single-instance';

const children: ChildProcess[] = [];

function startTimeOf(pid: number): string | null {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? null;
  } catch {
    return null;
  }
}

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'imv-single-instance-'));
}

function spawnSleeper(script: string): ChildProcess {
  const child = spawn(process.execPath, ['-e', script], { stdio: 'ignore' });
  children.push(child);
  return child;
}

afterEach(() => {
  releaseInstanceLock();
  for (const child of children.splice(0)) {
    if (child.pid && child.exitCode === null) child.kill('SIGKILL');
  }
});

describe('acquireInstanceLock', () => {
  it('acquires when there is no lock and releases it cleanly', () => {
    const dir = tempDir();
    assert.equal(acquireInstanceLock(dir), true);
    const content = fs.readFileSync(path.join(dir, 'instance.lock'), 'utf8');
    assert.ok(content.startsWith(`${process.pid} `));
    releaseInstanceLock();
    assert.equal(fs.existsSync(path.join(dir, 'instance.lock')), false);
  });

  it('takes over a stale lock from a dead process', () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, 'instance.lock'), '999999999 12345\n');
    assert.equal(acquireInstanceLock(dir), true);
    const content = fs.readFileSync(path.join(dir, 'instance.lock'), 'utf8');
    assert.ok(content.startsWith(`${process.pid} `));
  });

  it('yields to a live foreign process', () => {
    const dir = tempDir();
    const child = spawnSleeper('setInterval(() => {}, 1000)');
    assert.ok(child.pid);
    fs.writeFileSync(path.join(dir, 'instance.lock'), `${child.pid} ${startTimeOf(child.pid) ?? ''}\n`);
    assert.equal(acquireInstanceLock(dir), false);
    const content = fs.readFileSync(path.join(dir, 'instance.lock'), 'utf8');
    assert.ok(content.startsWith(`${child.pid} `));
  });

  it(
    'replaces a windowless hub zombie on Linux',
    { skip: process.platform !== 'linux' },
    async () => {
      const dir = tempDir();
      const child = spawnSleeper('/* idle-multi-viewer */ setInterval(() => {}, 1000)');
      assert.ok(child.pid);
      fs.writeFileSync(path.join(dir, 'instance.lock'), `${child.pid} ${startTimeOf(child.pid) ?? ''}\n`);
      assert.equal(acquireInstanceLock(dir), true);
      await new Promise((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) resolve(undefined);
        else child.once('exit', () => resolve(undefined));
        setTimeout(() => resolve(undefined), 5000);
      });
      assert.ok(child.exitCode !== null || child.signalCode !== null);
    },
  );
});
