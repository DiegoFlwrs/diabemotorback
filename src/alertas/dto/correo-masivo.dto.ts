import { ArrayMinSize, IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

export class CorreoMasivoDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  pacienteIds!: string[];

  @IsOptional()
  @IsString()
  asunto?: string;

  @IsOptional()
  @IsString()
  mensaje?: string;
}
