'use strict';
const { randomBytes, createCipheriv, createDecipheriv } = require('node:crypto');

const FIELDS = new Set(['icloudPassword', 'zaloPassword', 'emailPassword', 'facebookPassword']);
function keyFromEnvironment() {
  const raw = process.env.HR_ASSET_SECRET_KEY || '';
  const key = Buffer.from(raw, 'base64');
  if (!raw || key.length !== 32 || key.toString('base64') !== raw)
    throw Object.assign(new Error('Chưa cấu hình khóa mã hóa tài khoản thiết bị.'), { status: 503, code: 'ASSET_SECRET_KEY_MISSING' });
  return key;
}
function encrypt(value, code, field) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFromEnvironment(), iv);
  cipher.setAAD(Buffer.from(code + ':' + field));
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.');
}
function decrypt(value, code, field) {
  const [version, ivRaw, tagRaw, ciphertextRaw] = String(value).split('.');
  if (version !== 'v1' || !ivRaw || !tagRaw || !ciphertextRaw) throw new Error('Dữ liệu bí mật không hợp lệ.');
  const iv = Buffer.from(ivRaw, 'base64');
  const tag = Buffer.from(tagRaw, 'base64');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Dữ liệu bí mật không hợp lệ.');
  const decipher = createDecipheriv('aes-256-gcm', keyFromEnvironment(), iv, { authTagLength: 16 });
  decipher.setAAD(Buffer.from(code + ':' + field));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(ciphertextRaw, 'base64')), decipher.final()]).toString('utf8');
}
module.exports = { FIELDS, encrypt, decrypt };
