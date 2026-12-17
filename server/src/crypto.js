import crypto from 'node:crypto';
import { config } from './config.js';

export function encrypt(buf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', config.dataKey, iv);
  const data = Buffer.concat([cipher.update(buf), cipher.final()]);
  return { data, iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex') };
}

export function decrypt(data, ivHex, tagHex) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', config.dataKey, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

export const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

export function randomToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

// Health ID: MNX-XXXX-XXXX-XXXC where C is a Luhn check digit to catch typos at the front desk.
export function generateHealthId() {
  const digits = Array.from({ length: 11 }, () => crypto.randomInt(0, 10)).join('');
  const full = digits + luhnDigit(digits);
  return `MNX-${full.slice(0, 4)}-${full.slice(4, 8)}-${full.slice(8, 12)}`;
}

function luhnDigit(num) {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    let d = Number(num[num.length - 1 - i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidHealthId(id) {
  const m = /^MNX-(\d{4})-(\d{4})-(\d{4})$/.exec(String(id || '').toUpperCase().trim());
  if (!m) return false;
  const full = m[1] + m[2] + m[3];
  return luhnDigit(full.slice(0, 11)) === full[11];
}

export function generateHospitalCode() {
  return 'HSP-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

export function generateLabCode() {
  return 'LAB-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}
