import { BadRequestException, Injectable } from '@nestjs/common';
import { GenerateReporteDto } from '../dto/generate-reporte.dto.js';
import {
  type PeriodoBounds,
  ReportesRepository,
} from '../repository/reportes.repository.js';

const DIAS_SIN_CONTROL = 90;
const DIAS_PROXIMO = 14;

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

@Injectable()
export class ReportesService {
  constructor(private readonly reportesRepository: ReportesRepository) {}

  async getFiltros() {
    const raw = await this.reportesRepository.getFiltrosOpciones();

    return {
      distritos: raw.distritos.map((item) => ({
        value: item.distrito,
        total: Number(item.total),
      })),
      periodos: raw.periodos.map((item) => ({
        anio: item.anio,
        mes: item.mes,
        label: `${MESES[item.mes - 1]} ${item.anio}`,
        total: Number(item.total),
      })),
      sexos: raw.sexos.map((item) => ({
        value: item.sexo,
        total: Number(item.total),
      })),
      gruposEtarios: [
        { value: '18-29', label: '18 a 29 años' },
        { value: '30-44', label: '30 a 44 años' },
        { value: '45-59', label: '45 a 59 años' },
        { value: '60+', label: '60 años a más' },
        { value: 'PERSONALIZADO', label: 'Rango personalizado' },
      ],
    };
  }

  private resolveEdad(dto: GenerateReporteDto): {
    edadMin?: number;
    edadMax?: number;
    etiqueta: string;
  } {
    if (dto.grupoEtario === 'PERSONALIZADO') {
      if (dto.edadMin == null || dto.edadMax == null) {
        throw new BadRequestException(
          'Para rango personalizado indica edad mínima y máxima.',
        );
      }
      if (dto.edadMin > dto.edadMax) {
        throw new BadRequestException(
          'La edad mínima no puede ser mayor que la máxima.',
        );
      }
      return {
        edadMin: dto.edadMin,
        edadMax: dto.edadMax,
        etiqueta: `${dto.edadMin} a ${dto.edadMax} años`,
      };
    }

    switch (dto.grupoEtario) {
      case '18-29':
        return { edadMin: 18, edadMax: 29, etiqueta: '18 a 29 años' };
      case '30-44':
        return { edadMin: 30, edadMax: 44, etiqueta: '30 a 44 años' };
      case '45-59':
        return { edadMin: 45, edadMax: 59, etiqueta: '45 a 59 años' };
      case '60+':
        return { edadMin: 60, edadMax: 120, etiqueta: '60 años a más' };
      default:
        return { etiqueta: 'todas las edades' };
    }
  }

  private buildPeriodo(
    anioInicio: number,
    mesInicio: number,
    anioFin: number,
    mesFin: number,
  ): PeriodoBounds {
    const desde = new Date(Date.UTC(anioInicio, mesInicio - 1, 1, 0, 0, 0));
    const hasta = new Date(Date.UTC(anioFin, mesFin, 1, 0, 0, 0));

    if (desde >= hasta) {
      throw new BadRequestException(
        'El periodo inicial debe ser anterior o igual al periodo final.',
      );
    }

    return { desde, hasta };
  }

  private periodoAnterior(periodo: PeriodoBounds): PeriodoBounds {
    const ms = periodo.hasta.getTime() - periodo.desde.getTime();
    const hasta = new Date(periodo.desde.getTime());
    const desde = new Date(periodo.desde.getTime() - ms);
    return { desde, hasta };
  }

  private labelPeriodo(dto: GenerateReporteDto): string {
    if (dto.anioInicio === dto.anioFin && dto.mesInicio === dto.mesFin) {
      return `${this.capitalize(MESES[dto.mesInicio - 1]!)} ${dto.anioInicio}`;
    }
    return `${this.capitalize(MESES[dto.mesInicio - 1]!)} ${dto.anioInicio} – ${this.capitalize(MESES[dto.mesFin - 1]!)} ${dto.anioFin}`;
  }

  private capitalize(value: string) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  private sexoLabel(sexo: 'M' | 'F' | 'AMBOS') {
    if (sexo === 'M') return 'hombres';
    if (sexo === 'F') return 'mujeres';
    return 'ambos sexos';
  }

  private pct(part: number, total: number): number | null {
    if (total <= 0) return null;
    return Math.round((part / total) * 1000) / 10;
  }

  private variation(current: number, previous: number | null): number | null {
    if (previous == null || previous === 0) return null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
  }

  private formatVariation(value: number | null, sujeto: string): string {
    if (value == null) {
      return `No hay datos suficientes del periodo anterior para comparar ${sujeto}.`;
    }
    if (value === 0) {
      return `${this.capitalize(sujeto)} se mantuvo sin variación respecto al periodo anterior.`;
    }
    const sentido = value > 0 ? 'aumentó' : 'disminuyó';
    return `${this.capitalize(sujeto)} ${sentido} un ${Math.abs(value)}% respecto al periodo anterior.`;
  }

  private toNum(value: bigint | number | null | undefined): number {
    if (value == null) return 0;
    return Number(value);
  }

  async generar(dto: GenerateReporteDto) {
    const edad = this.resolveEdad(dto);
    const periodo = this.buildPeriodo(
      dto.anioInicio,
      dto.mesInicio,
      dto.anioFin,
      dto.mesFin,
    );
    const periodoAnterior = this.periodoAnterior(periodo);
    const periodoLabel = this.labelPeriodo(dto);
    const sexoLabel = this.sexoLabel(dto.sexo);
    const ubicacionLabel = dto.distrito?.trim()
      ? `del distrito de ${this.capitalize(dto.distrito.trim().toLowerCase())}`
      : 'de la Red de Salud de Trujillo';

    const titulo = `Análisis epidemiológico de diabetes mellitus tipo 2 en ${sexoLabel} de ${edad.etiqueta} ${ubicacionLabel} – ${periodoLabel}`;

    const raw = await this.reportesRepository.aggregateEpidemiologico({
      distrito: dto.distrito,
      sexo: dto.sexo,
      edadMin: edad.edadMin,
      edadMax: edad.edadMax,
      periodo,
      periodoAnterior,
      diasSinControl: DIAS_SIN_CONTROL,
      diasProximo: DIAS_PROXIMO,
    });

    const ind = {
      totalPacientes: this.toNum(raw.indicadores.total_pacientes),
      casosNuevos: this.toNum(raw.indicadores.casos_nuevos),
      activosPeriodo: this.toNum(raw.indicadores.activos_periodo),
      criticos: this.toNum(raw.indicadores.criticos),
      atrasados: this.toNum(raw.indicadores.atrasados),
      proximos: this.toNum(raw.indicadores.proximos),
      seguimientoActualizado: this.toNum(
        raw.indicadores.seguimiento_actualizado,
      ),
      citasPendientes: this.toNum(raw.indicadores.citas_pendientes),
    };

    const prev = raw.indicadoresAnterior
      ? {
          totalPacientes: this.toNum(raw.indicadoresAnterior.total_pacientes),
          casosNuevos: this.toNum(raw.indicadoresAnterior.casos_nuevos),
          criticos: this.toNum(raw.indicadoresAnterior.criticos),
          atrasados: this.toNum(raw.indicadoresAnterior.atrasados),
        }
      : null;

    const pctSeguimiento = this.pct(
      ind.seguimientoActualizado,
      ind.totalPacientes,
    );
    const varCasosNuevos = this.variation(
      ind.casosNuevos,
      prev?.casosNuevos ?? null,
    );
    const varCriticos = this.variation(ind.criticos, prev?.criticos ?? null);
    const varAtrasados = this.variation(
      ind.atrasados,
      prev?.atrasados ?? null,
    );

    const porSexo = raw.porSexo.map((item) => ({
      clave: item.clave === 'M' ? 'Masculino' : item.clave === 'F' ? 'Femenino' : item.clave,
      total: this.toNum(item.total),
    }));

    const porEdad = raw.porEdad.map((item) => ({
      clave: item.clave,
      total: this.toNum(item.total),
    }));

    const porDistrito = raw.porDistrito.map((item) => ({
      clave: item.clave,
      total: this.toNum(item.total),
      criticos: this.toNum(item.criticos),
      atrasados: this.toNum(item.atrasados),
    }));

    const porRiesgo = raw.porRiesgo.map((item) => ({
      clave: item.clave,
      total: this.toNum(item.total),
    }));

    const tendenciaMensual = raw.tendenciaMensual.map((item) => ({
      label: `${MESES[item.mes - 1]?.slice(0, 3) ?? item.mes} ${item.anio}`,
      anio: item.anio,
      mes: item.mes,
      pacientes: this.toNum(item.pacientes),
      atenciones: this.toNum(item.atenciones),
    }));

    const topEdad = [...porEdad].sort((a, b) => b.total - a.total)[0];
    const topDistrito = porDistrito[0];
    const altoRiesgo = ind.criticos + ind.atrasados;

    const prioritarios = raw.prioritarios.map((item) => ({
      id: item.id,
      nombreCompleto: [item.ape_paterno, item.ape_materno, item.nombres]
        .filter(Boolean)
        .join(' '),
      distrito: item.distrito,
      nivelRiesgo: item.nivel_riesgo,
      edad: item.edad,
    }));

    const generacion = new Date().toISOString();

    const resumenEjecutivo = {
      paragrafos: [
        `Se analizó la población con diabetes mellitus tipo 2 filtrada por ${sexoLabel}, ${edad.etiqueta} y ubicación ${ubicacionLabel}, para el periodo ${periodoLabel}.`,
        `Se identificaron ${ind.totalPacientes.toLocaleString('es-PE')} pacientes en el universo filtrado. De ellos, ${ind.activosPeriodo.toLocaleString('es-PE')} registraron al menos una atención en el periodo y ${ind.casosNuevos.toLocaleString('es-PE')} corresponden a primera atención (proxy de casos nuevos).`,
        `En la clasificación operativa vigente, ${ind.criticos.toLocaleString('es-PE')} pacientes figuran como críticos y ${ind.atrasados.toLocaleString('es-PE')} como atrasados en control. ${pctSeguimiento == null ? 'No fue posible calcular el porcentaje de seguimiento actualizado.' : `El ${pctSeguimiento}% cuenta con seguimiento/atención dentro de los últimos ${DIAS_SIN_CONTROL} días.`}`,
      ],
      hallazgos: [
        this.formatVariation(varCasosNuevos, 'los casos nuevos'),
        this.formatVariation(varCriticos, 'los pacientes críticos'),
        topEdad
          ? `El grupo etario ${topEdad.clave} concentra ${topEdad.total.toLocaleString('es-PE')} pacientes dentro del universo filtrado.`
          : 'No hay distribución etaria disponible.',
        topDistrito
          ? `La mayor concentración geográfica está en ${topDistrito.clave} (${topDistrito.total.toLocaleString('es-PE')} pacientes).`
          : 'No hay distribución geográfica disponible.',
      ],
    };

    const comparaciones = [
      this.formatVariation(varCasosNuevos, 'los casos nuevos'),
      this.formatVariation(varCriticos, 'el grupo de riesgo crítico'),
      this.formatVariation(varAtrasados, 'los pacientes atrasados'),
      topEdad
        ? `El grupo etario de ${topEdad.clave} concentra la mayor cantidad de pacientes del filtro aplicado.`
        : 'Sin datos etarios para comparar.',
      topDistrito
        ? `${topDistrito.clave} presenta la mayor concentración de casos dentro del conjunto analizado.`
        : 'Sin datos distritales para comparar.',
    ];

    const conclusiones = [
      `El comportamiento observado en ${periodoLabel} muestra ${ind.totalPacientes.toLocaleString('es-PE')} pacientes filtrados, con ${altoRiesgo.toLocaleString('es-PE')} en situación de riesgo operativo (crítico + atrasado).`,
      topEdad
        ? `Se recomienda priorizar intervenciones en el grupo ${topEdad.clave}, que concentra la mayor carga poblacional del filtro.`
        : 'Se requiere completar datos etarios para priorizar grupos poblacionales.',
      topDistrito
        ? `El distrito ${topDistrito.clave} concentra la mayor cantidad de casos y ${topDistrito.atrasados + topDistrito.criticos} pacientes en riesgo operativo.`
        : 'No se identificó un distrito dominante con los filtros actuales.',
      ind.citasPendientes > 0
        ? `Existen ${ind.citasPendientes.toLocaleString('es-PE')} pacientes con cita futura registrada; conviene reforzar recordatorios y confirmación de asistencia.`
        : 'La programación de próximas citas es aún limitada en los registros; se recomienda completar `proximo_control` para mejorar el seguimiento proactivo.',
      'Estas conclusiones se basan exclusivamente en los datos disponibles y no sustituyen el criterio clínico del profesional de salud.',
    ];

    return {
      meta: {
        titulo,
        generadoEn: generacion,
        filtrosAplicados: {
          distrito: dto.distrito?.trim() || null,
          periodo: periodoLabel,
          sexo: dto.sexo,
          grupoEtario: edad.etiqueta,
          edadMin: edad.edadMin ?? null,
          edadMax: edad.edadMax ?? null,
        },
        definiciones: {
          casosNuevos:
            'Pacientes cuya primera atención registrada cae dentro del periodo seleccionado.',
          activosPeriodo:
            'Pacientes del universo filtrado con al menos una atención en el periodo.',
          critico:
            'HbA1c >= 8, glucosa en ayunas >= 180, o ultimo control fuera de meta (si existe seguimiento).',
          atrasado: `Sin control reciente (> ${DIAS_SIN_CONTROL} días) o control vencido, según reglas del sistema.`,
        },
        advertencias: [
          ind.totalPacientes === 0
            ? 'No se encontraron pacientes para los filtros seleccionados.'
            : null,
          prev == null || (prev.casosNuevos === 0 && ind.casosNuevos === 0)
            ? 'La comparación de casos nuevos puede verse limitada por la distribución temporal de atenciones en la base.'
            : null,
          ind.criticos === 0
            ? 'No hay seguimientos DM2 con marcadores clínicos de criticidad; el indicador crítico puede permanecer en cero hasta registrar controles.'
            : null,
        ].filter(Boolean),
      },
      resumenEjecutivo,
      indicadores: {
        totalPacientes: ind.totalPacientes,
        casosNuevos: ind.casosNuevos,
        activosPeriodo: ind.activosPeriodo,
        criticos: ind.criticos,
        atrasados: ind.atrasados,
        proximos: ind.proximos,
        citasPendientes: ind.citasPendientes,
        seguimientoActualizado: ind.seguimientoActualizado,
        porcentajeSeguimientoActualizado: pctSeguimiento,
        variacionCasosNuevosPct: varCasosNuevos,
        variacionCriticosPct: varCriticos,
        variacionAtrasadosPct: varAtrasados,
      },
      tendencias: {
        mensual: tendenciaMensual,
        porSexo,
        porEdad,
        porDistrito,
        porRiesgo,
      },
      criticosYRiesgo: {
        totalAltoRiesgo: altoRiesgo,
        criticos: ind.criticos,
        atrasados: ind.atrasados,
        variacionCriticosPct: varCriticos,
        grupoEtarioMayorCarga: topEdad ?? null,
        distritoMayorCarga: topDistrito ?? null,
        prioritarios,
      },
      comparaciones,
      conclusiones,
    };
  }
}
