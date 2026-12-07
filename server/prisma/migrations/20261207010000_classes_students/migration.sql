CREATE TABLE "AcademicClass" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AcademicClass_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClassSubject" (
    "classId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    CONSTRAINT "ClassSubject_pkey" PRIMARY KEY ("classId", "subjectId")
);

ALTER TABLE "User" ADD COLUMN "matriculation" TEXT;
ALTER TABLE "User" ADD COLUMN "classId" TEXT;
ALTER TABLE "Assessment" ADD COLUMN "classId" TEXT;

CREATE UNIQUE INDEX "AcademicClass_name_courseId_periodId_key" ON "AcademicClass"("name", "courseId", "periodId");
CREATE INDEX "AcademicClass_courseId_periodId_idx" ON "AcademicClass"("courseId", "periodId");
CREATE INDEX "ClassSubject_subjectId_idx" ON "ClassSubject"("subjectId");
CREATE UNIQUE INDEX "User_matriculation_key" ON "User"("matriculation");
CREATE INDEX "User_classId_idx" ON "User"("classId");
CREATE INDEX "Assessment_classId_idx" ON "Assessment"("classId");

ALTER TABLE "AcademicClass" ADD CONSTRAINT "AcademicClass_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicClass" ADD CONSTRAINT "AcademicClass_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassSubject" ADD CONSTRAINT "ClassSubject_classId_fkey" FOREIGN KEY ("classId") REFERENCES "AcademicClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClassSubject" ADD CONSTRAINT "ClassSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_classId_fkey" FOREIGN KEY ("classId") REFERENCES "AcademicClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "AcademicClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;
