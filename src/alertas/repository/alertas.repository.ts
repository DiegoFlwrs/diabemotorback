import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export type AlertaRow = {
  id: string;
  tipo_documento: string;
  numero_documento: string;
  ape_paterno: string | null;
  ape_materno: string | null;
  nombres: string;
  email: string | null;
  telefono: string | null;
  proximo_control: Date | null;
  establecimiento_nombre: string | null;
  ultima_atencion: Date | null;
  ultimo_control: Date | null;
  hba1c: string | null;
  glucosa_ayunas: string | null;
  en_meta: boolean | null;
  tipo_alerta: 'CRITICO' | 'ATRASADO' | 'PROXIMO';
  motivo: string;
};

@Injectable()
export class AlertasRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAlertas(params: {
    tipo: 'TODOS' | 'CRITICO' | 'ATRASADO' | 'PROXIMO';
    page: number;
    limit: number;
    diasSinControl: number;
    diasProximo: number;
  }) {
    const offset = (params.page - 1) * params.limit;

    const rows = await this.prisma.$queryRaw<AlertaRow[]>`
      WITH base AS (
        SELECT
          p.id,
          p.tipo_documento,
          p.numero_documento,
          p.ape_paterno,
          p.ape_materno,
          p.nombres,
          p.email,
          p.telefono,
          p.proximo_control,
          e.nombre AS establecimiento_nombre,
          a.fecha_atencion AS ultima_atencion,
          s.fecha_control AS ultimo_control,
          s.hba1c::text AS hba1c,
          s.glucosa_ayunas::text AS glucosa_ayunas,
          s.en_meta
        FROM pacientes p
        LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
        LEFT JOIN LATERAL (
          SELECT
            s.fecha_control,
            s.hba1c,
            s.glucosa_ayunas,
            s.en_meta
          FROM seguimientos_dm2 s
          WHERE s.paciente_id = p.id
          ORDER BY s.fecha_control DESC
          LIMIT 1
        ) s ON TRUE
        LEFT JOIN LATERAL (
          SELECT a.fecha_atencion
          FROM atenciones a
          WHERE a.paciente_id = p.id
          ORDER BY a.fecha_atencion DESC
          LIMIT 1
        ) a ON TRUE
      ),
      clasificado AS (
        SELECT
          b.*,
          CASE
            WHEN (b.hba1c IS NOT NULL AND b.hba1c::numeric >= 8)
              OR (b.glucosa_ayunas IS NOT NULL AND b.glucosa_ayunas::numeric >= 180)
              OR b.en_meta = FALSE
            THEN 'CRITICO'
            WHEN b.proximo_control IS NOT NULL AND b.proximo_control < CURRENT_DATE
              OR (
                b.proximo_control IS NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date) IS NOT NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date)
                  < (CURRENT_DATE - (${params.diasSinControl}::int || ' days')::interval)
              )
              OR (
                b.proximo_control IS NULL
                AND b.ultimo_control IS NULL
                AND b.ultima_atencion IS NULL
              )
            THEN 'ATRASADO'
            WHEN b.proximo_control IS NOT NULL
              AND b.proximo_control >= CURRENT_DATE
              AND b.proximo_control <= (CURRENT_DATE + (${params.diasProximo}::int || ' days')::interval)
            THEN 'PROXIMO'
            ELSE NULL
          END AS tipo_alerta,
          CASE
            WHEN b.hba1c IS NOT NULL AND b.hba1c::numeric >= 8
              THEN 'HbA1c elevada (' || b.hba1c || '%)'
            WHEN b.glucosa_ayunas IS NOT NULL AND b.glucosa_ayunas::numeric >= 180
              THEN 'Glucosa en ayunas elevada (' || b.glucosa_ayunas || ' mg/dL)'
            WHEN b.en_meta = FALSE
              THEN 'Último control fuera de meta'
            WHEN b.proximo_control IS NOT NULL AND b.proximo_control < CURRENT_DATE
              THEN 'Control vencido el ' || to_char(b.proximo_control, 'DD/MM/YYYY')
            WHEN b.proximo_control IS NULL
              AND COALESCE(b.ultimo_control, b.ultima_atencion::date) IS NOT NULL
              AND COALESCE(b.ultimo_control, b.ultima_atencion::date)
                < (CURRENT_DATE - (${params.diasSinControl}::int || ' days')::interval)
              THEN 'Sin control reciente (> ' || ${params.diasSinControl}::int || ' días)'
            WHEN b.proximo_control IS NULL AND b.ultimo_control IS NULL AND b.ultima_atencion IS NULL
              THEN 'Sin atenciones ni controles registrados'
            WHEN b.proximo_control IS NOT NULL
              AND b.proximo_control >= CURRENT_DATE
              AND b.proximo_control <= (CURRENT_DATE + (${params.diasProximo}::int || ' days')::interval)
              THEN 'Control próximo el ' || to_char(b.proximo_control, 'DD/MM/YYYY')
            ELSE NULL
          END AS motivo
        FROM base b
      )
      SELECT *
      FROM clasificado
      WHERE tipo_alerta IS NOT NULL
        AND (
          ${params.tipo}::text = 'TODOS'
          OR tipo_alerta = ${params.tipo}::text
        )
      ORDER BY
        CASE tipo_alerta
          WHEN 'CRITICO' THEN 1
          WHEN 'ATRASADO' THEN 2
          ELSE 3
        END,
        proximo_control NULLS LAST,
        ape_paterno ASC NULLS LAST,
        nombres ASC
      LIMIT ${params.limit} OFFSET ${offset}
    `;

    const countRows = await this.prisma.$queryRaw<Array<{ total: bigint }>>`
      WITH base AS (
        SELECT
          p.proximo_control,
          a.fecha_atencion AS ultima_atencion,
          s.fecha_control AS ultimo_control,
          s.hba1c::text AS hba1c,
          s.glucosa_ayunas::text AS glucosa_ayunas,
          s.en_meta
        FROM pacientes p
        LEFT JOIN LATERAL (
          SELECT
            s.fecha_control,
            s.hba1c,
            s.glucosa_ayunas,
            s.en_meta
          FROM seguimientos_dm2 s
          WHERE s.paciente_id = p.id
          ORDER BY s.fecha_control DESC
          LIMIT 1
        ) s ON TRUE
        LEFT JOIN LATERAL (
          SELECT a.fecha_atencion
          FROM atenciones a
          WHERE a.paciente_id = p.id
          ORDER BY a.fecha_atencion DESC
          LIMIT 1
        ) a ON TRUE
      ),
      clasificado AS (
        SELECT
          CASE
            WHEN (b.hba1c IS NOT NULL AND b.hba1c::numeric >= 8)
              OR (b.glucosa_ayunas IS NOT NULL AND b.glucosa_ayunas::numeric >= 180)
              OR b.en_meta = FALSE
            THEN 'CRITICO'
            WHEN b.proximo_control IS NOT NULL AND b.proximo_control < CURRENT_DATE
              OR (
                b.proximo_control IS NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date) IS NOT NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date)
                  < (CURRENT_DATE - (${params.diasSinControl}::int || ' days')::interval)
              )
              OR (
                b.proximo_control IS NULL
                AND b.ultimo_control IS NULL
                AND b.ultima_atencion IS NULL
              )
            THEN 'ATRASADO'
            WHEN b.proximo_control IS NOT NULL
              AND b.proximo_control >= CURRENT_DATE
              AND b.proximo_control <= (CURRENT_DATE + (${params.diasProximo}::int || ' days')::interval)
            THEN 'PROXIMO'
            ELSE NULL
          END AS tipo_alerta
        FROM base b
      )
      SELECT COUNT(*)::bigint AS total
      FROM clasificado
      WHERE tipo_alerta IS NOT NULL
        AND (
          ${params.tipo}::text = 'TODOS'
          OR tipo_alerta = ${params.tipo}::text
        )
    `;

    return {
      data: rows,
      total: Number(countRows[0]?.total ?? 0),
    };
  }

  findEmailsByIds(ids: string[]) {
    return this.prisma.paciente.findMany({
      where: {
        id: { in: ids },
        email: { not: null },
      },
      select: {
        id: true,
        email: true,
        nombres: true,
        apePaterno: true,
        apeMaterno: true,
      },
    });
  }

  async countResumen(params: {
    diasSinControl: number;
    diasProximo: number;
  }) {
    const rows = await this.prisma.$queryRaw<
      Array<{ critico: bigint; atrasado: bigint; proximo: bigint }>
    >`
      WITH base AS (
        SELECT
          p.proximo_control,
          a.fecha_atencion AS ultima_atencion,
          s.fecha_control AS ultimo_control,
          s.hba1c::text AS hba1c,
          s.glucosa_ayunas::text AS glucosa_ayunas,
          s.en_meta
        FROM pacientes p
        LEFT JOIN LATERAL (
          SELECT
            s.fecha_control,
            s.hba1c,
            s.glucosa_ayunas,
            s.en_meta
          FROM seguimientos_dm2 s
          WHERE s.paciente_id = p.id
          ORDER BY s.fecha_control DESC
          LIMIT 1
        ) s ON TRUE
        LEFT JOIN LATERAL (
          SELECT a.fecha_atencion
          FROM atenciones a
          WHERE a.paciente_id = p.id
          ORDER BY a.fecha_atencion DESC
          LIMIT 1
        ) a ON TRUE
      ),
      clasificado AS (
        SELECT
          CASE
            WHEN (b.hba1c IS NOT NULL AND b.hba1c::numeric >= 8)
              OR (b.glucosa_ayunas IS NOT NULL AND b.glucosa_ayunas::numeric >= 180)
              OR b.en_meta = FALSE
            THEN 'CRITICO'
            WHEN b.proximo_control IS NOT NULL AND b.proximo_control < CURRENT_DATE
              OR (
                b.proximo_control IS NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date) IS NOT NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date)
                  < (CURRENT_DATE - (${params.diasSinControl}::int || ' days')::interval)
              )
              OR (
                b.proximo_control IS NULL
                AND b.ultimo_control IS NULL
                AND b.ultima_atencion IS NULL
              )
            THEN 'ATRASADO'
            WHEN b.proximo_control IS NOT NULL
              AND b.proximo_control >= CURRENT_DATE
              AND b.proximo_control <= (CURRENT_DATE + (${params.diasProximo}::int || ' days')::interval)
            THEN 'PROXIMO'
            ELSE NULL
          END AS tipo_alerta
        FROM base b
      )
      SELECT
        COUNT(*) FILTER (WHERE tipo_alerta = 'CRITICO')::bigint AS critico,
        COUNT(*) FILTER (WHERE tipo_alerta = 'ATRASADO')::bigint AS atrasado,
        COUNT(*) FILTER (WHERE tipo_alerta = 'PROXIMO')::bigint AS proximo
      FROM clasificado
    `;

    return {
      critico: Number(rows[0]?.critico ?? 0),
      atrasado: Number(rows[0]?.atrasado ?? 0),
      proximo: Number(rows[0]?.proximo ?? 0),
    };
  }

  async countAlertasPorSector(params: {
    diasSinControl: number;
    diasProximo: number;
  }) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        sector: string;
        critico: bigint;
        atrasado: bigint;
        proximo: bigint;
      }>
    >`
      WITH base AS (
        SELECT
          COALESCE(NULLIF(TRIM(e.utes), ''), 'Sin UTES') AS sector,
          p.proximo_control,
          a.fecha_atencion AS ultima_atencion,
          s.fecha_control AS ultimo_control,
          s.hba1c::text AS hba1c,
          s.glucosa_ayunas::text AS glucosa_ayunas,
          s.en_meta
        FROM pacientes p
        LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
        LEFT JOIN LATERAL (
          SELECT
            s.fecha_control,
            s.hba1c,
            s.glucosa_ayunas,
            s.en_meta
          FROM seguimientos_dm2 s
          WHERE s.paciente_id = p.id
          ORDER BY s.fecha_control DESC
          LIMIT 1
        ) s ON TRUE
        LEFT JOIN LATERAL (
          SELECT a.fecha_atencion
          FROM atenciones a
          WHERE a.paciente_id = p.id
          ORDER BY a.fecha_atencion DESC
          LIMIT 1
        ) a ON TRUE
      ),
      clasificado AS (
        SELECT
          b.sector,
          CASE
            WHEN (b.hba1c IS NOT NULL AND b.hba1c::numeric >= 8)
              OR (b.glucosa_ayunas IS NOT NULL AND b.glucosa_ayunas::numeric >= 180)
              OR b.en_meta = FALSE
            THEN 'CRITICO'
            WHEN b.proximo_control IS NOT NULL AND b.proximo_control < CURRENT_DATE
              OR (
                b.proximo_control IS NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date) IS NOT NULL
                AND COALESCE(b.ultimo_control, b.ultima_atencion::date)
                  < (CURRENT_DATE - (${params.diasSinControl}::int || ' days')::interval)
              )
              OR (
                b.proximo_control IS NULL
                AND b.ultimo_control IS NULL
                AND b.ultima_atencion IS NULL
              )
            THEN 'ATRASADO'
            WHEN b.proximo_control IS NOT NULL
              AND b.proximo_control >= CURRENT_DATE
              AND b.proximo_control <= (CURRENT_DATE + (${params.diasProximo}::int || ' days')::interval)
            THEN 'PROXIMO'
            ELSE NULL
          END AS tipo_alerta
        FROM base b
      )
      SELECT
        sector,
        COUNT(*) FILTER (WHERE tipo_alerta = 'CRITICO')::bigint AS critico,
        COUNT(*) FILTER (WHERE tipo_alerta = 'ATRASADO')::bigint AS atrasado,
        COUNT(*) FILTER (WHERE tipo_alerta = 'PROXIMO')::bigint AS proximo
      FROM clasificado
      WHERE tipo_alerta IS NOT NULL
      GROUP BY sector
      ORDER BY
        (COUNT(*) FILTER (WHERE tipo_alerta = 'CRITICO')
          + COUNT(*) FILTER (WHERE tipo_alerta = 'ATRASADO')
          + COUNT(*) FILTER (WHERE tipo_alerta = 'PROXIMO')) DESC,
        sector ASC
    `;

    return rows.map((row) => {
      const critico = Number(row.critico);
      const atrasado = Number(row.atrasado);
      const proximo = Number(row.proximo);
      return {
        sector: row.sector,
        critico,
        atrasado,
        proximo,
        total: critico + atrasado + proximo,
      };
    });
  }

  async tendenciaMensual(meses = 12) {
    const atencionRows = await this.prisma.$queryRaw<
      Array<{ mes: string; total: bigint }>
    >`
      SELECT
        to_char(date_trunc('month', a.fecha_atencion), 'YYYY-MM') AS mes,
        COUNT(*)::bigint AS total
      FROM atenciones a
      WHERE a.fecha_atencion >= date_trunc('month', CURRENT_DATE)
        - ((${meses}::int - 1) || ' months')::interval
      GROUP BY 1
      ORDER BY 1
    `;

    const seguimientoRows = await this.prisma.$queryRaw<
      Array<{ mes: string; total: bigint }>
    >`
      SELECT
        to_char(date_trunc('month', s.fecha_control), 'YYYY-MM') AS mes,
        COUNT(*)::bigint AS total
      FROM seguimientos_dm2 s
      WHERE s.fecha_control >= date_trunc('month', CURRENT_DATE)
        - ((${meses}::int - 1) || ' months')::interval
      GROUP BY 1
      ORDER BY 1
    `;

    const map = new Map<
      string,
      { mes: string; atenciones: number; seguimientos: number }
    >();

    for (let i = meses - 1; i >= 0; i -= 1) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - i);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      map.set(key, { mes: key, atenciones: 0, seguimientos: 0 });
    }

    for (const row of atencionRows) {
      const current = map.get(row.mes);
      if (current) current.atenciones = Number(row.total);
    }

    for (const row of seguimientoRows) {
      const current = map.get(row.mes);
      if (current) current.seguimientos = Number(row.total);
    }

    return [...map.values()];
  }
}
