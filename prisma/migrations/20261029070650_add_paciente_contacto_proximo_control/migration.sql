-- AlterTable
ALTER TABLE "pacientes" ADD COLUMN     "email" TEXT,
ADD COLUMN     "proximo_control" DATE,
ADD COLUMN     "telefono" TEXT;

-- CreateIndex
CREATE INDEX "pacientes_proximo_control_idx" ON "pacientes"("proximo_control");
