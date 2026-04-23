import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsEnum,
  IsObject,
  IsArray,
  IsBoolean,
  IsNumber,
} from 'class-validator';

export enum VersionBumpType {
  MAJOR = 'major',
  MINOR = 'minor',
  PATCH = 'patch',
  PRERELEASE = 'prerelease',
}

export enum VersionSortBy {
  VERSION = 'version',
  PUBLISHED_AT = 'publishedAt',
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export class PublishVersionDto {
  @IsOptional()
  @IsEnum(VersionBumpType)
  bumpType?: VersionBumpType = VersionBumpType.PATCH;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  changelog?: string;

  @IsOptional()
  @IsObject()
  content?: {
    name: string;
    enabled?: boolean;
    priority?: number;
    dependencies?: string[];
    metadata?: {
      version?: string;
      description?: string;
      author?: string;
      [key: string]: any;
    };
  };

  @IsOptional()
  @IsBoolean()
  setAsLatest?: boolean = true;
}

export class QueryVersionsDto {
  @IsOptional()
  @IsEnum(VersionSortBy)
  sortBy?: VersionSortBy = VersionSortBy.PUBLISHED_AT;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder = SortOrder.DESC;

  @IsOptional()
  @IsBoolean()
  includeContent?: boolean = true;
}

export class SwitchVersionDto {
  @IsNotEmpty()
  @IsString()
  version: string;
}

export class CompareVersionsDto {
  @IsNotEmpty()
  @IsString()
  baseVersion: string;

  @IsNotEmpty()
  @IsString()
  targetVersion: string;
}

export class VersionDiffDto {
  versionA: string;
  versionB: string;
  diff: {
    added: string[];
    removed: string[];
    changed: {
      field: string;
      oldValue: any;
      newValue: any;
    }[];
  };
  rawDiff: string;
}

export class PluginVersionResponseDto {
  id: string;
  version: string;
  pluginId: string;
  pluginName: string;
  content: any;
  changelog: string | null;
  isLatest: boolean;
  createdBy: string | null;
  publishedAt: Date;
}

export class RollbackVersionDto {
  @IsOptional()
  @IsString()
  reason?: string;
}
