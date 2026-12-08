import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR } from './db.js';

const envPath = path.resolve(DATA_DIR, '../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

// Secrets persist across restarts; env vars take precedence for production deployments.
const secretsFile = path.join(DATA_DIR, 'secrets.json');
let stored = fs.existsSync(secretsFile) ? JSON.parse(fs.readFileSync(secretsFile, 'utf8')) : {};
if (!stored.jwt || !stored.dataKey) {
  stored = {
    jwt: stored.jwt || crypto.randomBytes(48).toString('hex'),
    dataKey: stored.dataKey || crypto.randomBytes(32).toString('hex'),
  };
  fs.writeFileSync(secretsFile, JSON.stringify(stored, null, 2), { mode: 0o600 });
}

export const config = {
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mednexus',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || stored.jwt,
  jwtExpiry: process.env.JWT_EXPIRY || '8h',
  dataKey: Buffer.from(process.env.DATA_KEY || stored.dataKey, 'hex'),
  llm: {
    apiKey: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '',
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
  },
  consentDefaultDays: 30,
  emergencyHours: 24,
};
