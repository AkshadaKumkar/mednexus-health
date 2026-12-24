import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import multer from 'multer';
import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDB, dbReady, dbName } from './db.js';
import { seedIfEmpty } from './seed.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import patientRoutes, { documentsRouter } from './routes/patients.js';
import consentRoutes from './routes/consents.js';
import doctorRoutes from './routes/doctor.js';
import appointmentRoutes from './routes/appointments.js';
import hospitalRoutes from './routes/hospital.js';
import adminRoutes from './routes/admin.js';
import miscRoutes from './routes/misc.js';
import reviewRoutes from './routes/reviews.js';
import recommendationRoutes from './routes/recommendations.js';
import labRoutes from './routes/lab.js';
import labDirectoryRoutes from './routes/labs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, contentSecurityPolicy: false }));
app.use(cors({ origin: [config.appUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'], credentials: false }));
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'MedNexus API', db: dbReady(), database: dbReady() ? dbName() : null, time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/documents', documentsRouter);
app.use('/api/consents', consentRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/hospital', hospitalRoutes);
app.use('/api/lab', labRoutes);
app.use('/api/labs', labDirectoryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api', miscRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found' }));

const dist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const i = err.issues[0];
    return res.status(400).json({ error: `${i.path.join('.') || 'input'}: ${i.message}`, issues: err.issues });
  }
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds 10 MB limit' : err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});

try {
  const conn = await connectDB(config.mongoUri);
  console.log(`\n  Connected to MongoDB — database "${conn.name}"`);
} catch (err) {
  console.error(`\n  Could not connect to MongoDB: ${err.message}`);
  console.error('  Set MONGODB_URI in server/.env (Atlas connection string) and make sure this machine\'s IP is allowed in Atlas Network Access.\n');
  process.exit(1);
}

mongoose.connection.on('disconnected', () => console.warn('  MongoDB connection lost — retrying…'));
mongoose.connection.on('reconnected', () => console.log('  MongoDB reconnected'));

if (process.env.SEED_DEMO === '1') await seedIfEmpty();

const server = app.listen(config.port, () => {
  console.log(`  MedNexus API running at http://localhost:${config.port}`);
  console.log(`  AI engine: ${config.llm.apiKey ? `LLM (${config.llm.model})` : 'local clinical engine (set LLM_API_KEY in server/.env to enable LLM)'}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => mongoose.connection.close(false).finally(() => process.exit(0)));
  });
}
