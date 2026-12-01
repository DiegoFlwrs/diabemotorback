import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export enum ContactoFiltro {
  TODOS = 'TODOS',
  CORREO = 'CORREO',
  CELULAR = 'CELULAR',
  AMBOS = 'AMBOS',
}

export class ListNotificacionesDto {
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
  limit?: number = 20;

  @IsOptional()
  @IsEnum(ContactoFiltro)
  contacto?: ContactoFiltro = ContactoFiltro.TODOS;
}
