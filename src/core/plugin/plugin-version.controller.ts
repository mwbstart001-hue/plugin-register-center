import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PluginVersionService, RollbackResult } from './plugin-version.service';
import {
  PublishVersionDto,
  QueryVersionsDto,
  SwitchVersionDto,
  PluginVersionResponseDto,
  VersionDiffDto,
  RollbackVersionDto,
} from './dto/plugin-version.dto';
import { RequirePermissions } from '../../modules/permission/permission.guard';

@Controller('plugins/:pluginName/versions')
@UseGuards(AuthGuard('jwt'))
export class PluginVersionController {
  constructor(private readonly versionService: PluginVersionService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions('plugin:update')
  async publishVersion(
    @Param('pluginName') pluginName: string,
    @Body() publishDto: PublishVersionDto,
  ) {
    const version = await this.versionService.publishVersion(
      pluginName,
      publishDto,
    );
    return {
      success: true,
      data: this.mapToResponseDto(version),
      message: `Version "${version.version}" published successfully`,
    };
  }

  @Get()
  @RequirePermissions('plugin:read')
  async getVersions(
    @Param('pluginName') pluginName: string,
    @Query() queryDto: QueryVersionsDto,
  ) {
    const versions = await this.versionService.getVersions(
      pluginName,
      queryDto,
    );
    return {
      success: true,
      data: versions.map((v) => this.mapToResponseDto(v)),
    };
  }

  @Get('latest')
  @RequirePermissions('plugin:read')
  async getLatestVersion(@Param('pluginName') pluginName: string) {
    const version = await this.versionService.getLatestVersion(pluginName);
    return {
      success: true,
      data: this.mapToResponseDto(version),
    };
  }

  @Get(':version')
  @RequirePermissions('plugin:read')
  async getVersion(
    @Param('pluginName') pluginName: string,
    @Param('version') version: string,
  ) {
    const pluginVersion = await this.versionService.getVersion(
      pluginName,
      version,
    );
    return {
      success: true,
      data: this.mapToResponseDto(pluginVersion),
    };
  }

  @Post('switch')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('plugin:update')
  async switchVersion(
    @Param('pluginName') pluginName: string,
    @Body() switchDto: SwitchVersionDto,
  ) {
    const version = await this.versionService.switchToVersion(
      pluginName,
      switchDto.version,
    );
    return {
      success: true,
      data: this.mapToResponseDto(version),
      message: `Switched to version "${version.version}" successfully`,
    };
  }

  @Get('compare')
  @RequirePermissions('plugin:read')
  async compareVersions(
    @Param('pluginName') pluginName: string,
    @Query('baseVersion') baseVersion: string,
    @Query('targetVersion') targetVersion: string,
  ) {
    const diff = await this.versionService.compareVersions(
      pluginName,
      baseVersion,
      targetVersion,
    );
    return {
      success: true,
      data: diff,
    };
  }

  @Get('previous')
  @RequirePermissions('plugin:read')
  async getPreviousVersion(@Param('pluginName') pluginName: string) {
    const previousVersion = await this.versionService.getPreviousVersion(pluginName);
    if (!previousVersion) {
      return {
        success: true,
        data: null,
        message: `No previous version available for plugin "${pluginName}"`,
      };
    }
    return {
      success: true,
      data: this.mapToResponseDto(previousVersion),
    };
  }

  @Post('rollback')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('plugin:update')
  async rollbackVersion(
    @Param('pluginName') pluginName: string,
    @Body() rollbackDto?: RollbackVersionDto,
  ) {
    const result = await this.versionService.rollbackVersion(
      pluginName,
      rollbackDto,
    );
    return {
      success: result.success,
      data: result,
      message: `Rolled back from "${result.previousVersion}" to "${result.targetVersion}" successfully`,
    };
  }

  @Post(':version/rollback')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('plugin:update')
  async rollbackToVersion(
    @Param('pluginName') pluginName: string,
    @Param('version') targetVersion: string,
    @Body() rollbackDto?: RollbackVersionDto,
  ) {
    const result = await this.versionService.rollbackToVersion(
      pluginName,
      targetVersion,
      rollbackDto?.reason,
    );
    return {
      success: result.success,
      data: result,
      message: `Rolled back from "${result.previousVersion}" to "${result.targetVersion}" successfully`,
    };
  }

  private mapToResponseDto(version: any): PluginVersionResponseDto {
    return {
      id: version.id,
      version: version.version,
      pluginId: version.pluginId,
      pluginName: version.plugin?.name || version.content?.name,
      content: version.content,
      changelog: version.changelog,
      isLatest: version.isLatest,
      createdBy: version.createdBy,
      publishedAt: version.publishedAt,
    };
  }
}
