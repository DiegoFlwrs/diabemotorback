import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export type PeriodoBounds = {
  desde: Date;
  hasta: Date;
};

type AggRow = {
  indicadores: {
    total_pacientes: number;
    casos_nuevos: number;
    activos_periodo: number;
    criticos: number;
    atrasados: number;
    proximos: number;
    seguimiento_actualizado: number;
    citas_pendientes: number;
  };
  por_sexo: Array<{ clave: string; total: number }>;
  por_edad: Array<{ clave: string; total: number }>;
  por_distrito: Array<{
    clave: string;
    total: number;
    criticos: number;
    atrasados: number;
  }>;
  por_riesgo: Array<{ clave: string; total: number }>;
  prioritarios: Array<{
    id: string;
    nombres: string;
    ape_paterno: string | null;
    ape_materno: string | null;
    distrito: string | null;
    nivel_riesgo: string;
    edad: number;
  }>;
};

@Injectable()
export class ReportesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getFiltrosOpciones() {
    const [distritos, periodos, sexos] = await Promise.all([
      this.prisma.$queryRaw<Array<{ distrito: string; total: bigint }>>`
        SELECT UPPER(BTRIM(distrito)) AS distrito, COUNT(*)::bigint AS total
        FROM pacientes
        WHERE distrito IS NOT NULL AND BTRIM(distrito) <> ''
        GROUP BY 1
        ORDER BY total DESC, distrito ASC
      `,
      this.prisma.$queryRaw<Array<{ anio: number; mes: number; total: bigint }>>`
        SELECT
          EXTRACT(YEAR FROM fecha_atencion)::int AS anio,
          EXTRACT(MONTH FROM fecha_atencion)::int AS mes,
          COUNT(*)::bigint AS total
        FROM atenciones
        GROUP BY 1, 2
        ORDER BY anio DESC, mes DESC
      `,
      this.prisma.$queryRaw<Array<{ sexo: string; total: bigint }>>`
        SELECT sexo::text AS sexo, COUNT(*)::bigint AS total
        FROM pacientes
        WHERE sexo IS NOT NULL
        GROUP BY 1
        ORDER BY total DESC
      `,
    ]);

    return { distritos, periodos, sexos };
  }

  private buildPacienteFiltrosSql(params: {
    distrito?: string;
    sexo: 'M' | 'F' | 'AMBOS';
    edadMin?: number;
    edadMax?: number;
  }) {
    const conditions: Prisma.Sql[] = [Prisma.sql`1=1`];

    if (params.distrito?.trim()) {
      conditions.push(
        Prisma.sql`UPPER(BTRIM(p.distrito)) = UPPER(BTRIM(${params.distrito.trim()}))`,
      );
    }

    if (params.sexo !== 'AMBOS') {
      conditions.push(Prisma.sql`p.sexo = ${params.sexo}::"Sexo"`);
    }

    if (params.edadMin != null) {
      conditions.push(
        Prisma.sql`DATE_PART('year', AGE(CURRENT_DATE, p.fecha_nacimiento)) >= ${params.edadMin}`,
      );
    }

    if (params.edadMax != null) {
      conditions.push(
        Prisma.sql`DATE_PART('year', AGE(CURRENT_DATE, p.fecha_nacimiento)) <= ${params.edadMax}`,
      );
    }

    conditions.push(Prisma.sql`p.fecha_nacimiento IS NOT NULL`);

    return Prisma.join(conditions, ' AND ');
  }

  private clasificadoCte(params: {
    wherePaciente: Prisma.Sql;
    periodo: PeriodoBounds;
    diasSinControl: number;
    diasProximo: number;
  }) {
    const { wherePaciente, periodo, diasSinControl, diasProximo } = params;

    return Prisma.sql`
      WITH primeras AS (
        SELECT paciente_id, MIN(fecha_atencion) AS primera_atencion
        FROM atenciones
        GROUP BY paciente_id
      ),
      ultimas AS (
        SELECT paciente_id, MAX(fecha_atencion) AS ultima_atencion
        FROM atenciones
        GROUP BY paciente_id
      ),
      activos AS (
        SELECT DISTINCT paciente_id
        FROM atenciones
        WHERE fecha_atencion >= ${periodo.desde}
          AND fecha_atencion < ${periodo.hasta}
      ),
      ultimo_seg AS (
        SELECT DISTINCT ON (paciente_id)
          paciente_id,
          fecha_control,
          hba1c,
          glucosa_ayunas,
          en_meta
        FROM seguimientos_dm2
        ORDER BY paciente_id, fecha_control DESC
      ),
      clasificado AS (
        SELECT
          p.id,
          p.nombres,
          p.ape_paterno,
          p.ape_materno,
          p.sexo,
          p.distrito,
          DATE_PART('year', AGE(CURRENT_DATE, p.fecha_nacimiento))::int AS edad,
          p.proximo_control,
          pr.primera_atencion,
          ul.ultima_atencion,
          us.fecha_control AS ultimo_control,
          us.hba1c,
          us.glucosa_ayunas,
          us.en_meta,
          CASE
            WHEN (us.hba1c IS NOT NULL AND us.hba1c::numeric >= 8)
              OR (us.glucosa_ayunas IS NOT NULL AND us.glucosa_ayunas::numeric >= 180)
              OR us.en_meta = FALSE
            THEN 'CRITICO'
            WHEN p.proximo_control IS NOT NULL AND p.proximo_control < CURRENT_DATE
              OR (
                p.proximo_control IS NULL
                AND COALESCE(us.fecha_control, ul.ultima_atencion::date) IS NOT NULL
                AND COALESCE(us.fecha_control, ul.ultima_atencion::date)
                  < (CURRENT_DATE - (${diasSinControl}::int || ' days')::interval)
              )
              OR (
                p.proximo_control IS NULL
                AND us.fecha_control IS NULL
                AND ul.ultima_atencion IS NULL
              )
            THEN 'ATRASADO'
            WHEN p.proximo_control IS NOT NULL
              AND p.proximo_control >= CURRENT_DATE
              AND p.proximo_control <= (CURRENT_DATE + (${diasProximo}::int || ' days')::interval)
            THEN 'PROXIMO'
            ELSE 'ESTABLE'
          END AS nivel_riesgo,
          CASE
            WHEN pr.primera_atencion IS NOT NULL
              AND pr.primera_atencion >= ${periodo.desde}
              AND pr.primera_atencion < ${periodo.hasta}
            THEN TRUE ELSE FALSE
          END AS es_nuevo_periodo,
          CASE WHEN ac.paciente_id IS NOT NULL THEN TRUE ELSE FALSE END AS activo_periodo,
          CASE
            WHEN COALESCE(us.fecha_control, ul.ultima_atencion::date) IS NOT NULL
              AND COALESCE(us.fecha_control, ul.ultima_atencion::date)
                >= (CURRENT_DATE - (${diasSinControl}::int || ' days')::interval)
            THEN TRUE ELSE FALSE
          END AS seguimiento_actualizado,
          CASE
            WHEN p.proximo_control IS NOT NULL AND p.proximo_control >= CURRENT_DATE
            THEN TRUE ELSE FALSE
          END AS cita_pendiente
        FROM pacientes p
        LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
        LEFT JOIN primeras pr ON pr.paciente_id = p.id
        LEFT JOIN ultimas ul ON ul.paciente_id = p.id
        LEFT JOIN activos ac ON ac.paciente_id = p.id
        LEFT JOIN ultimo_seg us ON us.paciente_id = p.id
        WHERE ${wherePaciente}
      )
    `;
  }

  async aggregateEpidemiologico(params: {
    distrito?: string;
    sexo: 'M' | 'F' | 'AMBOS';
    edadMin?: number;
    edadMax?: number;
    periodo: PeriodoBounds;
    periodoAnterior: PeriodoBounds | null;
    diasSinControl: number;
    diasProximo: number;
  }) {
    const wherePaciente = this.buildPacienteFiltrosSql(params);
    const cte = this.clasificadoCte({
      wherePaciente,
      periodo: params.periodo,
      diasSinControl: params.diasSinControl,
      diasProximo: params.diasProximo,
    });

    const [main] = await this.prisma.$queryRaw<AggRow[]>`
      ${cte}
      SELECT
        json_build_object(
          'total_pacientes', COUNT(*)::int,
          'casos_nuevos', COUNT(*) FILTER (WHERE es_nuevo_periodo)::int,
          'activos_periodo', COUNT(*) FILTER (WHERE activo_periodo)::int,
          'criticos', COUNT(*) FILTER (WHERE nivel_riesgo = 'CRITICO')::int,
          'atrasados', COUNT(*) FILTER (WHERE nivel_riesgo = 'ATRASADO')::int,
          'proximos', COUNT(*) FILTER (WHERE nivel_riesgo = 'PROXIMO')::int,
          'seguimiento_actualizado', COUNT(*) FILTER (WHERE seguimiento_actualizado)::int,
          'citas_pendientes', COUNT(*) FILTER (WHERE cita_pendiente)::int
        ) AS indicadores,
        (
          SELECT COALESCE(json_agg(row_to_json(s) ORDER BY s.total DESC), '[]'::json)
          FROM (
            SELECT COALESCE(sexo::text, 'ND') AS clave, COUNT(*)::int AS total
            FROM clasificado
            GROUP BY 1
          ) s
        ) AS por_sexo,
        (
          SELECT COALESCE(json_agg(row_to_json(ed) ORDER BY ed.ord), '[]'::json)
          FROM (
            SELECT
              CASE
                WHEN edad < 18 THEN '<18'
                WHEN edad BETWEEN 18 AND 29 THEN '18-29'
                WHEN edad BETWEEN 30 AND 44 THEN '30-44'
                WHEN edad BETWEEN 45 AND 59 THEN '45-59'
                ELSE '60+'
              END AS clave,
              COUNT(*)::int AS total,
              CASE
                WHEN edad < 18 THEN 1
                WHEN edad BETWEEN 18 AND 29 THEN 2
                WHEN edad BETWEEN 30 AND 44 THEN 3
                WHEN edad BETWEEN 45 AND 59 THEN 4
                ELSE 5
              END AS ord
            FROM clasificado
            GROUP BY 1, 3
          ) ed
        ) AS por_edad,
        (
          SELECT COALESCE(json_agg(row_to_json(d) ORDER BY d.total DESC), '[]'::json)
          FROM (
            SELECT
              COALESCE(UPPER(BTRIM(distrito)), 'SIN DISTRITO') AS clave,
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE nivel_riesgo = 'CRITICO')::int AS criticos,
              COUNT(*) FILTER (WHERE nivel_riesgo = 'ATRASADO')::int AS atrasados
            FROM clasificado
            GROUP BY 1
            ORDER BY total DESC
            LIMIT 12
          ) d
        ) AS por_distrito,
        (
          SELECT COALESCE(json_agg(row_to_json(r) ORDER BY r.total DESC), '[]'::json)
          FROM (
            SELECT nivel_riesgo AS clave, COUNT(*)::int AS total
            FROM clasificado
            GROUP BY 1
          ) r
        ) AS por_riesgo,
        (
          SELECT COALESCE(json_agg(row_to_json(p) ORDER BY p.prioridad, p.edad DESC), '[]'::json)
          FROM (
            SELECT
              id,
              nombres,
              ape_paterno,
              ape_materno,
              distrito,
              nivel_riesgo,
              edad,
              CASE nivel_riesgo WHEN 'CRITICO' THEN 1 ELSE 2 END AS prioridad
            FROM clasificado
            WHERE nivel_riesgo IN ('CRITICO', 'ATRASADO')
            ORDER BY prioridad, edad DESC
            LIMIT 10
          ) p
        ) AS prioritarios
      FROM clasificado
    `;

    let indicadoresAnterior: {
      total_pacientes: number;
      casos_nuevos: number;
      criticos: number;
      atrasados: number;
    } | null = null;

    if (params.periodoAnterior) {
      const ctePrev = this.clasificadoCte({
        wherePaciente,
        periodo: params.periodoAnterior,
        diasSinControl: params.diasSinControl,
        diasProximo: params.diasProximo,
      });

      const [prev] = await this.prisma.$queryRaw<
        Array<{
          total_pacientes: number;
          casos_nuevos: number;
          criticos: number;
          atrasados: number;
        }>
      >`
        ${ctePrev}
        SELECT
          COUNT(*)::int AS total_pacientes,
          COUNT(*) FILTER (WHERE es_nuevo_periodo)::int AS casos_nuevos,
          COUNT(*) FILTER (WHERE nivel_riesgo = 'CRITICO')::int AS criticos,
          COUNT(*) FILTER (WHERE nivel_riesgo = 'ATRASADO')::int AS atrasados
        FROM clasificado
      `;
      indicadoresAnterior = prev ?? null;
    }

    const tendenciaMensual = await this.prisma.$queryRaw<
      Array<{ anio: number; mes: number; pacientes: number; atenciones: number }>
    >`
      WITH pacientes_filtrados AS (
        SELECT p.id
        FROM pacientes p
        LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
        WHERE ${wherePaciente}
      )
      SELECT
        EXTRACT(YEAR FROM a.fecha_atencion)::int AS anio,
        EXTRACT(MONTH FROM a.fecha_atencion)::int AS mes,
        COUNT(DISTINCT a.paciente_id)::int AS pacientes,
        COUNT(*)::int AS atenciones
      FROM atenciones a
      INNER JOIN pacientes_filtrados pf ON pf.id = a.paciente_id
      WHERE a.fecha_atencion >= (${params.periodo.desde}::timestamp - INTERVAL '11 months')
        AND a.fecha_atencion < ${params.periodo.hasta}
      GROUP BY 1, 2
      ORDER BY anio ASC, mes ASC
    `;

    const indicadores = main?.indicadores ?? {
      total_pacientes: 0,
      casos_nuevos: 0,
      activos_periodo: 0,
      criticos: 0,
      atrasados: 0,
      proximos: 0,
      seguimiento_actualizado: 0,
      citas_pendientes: 0,
    };

    return {
      indicadores: {
        total_pacientes: BigInt(indicadores.total_pacientes),
        casos_nuevos: BigInt(indicadores.casos_nuevos),
        activos_periodo: BigInt(indicadores.activos_periodo),
        criticos: BigInt(indicadores.criticos),
        atrasados: BigInt(indicadores.atrasados),
        proximos: BigInt(indicadores.proximos),
        seguimiento_actualizado: BigInt(indicadores.seguimiento_actualizado),
        citas_pendientes: BigInt(indicadores.citas_pendientes),
      },
      indicadoresAnterior: indicadoresAnterior
        ? {
            total_pacientes: BigInt(indicadoresAnterior.total_pacientes),
            casos_nuevos: BigInt(indicadoresAnterior.casos_nuevos),
            criticos: BigInt(indicadoresAnterior.criticos),
            atrasados: BigInt(indicadoresAnterior.atrasados),
          }
        : null,
      porSexo: (main?.por_sexo ?? []).map((item) => ({
        clave: item.clave,
        total: BigInt(item.total),
      })),
      porEdad: (main?.por_edad ?? []).map((item) => ({
        clave: item.clave,
        total: BigInt(item.total),
      })),
      porDistrito: (main?.por_distrito ?? []).map((item) => ({
        clave: item.clave,
        total: BigInt(item.total),
        criticos: BigInt(item.criticos),
        atrasados: BigInt(item.atrasados),
      })),
      porRiesgo: (main?.por_riesgo ?? []).map((item) => ({
        clave: item.clave,
        total: BigInt(item.total),
      })),
      tendenciaMensual: tendenciaMensual.map((item) => ({
        anio: item.anio,
        mes: item.mes,
        pacientes: BigInt(item.pacientes),
        atenciones: BigInt(item.atenciones),
      })),
      prioritarios: main?.prioritarios ?? [],
    };
  }
}
