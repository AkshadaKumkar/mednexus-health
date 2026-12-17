import fs from 'node:fs';
import path from 'node:path';
import { UPLOAD_DIR, Blob, Document, insert } from './db.js';
import { encrypt, sha256, randomToken } from './crypto.js';

const bad = (msg) => {
  const e = new Error(msg);
  e.status = 400;
  return e;
};

// Encrypted bytes live in MongoDB so they survive restarts on ephemeral hosts.
// Local disk is kept only as a fallback for documents saved before the move.
export async function writeEncryptedBlob(storageName, data) {
  await insert(Blob, { storage_name: storageName, data });
}

export async function readEncryptedBlob(storageName) {
  const row = await Blob.findOne({ storage_name: storageName }).select('data').lean();
  const raw = row?.data;
  if (raw) {
    if (Buffer.isBuffer(raw)) return raw;
    // lean() hands back a BSON Binary instead of a Node Buffer
    if (raw.buffer && raw.position != null) return Buffer.from(raw.buffer.subarray(0, raw.position));
    if (raw.buffer) return Buffer.from(raw.buffer);
    return Buffer.from(raw);
  }
  return fs.readFileSync(path.join(UPLOAD_DIR, storageName));
}

// Encrypt a file buffer and register it as a Document row (patient or organisation document).
export async function saveBufferDoc(buffer, meta) {
  if (!buffer?.length) throw bad('File is empty');
  const { data, iv, tag } = encrypt(buffer);
  const storageName = `${Date.now()}-${randomToken(9)}.enc`;
  await writeEncryptedBlob(storageName, data);
  return insert(Document, {
    ...meta,
    filename: String(meta.filename || 'document').slice(0, 200),
    size: buffer.length,
    storage_name: storageName, iv, tag, sha256: sha256(buffer),
    verified: true, verified_by: meta.uploaded_by ?? null,
  });
}

// Accept a browser data URL (photo, license scan) and store it encrypted as a Document.
export async function saveDataUrlDoc(dataUrl, meta, maxBytes = 3 * 1024 * 1024) {
  const m = /^data:((?:application\/pdf)|(?:image\/(?:png|jpe?g|webp)));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw bad('Upload must be a PDF, JPG, PNG or WEBP file');
  const buffer = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buffer.length) throw bad('Uploaded file is empty');
  if (buffer.length > maxBytes) throw bad('File is too large');
  const ext = m[1] === 'application/pdf' ? 'pdf' : m[1].split('/')[1].replace('jpeg', 'jpg');
  return saveBufferDoc(buffer, { ...meta, mime: m[1], filename: meta.filename || `${meta.category || 'document'}.${ext}` });
}
