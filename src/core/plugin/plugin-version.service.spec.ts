import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PluginVersionService } from './plugin-version.service';
import { Plugin, PluginVersion } from '../entities';
import { PluginEventEmitterService } from '../../modules/websocket/services/plugin-event-emitter.service';
import { DataSource, Repository } from 'typeorm';
import { NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { VersionBumpType, SortOrder, VersionSortBy } from './dto/plugin-version.dto';

const mockQueryRunner = {
  startTransaction: jest.fn(),
  commitTransaction: jest.fn(),
  rollbackTransaction: jest.fn(),
  release: jest.fn(),
  manager: {
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  },
};

const mockPluginRepository = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
};

const mockVersionRepository = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  })),
};

const mockDataSource = {
  createQueryRunner: jest.fn(() => mockQueryRunner),
};

const mockEventEmitter = {
  emitPluginVersionChanged: jest.fn(),
  getStats: jest.fn(),
};

describe('PluginVersionService', () => {
  let service: PluginVersionService;
  let pluginRepository: Repository<Plugin>;
  let versionRepository: Repository<PluginVersion>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginVersionService,
        {
          provide: getRepositoryToken(Plugin),
          useValue: mockPluginRepository,
        },
        {
          provide: getRepositoryToken(PluginVersion),
          useValue: mockVersionRepository,
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
        {
          provide: PluginEventEmitterService,
          useValue: mockEventEmitter,
        },
      ],
    }).compile();

    service = module.get<PluginVersionService>(PluginVersionService);
    pluginRepository = module.get<Repository<Plugin>>(getRepositoryToken(Plugin));
    versionRepository = module.get<Repository<PluginVersion>>(getRepositoryToken(PluginVersion));

    jest.clearAllMocks();
  });

  describe('getVersions', () => {
    it('should return versions for a plugin', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockVersions = [
        { id: 'v1', version: '1.0.0', isLatest: true } as PluginVersion,
        { id: 'v2', version: '1.0.1', isLatest: false } as PluginVersion,
      ];

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.createQueryBuilder.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockVersions),
      });

      const result = await service.getVersions('test-plugin', {
        sortBy: VersionSortBy.PUBLISHED_AT,
        sortOrder: SortOrder.DESC,
        includeContent: true,
      });

      expect(result).toEqual(mockVersions);
      expect(mockPluginRepository.findOne).toHaveBeenCalledWith({
        where: { name: 'test-plugin', isDeleted: false },
      });
    });

    it('should throw NotFoundException when plugin not found', async () => {
      mockPluginRepository.findOne.mockResolvedValue(null);

      await expect(
        service.getVersions('nonexistent', {
          sortBy: VersionSortBy.PUBLISHED_AT,
          sortOrder: SortOrder.DESC,
          includeContent: true,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getVersion', () => {
    it('should return a specific version', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockVersion = { id: 'v1', version: '1.0.0', isLatest: true } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne.mockResolvedValue(mockVersion);

      const result = await service.getVersion('test-plugin', '1.0.0');

      expect(result).toEqual(mockVersion);
    });

    it('should throw NotFoundException when version not found', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne.mockResolvedValue(null);

      await expect(service.getVersion('test-plugin', '99.0.0')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getLatestVersion', () => {
    it('should return latest version marked as isLatest', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatest = { id: 'v2', version: '1.1.0', isLatest: true } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne.mockResolvedValue(mockLatest);

      const result = await service.getLatestVersion('test-plugin');

      expect(result).toEqual(mockLatest);
    });

    it('should return highest semver version when no isLatest marked', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockVersions = [
        { id: 'v1', version: '1.0.0', isLatest: false } as PluginVersion,
        { id: 'v2', version: '1.1.0', isLatest: false } as PluginVersion,
      ];

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne.mockResolvedValue(null);
      mockVersionRepository.find.mockResolvedValue(mockVersions);

      const result = await service.getLatestVersion('test-plugin');

      expect(result.version).toBe('1.1.0');
    });

    it('should throw NotFoundException when no versions exist', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne.mockResolvedValue(null);
      mockVersionRepository.find.mockResolvedValue([]);

      await expect(service.getLatestVersion('test-plugin')).rejects.toThrow(NotFoundException);
    });
  });

  describe('publishVersion', () => {
    it('should create initial version 1.0.0 when no versions exist', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockSavedVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: true,
        pluginId: 'plugin-id',
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([]);

      mockQueryRunner.manager.create.mockReturnValue(mockSavedVersion);
      mockQueryRunner.manager.save.mockResolvedValue(mockSavedVersion);
      mockQueryRunner.manager.update.mockResolvedValue({ affected: 1 });

      const result = await service.publishVersion('test-plugin', {
        bumpType: VersionBumpType.PATCH,
        setAsLatest: true,
      });

      expect(result.version).toBe('1.0.0');
    });

    it('should auto-increment patch version by default', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const existingVersions = [{ version: '1.0.0' }];

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue(existingVersions);

      mockQueryRunner.manager.save.mockResolvedValue({ id: 'v2', version: '1.0.1' });

      const result = await service.publishVersion('test-plugin', {
        bumpType: VersionBumpType.PATCH,
        setAsLatest: true,
      });

      expect(result.version).toBe('1.0.1');
    });

    it('should use provided version when specified', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([{ version: '1.0.0' }]);

      mockQueryRunner.manager.save.mockResolvedValue({ id: 'v2', version: '2.0.0' });

      const result = await service.publishVersion('test-plugin', {
        version: '2.0.0',
        setAsLatest: true,
      });

      expect(result.version).toBe('2.0.0');
    });

    it('should throw BadRequestException for invalid version', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([{ version: '1.0.0' }]);

      await expect(
        service.publishVersion('test-plugin', {
          version: 'invalid',
          setAsLatest: true,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException when version already exists', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([{ version: '1.0.0' }]);

      await expect(
        service.publishVersion('test-plugin', {
          version: '1.0.0',
          setAsLatest: true,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw NotFoundException when plugin not found', async () => {
      mockPluginRepository.findOne.mockResolvedValue(null);

      await expect(
        service.publishVersion('nonexistent', {
          bumpType: VersionBumpType.PATCH,
          setAsLatest: true,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('compareVersions', () => {
    it('should return diff between two versions', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const versionA = {
        id: 'v1',
        version: '1.0.0',
        content: { enabled: false, priority: 10 },
      } as PluginVersion;
      const versionB = {
        id: 'v2',
        version: '1.1.0',
        content: { enabled: true, priority: 20 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(versionA)
        .mockResolvedValueOnce(versionB);

      const result = await service.compareVersions('test-plugin', '1.0.0', '1.1.0');

      expect(result.versionA).toBe('1.0.0');
      expect(result.versionB).toBe('1.1.0');
      expect(result.diff.changed.length).toBeGreaterThan(0);
    });

    it('should throw NotFoundException when base version not found', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({} as PluginVersion);

      await expect(service.compareVersions('test-plugin', 'nonexistent', '1.1.0')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createInitialVersion', () => {
    it('should create initial version 1.0.0', async () => {
      const mockPlugin = {
        id: 'plugin-id',
        name: 'test-plugin',
        enabled: true,
        priority: 10,
        dependencies: [],
        metadata: { version: '1.0.0' },
      } as Plugin;

      mockVersionRepository.create.mockReturnValue({
        version: '1.0.0',
        isLatest: true,
      });
      mockVersionRepository.save.mockResolvedValue({
        id: 'v1',
        version: '1.0.0',
        isLatest: true,
      } as PluginVersion);

      const result = await service.createInitialVersion(mockPlugin);

      expect(result.version).toBe('1.0.0');
      expect(result.isLatest).toBe(true);
    });
  });

  describe('getPreviousVersion', () => {
    it('should return previous version when multiple versions exist', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockVersions = [
        { id: 'v1', version: '1.0.0', isLatest: false } as PluginVersion,
        { id: 'v2', version: '1.1.0', isLatest: true } as PluginVersion,
      ];

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue(mockVersions);

      const result = await service.getPreviousVersion('test-plugin');

      expect(result).not.toBeNull();
      expect(result?.version).toBe('1.0.0');
    });

    it('should return null when only one version exists', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockVersions = [
        { id: 'v1', version: '1.0.0', isLatest: true } as PluginVersion,
      ];

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue(mockVersions);

      const result = await service.getPreviousVersion('test-plugin');

      expect(result).toBeNull();
    });

    it('should return null when no versions exist', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([]);

      const result = await service.getPreviousVersion('test-plugin');

      expect(result).toBeNull();
    });

    it('should throw NotFoundException when plugin not found', async () => {
      mockPluginRepository.findOne.mockResolvedValue(null);

      await expect(service.getPreviousVersion('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('rollbackToVersion', () => {
    it('should rollback to specified version', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatestVersion = {
        id: 'v2',
        version: '1.1.0',
        isLatest: true,
        content: { enabled: true, priority: 20 },
      } as PluginVersion;
      const mockTargetVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: false,
        content: { enabled: false, priority: 10 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(mockTargetVersion);

      mockQueryRunner.manager.update.mockResolvedValue({ affected: 1 });

      const result = await service.rollbackToVersion('test-plugin', '1.0.0');

      expect(result.success).toBe(true);
      expect(result.previousVersion).toBe('1.1.0');
      expect(result.targetVersion).toBe('1.0.0');
    });

    it('should return success without changes when target is already latest', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatestVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: true,
        content: { enabled: true, priority: 10 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(mockLatestVersion);

      const result = await service.rollbackToVersion('test-plugin', '1.0.0');

      expect(result.success).toBe(true);
      expect(result.previousVersion).toBe('1.0.0');
      expect(result.targetVersion).toBe('1.0.0');
    });

    it('should throw NotFoundException when target version not found', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatestVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: true,
        content: { enabled: true, priority: 10 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(null);

      await expect(service.rollbackToVersion('test-plugin', '99.0.0')).rejects.toThrow(NotFoundException);
    });
  });

  describe('rollbackVersion', () => {
    it('should rollback to previous version when available', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatestVersion = {
        id: 'v2',
        version: '1.1.0',
        isLatest: true,
        content: { enabled: true, priority: 20 },
      } as PluginVersion;
      const mockPreviousVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: false,
        content: { enabled: false, priority: 10 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([mockPreviousVersion, mockLatestVersion]);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(mockPreviousVersion);

      mockQueryRunner.manager.update.mockResolvedValue({ affected: 1 });

      const result = await service.rollbackVersion('test-plugin');

      expect(result.success).toBe(true);
      expect(result.previousVersion).toBe('1.1.0');
      expect(result.targetVersion).toBe('1.0.0');
    });

    it('should throw BadRequestException when no previous version available', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatestVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: true,
        content: { enabled: true, priority: 10 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([mockLatestVersion]);

      await expect(service.rollbackVersion('test-plugin')).rejects.toThrow(BadRequestException);
    });

    it('should include reason in result when provided', async () => {
      const mockPlugin = { id: 'plugin-id', name: 'test-plugin', isDeleted: false } as Plugin;
      const mockLatestVersion = {
        id: 'v2',
        version: '1.1.0',
        isLatest: true,
        content: { enabled: true, priority: 20 },
      } as PluginVersion;
      const mockPreviousVersion = {
        id: 'v1',
        version: '1.0.0',
        isLatest: false,
        content: { enabled: false, priority: 10 },
      } as PluginVersion;

      mockPluginRepository.findOne.mockResolvedValue(mockPlugin);
      mockVersionRepository.find.mockResolvedValue([mockPreviousVersion, mockLatestVersion]);
      mockVersionRepository.findOne
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(mockLatestVersion)
        .mockResolvedValueOnce(mockPreviousVersion);

      mockQueryRunner.manager.update.mockResolvedValue({ affected: 1 });

      const result = await service.rollbackVersion('test-plugin', { reason: 'Bug in new version' });

      expect(result.success).toBe(true);
      expect(result.reason).toBe('Bug in new version');
    });
  });
});
