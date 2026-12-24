import { Router } from 'express';
import { Laboratory } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const r = Router();
r.use(authenticate, requireRole('doctor', 'hospital_admin'));

r.get('/', async (_req, res) => {
  const labs = await Laboratory.find({ status: { $in: ['active', 'approved'] } }).sort({ name: 1 }).lean();
  res.json(labs.map((l) => ({
    id: l.id, name: l.name, type: l.type, city: l.city, state: l.state, phone: l.phone, services: l.services || [],
  })));
});

export default r;
