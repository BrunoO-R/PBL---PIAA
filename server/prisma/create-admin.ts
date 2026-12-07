/**
 * Cria (ou reativa) uma conta ADMIN de forma controlada — uso em produção.
 *
 * Uso:
 *   ADMIN_EMAIL=admin@dominio ADMIN_NAME="Administrador" ADMIN_PASSWORD='...' \
 *     npm --workspace server run create-admin
 *
 * A conta é criada com troca de senha obrigatória no primeiro acesso.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { validatePassword } from '../src/services/password-policy.js';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.ADMIN_NAME?.trim() || 'Administrador PIAA';
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !email.includes('@')) throw new Error('Defina ADMIN_EMAIL com um e-mail válido.');
  const policy = validatePassword(password);
  if (!policy.ok) throw new Error(`ADMIN_PASSWORD inválida: ${policy.message}`);

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role: Role.ADMIN, active: true, mustChangePassword: true },
    create: { name, email, passwordHash, role: Role.ADMIN, mustChangePassword: true },
  });
  console.log(`Administrador pronto: ${email} (troca de senha obrigatória no primeiro acesso).`);
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
