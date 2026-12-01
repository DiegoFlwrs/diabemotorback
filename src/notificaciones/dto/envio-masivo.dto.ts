import { ArrayMinSize, IsArray, IsEnum, IsUUID } from 'class-validator';

export enum CanalEnvio {
  CORREO = 'CORREO',
  SMS = 'SMS',
  AMBOS = 'AMBOS',
}

export class EnvioMasivoDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  pacienteIds!: string[];

  @IsEnum(CanalEnvio)
  canal!: CanalEnvio;
}
