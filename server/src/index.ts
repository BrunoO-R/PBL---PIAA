import './lib/async-errors.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Prisma, PrismaClient, Role, AssessmentStatus, QuestionType, PermissionKey } from '@prisma/client';
import { z } from 'zod';
import PDFDocument from 'pdfkit';
import { config } from './config.js';
import { extractDocumentText } from './services/documents.js';
import { generateQuestionsFromMaterials, suggestAnswerGrades } from './services/assessment-generator.js';
import { segmentAnswersByQuestion } from './services/answer-segmentation.js';
import { evaluateObjectiveAnswer } from './services/option-detection.js';
import { maskStudentPii } from './services/pii-masking.js';
import { parseAssessmentText } from './services/assessment-import.js';
import { requiredPermissionForTransition } from './services/assessment-workflow.js';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_CATALOG, ROLE_LABELS, validatePermissionDependencies } from './services/permissions.js';
import { PASSWORD_MIN_LENGTH, validatePassword } from './services/password-policy.js';
import { moneySum, serializeMoney, toMoney } from './lib/money.js';

const app = express();
const prisma = new PrismaClient();
const PORT = config.port;
const JWT_SECRET = config.jwtSecret;
const adminImpersonationEnabled = config.adminImpersonationEnabled;
const uploadDir = config.uploadDir;
fs.mkdirSync(uploadDir, { recursive: true });
function resolveUploadPath(storedPath: string): string | null {
  const safeName = path.basename(storedPath);
  if (!safeName || safeName !== storedPath) return null;
  const resolved = path.resolve(uploadDir, safeName);
  return resolved.startsWith(uploadDir + path.sep) ? resolved : null;
}
async function unlinkQuietly(filePath?: string): Promise<void> {
  if (!filePath) return;
  await fs.promises.unlink(filePath).catch(error => {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Falha ao limpar arquivo temporário:', error);
  });
}
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '2mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120 }) as unknown as express.RequestHandler);

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_ATTEMPTS = 5;
const ACCOUNT_LOCK_AFTER = 10;
const ACCOUNT_LOCK_MS = 15 * 60_000;
const loginFailureMessage = 'Login ou senha inválidos.';
const loginRateLimitMessage = { message: 'Muitas tentativas de login. Aguarde 15 minutos e tente novamente.' };
const passthrough: express.RequestHandler = (_req, _res, next) => next();
const loginIpLimiter = config.nodeEnv === 'test'
  ? passthrough
  : rateLimit({
    windowMs: LOGIN_WINDOW_MS,
    limit: LOGIN_MAX_ATTEMPTS,
    standardHeaders: true,
    legacyHeaders: false,
    message: loginRateLimitMessage,
  }) as unknown as express.RequestHandler;
const loginEmailLimiter = config.nodeEnv === 'test'
  ? passthrough
  : rateLimit({
    windowMs: LOGIN_WINDOW_MS,
    limit: LOGIN_MAX_ATTEMPTS,
    standardHeaders: true,
    legacyHeaders: false,
    message: loginRateLimitMessage,
    keyGenerator: (req) => {
      const raw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!raw) return `login-email:${req.ip || 'unknown'}`;
      return `login-email:${raw.includes('@') ? raw : `${raw}@piaa.local`}`;
    },
    validate: false,
  }) as unknown as express.RequestHandler;

interface AuthRequest extends express.Request {
  user?: { id: string; role: Role; impersonatedBy?: string; mustChangePassword?: boolean };
}
type JwtPayload = { id: string; role?: Role; tokenVersion?: number; impersonatedBy?: string; adminTokenVersion?: number };
function signAccessToken(
  user: { id: string; role: Role; tokenVersion: number },
  options?: { impersonatedBy?: string; adminTokenVersion?: number; expiresIn?: jwt.SignOptions['expiresIn'] },
) {
  const payload: JwtPayload = {
    id: user.id,
    role: user.role,
    tokenVersion: user.tokenVersion,
    ...(options?.impersonatedBy ? { impersonatedBy: options.impersonatedBy } : {}),
    ...(options?.adminTokenVersion !== undefined ? { adminTokenVersion: options.adminTokenVersion } : {}),
  };
  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: options?.expiresIn ?? '8h',
  });
}
const auth = async (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Autenticação necessária.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, role: true, active: true, tokenVersion: true, mustChangePassword: true },
    });
    if (!user || !user.active) return res.status(401).json({ message: 'Conta desativada ou inexistente.' });
    if (payload.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({ message: 'Sessão inválida ou expirada.' });
    }
    if (payload.impersonatedBy) {
      if (!adminImpersonationEnabled) return res.status(401).json({ message: 'A visualização temporária de perfis está desativada neste ambiente.' });
      const administrator = await prisma.user.findUnique({
        where: { id: payload.impersonatedBy },
        select: { role: true, active: true, tokenVersion: true },
      });
      if (!administrator?.active || administrator.role !== Role.ADMIN) {
        return res.status(401).json({ message: 'A sessão temporária de visualização foi encerrada.' });
      }
      if (
        payload.adminTokenVersion !== undefined
        && payload.adminTokenVersion !== administrator.tokenVersion
      ) {
        return res.status(401).json({ message: 'A sessão temporária de visualização foi encerrada.' });
      }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        console.info(`[impersonation] admin=${payload.impersonatedBy} atuando como=${user.id}(${user.role}) em ${req.method} ${req.originalUrl}`);
      }
    }
    const allowedWhileMustChangePassword =
      (req.method === 'GET' && /^\/api\/auth\/me\/?$/.test(req.path))
      || (req.method === 'POST' && /^\/api\/auth\/(change-password|logout)\/?$/.test(req.path));
    if (user.mustChangePassword && !payload.impersonatedBy && !allowedWhileMustChangePassword) {
      return res.status(403).json({
        message: 'Troque sua senha inicial antes de continuar.',
        code: 'MUST_CHANGE_PASSWORD',
      });
    }
    req.user = {
      id: user.id,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      ...(payload.impersonatedBy ? { impersonatedBy: payload.impersonatedBy } : {}),
    };
    next();
  }
  catch { return res.status(401).json({ message: 'Sessão inválida ou expirada.' }); }
};
const forbidDuringImpersonation: express.RequestHandler = (req: AuthRequest, res, next) => {
  if (req.user?.impersonatedBy) {
    return res.status(403).json({ message: 'Ações destrutivas ou fechamento de notas são bloqueados durante a visualização temporária de perfil.' });
  }
  next();
};
const allow = (...roles: Role[]) => (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ message: 'Você não tem permissão para esta operação.' });
  next();
};
async function userHasPermission(role:Role,permission:PermissionKey):Promise<boolean>{
  if(role===Role.ADMIN)return true;
  const saved=await prisma.rolePermission.findUnique({where:{role_permission:{role,permission}},select:{enabled:true}});
  return saved?.enabled??DEFAULT_ROLE_PERMISSIONS[role].includes(permission);
}
async function permissionsFor(role:Role):Promise<PermissionKey[]>{
  if(role===Role.ADMIN)return Object.values(PermissionKey);
  const saved=await prisma.rolePermission.findMany({where:{role},select:{permission:true,enabled:true}});
  if(!saved.length)return DEFAULT_ROLE_PERMISSIONS[role];
  const savedMap=new Map(saved.map(item=>[item.permission,item.enabled]));
  return Object.values(PermissionKey).filter(permission=>savedMap.get(permission)??DEFAULT_ROLE_PERMISSIONS[role].includes(permission));
}
const requirePermission=(permission:PermissionKey):express.RequestHandler=>(req:AuthRequest,res,next)=>{
  if(!req.user)return res.status(401).json({message:'Autenticação necessária.'});
  userHasPermission(req.user.role,permission).then(allowed=>allowed?next():res.status(403).json({message:'Seu perfil não tem permissão para esta operação.'})).catch(next);
};
const requireAnyPermission=(...permissions:PermissionKey[]):express.RequestHandler=>(req:AuthRequest,res,next)=>{
  if(!req.user)return res.status(401).json({message:'Autenticação necessária.'});
  Promise.all(permissions.map(permission=>userHasPermission(req.user!.role,permission))).then(results=>results.some(Boolean)?next():res.status(403).json({message:'Seu perfil não tem permissão para esta operação.'})).catch(next);
};
const storage = multer.diskStorage({ destination: uploadDir, filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`) });
const upload = multer({ storage, limits: { fileSize: 15 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  const allowed = ['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation'];
  cb(null, allowed.includes(file.mimetype));
} });
const scanUpload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 }, fileFilter: (_req,file,cb) => cb(null,file.mimetype==='application/pdf') });

function sanitizeQuestion<T extends { answerKey?: string | null; rubric?: string | null; options?: Array<{ isCorrect?: boolean }> }>(
  question: T,
  canSeeAnswerKey: boolean,
) {
  if (canSeeAnswerKey) return question;
  return {
    ...question,
    answerKey: null,
    rubric: null,
    options: question.options?.map(({ isCorrect, ...option }) => option),
  };
}

app.get('/api/health', (_req,res) => res.json({ status:'ok', service:'PIAA API' }));
app.get('/api/settings/academic', auth, async (_req, res) => {
  const settings = await prisma.systemSetting.upsert({
    where: { id: 'main' },
    create: { localOcrEnabled: config.localOcrEnabled },
    update: {},
    select: { institutionName: true, defaultSemester: true, defaultYear: true, requireIndependentReview: true },
  });
  res.json(settings);
});
app.get('/api/ai/status',auth,requirePermission(PermissionKey.USE_AI),(_req,res)=>res.json({provider:config.aiProvider,enabled:config.aiProvider==='openai'&&Boolean(config.openAiApiKey&&config.aiModel)}));
app.get('/api/admin/settings',auth,allow(Role.ADMIN),async(_req,res)=>{
  const [settings,database]=await Promise.all([
    prisma.systemSetting.upsert({where:{id:'main'},create:{localOcrEnabled:config.localOcrEnabled},update:{}}),
    prisma.$queryRaw`SELECT 1 AS connected`,
  ]);
  const provider=config.aiProvider;const aiEnabled=provider==='openai'&&Boolean(config.openAiApiKey&&config.aiModel);
  res.json({settings,services:{api:'online',database:Array.isArray(database)?'connected':'unavailable',localOcr:settings.localOcrEnabled?'enabled':'disabled',ai:{provider,enabled:aiEnabled}}});
});
app.put('/api/admin/settings',auth,allow(Role.ADMIN),async(req:AuthRequest,res)=>{
  const p=z.object({institutionName:z.string().trim().min(2).max(120),defaultSemester:z.string().trim().min(1).max(20),defaultYear:z.number().int().min(2000).max(2200),localOcrEnabled:z.boolean(),requireIndependentReview:z.boolean().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Revise o nome da instituição, semestre, ano e opções administrativas.'});
  const settings=await prisma.systemSetting.upsert({where:{id:'main'},create:{...p.data,requireIndependentReview:p.data.requireIndependentReview??true,updatedById:req.user!.id},update:{...p.data,updatedById:req.user!.id}});res.json(settings);
});
app.post('/api/auth/login', loginIpLimiter, loginEmailLimiter, async (req,res) => {
  try {
    const parsed = z.object({ email:z.string().trim().min(1).max(254), password:z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message:'Informe o login e a senha.' });
    const identifier = parsed.data.email.toLowerCase();
    const email = identifier.includes('@') ? identifier : `${identifier}@piaa.local`;
    const user = await prisma.user.findUnique({ where:{ email } });
    if (!user || !user.active) return res.status(401).json({ message: loginFailureMessage });
    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      return res.status(401).json({ message: loginFailureMessage });
    }
    const passwordOk = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!passwordOk) {
      const previousFailures = user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLogins;
      const failedLogins = previousFailures + 1;
      const lockedUntil = failedLogins >= ACCOUNT_LOCK_AFTER ? new Date(Date.now() + ACCOUNT_LOCK_MS) : null;
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins, lockedUntil },
      });
      return res.status(401).json({ message: loginFailureMessage });
    }
    const refreshed = await prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null },
      select: { id: true, name: true, email: true, role: true, tokenVersion: true, mustChangePassword: true, matriculation:true, academicClass:{select:{id:true,name:true}} },
    });
    const token = signAccessToken(refreshed);
    res.json({
      token,
      user: {
        id: refreshed.id,
        name: refreshed.name,
        email: refreshed.email,
        role: refreshed.role,
        mustChangePassword: refreshed.mustChangePassword,
        matriculation:refreshed.matriculation,
        academicClass:refreshed.academicClass,
        permissions: await permissionsFor(refreshed.role),
        impersonationAvailable: adminImpersonationEnabled && refreshed.role === Role.ADMIN,
      },
    });
  } catch (error) {
    console.error('Falha ao validar login:', error);
    res.status(503).json({ message:'Não foi possível validar o login. Confira se o PostgreSQL está ativo.' });
  }
});
app.post('/api/auth/change-password', auth, forbidDuringImpersonation, async (req: AuthRequest, res) => {
  const parsed = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(1),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Informe a senha atual e a nova senha.' });
  const policy = validatePassword(parsed.data.newPassword);
  if (!policy.ok) return res.status(400).json({ message: policy.message });
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return res.status(400).json({ message: 'A nova senha deve ser diferente da senha atual.' });
  }
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { id: true, passwordHash: true, role: true, name: true, email: true, tokenVersion: true },
  });
  if (!user) return res.status(401).json({ message: 'Conta desativada ou inexistente.' });
  if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return res.status(401).json({ message: 'Senha atual incorreta.' });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(parsed.data.newPassword, 12),
      mustChangePassword: false,
      tokenVersion: { increment: 1 },
      failedLogins: 0,
      lockedUntil: null,
    },
    select: { id: true, name: true, email: true, role: true, tokenVersion: true, mustChangePassword: true },
  });
  const token = signAccessToken(updated);
  res.json({
    token,
    user: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      mustChangePassword: updated.mustChangePassword,
      permissions: await permissionsFor(updated.role),
      impersonationAvailable: adminImpersonationEnabled && updated.role === Role.ADMIN,
    },
    message: 'Senha atualizada. Sessões anteriores foram encerradas.',
  });
});
app.post('/api/auth/logout', auth, async (req: AuthRequest, res) => {
  // Invalida a sessão real (admin, se estiver em impersonation; senão o próprio usuário).
  const subjectId = req.user!.impersonatedBy || req.user!.id;
  await prisma.user.update({
    where: { id: subjectId },
    data: { tokenVersion: { increment: 1 } },
  });
  res.json({ message: 'Sessão encerrada.' });
});
app.get('/api/auth/me', auth, async (req:AuthRequest,res) => {
  const user = await prisma.user.findUnique({ where:{id:req.user!.id}, select:{id:true,name:true,email:true,role:true,mustChangePassword:true,matriculation:true,academicClass:{select:{id:true,name:true}}} });
  const administrator=req.user!.impersonatedBy?await prisma.user.findUnique({where:{id:req.user!.impersonatedBy},select:{id:true,name:true}}):null;
  res.json(user?{...user,permissions:await permissionsFor(user.role),impersonationAvailable:adminImpersonationEnabled&&user.role===Role.ADMIN,...(administrator?{impersonatedBy:administrator}:{})}:null);
});

app.post('/api/admin/impersonate/:id',auth,allow(Role.ADMIN),async(req:AuthRequest,res)=>{
  if(!adminImpersonationEnabled)return res.status(404).json({message:'A visualização temporária de perfis está desativada neste ambiente.'});
  if(req.user!.impersonatedBy)return res.status(403).json({message:'Encerre a visualização atual antes de trocar de perfil.'});
  const [target, administrator] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, name: true, email: true, role: true, active: true, tokenVersion: true } }),
    prisma.user.findUnique({ where: { id: req.user!.id }, select: { tokenVersion: true } }),
  ]);
  if(!target||!target.active||!administrator)return res.status(404).json({message:'Usuário ativo não encontrado.'});
  if(target.role===Role.ADMIN)return res.status(400).json({message:'Escolha uma conta de outro perfil para a visualização.'});
  const token=signAccessToken(target,{impersonatedBy:req.user!.id,adminTokenVersion:administrator.tokenVersion,expiresIn:'30m'});
  console.info(`Visualização temporária: ADMIN ${req.user!.id} como ${target.role} ${target.id}`);
  res.json({token,user:{id:target.id,name:target.name,email:target.email,role:target.role,permissions:await permissionsFor(target.role),impersonatedBy:req.user!.id}});
});
app.post('/api/admin/impersonate-profile/:role',auth,allow(Role.ADMIN),async(req:AuthRequest,res)=>{
  if(!adminImpersonationEnabled)return res.status(404).json({message:'A visualização temporária de perfis está desativada neste ambiente.'});
  if(req.user!.impersonatedBy)return res.status(403).json({message:'Encerre a visualização atual antes de trocar de perfil.'});
  const role=String(req.params.role).toUpperCase() as Role;
  if(!Object.values(Role).includes(role)||role===Role.ADMIN)return res.status(400).json({message:'Perfil inválido para teste.'});
  const [target,administrator]=await Promise.all([
    prisma.user.findFirst({where:{role,active:true},orderBy:[{createdAt:'asc'},{id:'asc'}],select:{id:true,name:true,email:true,role:true,active:true,tokenVersion:true}}),
    prisma.user.findUnique({where:{id:req.user!.id},select:{tokenVersion:true}}),
  ]);
  if(!target||!administrator)return res.status(404).json({message:`Não há uma conta ativa do perfil ${role} para testar.`});
  const token=signAccessToken(target,{impersonatedBy:req.user!.id,adminTokenVersion:administrator.tokenVersion,expiresIn:'30m'});
  console.info(`Visualização temporária: ADMIN ${req.user!.id} como perfil ${role}`);
  res.json({token,user:{id:target.id,name:target.name,email:target.email,role:target.role,permissions:await permissionsFor(target.role),impersonatedBy:req.user!.id}});
});

app.get('/api/admin/permissions',auth,allow(Role.ADMIN),async(_req,res)=>{
  const roles=[Role.PROFESSOR,Role.APOIO,Role.COORDENADOR,Role.STUDENT];
  const data=await Promise.all(roles.map(async role=>({role,label:ROLE_LABELS[role],editable:true,permissions:await permissionsFor(role)})));
  res.json({catalog:PERMISSION_CATALOG,roles:data,adminFixed:true});
});
app.put('/api/admin/permissions',auth,allow(Role.ADMIN),async(req:AuthRequest,res)=>{
  const parsed=z.object({role:z.enum([Role.PROFESSOR,Role.APOIO,Role.COORDENADOR,Role.STUDENT]),permissions:z.array(z.nativeEnum(PermissionKey)).max(PERMISSION_CATALOG.length)}).refine(value=>new Set(value.permissions).size===value.permissions.length).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:'Perfil ou lista de permissões inválida.'});
  const studentPermissions:PermissionKey[]=[PermissionKey.VIEW_MATERIALS,PermissionKey.VIEW_RESULTS];
  if(parsed.data.role===Role.STUDENT&&parsed.data.permissions.some(permission=>!studentPermissions.includes(permission)))return res.status(400).json({message:'O perfil Aluno só pode consultar materiais e os próprios resultados.'});
  const dependencyError=validatePermissionDependencies(parsed.data.permissions);
  if(dependencyError)return res.status(400).json({message:dependencyError});
  const enabled=new Set(parsed.data.permissions);
  const rows=PERMISSION_CATALOG.map(item=>({role:parsed.data.role,permission:item.key,enabled:enabled.has(item.key),updatedById:req.user!.id,updatedAt:new Date()}));
  await prisma.$transaction([prisma.rolePermission.deleteMany({where:{role:parsed.data.role}}),prisma.rolePermission.createMany({data:rows})]);
  res.json({role:parsed.data.role,permissions:parsed.data.permissions});
});

app.get('/api/users', auth, allow(Role.ADMIN), async (_req,res) => {
  try {
    res.json(await prisma.user.findMany({
      select:{id:true,name:true,email:true,role:true,active:true,createdAt:true,matriculation:true,classId:true},
      orderBy:[{active:'desc'},{name:'asc'}],
    }));
  } catch (error) {
    console.error('Falha ao listar usuários:', error);
    res.status(500).json({message:'Não foi possível carregar os usuários.'});
  }
});
app.post('/api/users', auth, allow(Role.ADMIN), async (req,res) => {
  const parsed=z.object({
    name:z.string().trim().min(2).max(120),
    email:z.string().trim().email().max(254),
    password:z.string().min(1).max(100),
    role:z.nativeEnum(Role),
    matriculation:z.string().trim().min(3).max(30).optional(),
    classId:z.string().optional(),
  }).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:`Informe nome, e-mail, senha com pelo menos ${PASSWORD_MIN_LENGTH} caracteres e perfil.`});
  const policy=validatePassword(parsed.data.password);
  if(!policy.ok)return res.status(400).json({message:policy.message});
  if(parsed.data.role===Role.STUDENT&&(!parsed.data.matriculation||!parsed.data.classId))return res.status(400).json({message:'Para cadastrar um aluno, informe a matrícula e a turma.'});
  if(parsed.data.classId&&!await prisma.academicClass.findUnique({where:{id:parsed.data.classId},select:{id:true}}))return res.status(404).json({message:'Turma não encontrada.'});
  try {
    const {password,email,...fields}=parsed.data;
    const created=await prisma.user.create({
      data:{...fields,email:email.toLowerCase(),passwordHash:await bcrypt.hash(password,12),mustChangePassword:true},
      select:{id:true,name:true,email:true,role:true,active:true,createdAt:true,mustChangePassword:true,matriculation:true,classId:true},
    });
    res.status(201).json(created);
  } catch(error) {
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe um usuário com esse e-mail.'});
    console.error('Falha ao criar usuário:', error);
    res.status(500).json({message:'Não foi possível criar o usuário.'});
  }
});
app.patch('/api/users/:id', auth, allow(Role.ADMIN), async (req:AuthRequest,res) => {
  const parsed=z.object({
    name:z.string().trim().min(2).max(120).optional(),
    email:z.string().trim().email().max(254).optional(),
    password:z.string().min(1).max(100).optional(),
    role:z.nativeEnum(Role).optional(),
    active:z.boolean().optional(),
    matriculation:z.string().trim().min(3).max(30).optional(),
    classId:z.string().nullable().optional(),
  }).refine(data=>Object.keys(data).length>0).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({message:'Nenhuma alteração válida foi informada.'});
  const beforeUpdate=await prisma.user.findUnique({where:{id:req.params.id},select:{id:true,role:true,matriculation:true}});
  if(!beforeUpdate)return res.status(404).json({message:'Usuário não encontrado.'});
  const nextRole=parsed.data.role??beforeUpdate.role;
  if(nextRole===Role.STUDENT&&!(parsed.data.matriculation??beforeUpdate.matriculation))return res.status(400).json({message:'Para usar o perfil de aluno, informe a matrícula.'});
  if(parsed.data.classId&&!await prisma.academicClass.findUnique({where:{id:parsed.data.classId},select:{id:true}}))return res.status(404).json({message:'Turma não encontrada.'});
  if(req.params.id===req.user!.id&&(parsed.data.active===false||(parsed.data.role!==undefined&&parsed.data.role!==Role.ADMIN))) {
    return res.status(400).json({message:'Não é possível desativar ou remover seu próprio perfil de administrador.'});
  }
  if(parsed.data.password){
    const policy=validatePassword(parsed.data.password);
    if(!policy.ok)return res.status(400).json({message:policy.message});
  }
  const {password,email,...fields}=parsed.data;
  try {
    const updated=await prisma.user.update({
      where:{id:req.params.id},
      data:{
        ...fields,
        ...(email?{email:email.toLowerCase()}:{}),
        ...(password?{
          passwordHash:await bcrypt.hash(password,12),
          tokenVersion:{increment:1},
          failedLogins:0,
          lockedUntil:null,
          mustChangePassword:true,
        }:{}),
      },
      select:{id:true,name:true,email:true,role:true,active:true,createdAt:true,mustChangePassword:true,matriculation:true,classId:true},
    });
    res.json(updated);
  } catch(error) {
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe um usuário com esse e-mail.'});
    if((error as {code?:string}).code==='P2025')return res.status(404).json({message:'Usuário não encontrado.'});
    console.error('Falha ao atualizar usuário:', error);
    res.status(500).json({message:'Não foi possível atualizar o usuário.'});
  }
});
app.delete('/api/users/:id',auth,forbidDuringImpersonation,allow(Role.ADMIN),async(req:AuthRequest,res)=>{
  if(req.params.id===req.user!.id)return res.status(400).json({message:'Não é possível excluir o próprio acesso.'});
  const target=await prisma.user.findUnique({where:{id:req.params.id},include:{_count:{select:{contents:true,assessments:true}}}});if(!target)return res.status(404).json({message:'Usuário não encontrado.'});
  if(target._count.contents||target._count.assessments){const disabled=await prisma.user.update({where:{id:target.id},data:{active:false},select:{id:true,name:true,active:true}});return res.json({deleted:false,deactivated:true,user:disabled,message:'A conta foi desativada para preservar materiais e avaliações associados.'});}
  await prisma.user.delete({where:{id:target.id}});return res.json({deleted:true,deactivated:false,message:'Usuário removido.'});
});

app.get('/api/dashboard', auth, requirePermission(PermissionKey.VIEW_DASHBOARD), async (_req,res) => {
  const [courses,subjects,contents,assessments,pending] = await Promise.all([
    prisma.course.count(), prisma.subject.count(), prisma.content.count(), prisma.assessment.count(),
    prisma.assessment.count({where:{status:AssessmentStatus.PENDING_REVIEW}})
  ]);
  res.json({ courses, subjects, contents, assessments, pending });
});
app.get('/api/courses', auth, requireAnyPermission(PermissionKey.VIEW_MATERIALS,PermissionKey.MANAGE_COURSES), async (req,res) => {
  const search=String(req.query.search||'').trim().slice(0,120);
  const include={periods:{orderBy:{label:'asc'} as const},subjects:{orderBy:{name:'asc'} as const,include:{_count:{select:{contents:true,assessments:true}}}}};
  if(req.query.page!==undefined||req.query.search!==undefined){
    const page=Math.max(1,Number.parseInt(String(req.query.page||'1'),10)||1);
    const pageSize=Math.min(10,Math.max(1,Number.parseInt(String(req.query.limit||'10'),10)||10));
    const where:Prisma.CourseWhereInput=search?{name:{contains:search,mode:'insensitive'}}:{};
    const [items,total]=await Promise.all([prisma.course.findMany({where,skip:(page-1)*pageSize,take:pageSize,include,orderBy:{name:'asc'}}),prisma.course.count({where})]);
    return res.json({items,total,page,pageSize,totalPages:Math.ceil(total/pageSize)});
  }
  res.json(await prisma.course.findMany({include,orderBy:{name:'asc'}}));
});
app.post('/api/courses', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120)}).safeParse(req.body); if(!p.success)return res.status(400).json({message:'Nome inválido.'});
  try { res.status(201).json(await prisma.course.create({data:p.data})); } catch { res.status(409).json({message:'Já existe um curso com esse nome.'}); }
});
app.patch('/api/courses/:id', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120)}).safeParse(req.body); if(!p.success)return res.status(400).json({message:'Nome inválido.'});
  try {
    res.json(await prisma.course.update({where:{id:req.params.id},data:{name:p.data.name}}));
  } catch (error) {
    if((error as {code?:string}).code==='P2025')return res.status(404).json({message:'Curso não encontrado.'});
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe um curso com esse nome.'});
    throw error;
  }
});
app.delete('/api/courses/:id', auth, forbidDuringImpersonation, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const course=await prisma.course.findUnique({where:{id:req.params.id},include:{subjects:{include:{_count:{select:{contents:true,assessments:true}}}},_count:{select:{classes:true}}}});
  if(!course)return res.status(404).json({message:'Curso não encontrado.'});
  if(course._count.classes)return res.status(409).json({message:'Este curso possui turmas vinculadas e não pode ser excluído.'});
  if(course.subjects.some(s=>s._count.contents>0||s._count.assessments>0)){
    return res.status(409).json({message:'Este curso possui materiais ou avaliações vinculados e não pode ser excluído.'});
  }
  await prisma.course.delete({where:{id:course.id}});
  res.json({deleted:true,message:'Curso removido.'});
});
app.post('/api/periods', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({label:z.string().trim().min(1).max(60),courseId:z.string()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Informe o rótulo do período e o curso.'});
  const course=await prisma.course.findUnique({where:{id:p.data.courseId},select:{id:true}});
  if(!course)return res.status(404).json({message:'Curso não encontrado.'});
  try {
    res.status(201).json(await prisma.period.create({data:p.data}));
  } catch (error) {
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Este período já existe no curso informado.'});
    throw error;
  }
});
app.patch('/api/periods/:id', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({label:z.string().trim().min(1).max(60)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Rótulo do período inválido.'});
  try {
    res.json(await prisma.period.update({where:{id:req.params.id},data:{label:p.data.label}}));
  } catch (error) {
    if((error as {code?:string}).code==='P2025')return res.status(404).json({message:'Período não encontrado.'});
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe outro período com esse rótulo neste curso.'});
    throw error;
  }
});
app.delete('/api/periods/:id', auth, forbidDuringImpersonation, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const period=await prisma.period.findUnique({where:{id:req.params.id},include:{subjects:{include:{_count:{select:{contents:true,assessments:true}}}},_count:{select:{classes:true}}}});
  if(!period)return res.status(404).json({message:'Período não encontrado.'});
  if(period._count.classes)return res.status(409).json({message:'Este período possui turmas vinculadas e não pode ser removido.'});
  if(period.subjects.some(s=>s._count.contents>0||s._count.assessments>0)){
    return res.status(409).json({message:'Este período possui disciplinas com materiais ou avaliações vinculados.'});
  }
  await prisma.period.delete({where:{id:period.id}});
  res.json({deleted:true,message:'Período removido.'});
});
app.post('/api/periods/:id/disciplines', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({disciplineIds:z.array(z.string()).min(1).max(100)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Selecione ao menos uma disciplina para o período.'});
  const period=await prisma.period.findUnique({where:{id:req.params.id},select:{id:true,courseId:true}});
  if(!period)return res.status(404).json({message:'Período não encontrado.'});
  const ids=[...new Set(p.data.disciplineIds)];
  const disciplines=await prisma.discipline.findMany({where:{id:{in:ids}}});
  if(disciplines.length!==ids.length)return res.status(400).json({message:'Uma ou mais disciplinas não estão cadastradas.'});
  await prisma.$transaction(disciplines.map(discipline=>prisma.subject.upsert({where:{disciplineId_courseId_periodId:{disciplineId:discipline.id,courseId:period.courseId,periodId:period.id}},update:{},create:{name:discipline.name,disciplineId:discipline.id,courseId:period.courseId,periodId:period.id}})));
  res.json({added:disciplines.length});
});
app.get('/api/disciplines', auth, requireAnyPermission(PermissionKey.VIEW_MATERIALS,PermissionKey.MANAGE_COURSES), async (_req,res) => res.json(await prisma.discipline.findMany({orderBy:{name:'asc'},include:{_count:{select:{subjects:true}}}})));
app.post('/api/disciplines', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Nome da disciplina inválido.'});
  try{res.status(201).json(await prisma.discipline.create({data:{name:p.data.name}}));}
  catch(error){if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma disciplina cadastrada com esse nome.'});throw error;}
});
app.patch('/api/disciplines/:id', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Nome da disciplina inválido.'});
  try{const item=await prisma.$transaction(async tx=>{const discipline=await tx.discipline.update({where:{id:req.params.id},data:{name:p.data.name}});await tx.subject.updateMany({where:{disciplineId:discipline.id},data:{name:discipline.name}});return discipline;});res.json(item);}
  catch(error){if((error as {code?:string}).code==='P2025')return res.status(404).json({message:'Disciplina não encontrada.'});if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma disciplina com esse nome.'});throw error;}
});
app.delete('/api/disciplines/:id', auth, forbidDuringImpersonation, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const item=await prisma.discipline.findUnique({where:{id:req.params.id},include:{_count:{select:{subjects:true}}}});
  if(!item)return res.status(404).json({message:'Disciplina não encontrada.'});
  if(item._count.subjects)return res.status(409).json({message:'Esta disciplina está vinculada a cursos e períodos; remova os vínculos antes de excluir o cadastro.'});
  await prisma.discipline.delete({where:{id:item.id}});res.json({deleted:true,message:'Disciplina removida do cadastro.'});
});
app.get('/api/subjects', auth, requireAnyPermission(PermissionKey.VIEW_MATERIALS,PermissionKey.MANAGE_COURSES), async (_req,res) => res.json(await prisma.subject.findMany({include:{course:true,period:true},orderBy:{name:'asc'}})));
app.post('/api/subjects', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120),courseId:z.string(),periodId:z.string()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Dados da disciplina inválidos.'});
  const period=await prisma.period.findUnique({where:{id:p.data.periodId},select:{id:true,courseId:true}});
  if(!period)return res.status(404).json({message:'Período não encontrado.'});
  if(period.courseId!==p.data.courseId)return res.status(400).json({message:'O período informado não pertence ao curso selecionado.'});
  try {
    const subject=await prisma.$transaction(async tx=>{const discipline=await tx.discipline.upsert({where:{name:p.data.name},update:{},create:{name:p.data.name}});return tx.subject.create({data:{...p.data,disciplineId:discipline.id},include:{course:true,period:true}});});
    res.status(201).json(subject);
  } catch (error) {
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma disciplina com esse nome neste curso e período.'});
    throw error;
  }
});
app.patch('/api/subjects/:id', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Nome da disciplina inválido.'});
  try {
    const subject=await prisma.subject.findUnique({where:{id:req.params.id},select:{disciplineId:true}});if(!subject)return res.status(404).json({message:'Disciplina não encontrada.'});
    await prisma.$transaction(async tx=>{await tx.discipline.update({where:{id:subject.disciplineId},data:{name:p.data.name}});await tx.subject.updateMany({where:{disciplineId:subject.disciplineId},data:{name:p.data.name}});});
    res.json(await prisma.subject.findUnique({where:{id:req.params.id}}));
  } catch (error) {
    if((error as {code?:string}).code==='P2025')return res.status(404).json({message:'Disciplina não encontrada.'});
    if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma disciplina com esse nome neste período.'});
    throw error;
  }
});
app.delete('/api/subjects/:id', auth, forbidDuringImpersonation, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const subject=await prisma.subject.findUnique({where:{id:req.params.id},include:{_count:{select:{contents:true,assessments:true,classes:true}}}});
  if(!subject)return res.status(404).json({message:'Disciplina não encontrada.'});
  if(subject._count.classes>0)return res.status(409).json({message:'Esta disciplina pertence a uma ou mais turmas e não pode ser removida.'});
  if(subject._count.contents>0||subject._count.assessments>0){
    return res.status(409).json({message:'Esta disciplina possui materiais ou avaliações vinculados e não pode ser excluída.'});
  }
  await prisma.subject.delete({where:{id:subject.id}});
  res.json({deleted:true,message:'Disciplina removida.'});
});

app.get('/api/classes', auth, requireAnyPermission(PermissionKey.MANAGE_COURSES,PermissionKey.CREATE_ASSESSMENTS,PermissionKey.UPLOAD_SCANS,PermissionKey.VIEW_SUBMISSIONS), async (req,res) => {
  const page=Math.max(1,Number.parseInt(String(req.query.page||'1'),10)||1);
  const pageSize=Math.min(10,Math.max(1,Number.parseInt(String(req.query.limit||'10'),10)||10));
  const search=String(req.query.search||'').trim().slice(0,120);
  const courseId=String(req.query.courseId||'').trim();
  const where:Prisma.AcademicClassWhereInput={
    ...(courseId?{courseId}:{}),
    ...(search?{OR:[{name:{contains:search,mode:'insensitive'}},{course:{name:{contains:search,mode:'insensitive'}}},{period:{label:{contains:search,mode:'insensitive'}}}]}:{}),
  };
  const [items,total]=await Promise.all([prisma.academicClass.findMany({
    where,skip:(page-1)*pageSize,take:pageSize,
    include:{course:true,period:true,subjects:{include:{subject:true}},_count:{select:{students:true,assessments:true}}},
    orderBy:[{course:{name:'asc'}},{period:{label:'asc'}},{name:'asc'}],
  }),prisma.academicClass.count({where})]);
  res.json({items,total,page,pageSize,totalPages:Math.ceil(total/pageSize)});
});
app.post('/api/classes', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(100),courseId:z.string(),periodId:z.string(),subjectIds:z.array(z.string()).min(2).max(20)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Informe nome, curso, período e pelo menos duas disciplinas para a turma.'});
  const uniqueSubjectIds=[...new Set(p.data.subjectIds)];
  if(uniqueSubjectIds.length<2)return res.status(400).json({message:'Selecione pelo menos duas disciplinas diferentes.'});
  const period=await prisma.period.findUnique({where:{id:p.data.periodId},select:{id:true,courseId:true}});
  if(!period||period.courseId!==p.data.courseId)return res.status(400).json({message:'O período escolhido não pertence ao curso informado.'});
  const subjects=await prisma.subject.findMany({where:{id:{in:uniqueSubjectIds},courseId:p.data.courseId,periodId:p.data.periodId},select:{id:true}});
  if(subjects.length!==uniqueSubjectIds.length)return res.status(400).json({message:'As disciplinas precisam pertencer ao curso e período da turma.'});
  try{
    const item=await prisma.academicClass.create({data:{name:p.data.name,courseId:p.data.courseId,periodId:p.data.periodId,subjects:{create:uniqueSubjectIds.map(subjectId=>({subjectId}))}},include:{course:true,period:true,subjects:{include:{subject:true}},_count:{select:{students:true,assessments:true}}}});
    res.status(201).json(item);
  }catch(error){if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma turma com esse nome neste curso e período.'});throw error;}
});
app.delete('/api/classes/:id', auth, forbidDuringImpersonation, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const item=await prisma.academicClass.findUnique({where:{id:req.params.id},include:{_count:{select:{students:true,assessments:true}}}});
  if(!item)return res.status(404).json({message:'Turma não encontrada.'});
  if(item._count.students||item._count.assessments)return res.status(409).json({message:'A turma possui alunos ou avaliações vinculados e não pode ser removida.'});
  await prisma.academicClass.delete({where:{id:item.id}});
  res.json({deleted:true,message:'Turma removida.'});
});
app.get('/api/students', auth, requireAnyPermission(PermissionKey.MANAGE_COURSES,PermissionKey.UPLOAD_SCANS,PermissionKey.VIEW_SUBMISSIONS), async (req,res) => {
  const page=Math.max(1,Number.parseInt(String(req.query.page||'1'),10)||1);
  const pageSize=Math.min(10,Math.max(1,Number.parseInt(String(req.query.limit||'10'),10)||10));
  const search=String(req.query.search||'').trim().slice(0,120);
  const classId=String(req.query.classId||'').trim();
  const courseId=String(req.query.courseId||'').trim();
  const where:Prisma.UserWhereInput={role:Role.STUDENT,active:true,matriculation:{not:null},...(classId?{classId}:{}),...(courseId?{academicClass:{is:{courseId}}}:{}),...(search?{OR:[{name:{contains:search,mode:'insensitive'}},{email:{contains:search,mode:'insensitive'}},{matriculation:{contains:search,mode:'insensitive'}}]}:{})};
  const [items,total]=await Promise.all([prisma.user.findMany({where,skip:(page-1)*pageSize,take:pageSize,select:{id:true,name:true,email:true,matriculation:true,classId:true,academicClass:{select:{id:true,name:true,course:{select:{name:true}},period:{select:{label:true}}}}},orderBy:{name:'asc'}}),prisma.user.count({where})]);
  res.json({items,total,page,pageSize,totalPages:Math.ceil(total/pageSize)});
});
app.post('/api/students', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120),email:z.string().trim().email().max(254),password:z.string().min(1).max(100),matriculation:z.string().trim().min(3).max(30),classId:z.string()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Informe nome, e-mail, senha inicial, matrícula e turma.'});
  const policy=validatePassword(p.data.password);if(!policy.ok)return res.status(400).json({message:policy.message});
  const academicClass=await prisma.academicClass.findUnique({where:{id:p.data.classId},select:{id:true}});if(!academicClass)return res.status(404).json({message:'Turma não encontrada.'});
  try{
    const student=await prisma.user.create({data:{name:p.data.name,email:p.data.email.toLowerCase(),passwordHash:await bcrypt.hash(p.data.password,12),role:Role.STUDENT,matriculation:p.data.matriculation,classId:p.data.classId,mustChangePassword:true},select:{id:true,name:true,email:true,matriculation:true,classId:true,active:true,academicClass:{select:{id:true,name:true}}}});
    res.status(201).json(student);
  }catch(error){if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma conta com esse e-mail ou número de matrícula.'});throw error;}
});
app.patch('/api/students/:id', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({name:z.string().trim().min(2).max(120).optional(),email:z.string().trim().email().max(254).optional(),matriculation:z.string().trim().min(3).max(30).optional(),classId:z.string().optional(),active:z.boolean().optional()}).refine(data=>Object.keys(data).length>0).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Informe pelo menos uma alteração válida.'});
  const existing=await prisma.user.findUnique({where:{id:req.params.id},select:{id:true,role:true}});if(!existing||existing.role!==Role.STUDENT)return res.status(404).json({message:'Aluno não encontrado.'});
  if(p.data.classId&&!await prisma.academicClass.findUnique({where:{id:p.data.classId},select:{id:true}}))return res.status(404).json({message:'Turma não encontrada.'});
  try{res.json(await prisma.user.update({where:{id:existing.id},data:{...p.data,...(p.data.email?{email:p.data.email.toLowerCase()}:{})},select:{id:true,name:true,email:true,matriculation:true,classId:true,active:true,academicClass:{select:{id:true,name:true}}}}));}
  catch(error){if((error as {code?:string}).code==='P2002')return res.status(409).json({message:'Já existe uma conta com esse e-mail ou número de matrícula.'});throw error;}
});
app.delete('/api/students/:id', auth, forbidDuringImpersonation, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const student=await prisma.user.findUnique({where:{id:req.params.id},select:{id:true,role:true}});if(!student||student.role!==Role.STUDENT)return res.status(404).json({message:'Aluno não encontrado.'});
  await prisma.user.update({where:{id:student.id},data:{active:false,tokenVersion:{increment:1}}});
  res.json({deleted:false,deactivated:true,message:'Acesso do aluno desativado; histórico acadêmico preservado.'});
});
app.post('/api/courses/import-csv', auth, requirePermission(PermissionKey.MANAGE_COURSES), async (req,res) => {
  const p=z.object({csv:z.string().trim().min(3).max(500_000)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Informe o conteúdo CSV no formato curso;periodo;disciplina.'});
  const lines=p.data.csv.replace(/\r/g,'\n').split('\n').map(l=>l.trim()).filter(Boolean);
  const rows:{course:string;period:string;subject:string}[]=[];
  for(let idx=0;idx<lines.length;idx++){
    const delimiter=lines[idx].includes(';')?';':',';
    const parts=lines[idx].split(delimiter).map(cell=>cell.trim().replace(/^"|"$/g,''));
    if(idx===0&&parts[0]?.toLowerCase()==='curso'&&parts[2]?.toLowerCase().startsWith('disciplina'))continue;
    if(parts.length<3||!parts[0]||!parts[1]||!parts[2]){
      return res.status(400).json({message:`Linha ${idx+1} inválida no CSV. Use o formato curso;periodo;disciplina.`});
    }
    rows.push({course:parts[0],period:parts[1],subject:parts[2]});
  }
  if(!rows.length)return res.status(400).json({message:'Nenhuma linha válida encontrada para importação.'});
  await prisma.$transaction(async tx=>{
    for(const row of rows){
      const course=await tx.course.upsert({where:{name:row.course},update:{},create:{name:row.course}});
      const period=await tx.period.upsert({where:{label_courseId:{label:row.period,courseId:course.id}},update:{},create:{label:row.period,courseId:course.id}});
      const discipline=await tx.discipline.upsert({where:{name:row.subject},update:{},create:{name:row.subject}});
      await tx.subject.upsert({where:{disciplineId_courseId_periodId:{disciplineId:discipline.id,courseId:course.id,periodId:period.id}},update:{},create:{name:discipline.name,disciplineId:discipline.id,courseId:course.id,periodId:period.id}});
    }
  });
  res.status(201).json({importedRows:rows.length,message:`${rows.length} disciplina(s) processada(s) com sucesso.`});
});
app.get('/api/contents', auth, requirePermission(PermissionKey.VIEW_MATERIALS), async (req:AuthRequest,res) => {
  const where:Prisma.ContentWhereInput={};
  if(req.user!.role===Role.PROFESSOR)where.professorId=req.user!.id;
  if(req.user!.role===Role.STUDENT){
    const student=await prisma.user.findUnique({where:{id:req.user!.id},select:{classId:true}});
    const classSubjects=student?.classId?await prisma.classSubject.findMany({where:{classId:student.classId},select:{subjectId:true}}):[];
    where.subjectId={in:classSubjects.map(link=>link.subjectId)};
  }
  const items=await prisma.content.findMany({where,include:{subject:{include:{course:true,period:true}},professor:{select:{name:true}}},orderBy:{createdAt:'desc'}});
  res.json(items.map(({filePath,...item})=>({...item,hasFile:Boolean(filePath)})));
});
app.get('/api/contents/:id/file',auth,requirePermission(PermissionKey.VIEW_MATERIALS),async(req:AuthRequest,res)=>{
  const item=await prisma.content.findUnique({where:{id:req.params.id}});
  if(!item?.filePath)return res.status(404).json({message:'Este material não tem arquivo disponível.'});
  if(req.user!.role===Role.PROFESSOR&&item.professorId!==req.user!.id)return res.status(403).json({message:'Acesso negado.'});
  if(req.user!.role===Role.STUDENT){const enrollment=await prisma.user.findUnique({where:{id:req.user!.id},select:{classId:true}});const allowed=enrollment?.classId?await prisma.classSubject.findFirst({where:{classId:enrollment.classId,subjectId:item.subjectId},select:{classId:true}}):null;if(!allowed)return res.status(403).json({message:'Este material não pertence à sua turma.'});}
  const safeFile=resolveUploadPath(item.filePath);
  if(!safeFile)return res.status(404).json({message:'Arquivo do material não encontrado.'});
  const rawName=path.basename(item.fileName||'material').replace(/[\r\n]/g,' ');
  const asciiName=rawName.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7E]/g,'_').replace(/["\\]/g,'_');
  const encodedName=encodeURIComponent(rawName);
  res.type(item.mimeType||'application/octet-stream').setHeader('Content-Disposition',`inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`);
  res.sendFile(safeFile,error=>{if(error&&!res.headersSent)res.status(404).json({message:'Arquivo do material não encontrado.'});});
});
app.delete('/api/contents/:id',auth,forbidDuringImpersonation,requirePermission(PermissionKey.MANAGE_MATERIALS),async(req:AuthRequest,res)=>{
  const item=await prisma.content.findUnique({where:{id:req.params.id}});
  if(!item)return res.status(404).json({message:'Material não encontrado.'});
  if(req.user!.role===Role.PROFESSOR&&item.professorId!==req.user!.id)return res.status(403).json({message:'Você só pode remover materiais cadastrados por você.'});
  await prisma.content.delete({where:{id:item.id}});
  const safeFile=item.filePath?resolveUploadPath(item.filePath):null;
  if(safeFile)await fs.promises.unlink(safeFile).catch(error=>{if((error as NodeJS.ErrnoException).code!=='ENOENT')console.error('Não foi possível remover o arquivo do material:',error);});
  res.json({deleted:true,message:'Material removido.'});
});
app.post('/api/contents', auth, requirePermission(PermissionKey.MANAGE_MATERIALS), upload.single('file') as unknown as express.RequestHandler, async (req:AuthRequest,res) => {
  const p=z.object({title:z.string().min(2),description:z.string().optional(),subjectId:z.string()}).safeParse(req.body);
  if(!p.success){await unlinkQuietly(req.file?.path);return res.status(400).json({message:'Título e disciplina são obrigatórios.'});}
  const subjectExists=await prisma.subject.findUnique({where:{id:p.data.subjectId},select:{id:true}});
  if(!subjectExists){await unlinkQuietly(req.file?.path);return res.status(404).json({message:'Disciplina não encontrada.'});}
  let extractedText:string|undefined; let extractionStatus:'PENDING'|'PROCESSED'|'FAILED'='PENDING'; let extractionError:string|undefined;
  if(req.file)try { extractedText=await extractDocumentText(req.file.path); extractionStatus=extractedText?'PROCESSED':'FAILED'; if(!extractedText)extractionError='Nenhum texto foi encontrado no documento.'; }
  catch(error){ extractionStatus='FAILED'; extractionError=error instanceof Error?error.message:'Falha ao extrair texto'; }
  const item=await prisma.content.create({data:{...p.data,professorId:req.user!.id,fileName:req.file?.originalname,filePath:req.file?.filename,mimeType:req.file?.mimetype,...(req.file?{extractedText,extractionStatus,extractionError,extractedAt:extractedText?new Date():undefined}:{})}});
  res.status(201).json(item);
});
app.get('/api/assessments', auth, requirePermission(PermissionKey.VIEW_ASSESSMENTS), async (req:AuthRequest,res) => {
  const [items,canSeeAnswerKey]=await Promise.all([
    prisma.assessment.findMany({include:{subject:{include:{course:true,period:true}},academicClass:{select:{id:true,name:true}},questions:{include:{options:true},orderBy:{position:'asc'}},professor:{select:{name:true}}},orderBy:{createdAt:'desc'}}),
    userHasPermission(req.user!.role,PermissionKey.VIEW_ANSWER_KEY),
  ]);
  res.json(serializeMoney(items.map(item=>({...item,questions:item.questions.map(question=>sanitizeQuestion(question,canSeeAnswerKey))}))));
});
app.delete('/api/assessments/:id',auth,forbidDuringImpersonation,allow(Role.ADMIN),async(req,res)=>{
  const item=await prisma.assessment.findUnique({where:{id:req.params.id},include:{_count:{select:{submissions:true}}}});
  if(!item)return res.status(404).json({message:'Avaliação não encontrada.'});
  if(item._count.submissions>0)return res.status(409).json({message:'Esta avaliação já tem provas digitalizadas. Remova ou arquive os registros vinculados antes de qualquer exclusão.'});
  await prisma.assessment.delete({where:{id:item.id}});
  res.json({deleted:true,message:'Avaliação removida.'});
});
const assessmentPayloadSchema = z.object({
  title: z.string().trim().min(3),
  subjectId: z.string(),
  classId: z.string().optional(),
  semester: z.string().trim().min(1),
  year: z.coerce.number().int(),
  status: z.enum([AssessmentStatus.DRAFT, AssessmentStatus.PENDING_REVIEW]).default(AssessmentStatus.PENDING_REVIEW),
  questions: z.array(z.object({
    statement: z.string().trim().min(5),
    type: z.nativeEnum(QuestionType),
    points: z.number().positive(),
    answerKey: z.string().optional(),
    rubric: z.string().optional(),
    options: z.array(z.object({ text: z.string(), isCorrect: z.boolean() })).optional(),
  })).min(1),
});

app.post('/api/assessments', auth, requirePermission(PermissionKey.CREATE_ASSESSMENTS), async (req:AuthRequest,res) => {
  const p=assessmentPayloadSchema.safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Revise os dados e inclua pelo menos uma questão.'});
  const {questions,status,...data}=p.data;
  if(data.classId){const group=await prisma.academicClass.findUnique({where:{id:data.classId},include:{subjects:{select:{subjectId:true}}}});if(!group)return res.status(404).json({message:'Turma não encontrada.'});if(!group.subjects.some(item=>item.subjectId===data.subjectId))return res.status(400).json({message:'A disciplina selecionada não pertence à turma.'});}
  const sources=await prisma.content.findMany({where:{subjectId:data.subjectId,extractedText:{not:null},...(req.user!.role===Role.PROFESSOR?{professorId:req.user!.id}:{})},select:{id:true}});
  const assessment=await prisma.assessment.create({data:{...data,professorId:req.user!.id,status,sourceContents:{connect:sources.map(source=>({id:source.id}))},questions:{create:questions.map((q,position)=>({statement:q.statement,type:q.type,points:q.points,position,answerKey:q.answerKey,rubric:q.rubric,options:{create:(q.options||[]).map((option,index)=>({...option,label:String.fromCharCode(65+index)}))}}))}},include:{questions:{include:{options:true},orderBy:{position:'asc'}},subject:true,sourceContents:{select:{id:true,title:true}}}});
  res.status(201).json(serializeMoney(assessment));
});

app.put('/api/assessments/:id', auth, requirePermission(PermissionKey.CREATE_ASSESSMENTS), async (req:AuthRequest,res) => {
  const p=assessmentPayloadSchema.safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Revise os dados e inclua pelo menos uma questão.'});
  const existing=await prisma.assessment.findUnique({where:{id:req.params.id},include:{_count:{select:{submissions:true}}}});
  if(!existing)return res.status(404).json({message:'Avaliação não encontrada.'});
  if(existing._count.submissions>0)return res.status(409).json({message:'Esta avaliação já possui provas digitalizadas e não pode ser editada.'});
  if(existing.status!==AssessmentStatus.DRAFT&&existing.status!==AssessmentStatus.PENDING_REVIEW){
    return res.status(409).json({message:'Apenas avaliações em rascunho ou aguardando revisão podem ser editadas.'});
  }
  if(req.user!.role!==Role.ADMIN&&req.user!.role!==Role.COORDENADOR&&existing.professorId!==req.user!.id){
    return res.status(403).json({message:'Você só pode editar avaliações cadastradas por você.'});
  }
  const subjectExists=await prisma.subject.findUnique({where:{id:p.data.subjectId},select:{id:true}});
  if(!subjectExists)return res.status(404).json({message:'Disciplina não encontrada.'});
  if(p.data.classId){const group=await prisma.academicClass.findUnique({where:{id:p.data.classId},include:{subjects:{select:{subjectId:true}}}});if(!group)return res.status(404).json({message:'Turma não encontrada.'});if(!group.subjects.some(item=>item.subjectId===p.data.subjectId))return res.status(400).json({message:'A disciplina selecionada não pertence à turma.'});}
  const {questions,status,...data}=p.data;
  const sources=await prisma.content.findMany({where:{subjectId:data.subjectId,extractedText:{not:null},...(req.user!.role===Role.PROFESSOR?{professorId:existing.professorId}:{})},select:{id:true}});
  const updated=await prisma.$transaction(async tx=>{
    await tx.question.deleteMany({where:{assessmentId:existing.id}});
    return tx.assessment.update({
      where:{id:existing.id},
      data:{
        ...data,
        status,
        sourceContents:{set:sources.map(source=>({id:source.id}))},
        questions:{
          create:questions.map((q,position)=>({
            statement:q.statement,
            type:q.type,
            points:q.points,
            position,
            answerKey:q.answerKey,
            rubric:q.rubric,
            options:{create:(q.options||[]).map((option,index)=>({...option,label:String.fromCharCode(65+index)}))},
          })),
        },
      },
      include:{questions:{include:{options:true},orderBy:{position:'asc'}},subject:true,sourceContents:{select:{id:true,title:true}}},
    });
  });
  res.json(serializeMoney(updated));
});
app.post('/api/assessments/import',auth,requirePermission(PermissionKey.CREATE_ASSESSMENTS),upload.single('file') as unknown as express.RequestHandler,async(req:AuthRequest,res)=>{
  if(!req.file)return res.status(400).json({message:'Selecione um arquivo PDF, DOCX ou PPTX para importar.'});
  try{
    const text=await extractDocumentText(req.file.path,config.localOcrEnabled);
    const questions=parseAssessmentText(text);
    if(!questions.length)return res.status(422).json({message:'Não encontrei questões nesse arquivo. Use questões numeradas (1., 2.) e alternativas no formato A), B), C) e D).'});
    res.json({fileName:req.file.originalname,questions});
  }catch(error){
    console.error('Falha ao importar avaliação:',error);
    res.status(422).json({message:'Não consegui ler esse arquivo. Verifique se ele está íntegro e contém texto legível.'});
  }finally{
    await fs.promises.unlink(req.file.path).catch(error=>{if((error as NodeJS.ErrnoException).code!=='ENOENT')console.error('Não foi possível limpar o arquivo importado:',error);});
  }
});
app.post('/api/assessments/generate', auth, requirePermission(PermissionKey.CREATE_ASSESSMENTS), requirePermission(PermissionKey.USE_AI), async (req:AuthRequest,res) => {
  const p=z.object({title:z.string().trim().min(3).max(150),subjectId:z.string(),classId:z.string().optional(),semester:z.string().min(1).max(20),year:z.number().int().min(2000).max(2200),objectiveCount:z.number().int().min(0).max(30),essayCount:z.number().int().min(0).max(30)}).refine(value=>value.objectiveCount+value.essayCount>0&&value.objectiveCount+value.essayCount<=30).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Informe título, disciplina, semestre, ano e uma quantidade válida de questões (1 a 30).'});
  const provider=config.aiProvider;if(provider==='none')return res.status(503).json({message:'Geração automática desativada. Nenhum material é enviado externamente enquanto AI_PROVIDER=none.'});
  if(provider!=='openai')return res.status(400).json({message:'Provedor não suportado. Opções nesta versão: none ou openai.'});
  const apiKey=config.openAiApiKey;const model=config.aiModel;if(!apiKey||!model)return res.status(503).json({message:'Configure OPENAI_API_KEY e AI_MODEL em server/.env para habilitar geração externa.'});
  const subject=await prisma.subject.findUnique({where:{id:p.data.subjectId},include:{course:true,period:true}});if(!subject)return res.status(404).json({message:'Disciplina não encontrada.'});
  if(p.data.classId){const group=await prisma.academicClass.findUnique({where:{id:p.data.classId},include:{subjects:{select:{subjectId:true}}}});if(!group)return res.status(404).json({message:'Turma não encontrada.'});if(!group.subjects.some(item=>item.subjectId===subject.id))return res.status(400).json({message:'A disciplina selecionada não pertence à turma.'});}
  const sourceRecords=await prisma.content.findMany({where:{subjectId:subject.id,extractedText:{not:null},...(req.user!.role===Role.PROFESSOR?{professorId:req.user!.id}:{})},orderBy:{createdAt:'desc'},take:20,select:{id:true,title:true,extractedText:true}});
  if(!sourceRecords.length)return res.status(400).json({message:'Cadastre materiais com texto extraído para esta disciplina antes de gerar uma avaliação.'});
  let remaining=120_000;const sources=sourceRecords.map(source=>{const text=(source.extractedText||'').slice(0,remaining);remaining-=text.length;return {id:source.id,title:source.title,text};}).filter(source=>source.text.length>0);
  try{
    const questions=await generateQuestionsFromMaterials({model,apiKey,title:p.data.title,semester:p.data.semester,course:subject.course.name,subject:subject.name,objectiveCount:p.data.objectiveCount,essayCount:p.data.essayCount,sources});
    const assessment=await prisma.assessment.create({data:{title:p.data.title,subjectId:subject.id,classId:p.data.classId,semester:p.data.semester,year:p.data.year,professorId:req.user!.id,status:AssessmentStatus.PENDING_REVIEW,generationProvider:provider,generationModel:model,sourceContents:{connect:sources.map(source=>({id:source.id}))},questions:{create:questions.map((question,position)=>({statement:question.statement,type:question.type,points:question.points,position,answerKey:question.answerKey||undefined,rubric:question.rubric||undefined,options:{create:question.options}}))}},include:{questions:{include:{options:true}},subject:true,sourceContents:{select:{id:true,title:true}}}});
    return res.status(201).json(serializeMoney(assessment));
  }catch(error){console.error('Falha na geração assistida:',error);return res.status(502).json({message:error instanceof Error?error.message:'Não foi possível gerar a avaliação. Revise o material ou a configuração do provedor.'});}
});
app.patch('/api/assessments/:id/status', auth, async (req:AuthRequest,res) => {
  const p=z.object({status:z.nativeEnum(AssessmentStatus),reviewNotes:z.string().trim().max(2000).optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Status ou observações de revisão inválidos.'});
  const current=await prisma.assessment.findUnique({where:{id:req.params.id}});
  if(!current)return res.status(404).json({message:'Avaliação não encontrada.'});
  const requiredPermission=requiredPermissionForTransition(current.status,p.data.status);
  if(!requiredPermission)return res.status(409).json({message:'Esta mudança de etapa não é permitida.'});
  if(!await userHasPermission(req.user!.role,requiredPermission))return res.status(403).json({message:'Seu perfil não tem permissão para esta mudança de etapa.'});
  if(current.status===AssessmentStatus.DRAFT&&p.data.status===AssessmentStatus.PENDING_REVIEW&&req.user!.role!==Role.ADMIN&&req.user!.role!==Role.COORDENADOR&&current.professorId!==req.user!.id){
    return res.status(403).json({message:'Apenas o autor da avaliação pode enviá-la para revisão.'});
  }
  if(current.status===AssessmentStatus.PENDING_REVIEW&&p.data.status===AssessmentStatus.DRAFT&&!p.data.reviewNotes){
    return res.status(400).json({message:'Informe as observações de revisão ao devolver a avaliação para rascunho.'});
  }
  if(p.data.status===AssessmentStatus.APPROVED&&req.user!.role!==Role.ADMIN&&current.professorId===req.user!.id){
    const settings=await prisma.systemSetting.findUnique({where:{id:'main'},select:{requireIndependentReview:true}});
    if(settings?.requireIndependentReview??true){
      return res.status(403).json({message:'A aprovação exige revisão independente por outra pessoa (coordenação ou outro docente).'});
    }
  }
  const isReviewAction=current.status===AssessmentStatus.PENDING_REVIEW&&(p.data.status===AssessmentStatus.APPROVED||p.data.status===AssessmentStatus.DRAFT);
  res.json(await prisma.assessment.update({
    where:{id:req.params.id},
    data:{
      status:p.data.status,
      ...(p.data.reviewNotes!==undefined?{reviewNotes:p.data.reviewNotes||null}:{}),
      ...(isReviewAction?{reviewedById:req.user!.id,reviewedAt:new Date()}:{}),
    },
  }));
});
app.get('/api/assessments/:id/download',auth,requirePermission(PermissionKey.DOWNLOAD_ASSESSMENTS),async(req:AuthRequest,res)=>{
  const item=await prisma.assessment.findUnique({where:{id:req.params.id},include:{subject:{include:{course:true,period:true}},academicClass:true,questions:{include:{options:true},orderBy:{position:'asc'}}}});
  if(!item)return res.status(404).json({message:'Avaliação não encontrada.'});
  if(req.user!.role===Role.APOIO&&!new Set<string>([AssessmentStatus.APPROVED,AssessmentStatus.SENT_TO_SUPPORT,AssessmentStatus.COMPLETED]).has(item.status))return res.status(403).json({message:'A prova só fica disponível ao apoio após aprovação.'});
  res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="avaliacao-${item.id}.pdf"`);
  const doc=new PDFDocument({margin:48});doc.pipe(res);doc.fontSize(18).text('UNIVC · PIAA',{align:'center'}).moveDown();doc.fontSize(16).text(item.title,{align:'center'});doc.moveDown();doc.fontSize(10).text(`Curso: ${item.subject.course.name}  |  Período: ${item.subject.period.label}  |  Turma: ${item.academicClass?.name||'—'}  |  Disciplina: ${item.subject.name}`);doc.text(`Semestre: ${item.semester}/${item.year}`);doc.moveDown();
  item.questions.forEach((q,i)=>{doc.fontSize(12).text(`${i+1}. (${q.points} pontos) ${q.statement}`,{continued:false});if(q.type==='OBJECTIVE')q.options.forEach((o,j)=>doc.fontSize(10).text(`   ${o.label||String.fromCharCode(65+j)}) ${o.text}`));else doc.fontSize(10).text('\n________________________________________________________________________________\n\n________________________________________________________________________________\n\n________________________________________________________________________________');doc.moveDown();});doc.end();
});
app.post('/api/assessments/:id/submissions', auth, requirePermission(PermissionKey.UPLOAD_SCANS), scanUpload.single('file') as unknown as express.RequestHandler, async (req:AuthRequest,res) => {
  if(!req.file)return res.status(400).json({message:'Envie o arquivo digitalizado (PDF).'});
  const p=z.object({
    studentCode:z.string().trim().min(1),
    studentName:z.string().trim().optional(),
    replaceExisting:z.union([z.boolean(),z.enum(['true','false'])]).optional().transform(v=>v===true||v==='true'),
  }).safeParse(req.body);
  if(!p.success){await unlinkQuietly(req.file.path);return res.status(400).json({message:'Identificação do aluno obrigatória.'});}
  const exam=await prisma.assessment.findUnique({where:{id:req.params.id},include:{questions:{include:{options:true},orderBy:{position:'asc'}}}});
  if(!exam){await unlinkQuietly(req.file.path);return res.status(404).json({message:'Avaliação não encontrada.'});}
  if(req.user!.role===Role.APOIO&&!new Set<string>([AssessmentStatus.SENT_TO_SUPPORT,AssessmentStatus.COMPLETED]).has(exam.status)){await unlinkQuietly(req.file.path);return res.status(403).json({message:'A prova precisa estar encaminhada ao apoio.'});}
  const enrolledStudent=await prisma.user.findFirst({where:{role:Role.STUDENT,active:true,matriculation:p.data.studentCode,...(exam.classId?{classId:exam.classId}:{})},select:{id:true,name:true}});
  if(!enrolledStudent){await unlinkQuietly(req.file.path);return res.status(400).json({message:exam.classId?'Selecione um aluno matriculado nesta turma.':'Selecione um aluno cadastrado no sistema.'});}
  const existingSubmission=await prisma.submission.findUnique({where:{assessmentId_studentCode:{assessmentId:req.params.id,studentCode:p.data.studentCode}}});
  if(existingSubmission&&!p.data.replaceExisting){
    await unlinkQuietly(req.file.path);
    return res.status(409).json({message:'Já existe uma prova deste aluno nesta avaliação. Marque "Substituir digitalização existente" ou remova a anterior.'});
  }
  if(existingSubmission&&p.data.replaceExisting){
    if(req.user!.impersonatedBy){await unlinkQuietly(req.file.path);return res.status(403).json({message:'Substituição de digitalização bloqueada durante visualização temporária.'});}
    if(existingSubmission.status==='GRADED'&&req.user!.role!==Role.ADMIN){
      await unlinkQuietly(req.file.path);
      return res.status(409).json({message:'Esta digitalização já foi corrigida e fechada; apenas um administrador pode substituí-la.'});
    }
  }
  let transcriptionText:string|null=null;let status:'OCR_REVIEW'|'NEEDS_REVIEW'='NEEDS_REVIEW';let engine='local-ocr-tesseract-por';
  const settings=await prisma.systemSetting.findUnique({where:{id:'main'},select:{localOcrEnabled:true}});
  try{transcriptionText=await extractDocumentText(req.file.path,settings?.localOcrEnabled??config.localOcrEnabled);if(transcriptionText)status='OCR_REVIEW';}catch(error){console.error('Falha no OCR local:',error);engine='local-ocr-failed';}
  const segmentedAnswers=transcriptionText?segmentAnswersByQuestion(transcriptionText,exam.questions):{};
  try {
    const submission=await prisma.$transaction(async tx=>{
      if(existingSubmission)await tx.submission.delete({where:{id:existingSubmission.id}});
      return tx.submission.create({
        data:{
          studentCode:p.data.studentCode,
          studentName:enrolledStudent.name,
          filePath:req.file!.filename,
          fileName:req.file!.originalname,
          mimeType:req.file!.mimetype,
          assessmentId:req.params.id,
          transcriptionText,
          status,
          processingEngine:engine,
          processedAt:new Date(),
          answers:{
            create:exam.questions.map(question=>{
              const answerText=segmentedAnswers[question.id]||undefined;
              const autoObjective=question.type===QuestionType.OBJECTIVE?evaluateObjectiveAnswer(answerText,question):null;
              return {
                questionId:question.id,
                transcribedText:answerText,
                selectedOptionLabel:autoObjective?.selectedOptionLabel||undefined,
                suggestedScore:autoObjective?.suggestedScore??undefined,
                feedback:autoObjective?.feedback||undefined,
                needsHumanReview:true,
              };
            }),
          },
        },
        include:{answers:true},
      });
    });
    if(existingSubmission){
      const oldSafeFile=resolveUploadPath(existingSubmission.filePath);
      if(oldSafeFile)await unlinkQuietly(oldSafeFile);
    }
    res.status(201).json(serializeMoney(submission));
  } catch (error) {
    await unlinkQuietly(req.file.path);
    if((error as {code?:string}).code==='P2002'){
      return res.status(409).json({message:'Já existe uma prova deste aluno nesta avaliação.'});
    }
    throw error;
  }
});
app.get('/api/student/results',auth,allow(Role.STUDENT),requirePermission(PermissionKey.VIEW_RESULTS),async(req:AuthRequest,res)=>{
  const student=await prisma.user.findUnique({where:{id:req.user!.id},select:{matriculation:true}});
  if(!student?.matriculation)return res.json([]);
  const submissions=await prisma.submission.findMany({where:{studentCode:student.matriculation,status:'GRADED'},include:{assessment:{include:{subject:{select:{name:true}},questions:{select:{id:true,position:true,statement:true,points:true}}}},answers:{select:{questionId:true,awardedScore:true}}},orderBy:{createdAt:'desc'}});
  res.json(serializeMoney(submissions.map(sub=>({id:sub.id,title:sub.assessment.title,subject:sub.assessment.subject.name,semester:sub.assessment.semester,year:sub.assessment.year,totalScore:sub.totalScore,questions:sub.assessment.questions.sort((a,b)=>a.position-b.position).map(question=>({id:question.id,position:question.position,statement:question.statement,points:question.points,score:sub.answers.find(answer=>answer.questionId===question.id)?.awardedScore??null}))}))));
});

app.get('/api/submissions', auth, requirePermission(PermissionKey.VIEW_SUBMISSIONS), async (req:AuthRequest,res) => {
  const [items,canSeeAnswerKey]=await Promise.all([
    prisma.submission.findMany({include:{assessment:{include:{subject:true,questions:{include:{options:true},orderBy:{position:'asc'}}}},answers:{include:{question:{include:{options:true}},gradeChanges:{include:{changedBy:{select:{name:true}}},orderBy:{createdAt:'desc'}}}}},orderBy:{createdAt:'desc'}}),
    userHasPermission(req.user!.role,PermissionKey.VIEW_ANSWER_KEY),
  ]);
  res.json(serializeMoney(items.map(item=>({...item,assessment:{...item.assessment,questions:item.assessment.questions.map(q=>sanitizeQuestion(q,canSeeAnswerKey))},answers:item.answers.map(answer=>({...(canSeeAnswerKey?answer:{...answer,suggestedScore:null,feedback:null,gradeChanges:[]}),question:sanitizeQuestion(answer.question,canSeeAnswerKey)}))}))));
});
app.delete('/api/submissions/:id',auth,forbidDuringImpersonation,allow(Role.ADMIN),async(req,res)=>{
  const item=await prisma.submission.findUnique({where:{id:req.params.id},select:{id:true,filePath:true}});
  if(!item)return res.status(404).json({message:'Prova digitalizada não encontrada.'});
  await prisma.submission.delete({where:{id:item.id}});
  const safeFile=resolveUploadPath(item.filePath);
  if(safeFile)await fs.promises.unlink(safeFile).catch(error=>{if((error as NodeJS.ErrnoException).code!=='ENOENT')console.error('Não foi possível remover o arquivo da prova:',error);});
  res.json({deleted:true,message:'Prova digitalizada e respostas associadas removidas.'});
});
app.get('/api/submissions/:id/scan',auth,requirePermission(PermissionKey.VIEW_SUBMISSIONS),async(req:AuthRequest,res)=>{const sub=await prisma.submission.findUnique({where:{id:req.params.id}});if(!sub)return res.status(404).json({message:'Digitalização não encontrada.'});const safeFile=resolveUploadPath(sub.filePath);if(!safeFile)return res.status(404).json({message:'Arquivo da digitalização não encontrado.'});res.type(sub.mimeType||'application/pdf').sendFile(safeFile,error=>{if(error&&!res.headersSent)res.status(404).json({message:'Arquivo da digitalização não encontrado.'});});});
app.post('/api/submissions/:id/ai-suggestions',auth,requirePermission(PermissionKey.REVIEW_ANSWERS),requirePermission(PermissionKey.USE_AI),async(req:AuthRequest,res)=>{
  const sub=await prisma.submission.findUnique({where:{id:req.params.id},include:{assessment:{include:{professor:true}},answers:{include:{question:{include:{options:true}}}}}});if(!sub)return res.status(404).json({message:'Digitalização não encontrada.'});if(sub.status==='GRADED')return res.status(409).json({message:'A avaliação já foi corrigida e finalizada.'});
  const provider=config.aiProvider;if(provider==='none')return res.status(503).json({message:'Sugestões de IA estão desativadas. Nenhuma resposta foi enviada externamente.'});if(provider!=='openai')return res.status(400).json({message:'Provedor não suportado.'});const apiKey=config.openAiApiKey;const model=config.aiModel;if(!apiKey||!model)return res.status(503).json({message:'Configure OPENAI_API_KEY e AI_MODEL no servidor.'});
  const unanswered=sub.answers.filter(answer=>!answer.transcribedText?.trim());if(unanswered.length)return res.status(400).json({message:'Transcreva as respostas por questão antes de solicitar sugestões de correção.'});
  try{
    console.info(`[ai-suggestions] user=${req.user!.id} submission=${sub.id} answers=${sub.answers.length} at=${new Date().toISOString()}`);
    const suggestions=await suggestAnswerGrades({model,apiKey,answers:sub.answers.map(answer=>({id:answer.id,statement:answer.question.statement,type:answer.question.type,points:toMoney(answer.question.points)??0,answerKey:answer.question.answerKey,rubric:answer.question.rubric,options:answer.question.options.map(option=>({label:option.label,text:option.text})),transcribedText:maskStudentPii(answer.transcribedText||'',{studentName:sub.studentName,studentCode:sub.studentCode})}))});
    if(suggestions.length!==sub.answers.length||suggestions.some(s=>!sub.answers.some(answer=>answer.id===s.answerId)))return res.status(502).json({message:'A IA não retornou uma sugestão para cada resposta. Nenhuma sugestão foi salva.'});
    for(const suggestion of suggestions){const answer=sub.answers.find(a=>a.id===suggestion.answerId)!;if(suggestion.suggestedScore>(toMoney(answer.question.points)??0))return res.status(502).json({message:'O provedor retornou pontuação acima do limite. Nenhuma sugestão foi salva.'});if(suggestion.selectedOptionLabel&&!answer.question.options.some(option=>(option.label||'')===suggestion.selectedOptionLabel))return res.status(502).json({message:'O provedor retornou alternativa inexistente. Nenhuma sugestão foi salva.'});}
    await prisma.$transaction(suggestions.map(suggestion=>prisma.answer.update({where:{id:suggestion.answerId},data:{suggestedScore:suggestion.suggestedScore,feedback:suggestion.feedback,confidence:suggestion.confidence,selectedOptionLabel:suggestion.selectedOptionLabel,needsHumanReview:true}})));
    return res.json({suggestions,requiresHumanReview:true});
  }catch(error){console.error('Falha nas sugestões de correção:',error);return res.status(502).json({message:error instanceof Error?error.message:'Não foi possível sugerir as notas.'});}
});
app.patch('/api/submissions/:id/review',auth,requirePermission(PermissionKey.REVIEW_ANSWERS),async(req:AuthRequest,res)=>{
  const p=z.object({reason:z.string().trim().max(500).optional(),transcriptionText:z.string().optional(),answers:z.array(z.object({id:z.string(),transcribedText:z.string().optional(),awardedScore:z.number().min(0).optional(),feedback:z.string().optional(),selectedOptionLabel:z.string().nullable().optional()})).min(1)}).safeParse(req.body);if(!p.success)return res.status(400).json({message:'Dados de revisão inválidos.'});
  if(req.user!.impersonatedBy&&p.data.answers.some(answer=>answer.awardedScore!==undefined)){
    return res.status(403).json({message:'O fechamento ou alteração de notas é bloqueado durante a visualização temporária de perfil.'});
  }
  const sub=await prisma.submission.findUnique({where:{id:req.params.id},include:{assessment:{include:{questions:true}},answers:{include:{question:{include:{options:true}}}}}});if(!sub)return res.status(404).json({message:'Digitalização não encontrada.'});
  const currentById=new Map(sub.answers.map(item=>[item.id,item]));
  for(const answer of p.data.answers){
    const current=currentById.get(answer.id);
    if(!current)return res.status(400).json({message:'Uma resposta não pertence a esta prova.'});
    if(answer.awardedScore!==undefined&&answer.awardedScore>(toMoney(current.question.points)??0))return res.status(400).json({message:'A nota não pode superar os pontos da questão.'});
  }
  const scoreChanges=sub.status==='GRADED'
    ? p.data.answers.filter(answer=>{
        const current=currentById.get(answer.id)!;
        const previous=toMoney(current.awardedScore);
        return answer.awardedScore!==undefined&&previous!==null&&Math.abs(answer.awardedScore-previous)>1e-6;
      })
    : [];
  if(scoreChanges.length>0&&(!p.data.reason||p.data.reason.length<3)){
    return res.status(400).json({message:'Esta prova já teve a nota fechada. Informe o motivo da retificação para alterar a nota.'});
  }
  for(const answer of p.data.answers){
    const current=currentById.get(answer.id)!;
    let objectiveFields:{selectedOptionLabel?:string|null;suggestedScore?:number|null;feedback?:string|null}={};
    if(current.question.type===QuestionType.OBJECTIVE&&(answer.selectedOptionLabel!==undefined||answer.transcribedText!==undefined)){
      const evaluated=evaluateObjectiveAnswer(answer.transcribedText??current.transcribedText,{...current.question,points:toMoney(current.question.points)??0},answer.selectedOptionLabel);
      objectiveFields={
        selectedOptionLabel:evaluated.selectedOptionLabel,
        ...(current.confidence===null?{suggestedScore:evaluated.suggestedScore,feedback:answer.feedback??evaluated.feedback}:{}),
      };
    }
    await prisma.answer.update({
      where:{id:answer.id},
      data:{
        ...(answer.transcribedText!==undefined?{transcribedText:answer.transcribedText}:{}),
        ...(answer.awardedScore!==undefined?{awardedScore:answer.awardedScore}:{}),
        ...(answer.feedback!==undefined?{feedback:answer.feedback}:{}),
        ...objectiveFields,
        needsHumanReview:answer.awardedScore===undefined&&current.awardedScore===null,
        reviewedById:req.user!.id,
        reviewedAt:new Date(),
      },
    });
  }
  if(scoreChanges.length>0&&p.data.reason){
    await prisma.gradeChange.createMany({
      data:scoreChanges.map(change=>{
        const prev=currentById.get(change.id)!;
        return {
          answerId:change.id,
          oldScore:toMoney(prev.awardedScore)!,
          newScore:change.awardedScore!,
          reason:p.data.reason!,
          changedById:req.user!.id,
        };
      }),
    });
  }
  if(p.data.transcriptionText!==undefined)await prisma.submission.update({where:{id:sub.id},data:{transcriptionText:p.data.transcriptionText}});
  const answers=await prisma.answer.findMany({where:{submissionId:sub.id}});
  const complete=answers.every(a=>!a.needsHumanReview&&a.awardedScore!==null);
  const total=complete?moneySum(answers.map(a=>a.awardedScore)):null;
  const updated=await prisma.submission.update({where:{id:sub.id},data:{status:complete?'GRADED':'OCR_REVIEW',totalScore:total},include:{answers:{include:{question:true,gradeChanges:{include:{changedBy:{select:{name:true}}},orderBy:{createdAt:'desc'}}}}}});
  res.json(serializeMoney(updated));
});

app.use((err:unknown,req:express.Request,res:express.Response,_next:express.NextFunction)=>{
  console.error('[erro]',req.method,req.path,err);
  if(res.headersSent)return;
  if(err instanceof z.ZodError)return res.status(400).json({message:'Dados inválidos.',issues:err.issues});
  if(err instanceof multer.MulterError){
    const message=err.code==='LIMIT_FILE_SIZE'?'O arquivo excede o tamanho máximo permitido.':'Falha no envio do arquivo.';
    return res.status(400).json({message});
  }
  res.status(500).json({message:'Erro interno. Tente novamente.'});
});
export { app, prisma };
if (config.nodeEnv !== 'test' && process.env.PIAA_SKIP_LISTEN !== 'true') {
  app.listen(PORT,'127.0.0.1',()=>console.log(`PIAA API disponível em http://localhost:${PORT}`));
}
