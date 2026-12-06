import { AssessmentStatus, PermissionKey } from '@prisma/client';

export const ASSESSMENT_TRANSITIONS: Record<AssessmentStatus, Partial<Record<AssessmentStatus, PermissionKey>>> = {
  [AssessmentStatus.DRAFT]: {
    [AssessmentStatus.PENDING_REVIEW]: PermissionKey.CREATE_ASSESSMENTS,
  },
  [AssessmentStatus.PENDING_REVIEW]: {
    [AssessmentStatus.APPROVED]: PermissionKey.REVIEW_ASSESSMENTS,
    [AssessmentStatus.DRAFT]: PermissionKey.REVIEW_ASSESSMENTS,
  },
  [AssessmentStatus.APPROVED]: {
    [AssessmentStatus.SENT_TO_SUPPORT]: PermissionKey.SEND_TO_SUPPORT,
    [AssessmentStatus.PENDING_REVIEW]: PermissionKey.REVIEW_ASSESSMENTS,
  },
  [AssessmentStatus.SENT_TO_SUPPORT]: {
    [AssessmentStatus.COMPLETED]: PermissionKey.SEND_TO_SUPPORT,
    [AssessmentStatus.APPROVED]: PermissionKey.REVIEW_ASSESSMENTS,
  },
  [AssessmentStatus.COMPLETED]: {},
};

export function requiredPermissionForTransition(
  from: AssessmentStatus,
  to: AssessmentStatus,
): PermissionKey | null {
  return ASSESSMENT_TRANSITIONS[from]?.[to] ?? null;
}
