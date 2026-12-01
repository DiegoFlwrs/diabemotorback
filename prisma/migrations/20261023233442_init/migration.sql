-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ADMIN', 'MEDICO');

-- CreateEnum
CREATE TYPE "Sexo" AS ENUM ('M', 'F');

-- CreateEnum
CREATE TYPE "FuenteAtencion" AS ENUM ('HIS', 'MANUAL');

-- CreateTable
CREATE TABLE "establecimientos" (
    "id" TEXT NOT NULL,
    "codigo" TEXT,
    "nombre" TEXT NOT NULL,
    "red" TEXT NOT NULL DEFAULT 'RED DE SALUD TRUJILLO',
    "utes" TEXT,
    "distrito" TEXT,
    "provincia" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "establecimientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT,
    "rol" "RolUsuario" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "establecimiento_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pacientes" (
    "id" TEXT NOT NULL,
    "tipo_documento" TEXT NOT NULL DEFAULT 'DNI',
    "numero_documento" TEXT NOT NULL,
    "ape_paterno" TEXT,
    "ape_materno" TEXT,
    "nombres" TEXT NOT NULL,
    "sexo" "Sexo",
    "fecha_nacimiento" DATE,
    "historia_clinica" TEXT,
    "seguro" TEXT,
    "direccion" TEXT,
    "distrito" TEXT,
    "provincia" TEXT,
    "establecimiento_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pacientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atenciones" (
    "id" TEXT NOT NULL,
    "paciente_id" TEXT NOT NULL,
    "establecimiento_id" TEXT NOT NULL,
    "fecha_atencion" TIMESTAMP(3) NOT NULL,
    "tipo_atencion" TEXT,
    "servicio_especialidad" TEXT,
    "diagnostico_codigo" TEXT,
    "diagnostico_descripcion" TEXT,
    "profesional" TEXT,
    "fuente" "FuenteAtencion" NOT NULL DEFAULT 'HIS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "atenciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguimientos_dm2" (
    "id" TEXT NOT NULL,
    "paciente_id" TEXT NOT NULL,
    "establecimiento_id" TEXT NOT NULL,
    "registrado_por_id" TEXT NOT NULL,
    "fecha_control" DATE NOT NULL,
    "glucosa_ayunas" DECIMAL(6,2),
    "glucosa_postprandial" DECIMAL(6,2),
    "hba1c" DECIMAL(4,2),
    "peso" DECIMAL(6,2),
    "talla" DECIMAL(5,2),
    "imc" DECIMAL(5,2),
    "presion_sistolica" INTEGER,
    "presion_diastolica" INTEGER,
    "en_meta" BOOLEAN,
    "observaciones" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seguimientos_dm2_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "establecimientos_codigo_key" ON "establecimientos"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_usuario_key" ON "usuarios"("usuario");

-- CreateIndex
CREATE INDEX "pacientes_historia_clinica_idx" ON "pacientes"("historia_clinica");

-- CreateIndex
CREATE INDEX "pacientes_nombres_idx" ON "pacientes"("nombres");

-- CreateIndex
CREATE UNIQUE INDEX "pacientes_tipo_documento_numero_documento_key" ON "pacientes"("tipo_documento", "numero_documento");

-- CreateIndex
CREATE INDEX "atenciones_paciente_id_fecha_atencion_idx" ON "atenciones"("paciente_id", "fecha_atencion");

-- CreateIndex
CREATE INDEX "atenciones_establecimiento_id_fecha_atencion_idx" ON "atenciones"("establecimiento_id", "fecha_atencion");

-- CreateIndex
CREATE INDEX "seguimientos_dm2_paciente_id_fecha_control_idx" ON "seguimientos_dm2"("paciente_id", "fecha_control");

-- CreateIndex
CREATE INDEX "seguimientos_dm2_establecimiento_id_fecha_control_idx" ON "seguimientos_dm2"("establecimiento_id", "fecha_control");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_establecimiento_id_fkey" FOREIGN KEY ("establecimiento_id") REFERENCES "establecimientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pacientes" ADD CONSTRAINT "pacientes_establecimiento_id_fkey" FOREIGN KEY ("establecimiento_id") REFERENCES "establecimientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atenciones" ADD CONSTRAINT "atenciones_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atenciones" ADD CONSTRAINT "atenciones_establecimiento_id_fkey" FOREIGN KEY ("establecimiento_id") REFERENCES "establecimientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos_dm2" ADD CONSTRAINT "seguimientos_dm2_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos_dm2" ADD CONSTRAINT "seguimientos_dm2_establecimiento_id_fkey" FOREIGN KEY ("establecimiento_id") REFERENCES "establecimientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos_dm2" ADD CONSTRAINT "seguimientos_dm2_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
