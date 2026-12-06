import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const envFile = path.resolve(
  process.cwd(),
  fs.existsSync(path.resolve(process.cwd(), 'server/.env')) ? 'server/.env' : '.env',
);
dotenv.config({ path: envFile });

const WEAK_PLACEHOLDERS = new Set([
  'troque-por-uma-chave-longa-e-aleatoria',
  'development-only-change-me',
  'changeme',
  'secret',
]);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().trim().min(1, 'DATABASE_URL é obrigatória.'),
  JWT_SECRET: z.string().trim().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  CLIENT_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  UPLOAD_DIR: z.string().trim().min(1).default('uploads'),
  LOCAL_OCR_ENABLED: z.string().optional(),
  PIAA_ENABLE_ADMIN_IMPERSONATION: z.string().optional(),
  AI_PROVIDER: z.enum(['none', 'openai']).default('none'),
  AI_MODEL: z.string().trim().optional(),
  OPENAI_API_KEY: z.string().trim().optional(),
}).superRefine((value, ctx) => {
  if (value.NODE_ENV === 'production') {
    if (!value.JWT_SECRET || value.JWT_SECRET.length < 32 || WEAK_PLACEHOLDERS.has(value.JWT_SECRET)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'Em produção, JWT_SECRET deve ser configurado com pelo menos 32 caracteres aleatórios.',
      });
    }
  }
  if (value.AI_PROVIDER === 'openai') {
    if (!value.AI_MODEL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AI_MODEL'],
        message: 'AI_MODEL é obrigatório quando AI_PROVIDER=openai.',
      });
    }
    if (!value.OPENAI_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OPENAI_API_KEY'],
        message: 'OPENAI_API_KEY é obrigatória quando AI_PROVIDER=openai.',
      });
    }
  }
});

const parsed = envSchema.safeParse({
  ...process.env,
  AI_PROVIDER: process.env.AI_PROVIDER?.trim().toLowerCase() || 'none',
});

if (!parsed.success) {
  console.error('Falha na validação das variáveis de ambiente:');
  for (const issue of parsed.error.issues) {
    console.error(` - ${issue.path.join('.') || 'env'}: ${issue.message}`);
  }
  process.exit(1);
}

const resolvedJwtSecret = (() => {
  const candidate = parsed.data.JWT_SECRET;
  if (candidate && !WEAK_PLACEHOLDERS.has(candidate)) return candidate;
  console.warn('JWT_SECRET ausente ou padrão de exemplo; gerando segredo efêmero para esta sessão de desenvolvimento.');
  return crypto.randomBytes(48).toString('hex');
})();

export const config = {
  nodeEnv: parsed.data.NODE_ENV,
  databaseUrl: parsed.data.DATABASE_URL,
  jwtSecret: resolvedJwtSecret,
  port: parsed.data.PORT,
  clientOrigin: parsed.data.CLIENT_ORIGIN,
  uploadDir: path.resolve(parsed.data.UPLOAD_DIR),
  localOcrEnabled: parsed.data.LOCAL_OCR_ENABLED !== 'false',
  adminImpersonationEnabled:
    parsed.data.NODE_ENV === 'development' && parsed.data.PIAA_ENABLE_ADMIN_IMPERSONATION === 'true',
  aiProvider: parsed.data.AI_PROVIDER,
  aiModel: parsed.data.AI_MODEL || '',
  openAiApiKey: parsed.data.OPENAI_API_KEY || '',
} as const;
