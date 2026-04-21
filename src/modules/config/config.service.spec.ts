import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from './config.service';
import { Config, Namespace, ConfigDataType } from '../../core/entities';
import { CreateConfigDto, UpdateConfigDto, SetConfigValueDto } from './dto/config.dto';

describe('ConfigService', () => {
  let service: ConfigService;
  let configRepository: jest.Mocked<Repository<Config>>;
  let namespaceRepository: jest.Mocked<Repository<Namespace>>;

  const mockNamespace: Namespace = {
    id: 'ns-1',
    name: 'Test Namespace',
    code: 'test',
    description: 'Test description',
    isActive: true,
    isDefault: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    configs: [],
    userNamespaces: [],
  };

  const createMockConfig = (
    key: string,
    dataType: ConfigDataType,
    value?: any,
  ): Config => {
    const config: Config = {
      id: `config-${key}`,
      key,
      dataType,
      description: `${key} configuration`,
      isEncrypted: false,
      isReadOnly: false,
      namespaceId: mockNamespace.id,
      namespace: mockNamespace,
      createdAt: new Date(),
      updatedAt: new Date(),
      stringValue: undefined,
      numberValue: undefined,
      booleanValue: undefined,
      jsonValue: undefined,
    };

    switch (dataType) {
      case ConfigDataType.STRING:
        config.stringValue = value ?? 'default string';
        break;
      case ConfigDataType.NUMBER:
        config.numberValue = value ?? 100;
        break;
      case ConfigDataType.BOOLEAN:
        config.booleanValue = value ?? true;
        break;
      case ConfigDataType.JSON:
      case ConfigDataType.ARRAY:
        config.jsonValue = value ?? { setting: 'value' };
        break;
      case ConfigDataType.DATE:
        config.stringValue = value ?? new Date().toISOString();
        break;
    }

    return config;
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConfigService,
        {
          provide: getRepositoryToken(Config),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Namespace),
          useValue: {
            findOne: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ConfigService>(ConfigService);
    configRepository = module.get(getRepositoryToken(Config)) as jest.Mocked<Repository<Config>>;
    namespaceRepository = module.get(getRepositoryToken(Namespace)) as jest.Mocked<Repository<Namespace>>;

    jest.clearAllMocks();

    configRepository.create.mockImplementation((obj: any) => {
      return {
        id: `config-${obj.key}`,
        key: obj.key,
        dataType: obj.dataType,
        description: obj.description || '',
        isEncrypted: obj.isEncrypted || false,
        isReadOnly: obj.isReadOnly || false,
        namespaceId: obj.namespaceId,
        namespace: obj.namespace,
        createdAt: new Date(),
        updatedAt: new Date(),
        stringValue: undefined,
        numberValue: undefined,
        booleanValue: undefined,
        jsonValue: undefined,
      } as Config;
    });
  });

  describe('create', () => {
    it('should create a new config with STRING data type', async () => {
      const createConfigDto: CreateConfigDto = {
        key: 'test.string',
        dataType: ConfigDataType.STRING,
        stringValue: 'test value',
        description: 'Test string config',
        namespaceId: mockNamespace.id,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.findOne.mockResolvedValue(null);
      const createdConfig = createMockConfig('test.string', ConfigDataType.STRING, 'test value');
      configRepository.create.mockReturnValue(createdConfig as any);
      configRepository.save.mockResolvedValue(createdConfig);

      const result = await service.create(createConfigDto);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: createConfigDto.namespaceId },
      });
      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { key: createConfigDto.key, namespaceId: createConfigDto.namespaceId },
      });
      expect(result).toEqual(createdConfig);
    });

    it('should create a new config with NUMBER data type', async () => {
      const createConfigDto: CreateConfigDto = {
        key: 'test.number',
        dataType: ConfigDataType.NUMBER,
        numberValue: 42,
        description: 'Test number config',
        namespaceId: mockNamespace.id,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.findOne.mockResolvedValue(null);
      const createdConfig = createMockConfig('test.number', ConfigDataType.NUMBER, 42);
      configRepository.create.mockReturnValue(createdConfig as any);
      configRepository.save.mockResolvedValue(createdConfig);

      const result = await service.create(createConfigDto);

      expect(result.numberValue).toBe(42);
    });

    it('should create a new config with BOOLEAN data type', async () => {
      const createConfigDto: CreateConfigDto = {
        key: 'test.boolean',
        dataType: ConfigDataType.BOOLEAN,
        booleanValue: true,
        description: 'Test boolean config',
        namespaceId: mockNamespace.id,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.findOne.mockResolvedValue(null);
      const createdConfig = createMockConfig('test.boolean', ConfigDataType.BOOLEAN, true);
      configRepository.create.mockReturnValue(createdConfig as any);
      configRepository.save.mockResolvedValue(createdConfig);

      const result = await service.create(createConfigDto);

      expect(result.booleanValue).toBe(true);
    });

    it('should create a new config with JSON data type', async () => {
      const jsonValue = { setting: 'value', nested: { key: 'nested-value' } };
      const createConfigDto: CreateConfigDto = {
        key: 'test.json',
        dataType: ConfigDataType.JSON,
        jsonValue,
        description: 'Test json config',
        namespaceId: mockNamespace.id,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.findOne.mockResolvedValue(null);
      const createdConfig = createMockConfig('test.json', ConfigDataType.JSON, jsonValue);
      configRepository.create.mockReturnValue(createdConfig as any);
      configRepository.save.mockResolvedValue(createdConfig);

      const result = await service.create(createConfigDto);

      expect(result.jsonValue).toEqual(jsonValue);
    });

    it('should create a new config with ARRAY data type', async () => {
      const arrayValue = ['item1', 'item2', 'item3'];
      const createConfigDto: CreateConfigDto = {
        key: 'test.array',
        dataType: ConfigDataType.ARRAY,
        jsonValue: arrayValue,
        description: 'Test array config',
        namespaceId: mockNamespace.id,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.findOne.mockResolvedValue(null);
      const createdConfig = createMockConfig('test.array', ConfigDataType.ARRAY, arrayValue);
      configRepository.create.mockReturnValue(createdConfig as any);
      configRepository.save.mockResolvedValue(createdConfig);

      const result = await service.create(createConfigDto);

      expect(result.jsonValue).toEqual(arrayValue);
    });

    it('should throw NotFoundException when namespace not found', async () => {
      const createConfigDto: CreateConfigDto = {
        key: 'test.key',
        dataType: ConfigDataType.STRING,
        stringValue: 'test',
        namespaceId: 'non-existent-ns',
      };

      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.create(createConfigDto)).rejects.toThrow(NotFoundException);
      await expect(service.create(createConfigDto)).rejects.toThrow(
        `Namespace with ID ${createConfigDto.namespaceId} not found`,
      );
    });

    it('should throw ConflictException when key already exists', async () => {
      const createConfigDto: CreateConfigDto = {
        key: 'existing.key',
        dataType: ConfigDataType.STRING,
        stringValue: 'test',
        namespaceId: mockNamespace.id,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.findOne.mockResolvedValue(createMockConfig('existing.key', ConfigDataType.STRING));

      await expect(service.create(createConfigDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createConfigDto)).rejects.toThrow(
        `Config key "${createConfigDto.key}" already exists in namespace`,
      );
    });
  });

  describe('findAll', () => {
    it('should return all configs when no namespaceId provided', async () => {
      const configs = [
        createMockConfig('config1', ConfigDataType.STRING),
        createMockConfig('config2', ConfigDataType.NUMBER),
      ];
      configRepository.find.mockResolvedValue(configs);

      const result = await service.findAll();

      expect(configRepository.find).toHaveBeenCalledWith({
        where: {},
        relations: ['namespace'],
        order: { key: 'ASC' },
      });
      expect(result).toEqual(configs);
    });

    it('should return configs for specific namespace', async () => {
      const namespaceId = 'ns-1';
      const configs = [createMockConfig('ns.config', ConfigDataType.STRING)];
      configRepository.find.mockResolvedValue(configs);

      const result = await service.findAll(namespaceId);

      expect(configRepository.find).toHaveBeenCalledWith({
        where: { namespaceId },
        relations: ['namespace'],
        order: { key: 'ASC' },
      });
      expect(result).toEqual(configs);
    });

    it('should return empty array when no configs exist', async () => {
      configRepository.find.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('should return config by id', async () => {
      const configId = 'config-1';
      const config = createMockConfig('test.key', ConfigDataType.STRING);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.findOne(configId);

      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { id: configId },
        relations: ['namespace'],
      });
      expect(result).toEqual(config);
    });

    it('should throw NotFoundException when config not found', async () => {
      const configId = 'non-existent-id';
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(configId)).rejects.toThrow(NotFoundException);
      await expect(service.findOne(configId)).rejects.toThrow(
        `Config with ID ${configId} not found`,
      );
    });
  });

  describe('findByKey', () => {
    it('should return config by key and namespaceId', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.key';
      const config = createMockConfig(key, ConfigDataType.STRING);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.findByKey(namespaceId, key);

      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { key, namespaceId },
        relations: ['namespace'],
      });
      expect(result).toEqual(config);
    });

    it('should throw NotFoundException when key not found', async () => {
      const namespaceId = 'ns-1';
      const key = 'non.existent.key';
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.findByKey(namespaceId, key)).rejects.toThrow(NotFoundException);
      await expect(service.findByKey(namespaceId, key)).rejects.toThrow(
        `Config key "${key}" not found in namespace`,
      );
    });
  });

  describe('getValue', () => {
    it('should return string value for STRING data type', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.string';
      const expectedValue = 'test value';
      const config = createMockConfig(key, ConfigDataType.STRING, expectedValue);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.getValue(namespaceId, key);

      expect(result.key).toBe(key);
      expect(result.value).toBe(expectedValue);
      expect(result.dataType).toBe(ConfigDataType.STRING);
    });

    it('should return number value for NUMBER data type', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.number';
      const expectedValue = 42;
      const config = createMockConfig(key, ConfigDataType.NUMBER, expectedValue);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.getValue(namespaceId, key);

      expect(result.value).toBe(expectedValue);
    });

    it('should return boolean value for BOOLEAN data type', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.boolean';
      const expectedValue = false;
      const config = createMockConfig(key, ConfigDataType.BOOLEAN, expectedValue);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.getValue(namespaceId, key);

      expect(result.value).toBe(expectedValue);
    });

    it('should return json value for JSON data type', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.json';
      const expectedValue = { nested: { value: 'test' } };
      const config = createMockConfig(key, ConfigDataType.JSON, expectedValue);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.getValue(namespaceId, key);

      expect(result.value).toEqual(expectedValue);
    });

    it('should return array value for ARRAY data type', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.array';
      const expectedValue = [1, 2, 3];
      const config = createMockConfig(key, ConfigDataType.ARRAY, expectedValue);
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.getValue(namespaceId, key);

      expect(result.value).toEqual(expectedValue);
    });

    it('should return Date for DATE data type', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.date';
      const testDate = new Date('2024-01-15T10:30:00Z');
      const config = createMockConfig(key, ConfigDataType.DATE, testDate.toISOString());
      configRepository.findOne.mockResolvedValue(config);

      const result = await service.getValue(namespaceId, key);

      expect(result.value).toBeInstanceOf(Date);
      expect((result.value as Date).toISOString()).toBe(testDate.toISOString());
    });
  });

  describe('getNamespaceConfig', () => {
    it('should return all config values for a namespace', async () => {
      const namespaceId = 'ns-1';
      const configs = [
        createMockConfig('config1', ConfigDataType.STRING, 'value1'),
        createMockConfig('config2', ConfigDataType.NUMBER, 100),
      ];
      configRepository.find.mockResolvedValue(configs);

      const result = await service.getNamespaceConfig(namespaceId);

      expect(result.length).toBe(2);
      expect(result[0].key).toBe('config1');
      expect(result[0].value).toBe('value1');
      expect(result[1].key).toBe('config2');
      expect(result[1].value).toBe(100);
    });
  });

  describe('getNamespaceConfigMap', () => {
    it('should return config values as key-value map', async () => {
      const namespaceId = 'ns-1';
      const configs = [
        createMockConfig('api.url', ConfigDataType.STRING, 'http://localhost'),
        createMockConfig('api.port', ConfigDataType.NUMBER, 3000),
        createMockConfig('api.enabled', ConfigDataType.BOOLEAN, true),
      ];
      configRepository.find.mockResolvedValue(configs);

      const result = await service.getNamespaceConfigMap(namespaceId);

      expect(result).toEqual({
        'api.url': 'http://localhost',
        'api.port': 3000,
        'api.enabled': true,
      });
    });
  });

  describe('setValue', () => {
    it('should update existing config value', async () => {
      const namespaceId = 'ns-1';
      const key = 'existing.config';
      const setConfigValueDto: SetConfigValueDto = { value: 'new value' };

      const existingConfig = createMockConfig(key, ConfigDataType.STRING, 'old value');
      configRepository.findOne.mockResolvedValue(existingConfig);
      configRepository.save.mockResolvedValue({
        ...existingConfig,
        stringValue: 'new value',
      });

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(configRepository.save).toHaveBeenCalled();
      expect(result.value).toBe('new value');
    });

    it('should create new config when key does not exist', async () => {
      const namespaceId = 'ns-1';
      const key = 'new.config';
      const setConfigValueDto: SetConfigValueDto = { value: 'new value' };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      const newConfig = createMockConfig(key, ConfigDataType.STRING, 'new value');
      configRepository.create.mockReturnValue(newConfig as any);
      configRepository.save.mockResolvedValue(newConfig);

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: namespaceId },
      });
      expect(configRepository.create).toHaveBeenCalled();
      expect(result.key).toBe(key);
    });

    it('should throw NotFoundException when namespace not found for new config', async () => {
      const namespaceId = 'non-existent-ns';
      const key = 'new.config';
      const setConfigValueDto: SetConfigValueDto = { value: 'test' };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.setValue(namespaceId, key, setConfigValueDto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update config information', async () => {
      const configId = 'config-1';
      const updateConfigDto: UpdateConfigDto = {
        description: 'Updated description',
        stringValue: 'updated value',
      };

      const existingConfig = createMockConfig('test.key', ConfigDataType.STRING, 'old value');
      configRepository.findOne.mockResolvedValue(existingConfig);
      configRepository.save.mockResolvedValue({
        ...existingConfig,
        ...updateConfigDto,
      });

      const result = await service.update(configId, updateConfigDto);

      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { id: configId },
        relations: ['namespace'],
      });
      expect(result.description).toBe(updateConfigDto.description);
      expect(result.stringValue).toBe(updateConfigDto.stringValue);
    });

    it('should throw NotFoundException when config not found', async () => {
      const configId = 'non-existent-id';
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.update(configId, { description: 'test' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should remove config by id', async () => {
      const configId = 'config-1';
      const config = createMockConfig('test.key', ConfigDataType.STRING);
      configRepository.findOne.mockResolvedValue(config);
      configRepository.remove.mockResolvedValue(config);

      await service.remove(configId);

      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { id: configId },
        relations: ['namespace'],
      });
      expect(configRepository.remove).toHaveBeenCalledWith(config);
    });

    it('should throw NotFoundException when config not found', async () => {
      const configId = 'non-existent-id';
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.remove(configId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('bulkSet', () => {
    it('should bulk set multiple config values', async () => {
      const namespaceId = 'ns-1';
      const configs = {
        'bulk.config1': 'string value',
        'bulk.config2': 42,
        'bulk.config3': true,
      };

      const savedConfigs = [
        createMockConfig('bulk.config1', ConfigDataType.STRING, 'string value'),
        createMockConfig('bulk.config2', ConfigDataType.NUMBER, 42),
        createMockConfig('bulk.config3', ConfigDataType.BOOLEAN, true),
      ];

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.find.mockResolvedValue([
        createMockConfig('bulk.config2', ConfigDataType.NUMBER, 100),
      ]);
      configRepository.save.mockResolvedValue(savedConfigs as any);

      const result = await service.bulkSet(namespaceId, configs);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: namespaceId },
      });
      expect(configRepository.save).toHaveBeenCalled();
      expect(result.length).toBe(3);
    });

    it('should throw NotFoundException when namespace not found', async () => {
      const namespaceId = 'non-existent-ns';
      const configs = { 'test.key': 'value' };

      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.bulkSet(namespaceId, configs)).rejects.toThrow(NotFoundException);
    });
  });

  describe('inferDataType', () => {
    it('should infer STRING data type for string values', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.infer.string';
      const setConfigValueDto: SetConfigValueDto = { value: 'hello world' };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.save.mockResolvedValue(createMockConfig(key, ConfigDataType.STRING, 'hello world'));

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(result.dataType).toBe(ConfigDataType.STRING);
    });

    it('should infer NUMBER data type for numeric values', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.infer.number';
      const setConfigValueDto: SetConfigValueDto = { value: 123.45 };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.save.mockResolvedValue(createMockConfig(key, ConfigDataType.NUMBER, 123.45));

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(result.dataType).toBe(ConfigDataType.NUMBER);
    });

    it('should infer BOOLEAN data type for boolean values', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.infer.boolean';
      const setConfigValueDto: SetConfigValueDto = { value: false };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.save.mockResolvedValue(createMockConfig(key, ConfigDataType.BOOLEAN, false));

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(result.dataType).toBe(ConfigDataType.BOOLEAN);
    });

    it('should infer JSON data type for object values', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.infer.json';
      const setConfigValueDto: SetConfigValueDto = { value: { key: 'value' } };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.save.mockResolvedValue(createMockConfig(key, ConfigDataType.JSON, { key: 'value' }));

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(result.dataType).toBe(ConfigDataType.JSON);
    });

    it('should infer ARRAY data type for array values', async () => {
      const namespaceId = 'ns-1';
      const key = 'test.infer.array';
      const setConfigValueDto: SetConfigValueDto = { value: [1, 2, 3] };

      configRepository.findOne.mockResolvedValue(null);
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      configRepository.save.mockResolvedValue(createMockConfig(key, ConfigDataType.ARRAY, [1, 2, 3]));

      const result = await service.setValue(namespaceId, key, setConfigValueDto);

      expect(result.dataType).toBe(ConfigDataType.ARRAY);
    });
  });
});
