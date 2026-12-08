import { Router } from 'express';
import { z } from 'zod';
import { Notification } from '../db.js';
import { authenticate } from '../auth.js';
import { addClient } from '../events.js';
import { chat, buildContext } from '../ai.js';

const r = Router();
r.use(authenticate);

r.get('/notifications', async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user_id: req.user.id }).sort({ id: -1 }).limit(50).lean(),
    Notification.countDocuments({ user_id: req.user.id, read: false }),
  ]);
  res.json({ items, unread });
});

r.post('/notifications/read-all', async (req, res) => {
  await Notification.updateMany({ user_id: req.user.id }, { $set: { read: true } });
  res.json({ ok: true });
});

r.post('/notifications/:id/read', async (req, res) => {
  await Notification.updateMany({ id: Number(req.params.id), user_id: req.user.id }, { $set: { read: true } });
  res.json({ ok: true });
});

// Server-Sent Events over an authenticated fetch stream (token stays in the header, never in the URL).
r.get('/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write(`event: ready\ndata: {}\n\n`);
  const remove = addClient(req.user.id, res);
  const ping = setInterval(() => res.write(`: ping\n\n`), 25000);
  req.on('close', () => {
    clearInterval(ping);
    remove();
  });
});

r.post('/assistant', async (req, res) => {
  const { message, history } = z.object({ message: z.string().trim().min(1).max(2000), history: z.array(z.object({ role: z.string(), content: z.string() })).max(20).default([]) }).parse(req.body);
  const ctx = req.user.role === 'patient' ? await buildContext(req.user.patient.id) : null;
  res.json(await chat({ ctx, message, history, role: req.user.role }));
});

export default r;
