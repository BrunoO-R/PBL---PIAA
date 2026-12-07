import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AssessmentStatus, PermissionKey } from '@prisma/client';
import { requiredPermissionForTransition } from '../src/services/assessment-workflow.js';

describe('assessment-workflow transitions', () => {
  it('exige CREATE_ASSESSMENTS para enviar rascunho para revisao', () => {
    assert.equal(
      requiredPermissionForTransition(AssessmentStatus.DRAFT, AssessmentStatus.PENDING_REVIEW),
      PermissionKey.CREATE_ASSESSMENTS,
    );
  });

  it('exige REVIEW_ASSESSMENTS para aprovar ou devolver e SEND_TO_SUPPORT para encaminhar/concluir', () => {
    assert.equal(
      requiredPermissionForTransition(AssessmentStatus.PENDING_REVIEW, AssessmentStatus.APPROVED),
      PermissionKey.REVIEW_ASSESSMENTS,
    );
    assert.equal(
      requiredPermissionForTransition(AssessmentStatus.PENDING_REVIEW, AssessmentStatus.DRAFT),
      PermissionKey.REVIEW_ASSESSMENTS,
    );
    assert.equal(
      requiredPermissionForTransition(AssessmentStatus.APPROVED, AssessmentStatus.SENT_TO_SUPPORT),
      PermissionKey.SEND_TO_SUPPORT,
    );
    assert.equal(
      requiredPermissionForTransition(AssessmentStatus.SENT_TO_SUPPORT, AssessmentStatus.COMPLETED),
      PermissionKey.SEND_TO_SUPPORT,
    );
  });

  it('bloqueia saltos invalidos e alteracoes apos COMPLETED', () => {
    assert.equal(requiredPermissionForTransition(AssessmentStatus.DRAFT, AssessmentStatus.APPROVED), null);
    assert.equal(requiredPermissionForTransition(AssessmentStatus.COMPLETED, AssessmentStatus.APPROVED), null);
  });
});
