import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class GenerateReporteDto {
  @IsOptional()
  @IsString()
  distrito?: string;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anioInicio!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  mesInicio!: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anioFin!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  mesFin!: number;

  @IsIn(['M', 'F', 'AMBOS'])
  sexo!: 'M' | 'F' | 'AMBOS';

  @IsOptional()
  @IsIn(['18-29', '30-44', '45-59', '60+', 'PERSONALIZADO'])
  grupoEtario?: '18-29' | '30-44' | '45-59' | '60+' | 'PERSONALIZADO';

  @ValidateIf((o: GenerateReporteDto) => o.grupoEtario === 'PERSONALIZADO')
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  edadMin?: number;

  @ValidateIf((o: GenerateReporteDto) => o.grupoEtario === 'PERSONALIZADO')
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  edadMax?: number;
}
