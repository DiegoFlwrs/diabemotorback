-- AlterTable: guardar fecha y hora de próximo control
ALTER TABLE "pacientes"
ALTER COLUMN "proximo_control" TYPE TIMESTAMP(3)
USING ("proximo_control"::timestamp);
