import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
const prisma=new PrismaClient();
async function main(){
 const passwordHash=await bcrypt.hash('Teste123',12);
 const oldDemoAdmin=await prisma.user.findUnique({where:{email:'admin@piaa.local'}});
 if(oldDemoAdmin) await prisma.user.update({where:{id:oldDemoAdmin.id},data:{email:'teste@piaa.local',name:'Administrador PIAA',passwordHash,role:Role.ADMIN,active:true}});
 await prisma.user.upsert({where:{email:'teste@piaa.local'},update:{name:'Administrador PIAA',passwordHash,role:Role.ADMIN,active:true},create:{name:'Administrador PIAA',email:'teste@piaa.local',passwordHash,role:Role.ADMIN}});
 const course=await prisma.course.upsert({where:{name:'Análise e Desenvolvimento de Sistemas'},update:{},create:{name:'Análise e Desenvolvimento de Sistemas'}});
 const period=await prisma.period.upsert({where:{label_courseId:{label:'1º período',courseId:course.id}},update:{},create:{label:'1º período',courseId:course.id}});
 await prisma.subject.upsert({where:{name_courseId_periodId:{name:'Fundamentos de Sistemas',courseId:course.id,periodId:period.id}},update:{},create:{name:'Fundamentos de Sistemas',courseId:course.id,periodId:period.id}});
 console.log('Seed concluído. Login: Teste / Teste123');
}
main().finally(()=>prisma.$disconnect());
