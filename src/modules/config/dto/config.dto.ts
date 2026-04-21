import { IsEnum, IsNotEmpty, IsOptional, IsString, IsBoolean, IsNumber } from 'class-validator';
import { ConfigDataType } from '../../../core/entities';

export class CreateConfigDto {
  @IsNotEmpty()
  @IsString()
  key: string;

  @IsNotEmpty()
  @IsEnum(ConfigDataType)
  dataType: ConfigDataType;

  @IsOptional()
  stringValue?: string;

  @IsOptional()
  @IsNumber()
  numberValue?: number;

  @IsOptional()
  @IsBoolean()
  booleanValue?: boolean;

  @IsOptional()
  jsonValue?: any;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isEncrypted?: boolean;

  @IsNotEmpty()
  @IsString()
  namespaceId: string;
}

export class UpdateConfigDto {
  @IsOptional()
  @IsString()
  key?: string;

  @IsOptional()
  @IsEnum(ConfigDataType)
  dataType?: ConfigDataType;

  @IsOptional()
  stringValue?: string;

  @IsOptional()
  @IsNumber()
  numberValue?: number;

  @IsOptional()
  @IsBoolean()
  booleanValue?: boolean;

  @IsOptional()
  jsonValue?: any;

  @IsOptional()
  @IsString()
  description?: string;
}

export class SetConfigValueDto {
  @IsNotEmpty()
  value: any;
}

export class ConfigValueDto {
  key: string;
  value: any;
  dataType: ConfigDataType;
  description?: string;
}
