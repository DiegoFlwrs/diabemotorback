import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
} from 'class-validator';
import { RolUsuario } from '../../../generated/prisma/client.js';

export class CreateUsuarioDto {
  @IsString()
  @MinLength(3)
  usuario!: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-záéíóúñ])(?=.*[A-ZÁÉÍÓÚÑ])(?=.*\d)(?=.*[!@#$%&*_+=?\-]).{8,}$/, {
    message:
      'La contraseña debe tener mínimo 8 caracteres, mayúscula, minúscula, número y símbolo',
  })
  password!: string;

  @IsString()
  @MinLength(2)
  nombre!: string;

  @IsEmail()
  email!: string;

  @IsEnum(RolUsuario)
  rol!: RolUsuario;

  @IsOptional()
  @IsUUID()
  establecimientoId?: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
