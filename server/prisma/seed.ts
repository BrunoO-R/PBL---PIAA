import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();
const ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD || 'TesteAdmin12';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed inicial bloqueado em produção. Crie o administrador por processo controlado.');
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  const relaxPasswordChange = process.env.NODE_ENV === 'test';
  const oldDemoAdmin = await prisma.user.findUnique({ where: { email: 'admin@piaa.local' } });
  if (oldDemoAdmin) {
    await prisma.user.update({
      where: { id: oldDemoAdmin.id },
      data: {
        email: 'teste@piaa.local',
        name: 'Administrador PIAA',
        passwordHash,
        role: Role.ADMIN,
        active: true,
        mustChangePassword: !relaxPasswordChange,
      },
    });
  }

  await prisma.user.upsert({
    where: { email: 'teste@piaa.local' },
    update: {
      name: 'Administrador PIAA',
      passwordHash,
      role: Role.ADMIN,
      active: true,
      ...(relaxPasswordChange ? { mustChangePassword: false } : {}),
    },
    create: {
      name: 'Administrador PIAA',
      email: 'teste@piaa.local',
      passwordHash,
      role: Role.ADMIN,
      mustChangePassword: !relaxPasswordChange,
    },
  });

  const course = await prisma.course.upsert({
    where: { name: 'Análise e Desenvolvimento de Sistemas' },
    update: {},
    create: { name: 'Análise e Desenvolvimento de Sistemas' },
  });
  const period = await prisma.period.upsert({
    where: { label_courseId: { label: '1º período', courseId: course.id } },
    update: {},
    create: { label: '1º período', courseId: course.id },
  });
  const discipline = await prisma.discipline.upsert({where:{name:'Fundamentos de Sistemas'},update:{},create:{name:'Fundamentos de Sistemas'}});
  await prisma.subject.upsert({
    where: { disciplineId_courseId_periodId: { disciplineId: discipline.id, courseId: course.id, periodId: period.id } },
    update: {},
    create: { name: discipline.name, disciplineId: discipline.id, courseId: course.id, periodId: period.id },
  });

  console.log(`Seed concluído. Login: Teste / ${ADMIN_PASSWORD}`);
  if (!relaxPasswordChange) {
    console.log('O administrador deve trocar a senha no primeiro acesso (mustChangePassword).');
  }
}

main().finally(() => prisma.$disconnect());
