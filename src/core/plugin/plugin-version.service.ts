import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryRunner, DataSource, Not } from 'typeorm';
import { Plugin, PluginVersion } from '../entities';
import {
  PublishVersionDto,
  QueryVersionsDto,
  VersionDiffDto,
  VersionSortBy,
  SortOrder,
  VersionBumpType,
  RollbackVersionDto,
} from './dto/plugin-version.dto';
import {
  SemVer,
  isValidVersion,
  compareVersions,
  getNextVersion,
} from '../utils/semver.utils';
import { PluginEventEmitterService } from '../../modules/websocket/services/plugin-event-emitter.service';
import { PluginState } from '../../modules/websocket/types/websocket.types';

export interface RollbackResult {
  previousVersion: string;
  targetVersion: string;
  success: boolean;
  reason?: string;
  changelog?: string;
}

@Injectable()
export class PluginVersionService {
  private readonly logger = new Logger(PluginVersionService.name);

  constructor(
    @InjectRepository(Plugin)
    private readonly pluginRepository: Repository<Plugin>,
    @InjectRepository(PluginVersion)
    private readonly versionRepository: Repository<PluginVersion>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: PluginEventEmitterService,
  ) {}

  async publishVersion(
    pluginName: string,
    publishDto: PublishVersionDto,
    userId?: string,
  ): Promise<PluginVersion> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const existingVersions = await this.versionRepository.find({
      where: { pluginId: plugin.id },
      select: ['version'],
    });

    const versionStrings = existingVersions.map((v) => v.version);

    let newVersion: string;

    if (publishDto.version) {
      if (!isValidVersion(publishDto.version)) {
        throw new BadRequestException(
          `Invalid version: ${publishDto.version}. Must follow SemVer (major.minor.patch)`,
        );
      }

      if (versionStrings.includes(publishDto.version)) {
        throw new ConflictException(
          `Version "${publishDto.version}" already exists for plugin "${pluginName}"`,
        );
      }

      newVersion = publishDto.version;
    } else {
      if (versionStrings.length === 0) {
        newVersion = '1.0.0';
      } else {
        const bumpType = this.mapBumpType(publishDto.bumpType);
        newVersion = getNextVersion(versionStrings, bumpType);
      }
    }

    const content = publishDto.content || {
      name: plugin.name,
      enabled: plugin.enabled,
      priority: plugin.priority,
      dependencies: plugin.dependencies,
      metadata: plugin.metadata,
    };

    content.metadata = {
      ...content.metadata,
      version: newVersion,
    };

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.startTransaction();

    try {
      const newVersionEntity = queryRunner.manager.create(PluginVersion, {
        version: newVersion,
        content,
        changelog: publishDto.changelog || null,
        isLatest: publishDto.setAsLatest ?? true,
        pluginId: plugin.id,
        createdBy: userId || null,
      });

      const savedVersion = await queryRunner.manager.save(newVersionEntity);

      if (publishDto.setAsLatest) {
        await queryRunner.manager.update(
          PluginVersion,
          { pluginId: plugin.id, id: Not(savedVersion.id) },
          { isLatest: false },
        );

        await queryRunner.manager.update(
          Plugin,
          { id: plugin.id },
          {
            latestVersion: newVersion,
            enabled: content.enabled,
            priority: content.priority,
            dependencies: content.dependencies,
            metadata: content.metadata,
          },
        );
      }

      await queryRunner.commitTransaction();

      this.logger.log(
        `Published version ${newVersion} for plugin ${pluginName}`,
      );

      if (publishDto.setAsLatest) {
        const state = this.buildPluginState({
          ...plugin,
          ...content,
          latestVersion: newVersion,
        });
        this.eventEmitter.emitPluginVersionChanged(plugin.id, pluginName, newVersion, state);
      }

      return savedVersion;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getVersions(
    pluginName: string,
    queryDto: QueryVersionsDto,
  ): Promise<PluginVersion[]> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const queryBuilder = this.versionRepository
      .createQueryBuilder('version')
      .where('version.pluginId = :pluginId', { pluginId: plugin.id });

    if (queryDto.sortBy === VersionSortBy.VERSION) {
      queryBuilder.orderBy('version.version', queryDto.sortOrder);
    } else {
      queryBuilder.orderBy('version.publishedAt', queryDto.sortOrder);
    }

    const versions = await queryBuilder.getMany();

    if (queryDto.sortBy === VersionSortBy.VERSION) {
      return this.sortVersionsBySemVer(versions, queryDto.sortOrder);
    }

    return versions;
  }

  async getVersion(pluginName: string, version: string): Promise<PluginVersion> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const pluginVersion = await this.versionRepository.findOne({
      where: { pluginId: plugin.id, version },
    });

    if (!pluginVersion) {
      throw new NotFoundException(
        `Version "${version}" not found for plugin "${pluginName}"`,
      );
    }

    return pluginVersion;
  }

  async getLatestVersion(pluginName: string): Promise<PluginVersion> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const latestVersion = await this.versionRepository.findOne({
      where: { pluginId: plugin.id, isLatest: true },
    });

    if (!latestVersion) {
      const allVersions = await this.versionRepository.find({
        where: { pluginId: plugin.id },
      });

      if (allVersions.length === 0) {
        throw new NotFoundException(`No versions found for plugin "${pluginName}"`);
      }

      return this.sortVersionsBySemVer(allVersions, SortOrder.DESC)[0];
    }

    return latestVersion;
  }

  async switchToVersion(
    pluginName: string,
    targetVersion: string,
  ): Promise<PluginVersion> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const version = await this.versionRepository.findOne({
      where: { pluginId: plugin.id, version: targetVersion },
    });

    if (!version) {
      throw new NotFoundException(
        `Version "${targetVersion}" not found for plugin "${pluginName}"`,
      );
    }

    if (version.isLatest) {
      this.logger.log(
        `Version ${targetVersion} is already the latest version for plugin ${pluginName}`,
      );
      return version;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        PluginVersion,
        { pluginId: plugin.id },
        { isLatest: false },
      );

      await queryRunner.manager.update(
        PluginVersion,
        { id: version.id },
        { isLatest: true },
      );

      await queryRunner.manager.update(
        Plugin,
        { id: plugin.id },
        {
          latestVersion: targetVersion,
          enabled: version.content.enabled,
          priority: version.content.priority,
          dependencies: version.content.dependencies,
          metadata: version.content.metadata,
        },
      );

      await queryRunner.commitTransaction();

      this.logger.log(
        `Switched plugin ${pluginName} to version ${targetVersion}`,
      );

      const state = this.buildPluginState({
        ...plugin,
        ...version.content,
        latestVersion: targetVersion,
      });
      this.eventEmitter.emitPluginVersionChanged(plugin.id, pluginName, targetVersion, state);

      return { ...version, isLatest: true };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async compareVersions(
    pluginName: string,
    baseVersion: string,
    targetVersion: string,
  ): Promise<VersionDiffDto> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const [versionA, versionB] = await Promise.all([
      this.versionRepository.findOne({
        where: { pluginId: plugin.id, version: baseVersion },
      }),
      this.versionRepository.findOne({
        where: { pluginId: plugin.id, version: targetVersion },
      }),
    ]);

    if (!versionA) {
      throw new NotFoundException(
        `Version "${baseVersion}" not found for plugin "${pluginName}"`,
      );
    }

    if (!versionB) {
      throw new NotFoundException(
        `Version "${targetVersion}" not found for plugin "${pluginName}"`,
      );
    }

    const diff = this.computeDiff(versionA.content, versionB.content);
    const rawDiff = this.generateRawDiff(
      versionA.content,
      versionB.content,
      baseVersion,
      targetVersion,
    );

    return {
      versionA: baseVersion,
      versionB: targetVersion,
      diff,
      rawDiff,
    };
  }

  async createInitialVersion(plugin: Plugin, userId?: string): Promise<PluginVersion> {
    const content = {
      name: plugin.name,
      enabled: plugin.enabled,
      priority: plugin.priority,
      dependencies: plugin.dependencies,
      metadata: plugin.metadata,
    };

    const version = this.versionRepository.create({
      version: '1.0.0',
      content,
      changelog: 'Initial version',
      isLatest: true,
      pluginId: plugin.id,
      createdBy: userId || null,
    });

    return this.versionRepository.save(version);
  }

  async getPreviousVersion(pluginName: string): Promise<PluginVersion | null> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const allVersions = await this.versionRepository.find({
      where: { pluginId: plugin.id },
      order: { publishedAt: 'DESC' },
    });

    if (allVersions.length <= 1) {
      return null;
    }

    const sortedVersions = this.sortVersionsBySemVer(allVersions, SortOrder.DESC);
    const currentLatest = sortedVersions.find(v => v.isLatest) || sortedVersions[0];
    const currentIndex = sortedVersions.findIndex(v => v.id === currentLatest.id);

    if (currentIndex < sortedVersions.length - 1) {
      return sortedVersions[currentIndex + 1];
    }

    return null;
  }

  async rollbackVersion(
    pluginName: string,
    rollbackDto?: RollbackVersionDto,
    userId?: string,
  ): Promise<RollbackResult> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const previousVersion = await this.getPreviousVersion(pluginName);
    if (!previousVersion) {
      throw new BadRequestException(
        `No previous version available for plugin "${pluginName}"`,
      );
    }

    const currentLatest = await this.getLatestVersion(pluginName);
    const reason = rollbackDto?.reason || 'Rollback to previous version';
    const changelog = `Rollback from ${currentLatest.version} to ${previousVersion.version}${reason ? `: ${reason}` : ''}`;

    const result = await this.rollbackToVersion(
      pluginName,
      previousVersion.version,
      changelog,
      userId,
    );

    return {
      ...result,
      reason,
    };
  }

  async rollbackToVersion(
    pluginName: string,
    targetVersion: string,
    changelog?: string,
    userId?: string,
  ): Promise<RollbackResult> {
    const plugin = await this.pluginRepository.findOne({
      where: { name: pluginName, isDeleted: false },
    });

    if (!plugin) {
      throw new NotFoundException(`Plugin "${pluginName}" not found`);
    }

    const currentLatest = await this.getLatestVersion(pluginName);
    const targetVersionEntity = await this.versionRepository.findOne({
      where: { pluginId: plugin.id, version: targetVersion },
    });

    if (!targetVersionEntity) {
      throw new NotFoundException(
        `Version "${targetVersion}" not found for plugin "${pluginName}"`,
      );
    }

    if (targetVersionEntity.isLatest) {
      return {
        previousVersion: currentLatest.version,
        targetVersion: targetVersion,
        success: true,
        reason: 'Already at target version',
      };
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        PluginVersion,
        { pluginId: plugin.id },
        { isLatest: false },
      );

      await queryRunner.manager.update(
        PluginVersion,
        { id: targetVersionEntity.id },
        { isLatest: true },
      );

      await queryRunner.manager.update(
        Plugin,
        { id: plugin.id },
        {
          latestVersion: targetVersion,
          enabled: targetVersionEntity.content.enabled,
          priority: targetVersionEntity.content.priority,
          dependencies: targetVersionEntity.content.dependencies,
          metadata: targetVersionEntity.content.metadata,
        },
      );

      await queryRunner.commitTransaction();

      const rollbackChangelog = changelog || `Rollback from ${currentLatest.version} to ${targetVersion}`;
      this.logger.log(
        `Rolled back plugin ${pluginName} from ${currentLatest.version} to ${targetVersion}`,
      );

      const state = this.buildPluginState({
        ...plugin,
        ...targetVersionEntity.content,
        latestVersion: targetVersion,
      });
      this.eventEmitter.emitPluginVersionChanged(plugin.id, pluginName, targetVersion, state);

      return {
        previousVersion: currentLatest.version,
        targetVersion: targetVersion,
        success: true,
        changelog: rollbackChangelog,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private mapBumpType(bumpType?: VersionBumpType): 'major' | 'minor' | 'patch' | 'prerelease' {
    switch (bumpType) {
      case VersionBumpType.MAJOR:
        return 'major';
      case VersionBumpType.MINOR:
        return 'minor';
      case VersionBumpType.PRERELEASE:
        return 'prerelease';
      default:
        return 'patch';
    }
  }

  private sortVersionsBySemVer(
    versions: PluginVersion[],
    order: SortOrder,
  ): PluginVersion[] {
    return [...versions].sort((a, b) => {
      const comparison = compareVersions(a.version, b.version);
      return order === SortOrder.DESC ? -comparison : comparison;
    });
  }

  private computeDiff(objA: any, objB: any): VersionDiffDto['diff'] {
    const added: string[] = [];
    const removed: string[] = [];
    const changed: VersionDiffDto['diff']['changed'] = [];

    const allKeys = new Set([...Object.keys(objA || {}), ...Object.keys(objB || {})]);

    for (const key of allKeys) {
      const valueA = objA?.[key];
      const valueB = objB?.[key];

      if (!(key in (objA || {}))) {
        added.push(key);
      } else if (!(key in (objB || {}))) {
        removed.push(key);
      } else if (JSON.stringify(valueA) !== JSON.stringify(valueB)) {
        changed.push({
          field: key,
          oldValue: valueA,
          newValue: valueB,
        });
      }
    }

    return { added, removed, changed };
  }

  private generateRawDiff(
    objA: any,
    objB: any,
    versionA: string,
    versionB: string,
  ): string {
    const lines: string[] = [];
    lines.push(`--- a/${versionA}`);
    lines.push(`+++ b/${versionB}`);

    const allKeys = new Set([...Object.keys(objA || {}), ...Object.keys(objB || {})]);

    for (const key of Array.from(allKeys).sort()) {
      const valueA = objA?.[key];
      const valueB = objB?.[key];

      const strA = JSON.stringify(valueA, null, 2);
      const strB = JSON.stringify(valueB, null, 2);

      if (strA !== strB) {
        lines.push(`@@ -${key} +${key} @@`);
        if (valueA !== undefined) {
          lines.push(`-  "${key}": ${strA}`);
        }
        if (valueB !== undefined) {
          lines.push(`+  "${key}": ${strB}`);
        }
      }
    }

    return lines.join('\n');
  }

  private buildPluginState(plugin: any): PluginState {
    return {
      name: plugin.name,
      enabled: plugin.enabled,
      active: false,
      priority: plugin.priority,
      version: plugin.latestVersion || plugin.metadata?.version,
      description: plugin.metadata?.description,
    };
  }
}
