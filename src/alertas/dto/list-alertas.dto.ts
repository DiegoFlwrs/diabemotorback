import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export enum TipoAlerta {
  TODOS = 'TODOS',
  CRITICO = 'CRITICO',
  ATRASADO = 'ATRASADO',
  PROXIMO = 'PROXIMO',
}

export class ListAlertasDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 5;

  @IsOptional()
  @IsEnum(TipoAlerta)
  tipo?: TipoAlerta = TipoAlerta.TODOS;
}
