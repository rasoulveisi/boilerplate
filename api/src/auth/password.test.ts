import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, isStrongPassword, verifyPassword } from './password';

describe('password helper behavior', () => {
  it('enforces a strong password policy', () => {
    assert.equal(isStrongPassword('a1bcdefg'), true);
    assert.equal(isStrongPassword('12345678'), false);
    assert.equal(isStrongPassword('password'), false);
    assert.equal(isStrongPassword('Abc1'), false);
  });

  it('can verify a freshly issued hash only for the original password', async () => {
    const password = 'CorrectHorse123';
    const hash = await hashPassword(password);

    assert.equal(await verifyPassword(password, hash), true);
    assert.equal(await verifyPassword('WrongPassword123', hash), false);
  });

  it('rejects invalid stored-hash format', async () => {
    assert.equal(await verifyPassword('password', 'not-a-valid-hash'), false);
  });
});
