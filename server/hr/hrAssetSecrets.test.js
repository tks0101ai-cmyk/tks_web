'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { encrypt, decrypt } = require('./hrAssetSecrets');

test('asset secrets require a configured key and bind ciphertext to code and field', () => {
  const before = process.env.HR_ASSET_SECRET_KEY;
  try {
    delete process.env.HR_ASSET_SECRET_KEY;
    assert.throws(() => encrypt('sample-only', 'PHONE-1', 'icloudPassword'), { code:'ASSET_SECRET_KEY_MISSING' });
    process.env.HR_ASSET_SECRET_KEY = Buffer.alloc(32, 4).toString('base64');
    const ciphertext = encrypt('sample-only', 'PHONE-1', 'icloudPassword');
    assert.doesNotMatch(ciphertext, /sample-only/);
    assert.equal(decrypt(ciphertext, 'PHONE-1', 'icloudPassword'), 'sample-only');
    assert.throws(() => decrypt(ciphertext, 'PHONE-2', 'icloudPassword'));
    assert.throws(() => decrypt(ciphertext, 'PHONE-1', 'zaloPassword'));
  } finally {
    if (before === undefined) delete process.env.HR_ASSET_SECRET_KEY;
    else process.env.HR_ASSET_SECRET_KEY = before;
  }
});
