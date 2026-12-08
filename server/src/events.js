import { Notification, insert } from './db.js';

const clients = new Map();

export function addClient(userId, res) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId).add(res);
  return () => {
    const set = clients.get(userId);
    set?.delete(res);
    if (set && !set.size) clients.delete(userId);
  };
}

export function push(userId, event, payload) {
  const set = clients.get(userId);
  if (!set) return;
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(msg);
}

export async function notify(userId, { type = 'info', title, body, link }) {
  if (!userId) return;
  const id = await insert(Notification, { user_id: userId, type, title, body, link, read: false });
  push(userId, 'notification', { id, type, title, body, link, read: 0, created_at: new Date().toISOString() });
}

export const onlineCount = () => clients.size;
