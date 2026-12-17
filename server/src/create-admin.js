import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDB, User, insert, update } from './db.js';

const [email, password, name = 'Network Administrator', phone = ''] = process.argv.slice(2);

if (!email || !password) {
  console.error('Usage: npm run create-admin -- <email> <password> [name] [phone]');
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Enter a valid email address');
  process.exit(1);
}
if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  console.error('Password must be at least 8 characters and include a letter and a number');
  process.exit(1);
}

await connectDB(config.mongoUri);
const cleanEmail = email.trim().toLowerCase();
const hash = bcrypt.hashSync(password, 10);
const existing = await User.findOne({ email: cleanEmail }).lean();

if (existing) {
  await update(User, existing.id, { role: 'super_admin', password_hash: hash, name, phone: phone || existing.phone, status: 'active', last_login: '' });
  console.log(`Updated existing account as Network Admin: ${cleanEmail} (id ${existing.id})`);
} else {
  const id = await insert(User, { role: 'super_admin', email: cleanEmail, password_hash: hash, name, phone, status: 'active' });
  console.log(`Created Network Admin: ${cleanEmail} (id ${id})`);
}

console.log(`Database: ${mongoose.connection.db.databaseName}`);
await mongoose.connection.close();
