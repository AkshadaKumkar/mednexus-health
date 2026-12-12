import { Router } from 'express';
import { z } from 'zod';
import { Condition } from '../db.js';
import { authenticate, requireRole } from '../auth.js';
import { recommendDoctors } from '../recommend.js';

const r = Router();
r.use(authenticate);

r.get('/', requireRole('patient'), async (req, res) => {
  const q = z.string().trim().max(500).default('').parse(req.query.q ?? '');
  const conditions = await Condition.find({ patient_id: req.user.patient.id, status: 'active' })
    .sort({ chronic: -1, onset_date: -1 })
    .select('name chronic')
    .lean();
  const result = await recommendDoctors({ text: q, conditions });
  res.json({
    ...result,
    basis: q ? 'symptoms' : 'conditions',
    conditions: conditions.map((c) => c.name),
  });
});

export default r;
