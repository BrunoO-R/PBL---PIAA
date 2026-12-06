CREATE TABLE "SystemSetting" (
  "id" TEXT NOT NULL DEFAULT 'main',
  "institutionName" TEXT NOT NULL DEFAULT 'UNIVC · Vale do Cricaré',
  "defaultSemester" TEXT NOT NULL DEFAULT '2026/2',
  "defaultYear" INTEGER NOT NULL DEFAULT 2026,
  "localOcrEnabled" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedById" TEXT,
  CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SystemSetting" ADD CONSTRAINT "SystemSetting_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
