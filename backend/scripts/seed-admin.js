require('dotenv').config();
const argon2 = require('argon2');
const { sequelize, User } = require('../src/models');

async function main() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const fullName = String(process.env.ADMIN_FULL_NAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !fullName || password.length < 12) {
    throw new Error('Set ADMIN_EMAIL, ADMIN_FULL_NAME, and ADMIN_PASSWORD (minimum 12 characters) in backend/.env before running.');
  }

  const existing = await User.findOne({
    where: { email },
    attributes: ['id', 'role'],
    raw: true,
  });

  if (existing) {
    if (existing.role === 'admin') {
      console.log(`[admin-seed] Admin already exists; left unchanged: ${email}`);
      return;
    }
    throw new Error(`Email already belongs to role "${existing.role}"; no account was changed.`);
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const now = new Date();
  await User.create({
    email,
    passwordHash,
    fullName,
    role: 'admin',
    status: 'active',
    searchStatus: false,
    adminLocked: false,
    createdAt: now,
    updatedAt: now,
  }, {
    fields: [
      'email', 'passwordHash', 'fullName', 'role', 'status',
      'searchStatus', 'adminLocked', 'createdAt', 'updatedAt',
    ],
  });

  console.log(`[admin-seed] Admin account created: ${email}`);
}

main().catch((error) => {
  console.error('[admin-seed] Failed:', error.message);
  process.exitCode = 1;
}).finally(async () => {
  try { await sequelize.close(); } catch (error) { console.error('[admin-seed] Could not close database:', error.message); }
});
