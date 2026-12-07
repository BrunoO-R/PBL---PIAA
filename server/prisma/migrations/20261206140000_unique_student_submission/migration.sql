DELETE FROM "Submission" a
USING "Submission" b
WHERE a."assessmentId" = b."assessmentId"
  AND a."studentCode" = b."studentCode"
  AND a."createdAt" < b."createdAt";

CREATE UNIQUE INDEX IF NOT EXISTS "Submission_assessmentId_studentCode_key"
  ON "Submission"("assessmentId", "studentCode");
