import 'dotenv/config';
import { createWriteStream, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import PDFDocument from 'pdfkit';
import bcrypt from 'bcryptjs';
import { PrismaClient, AssessmentStatus, QuestionType, Role, ContentExtractionStatus, SubmissionStatus } from '@prisma/client';
import { extractDocumentText } from '../src/services/documents.js';
import { segmentAnswersByQuestion } from '../src/services/answer-segmentation.js';
import { evaluateObjectiveAnswer } from '../src/services/option-detection.js';

const prisma=new PrismaClient();
const uploadDir=path.resolve(process.env.UPLOAD_DIR||'uploads');
mkdirSync(uploadDir,{recursive:true});

const sampleMaterials=[
  {slug:'fundamentos',title:'MATERIAL TESTE — Fundamentos de Sistemas',description:'Conceitos de sistema, entradas, processamento, saídas e feedback.',paragraphs:[
    'Um sistema é um conjunto de componentes que interagem para atingir um objetivo. Em uma organização, pessoas, processos, dados e tecnologia podem fazer parte do mesmo sistema.',
    'Um modelo básico de sistema identifica entradas, processamento e saídas. O feedback compara resultados com objetivos e ajuda a corrigir diferenças. O limite do sistema define o que faz parte do estudo; o ambiente contém fatores externos que o influenciam.',
    'Ao analisar um sistema, é importante entender seus usuários, suas regras, os dados que transforma e os resultados que entrega. A documentação torna essas relações explícitas e facilita comunicação e manutenção.',
  ]},
  {slug:'ciclo',title:'MATERIAL TESTE — Ciclo de Desenvolvimento de Software',description:'Etapas do ciclo de vida e desenvolvimento iterativo.',paragraphs:[
    'O ciclo de desenvolvimento de software organiza atividades para transformar uma necessidade em uma solução mantida ao longo do tempo. Etapas frequentes incluem levantamento de requisitos, análise, projeto, implementação, testes, implantação e manutenção.',
    'Em um processo iterativo, a equipe entrega incrementos e incorpora feedback. Isso permite descobrir riscos e ajustar prioridades antes do produto completo. Testes verificam comportamentos esperados e ajudam a evitar regressões.',
    'A manutenção corrige defeitos, adapta o software a mudanças no ambiente e melhora sua qualidade. Registro de decisões e controle de versões apoiam a continuidade do trabalho.',
  ]},
  {slug:'requisitos',title:'MATERIAL TESTE — Requisitos e Modelagem',description:'Requisitos funcionais, não funcionais e modelagem de casos de uso.',paragraphs:[
    'Requisitos funcionais descrevem serviços e comportamentos que o sistema deve oferecer. Requisitos não funcionais definem qualidades ou restrições, como segurança, desempenho, disponibilidade e acessibilidade.',
    'Requisitos claros devem ser verificáveis, consistentes e compreensíveis para as partes interessadas. Critérios de aceitação ajudam a decidir se uma entrega atende à necessidade descrita.',
    'Um diagrama de casos de uso apresenta atores externos e objetivos que eles alcançam usando o sistema. A modelagem registra um recorte da realidade para apoiar conversa, análise e projeto; ela deve ser validada com usuários.',
  ]},
];

async function writePdf(filePath:string,title:string,paragraphs:string[]){
  const doc=new PDFDocument({margin:55});const output=createWriteStream(filePath);doc.pipe(output);
  doc.fontSize(18).fillColor('#173d63').text('PIAA · MATERIAL DE DEMONSTRAÇÃO').moveDown(.5);
  doc.fontSize(15).fillColor('#263b50').text(title).moveDown();
  doc.fontSize(11).fillColor('#303b46');for(const paragraph of paragraphs)doc.text(paragraph,{align:'justify',lineGap:4}).moveDown();
  doc.moveDown().fontSize(9).fillColor('#6b7785').text('Conteúdo sintético criado para testes locais do PIAA. Não utilizar como material oficial de disciplina.');doc.end();
  await once(output,'finish');
}

async function writeAnsweredPdf(filePath:string,title:string,responses:string[]){
  const doc=new PDFDocument({margin:55});const output=createWriteStream(filePath);doc.pipe(output);
  doc.fontSize(18).fillColor('#173d63').text('PIAA · PROVA RESPONDIDA DE DEMONSTRAÇÃO').moveDown(.5);
  doc.fontSize(14).fillColor('#263b50').text(title).moveDown();
  doc.fontSize(10).fillColor('#8b4d35').text('DADOS FICTÍCIOS — EXEMPLO PARA TESTE LOCAL').moveDown();
  doc.fontSize(11).fillColor('#303b46');responses.forEach((response,index)=>doc.text(`${index+1}. ${response}`,{lineGap:5}).moveDown(1.5));
  doc.end();await once(output,'finish');
}

async function main(){
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seed:demo bloqueado em produção (SEG-04).');
  }
  const demoUsers = [
    { email: 'testeprofessor@piaa.local', name: 'Teste Professor', role: Role.PROFESSOR, password: process.env.DEMO_PROFESSOR_PASSWORD || 'TesteProf123' },
    { email: 'testeapoio@piaa.local', name: 'Teste Apoio', role: Role.APOIO, password: process.env.DEMO_APOIO_PASSWORD || 'TesteApoio123' },
    { email: 'testecoordenador@piaa.local', name: 'Teste Coordenador', role: Role.COORDENADOR, password: process.env.DEMO_COORDINATOR_PASSWORD || 'TesteCoord123' },
    { email: 'testealuno@piaa.local', name: 'Teste Aluno', role: Role.STUDENT, password: process.env.DEMO_STUDENT_PASSWORD || 'TesteAluno123' },
  ];
  for (const account of demoUsers) {
    await prisma.user.upsert({
      where: { email: account.email },
      update: { name: account.name, role: account.role, active: true },
      create: { name: account.name, email: account.email, passwordHash: await bcrypt.hash(account.password, 12), role: account.role },
    });
  }
  const [professor,subject,settings]=await Promise.all([
    prisma.user.findUnique({where:{email:'testeprofessor@piaa.local'}}),
    prisma.subject.findFirst({include:{course:true,period:true},orderBy:{name:'asc'}}),
    prisma.systemSetting.findUnique({where:{id:'main'}}),
  ]);
  if(!professor||professor.role!==Role.PROFESSOR)throw new Error('Conta TesteProfessor não encontrada.');
  if(!subject)throw new Error('Cadastre ao menos um curso, período e disciplina antes dos dados de demonstração.');

  const logicDiscipline=await prisma.discipline.upsert({where:{name:'Lógica de Programação'},update:{},create:{name:'Lógica de Programação'}});
  const secondSubject=await prisma.subject.upsert({
    where:{disciplineId_courseId_periodId:{disciplineId:logicDiscipline.id,courseId:subject.courseId,periodId:subject.periodId}},
    update:{},
    create:{name:logicDiscipline.name,disciplineId:logicDiscipline.id,courseId:subject.courseId,periodId:subject.periodId},
  });
  const demoClasses=[] as {id:string;name:string}[];
  for(const name of ['Turma A','Turma B','Turma C']){
    const item=await prisma.academicClass.upsert({
      where:{name_courseId_periodId:{name,courseId:subject.courseId,periodId:subject.periodId}},
      update:{},
      create:{name,courseId:subject.courseId,periodId:subject.periodId},
    });
    for(const subjectId of [subject.id,secondSubject.id]){
      await prisma.classSubject.upsert({where:{classId_subjectId:{classId:item.id,subjectId}},update:{},create:{classId:item.id,subjectId}});
    }
    demoClasses.push({id:item.id,name:item.name});
  }
  const fictionalStudents=[
    {name:'Ana Beatriz Moura',matriculation:'2026001001'},
    {name:'Caio Henrique Lima',matriculation:'2026001002'},
    {name:'Daniela Souza Costa',matriculation:'2026001003'},
    {name:'Eduardo Martins Alves',matriculation:'2026001004'},
    {name:'Fernanda Ribeiro Santos',matriculation:'2026001005'},
    {name:'Gustavo Oliveira Rocha',matriculation:'2026001006'},
  ];
  const demoStudentPassword=process.env.DEMO_STUDENT_PASSWORD||'TesteAluno123';
  for(const [index,student] of fictionalStudents.entries()){
    const email=`aluno.${student.matriculation}@piaa.local`;
    const classId=demoClasses[Math.floor(index/2)].id;
    await prisma.user.upsert({
      where:{matriculation:student.matriculation},
      update:{name:student.name,email,role:Role.STUDENT,classId,active:true},
      create:{name:student.name,email,passwordHash:await bcrypt.hash(demoStudentPassword,12),role:Role.STUDENT,matriculation:student.matriculation,classId,mustChangePassword:false},
    });
  }

  const materials=[] as {id:string;title:string}[];let materialCreated=0;
  for(const sample of sampleMaterials){
    let item=await prisma.content.findFirst({where:{title:sample.title,professorId:professor.id}});
    if(!item){
      const filePath=`demo-${sample.slug}.pdf`;const absolutePath=path.join(uploadDir,filePath);
      try{
        await writePdf(absolutePath,sample.title,sample.paragraphs);
        const extractedText=await extractDocumentText(absolutePath);
        if(!extractedText)throw new Error(`Não foi possível extrair texto de ${sample.title}.`);
        item=await prisma.content.create({data:{title:sample.title,description:sample.description,fileName:`${sample.title}.pdf`,filePath,mimeType:'application/pdf',extractedText,extractionStatus:ContentExtractionStatus.PROCESSED,extractedAt:new Date(),subjectId:subject.id,professorId:professor.id}});
        materialCreated++;
      }catch(error){if(existsSync(absolutePath))unlinkSync(absolutePath);throw error;}
    }
    materials.push({id:item.id,title:item.title});
  }

  const semester=settings?.defaultSemester||'2026/2';const year=settings?.defaultYear||2026;let assessmentsCreated=0;
  const assessmentSamples=[
    {title:'AVALIAÇÃO TESTE 01 — Fundamentos de Sistemas',status:AssessmentStatus.PENDING_REVIEW,questions:[
      {statement:'Qual alternativa descreve corretamente o modelo básico de um sistema?',type:QuestionType.OBJECTIVE,points:5,answerKey:'B',rubric:null,options:[{label:'A',text:'Somente equipamentos físicos, sem usuários ou regras.',isCorrect:false},{label:'B',text:'Entradas são processadas para produzir saídas, com feedback para apoiar ajustes.',isCorrect:true},{label:'C',text:'Uma lista de arquivos sem relação entre componentes.',isCorrect:false},{label:'D',text:'Apenas a interface visual apresentada ao usuário.',isCorrect:false}]},
      {statement:'Explique como limites, ambiente e feedback ajudam a analisar um sistema organizacional.',type:QuestionType.ESSAY,points:5,answerKey:null,rubric:'Esperar definição do limite do sistema, identificação de fatores externos do ambiente e explicação de como o feedback compara resultados com objetivos e permite correções.',options:[]},
    ]},
    {title:'AVALIAÇÃO TESTE 02 — Requisitos e Desenvolvimento',status:AssessmentStatus.APPROVED,questions:[
      {statement:'Qual exemplo representa um requisito não funcional?',type:QuestionType.OBJECTIVE,points:5,answerKey:'C',rubric:null,options:[{label:'A',text:'O sistema permite cadastrar uma disciplina.',isCorrect:false},{label:'B',text:'O estudante consulta o histórico de avaliações.',isCorrect:false},{label:'C',text:'A página de consulta deve carregar em até dois segundos.',isCorrect:true},{label:'D',text:'O professor cria uma questão discursiva.',isCorrect:false}]},
      {statement:'Descreva duas etapas do ciclo de desenvolvimento e explique como testes e feedback podem reduzir riscos.',type:QuestionType.ESSAY,points:5,answerKey:null,rubric:'Esperar descrição coerente de duas etapas (por exemplo, requisitos, projeto, implementação, testes, implantação ou manutenção) e relação entre verificação/feedback, descoberta de problemas e redução de riscos.',options:[]},
    ]},
    {title:'AVALIAÇÃO TESTE 03 — Prova respondida de demonstração',status:AssessmentStatus.SENT_TO_SUPPORT,questions:[
      {statement:'Qual é a função do feedback em um sistema?',type:QuestionType.OBJECTIVE,points:5,answerKey:'B',rubric:null,options:[{label:'A',text:'Eliminar todas as entradas do sistema.',isCorrect:false},{label:'B',text:'Comparar resultados com objetivos e apoiar ajustes.',isCorrect:true},{label:'C',text:'Impedir a comunicação com o ambiente.',isCorrect:false},{label:'D',text:'Substituir o processamento.',isCorrect:false}]},
      {statement:'Explique a diferença entre limite do sistema e ambiente.',type:QuestionType.ESSAY,points:5,answerKey:null,rubric:'Identificar o limite como o recorte do que pertence ao sistema e o ambiente como fatores externos que interagem com ele.',options:[]},
    ]},
  ];
  for(const [sampleIndex,sample] of assessmentSamples.entries()){
    const exists=await prisma.assessment.findFirst({where:{title:sample.title,professorId:professor.id}});if(exists)continue;
    await prisma.assessment.create({data:{title:sample.title,semester,year,status:sample.status,subjectId:subject.id,classId:demoClasses[sampleIndex%demoClasses.length].id,professorId:professor.id,sourceContents:{connect:materials.map(material=>({id:material.id}))},questions:{create:sample.questions.map((question,position)=>({...question,position,options:{create:question.options}}))}}});assessmentsCreated++;
  }
  let sampleSubmissionCreated=0;
  const demoAssessment=await prisma.assessment.findFirst({where:{title:'AVALIAÇÃO TESTE 03 — Prova respondida de demonstração',professorId:professor.id},include:{questions:{include:{options:true},orderBy:{position:'asc'}}}});
  if(demoAssessment){
    const demoStudentCode='DEMO-ALUNO-001';const existing=await prisma.submission.findFirst({where:{assessmentId:demoAssessment.id,studentCode:demoStudentCode},include:{answers:true}});
    if(!existing){
      const filePath='demo-prova-respondida.pdf';const absolutePath=path.join(uploadDir,filePath);
      const fileAnswers=['Resposta: B. O feedback compara resultados com o objetivo e mostra quando precisamos ajustar o sistema.','O limite indica o que faz parte do sistema. O ambiente inclui fatores externos, como usuários e outras regras, que podem influenciá-lo.'];
      try{
        await writeAnsweredPdf(absolutePath,demoAssessment.title,fileAnswers);
        const transcriptionText=await extractDocumentText(absolutePath,settings?.localOcrEnabled??false);
        const segmented=segmentAnswersByQuestion(transcriptionText,demoAssessment.questions);
        await prisma.submission.create({data:{studentCode:demoStudentCode,studentName:'Aluno de demonstração (fictício)',filePath,fileName:'prova-respondida-demonstracao.pdf',mimeType:'application/pdf',status:transcriptionText?SubmissionStatus.OCR_REVIEW:SubmissionStatus.NEEDS_REVIEW,transcriptionText,processingEngine:'local-ocr-demo',processedAt:new Date(),assessmentId:demoAssessment.id,answers:{create:demoAssessment.questions.map(question=>{const answerText=segmented[question.id]||undefined;const auto=question.type===QuestionType.OBJECTIVE?evaluateObjectiveAnswer(answerText,question):null;return {questionId:question.id,transcribedText:answerText,selectedOptionLabel:auto?.selectedOptionLabel||undefined,suggestedScore:auto?.suggestedScore??undefined,feedback:auto?.feedback||undefined,needsHumanReview:true};})}}});
        sampleSubmissionCreated=1;
      }catch(error){if(existsSync(absolutePath))unlinkSync(absolutePath);throw error;}
    } else {
      for (const answer of existing.answers) {
        const question = demoAssessment.questions.find(q => q.id === answer.questionId);
        if (question?.type === QuestionType.OBJECTIVE && answer.selectedOptionLabel === null) {
          const auto = evaluateObjectiveAnswer(answer.transcribedText, question);
          if (auto.selectedOptionLabel) {
            await prisma.answer.update({ where: { id: answer.id }, data: { selectedOptionLabel: auto.selectedOptionLabel, suggestedScore: auto.suggestedScore, feedback: auto.feedback } });
          }
        }
      }
    }
  }
  console.log(JSON.stringify({course:subject.course.name,period:subject.period.label,subject:subject.name,classesCreated:demoClasses.length,fictionalStudentsCreated:fictionalStudents.length,subjectsPerClass:2,materialsCreated:materialCreated,materialsTotal:materials.length,assessmentsCreated,assessmentsTotal:assessmentSamples.length,sampleSubmissionCreated,semester,year}));
}

main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
