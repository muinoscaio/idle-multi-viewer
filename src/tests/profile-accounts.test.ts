import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { detectProfileAccounts } from '../main/profile-accounts';

function writeFile(root: string, relative: string, content: string): void {
  const full = path.join(root, relative);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

describe('detectProfileAccounts', () => {
  it('finds emails stored by a game in each profile partition', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'imv-profile-accounts-'));
    writeFile(
      root,
      'profile-1/IndexedDB/https_valoridle.com.br_0.indexeddb.leveldb/000003.log',
      '{"uid":"1","email":"User.One@gmail.com"} someone@googleusercontent.com 13.5@55.1',
    );
    writeFile(
      root,
      'profile-2/Local Storage/leveldb/000005.log',
      '_https://huntera.com.br\u0000\u0001setting "email":"hunter@mail.com"',
    );

    const result = detectProfileAccounts(root, [
      { id: 'profile-1', partition: 'persist:profile-1' },
      { id: 'profile-2', partition: 'persist:profile-2' },
      { id: 'profile-3', partition: 'persist:profile-3' },
      { id: 'profile-4', partition: '../outside' },
    ]);

    assert.deepEqual(result, [
      { profileId: 'profile-1', accounts: [{ host: 'valoridle.com.br', emails: ['user.one@gmail.com'] }] },
      { profileId: 'profile-2', accounts: [{ host: 'huntera.com.br', emails: ['hunter@mail.com'] }] },
      { profileId: 'profile-3', accounts: [] },
      { profileId: 'profile-4', accounts: [] },
    ]);
  });
});
