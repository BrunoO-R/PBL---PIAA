CREATE TYPE "ContentExtractionStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PROCESSED', 'FAILED');

ALTER TABLE "Content"
  ADD COLUMN "extractedText" TEXT,
  ADD COLUMN "extractionStatus" "ContentExtractionStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "extractionError" TEXT,
  ADD COLUMN "extractedAt" TIMESTAMP(3);

ALTER TABLE "Assessment"
  ADD COLUMN "generationProvider" TEXT,
  ADD COLUMN "generationModel" TEXT,
  ADD COLUMN "reviewNotes" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "reviewedById" TEXT;

ALTER TABLE "Question" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Option" ADD COLUMN "label" TEXT;

ALTER TABLE "Submission"
  ADD COLUMN "fileName" TEXT,
  ADD COLUMN "mimeType" TEXT,
  ADD COLUMN "transcriptionText" TEXT,
  ADD COLUMN "processingEngine" TEXT,
  ADD COLUMN "processedAt" TIMESTAMP(3);

ALTER TABLE "Answer"
  ADD COLUMN "selectedOptionLabel" TEXT,
  ADD COLUMN "suggestedScore" DOUBLE PRECISION,
  ADD COLUMN "confidence" DOUBLE PRECISION,
  ADD COLUMN "reviewedById" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3);

CREATE TABLE "_AssessmentSources" (
  "A" TEXT NOT NULL,
  "B" TEXT NOT NULL
);

CREATE UNIQUE INDEX "_AssessmentSources_AB_unique" ON "_AssessmentSources"("A", "B");
CREATE INDEX "_AssessmentSources_B_index" ON "_AssessmentSources"("B");
CREATE UNIQUE INDEX "Answer_questionId_submissionId_key" ON "Answer"("questionId", "submissionId");

ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "_AssessmentSources" ADD CONSTRAINT "_AssessmentSources_A_fkey" FOREIGN KEY ("A") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_AssessmentSources" ADD CONSTRAINT "_AssessmentSources_B_fkey" FOREIGN KEY ("B") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
