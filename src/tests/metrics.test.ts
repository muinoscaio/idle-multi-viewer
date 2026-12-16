import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { formatBytesCompact } from '../shared/metrics';
import { computeDirectorySize } from '../main/metrics';

test('formatBytesCompact formats MB and GB readably', () => {
  assert.equal(formatBytesCompact(0), '0 MB');
  assert.equal(formatBytesCompact(450 * 1024 * 1024), '450 MB');
  assert.equal(formatBytesCompact(1.5 * 1024 * 1024 * 1024), '1.5 GB');
  assert.equal(formatBytesCompact(148.4 * 1024 * 1024 * 1024), '148 GB');
});

test('computeDirectorySize sums nested files safely', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'idle-viewer-metrics-'));
  try {
    await fs.writeFile(path.join(dir, 'a.bin'), Buffer.alloc(1024));
    await fs.mkdir(path.join(dir, 'sub'));
    await fs.writeFile(path.join(dir, 'sub', 'b.bin'), Buffer.alloc(2048));
    const size = await computeDirectorySize(dir);
    assert.equal(size, 3072);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
