CREATE TABLE "GradeChange" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "oldScore" DOUBLE PRECISION NOT NULL,
    "newScore" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GradeChange_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GradeChange_answerId_createdAt_idx" ON "GradeChange"("answerId", "createdAt");

ALTER TABLE "GradeChange" ADD CONSTRAINT "GradeChange_answerId_fkey"
    FOREIGN KEY ("answerId") REFERENCES "Answer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GradeChange" ADD CONSTRAINT "GradeChange_changedById_fkey"
    FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
