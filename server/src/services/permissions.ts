import { PermissionKey, Role } from '@prisma/client';

export const PERMISSION_CATALOG: { key: PermissionKey; label: string; description: string }[] = [
  { key: PermissionKey.VIEW_DASHBOARD, label: 'Ver painel', description: 'Consultar indicadores gerais do sistema.' },
  { key: PermissionKey.VIEW_MATERIALS, label: 'Consultar materiais', description: 'Ver materiais, disciplinas e cursos.' },
  { key: PermissionKey.VIEW_RESULTS, label: 'Consultar resultados de avaliações', description: 'Consultar somente as notas finais do próprio aluno.' },
  { key: PermissionKey.MANAGE_MATERIALS, label: 'Cadastrar materiais', description: 'Enviar materiais acadêmicos para disciplinas.' },
  { key: PermissionKey.MANAGE_COURSES, label: 'Gerenciar estrutura acadêmica', description: 'Gerenciar cursos, disciplinas, turmas e cadastro de alunos.' },
  { key: PermissionKey.VIEW_ASSESSMENTS, label: 'Consultar avaliações', description: 'Ver avaliações acadêmicas.' },
  { key: PermissionKey.CREATE_ASSESSMENTS, label: 'Criar avaliações', description: 'Montar avaliações manualmente.' },
  { key: PermissionKey.REVIEW_ASSESSMENTS, label: 'Revisar e aprovar avaliações', description: 'Aprovar avaliações ou devolvê-las ao professor.' },
  { key: PermissionKey.SEND_TO_SUPPORT, label: 'Encaminhar avaliações ao apoio', description: 'Enviar avaliações aprovadas ao fluxo de aplicação.' },
  { key: PermissionKey.DOWNLOAD_ASSESSMENTS, label: 'Baixar provas em PDF', description: 'Baixar provas liberadas para aplicação.' },
  { key: PermissionKey.VIEW_SUBMISSIONS, label: 'Consultar digitalizações', description: 'Ver provas recebidas e seu processamento.' },
  { key: PermissionKey.UPLOAD_SCANS, label: 'Enviar digitalizações', description: 'Enviar PDFs de provas respondidas.' },
  { key: PermissionKey.REVIEW_ANSWERS, label: 'Conferir respostas e notas', description: 'Editar transcrições, notas e feedback.' },
  { key: PermissionKey.VIEW_ANSWER_KEY, label: 'Visualizar gabarito e rubrica', description: 'Ver alternativas corretas, critérios de correção e sugestões de nota.' },
  { key: PermissionKey.USE_AI, label: 'Solicitar recursos de IA', description: 'Gerar questões e pedir sugestões de correção quando configuradas.' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<Exclude<Role, 'ADMIN'>, PermissionKey[]> = {
  [Role.PROFESSOR]: [PermissionKey.VIEW_DASHBOARD,PermissionKey.VIEW_MATERIALS,PermissionKey.MANAGE_MATERIALS,PermissionKey.VIEW_ASSESSMENTS,PermissionKey.CREATE_ASSESSMENTS,PermissionKey.REVIEW_ASSESSMENTS,PermissionKey.SEND_TO_SUPPORT,PermissionKey.DOWNLOAD_ASSESSMENTS,PermissionKey.VIEW_SUBMISSIONS,PermissionKey.REVIEW_ANSWERS,PermissionKey.VIEW_ANSWER_KEY,PermissionKey.USE_AI],
  [Role.APOIO]: [PermissionKey.VIEW_DASHBOARD,PermissionKey.VIEW_MATERIALS,PermissionKey.VIEW_ASSESSMENTS,PermissionKey.SEND_TO_SUPPORT,PermissionKey.DOWNLOAD_ASSESSMENTS,PermissionKey.VIEW_SUBMISSIONS,PermissionKey.UPLOAD_SCANS],
  [Role.COORDENADOR]: [PermissionKey.VIEW_DASHBOARD,PermissionKey.VIEW_MATERIALS,PermissionKey.MANAGE_MATERIALS,PermissionKey.MANAGE_COURSES,PermissionKey.VIEW_ASSESSMENTS,PermissionKey.CREATE_ASSESSMENTS,PermissionKey.REVIEW_ASSESSMENTS,PermissionKey.SEND_TO_SUPPORT,PermissionKey.DOWNLOAD_ASSESSMENTS,PermissionKey.VIEW_SUBMISSIONS,PermissionKey.REVIEW_ANSWERS,PermissionKey.VIEW_ANSWER_KEY,PermissionKey.USE_AI],
  [Role.STUDENT]: [PermissionKey.VIEW_MATERIALS, PermissionKey.VIEW_RESULTS],
};

export const ROLE_LABELS: Record<Exclude<Role, 'ADMIN'>, string> = {
  [Role.PROFESSOR]:'Professor',[Role.APOIO]:'Apoio acadêmico',[Role.COORDENADOR]:'Coordenador',[Role.STUDENT]:'Aluno',
};

export const PERMISSION_DEPENDENCIES: [PermissionKey, PermissionKey[]][] = [
  [PermissionKey.MANAGE_MATERIALS, [PermissionKey.VIEW_MATERIALS]],
  [PermissionKey.CREATE_ASSESSMENTS, [PermissionKey.VIEW_ASSESSMENTS, PermissionKey.VIEW_MATERIALS]],
  [PermissionKey.REVIEW_ASSESSMENTS, [PermissionKey.VIEW_ASSESSMENTS, PermissionKey.VIEW_ANSWER_KEY]],
  [PermissionKey.SEND_TO_SUPPORT, [PermissionKey.VIEW_ASSESSMENTS]],
  [PermissionKey.DOWNLOAD_ASSESSMENTS, [PermissionKey.VIEW_ASSESSMENTS]],
  [PermissionKey.UPLOAD_SCANS, [PermissionKey.VIEW_ASSESSMENTS, PermissionKey.VIEW_SUBMISSIONS]],
  [PermissionKey.REVIEW_ANSWERS, [PermissionKey.VIEW_SUBMISSIONS, PermissionKey.VIEW_ANSWER_KEY]],
  [PermissionKey.MANAGE_COURSES, [PermissionKey.VIEW_MATERIALS]],
];

export function validatePermissionDependencies(permissions: PermissionKey[]): string | null {
  const enabled = new Set(permissions);
  const missing = PERMISSION_DEPENDENCIES.find(
    ([permission, requires]) => enabled.has(permission) && requires.some(required => !enabled.has(required)),
  );
  if (missing) {
    return `A permissão ${missing[0]} depende de: ${missing[1].join(', ')}.`;
  }
  if (
    enabled.has(PermissionKey.USE_AI) &&
    !enabled.has(PermissionKey.CREATE_ASSESSMENTS) &&
    !enabled.has(PermissionKey.REVIEW_ANSWERS)
  ) {
    return 'Solicitar recursos de IA depende de criar avaliações ou revisar respostas.';
  }
  return null;
}
