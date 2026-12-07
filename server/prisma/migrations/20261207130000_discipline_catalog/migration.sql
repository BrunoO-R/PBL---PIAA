CREATE TABLE "Discipline" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Discipline_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Discipline" ("id", "name")
SELECT 'discipline_' || md5("name"), "name"
FROM "Subject"
GROUP BY "name";

ALTER TABLE "Subject" ADD COLUMN "disciplineId" TEXT;

UPDATE "Subject" AS subject
SET "disciplineId" = discipline."id"
FROM "Discipline" AS discipline
WHERE discipline."name" = subject."name";

ALTER TABLE "Subject" ALTER COLUMN "disciplineId" SET NOT NULL;

CREATE UNIQUE INDEX "Discipline_name_key" ON "Discipline"("name");
CREATE INDEX "Subject_disciplineId_idx" ON "Subject"("disciplineId");
CREATE UNIQUE INDEX "Subject_disciplineId_courseId_periodId_key" ON "Subject"("disciplineId", "courseId", "periodId");

ALTER TABLE "Subject" ADD CONSTRAINT "Subject_disciplineId_fkey"
FOREIGN KEY ("disciplineId") REFERENCES "Discipline"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
