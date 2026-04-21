import { IsNotEmpty, IsOptional, IsString, IsEnum, IsNumber } from 'class-validator';

export enum MemberLevel {
  BRONZE = 'bronze',
  SILVER = 'silver',
  GOLD = 'gold',
  PLATINUM = 'platinum',
  DIAMOND = 'diamond',
}

export class CreateMemberDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEnum(MemberLevel)
  level?: MemberLevel;

  @IsNotEmpty()
  @IsString()
  namespaceId: string;

  @IsOptional()
  userId?: string;
}

export class AddPointsDto {
  @IsNotEmpty()
  @IsNumber()
  points: number;

  @IsOptional()
  @IsString()
  description?: string;
}
