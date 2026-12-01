/**
 * Seed local para completar el reporte epidemiológico.
 * Actualiza/inserta datos de prueba sin borrar el universo existente.
 */
import 'dotenv/config';
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  await client.connect();
  console.log('Conectado. Preparando datos de demo para reportes...');

  const { rows: usuarios } = await client.query(`
    SELECT id FROM usuarios WHERE rol IN ('ADMIN', 'MEDICO') ORDER BY created_at ASC LIMIT 1
  `);
  const registradoPorId = usuarios[0]?.id;
  if (!registradoPorId) {
    throw new Error('No hay usuarios para registrar seguimientos.');
  }

  // 1) Muestra de pacientes adultos Trujillo (edades clínicas útiles)
  const { rows: adultos } = await client.query(`
    SELECT
      p.id,
      p.establecimiento_id,
      COALESCE(p.establecimiento_id, (
        SELECT e.id FROM establecimientos e WHERE e.activo = true LIMIT 1
      )) AS est_id
    FROM pacientes p
    WHERE UPPER(BTRIM(p.distrito)) = 'TRUJILLO'
      AND p.fecha_nacimiento IS NOT NULL
      AND DATE_PART('year', AGE(CURRENT_DATE, p.fecha_nacimiento)) BETWEEN 30 AND 85
    ORDER BY p.id
    LIMIT 1200
  `);

  if (adultos.length < 100) {
    throw new Error('No hay suficientes pacientes adultos en Trujillo para el seed.');
  }

  console.log(`Pacientes demo seleccionados: ${adultos.length}`);

  const { rows: prevCheck } = await client.query(`
    SELECT COUNT(*)::int AS n
    FROM atenciones
    WHERE fecha_atencion >= TIMESTAMP '2025-11-01'
      AND fecha_atencion < TIMESTAMP '2026-01-01'
  `);
  const alreadyHeavy = (prevCheck[0]?.n ?? 0) > 1000;
  if (alreadyHeavy) {
    console.log('Atenciones previas ya existentes; se omiten pasos pesados de fechas.');
  } else {
    // 2) Corregir edades anómalas (>=100 o <12) solo en una muestra visible
    const fixAges = await client.query(`
      WITH anomalos AS (
        SELECT id
        FROM pacientes
        WHERE fecha_nacimiento IS NOT NULL
          AND (
            DATE_PART('year', AGE(CURRENT_DATE, fecha_nacimiento)) >= 100
            OR DATE_PART('year', AGE(CURRENT_DATE, fecha_nacimiento)) < 12
          )
        ORDER BY id
        LIMIT 400
      )
      UPDATE pacientes p
      SET
        fecha_nacimiento = DATE '1955-01-01' + ((random() * 15000)::int),
        updated_at = NOW()
      FROM anomalos a
      WHERE p.id = a.id
      RETURNING p.id
    `);
    console.log(`Fechas de nacimiento corregidas: ${fixAges.rowCount}`);

    // 3) Distribuir primeras atenciones a meses previos (para comparación)
    const movedPrev = await client.query(`
      WITH sample AS (
        SELECT a.id, row_number() OVER (ORDER BY a.id) AS rn
        FROM atenciones a
        INNER JOIN pacientes p ON p.id = a.paciente_id
        WHERE a.fecha_atencion >= TIMESTAMP '2026-01-01'
          AND a.fecha_atencion < TIMESTAMP '2026-02-01'
          AND UPPER(BTRIM(p.distrito)) = 'TRUJILLO'
        LIMIT 25000
      )
      UPDATE atenciones a
      SET fecha_atencion = CASE
        WHEN s.rn % 2 = 0 THEN TIMESTAMP '2025-12-01' + ((s.rn % 28) || ' days')::interval + TIME '09:00'
        ELSE TIMESTAMP '2025-11-01' + ((s.rn % 28) || ' days')::interval + TIME '10:00'
      END
      FROM sample s
      WHERE a.id = s.id
    `);
    console.log(`Atenciones movidas a nov/dic 2025: ${movedPrev.rowCount}`);

    // 4) Agregar atenciones recientes (feb/mar 2026) para tendencia
    const subsetTrend = adultos.slice(0, 400);
    let insertedAtenciones = 0;
    for (const batch of chunk(subsetTrend, 100)) {
      const values = [];
      const params = [];
      let i = 1;
      for (const pac of batch) {
        values.push(
          `(gen_random_uuid()::text, $${i++}, $${i++}, $${i++}, 'CONTROL', 'MEDICINA', 'E11', 'DM2', 'DEMO', 'MANUAL', NOW())`,
        );
        params.push(
          pac.id,
          pac.est_id,
          Math.random() > 0.5
            ? '2026-02-12 11:00:00'
            : '2026-03-08 11:00:00',
        );
      }
      const res = await client.query(
        `
        INSERT INTO atenciones (
          id, paciente_id, establecimiento_id, fecha_atencion,
          tipo_atencion, servicio_especialidad, diagnostico_codigo,
          diagnostico_descripcion, profesional, fuente, created_at
        )
        VALUES ${values.join(',')}
        `,
        params,
      );
      insertedAtenciones += res.rowCount ?? batch.length;
    }
    console.log(`Atenciones nuevas feb/mar 2026: ${insertedAtenciones}`);
  }

  // 5) Próximos controles (pendientes + algunos vencidos)
  const ids = adultos.map((p) => p.id);
  let proximoCount = 0;
  let rn = 0;
  for (const batch of chunk(ids, 200)) {
    const cases = batch
      .map((id) => {
        rn += 1;
        const when =
          rn % 5 === 0
            ? `NOW() - INTERVAL '10 days'`
            : rn % 5 === 1
              ? `NOW() + INTERVAL '1 day'`
              : rn % 5 === 2
                ? `NOW() + INTERVAL '3 days'`
                : rn % 5 === 3
                  ? `NOW() + INTERVAL '12 days'`
                  : `NOW() + INTERVAL '25 days'`;
        return `WHEN id = '${id}' THEN ${when}`;
      })
      .join('\n');
    const res = await client.query(`
      UPDATE pacientes
      SET
        proximo_control = CASE
          ${cases}
        END,
        updated_at = NOW()
      WHERE id IN (${batch.map((id) => `'${id}'`).join(',')})
    `);
    proximoCount += res.rowCount ?? 0;
  }
  console.log(`Próximos controles actualizados: ${proximoCount}`);

  // 6) Seguimientos DM2 (críticos + en meta + intermedios)
  await client.query(`DELETE FROM seguimientos_dm2 WHERE observaciones LIKE 'SEED-REPORTE-DEMO%'`);

  const segBatch = adultos.slice(0, 600);
  let insertedSeg = 0;
  let globalIdx = 0;
  for (const batch of chunk(segBatch, 100)) {
    const values = [];
    const params = [];
    let i = 1;
    for (const pac of batch) {
      const kind = globalIdx % 5;
      // 0,1 críticos; 2 fuera de meta; 3,4 controlados
      const hba1c = kind <= 1 ? 8.5 + (globalIdx % 3) * 0.4 : kind === 2 ? 7.4 : 6.2;
      const glucosa = kind <= 1 ? 190 + (globalIdx % 40) : kind === 2 ? 150 : 110;
      const enMeta = kind >= 3;
      const fecha =
        kind <= 1
          ? '2026-01-20'
          : kind === 2
            ? '2025-12-15'
            : '2026-01-25';

      values.push(
        `(gen_random_uuid(), $${i++}, $${i++}, $${i++}, $${i++}::date, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, $${i++}, NOW(), NOW())`,
      );
      params.push(
        pac.id,
        pac.est_id,
        registradoPorId,
        fecha,
        glucosa,
        glucosa + 20,
        hba1c,
        70 + (globalIdx % 20),
        1.6,
        24 + (globalIdx % 6),
        120 + (globalIdx % 30),
        70 + (globalIdx % 15),
        enMeta,
        `SEED-REPORTE-DEMO kind=${kind}`,
      );
      globalIdx += 1;
    }

    const res = await client.query(
      `
      INSERT INTO seguimientos_dm2 (
        id, paciente_id, establecimiento_id, registrado_por_id, fecha_control,
        glucosa_ayunas, glucosa_postprandial, hba1c, peso, talla, imc,
        presion_sistolica, presion_diastolica, en_meta, observaciones,
        created_at, updated_at
      )
      VALUES ${values.join(',')}
      `,
      params,
    );
    insertedSeg += res.rowCount ?? batch.length;
  }
  console.log(`Seguimientos DM2 insertados: ${insertedSeg}`);

  // 7) Resumen de verificación
  const check = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM seguimientos_dm2) AS seguimientos,
      (SELECT COUNT(*)::int FROM seguimientos_dm2 WHERE hba1c >= 8 OR glucosa_ayunas >= 180 OR en_meta = false) AS criticos_clinicos,
      (SELECT COUNT(*)::int FROM pacientes WHERE proximo_control IS NOT NULL) AS con_proximo,
      (SELECT COUNT(DISTINCT to_char(fecha_atencion,'YYYY-MM'))::int FROM atenciones) AS meses_atencion,
      (SELECT COUNT(*)::int FROM atenciones WHERE fecha_atencion >= '2025-11-01' AND fecha_atencion < '2026-01-01') AS atenciones_previas,
      (SELECT COUNT(*)::int FROM atenciones WHERE fecha_atencion >= '2026-02-01') AS atenciones_posteriores
  `);

  console.log('Verificación:', check.rows[0]);
  console.log('Seed de reporte demo completado.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
  });
