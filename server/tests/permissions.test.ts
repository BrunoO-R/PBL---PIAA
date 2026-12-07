import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PermissionKey, Role } from '@prisma/client';
import { DEFAULT_ROLE_PERMISSIONS, validatePermissionDependencies } from '../src/services/permissions.js';

describe('permissions catalog & dependencies', () => {
  it('garante que todos os perfis padrao respeitam as dependencias de permissoes', () => {
    for (const role of [Role.PROFESSOR, Role.APOIO, Role.COORDENADOR, Role.STUDENT] as const) {
      assert.equal(
        validatePermissionDependencies(DEFAULT_ROLE_PERMISSIONS[role]),
        null,
        `Perfil ${role} possui combinacao padrao invalida`,
      );
    }
  });

  it('inclui SEND_TO_SUPPORT para PROFESSOR, VIEW_ANSWER_KEY para COORDENADOR e rejeita combinacoes incompletas', () => {
    assert.ok(DEFAULT_ROLE_PERMISSIONS[Role.PROFESSOR].includes(PermissionKey.SEND_TO_SUPPORT));
    assert.ok(DEFAULT_ROLE_PERMISSIONS[Role.COORDENADOR].includes(PermissionKey.VIEW_ANSWER_KEY));
    assert.ok(!DEFAULT_ROLE_PERMISSIONS[Role.APOIO].includes(PermissionKey.VIEW_ANSWER_KEY));
    assert.match(
      validatePermissionDependencies([PermissionKey.REVIEW_ASSESSMENTS, PermissionKey.VIEW_ASSESSMENTS]) || '',
      /REVIEW_ASSESSMENTS depende de.*VIEW_ANSWER_KEY/,
    );
    assert.match(
      validatePermissionDependencies([PermissionKey.CREATE_ASSESSMENTS]) || '',
      /CREATE_ASSESSMENTS depende de/,
    );
    assert.match(
      validatePermissionDependencies([PermissionKey.USE_AI]) || '',
      /Solicitar recursos de IA depende de/,
    );
  });
});
