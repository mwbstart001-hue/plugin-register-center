import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Config, Namespace, ConfigDataType } from '../../core/entities';
import { CreateConfigDto, UpdateConfigDto, SetConfigValueDto, ConfigValueDto } from './dto/config.dto';

@Injectable()
export class ConfigService {
  constructor(
    @InjectRepository(Config)
    private readonly configRepository: Repository<Config>,
    @InjectRepository(Namespace)
    private readonly namespaceRepository: Repository<Namespace>,
  ) {}

  async create(createConfigDto: CreateConfigDto): Promise<Config> {
    const { key, namespaceId, dataType } = createConfigDto;

    const namespace = await this.namespaceRepository.findOne({
      where: { id: namespaceId },
    });

    if (!namespace) {
      throw new NotFoundException(`Namespace with ID ${namespaceId} not found`);
    }

    const existingConfig = await this.configRepository.findOne({
      where: { key, namespaceId },
    });

    if (existingConfig) {
      throw new ConflictException(`Config key "${key}" already exists in namespace`);
    }

    const config = this.configRepository.create({
      ...createConfigDto,
      namespace,
    });

    this.setConfigValue(config, createConfigDto);

    return this.configRepository.save(config);
  }

  async findAll(namespaceId?: string): Promise<Config[]> {
    const where: any = {};
    if (namespaceId) {
      where.namespaceId = namespaceId;
    }

    return this.configRepository.find({
      where,
      relations: ['namespace'],
      order: { key: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Config> {
    const config = await this.configRepository.findOne({
      where: { id },
      relations: ['namespace'],
    });

    if (!config) {
      throw new NotFoundException(`Config with ID ${id} not found`);
    }

    return config;
  }

  async findByKey(namespaceId: string, key: string): Promise<Config> {
    const config = await this.configRepository.findOne({
      where: { key, namespaceId },
      relations: ['namespace'],
    });

    if (!config) {
      throw new NotFoundException(`Config key "${key}" not found in namespace`);
    }

    return config;
  }

  async getValue(namespaceId: string, key: string): Promise<ConfigValueDto> {
    const config = await this.findByKey(namespaceId, key);
    return this.convertToValueDto(config);
  }

  async getNamespaceConfig(namespaceId: string): Promise<ConfigValueDto[]> {
    const configs = await this.findAll(namespaceId);
    return configs.map((config) => this.convertToValueDto(config));
  }

  async getNamespaceConfigMap(namespaceId: string): Promise<Record<string, any>> {
    const configs = await this.getNamespaceConfig(namespaceId);
    const result: Record<string, any> = {};

    for (const config of configs) {
      result[config.key] = config.value;
    }

    return result;
  }

  async setValue(namespaceId: string, key: string, dto: SetConfigValueDto): Promise<ConfigValueDto> {
    let config = await this.configRepository.findOne({
      where: { key, namespaceId },
    });

    if (!config) {
      const namespace = await this.namespaceRepository.findOne({
        where: { id: namespaceId },
      });

      if (!namespace) {
        throw new NotFoundException(`Namespace with ID ${namespaceId} not found`);
      }

      const dataType = this.inferDataType(dto.value);
      config = this.configRepository.create({
        key,
        namespaceId,
        namespace,
        dataType,
      });
    }

    this.setConfigValue(config, { ...dto, dataType: config.dataType });
    await this.configRepository.save(config);

    return this.convertToValueDto(config);
  }

  async update(id: string, updateConfigDto: UpdateConfigDto): Promise<Config> {
    const config = await this.findOne(id);
    Object.assign(config, updateConfigDto);

    if (this.hasValueInDto(updateConfigDto)) {
      this.setConfigValue(config, updateConfigDto);
    }

    return this.configRepository.save(config);
  }

  async remove(id: string): Promise<void> {
    const config = await this.findOne(id);
    await this.configRepository.remove(config);
  }

  async bulkSet(namespaceId: string, configs: Record<string, any>): Promise<ConfigValueDto[]> {
    const namespace = await this.namespaceRepository.findOne({
      where: { id: namespaceId },
    });

    if (!namespace) {
      throw new NotFoundException(`Namespace with ID ${namespaceId} not found`);
    }

    const keys = Object.keys(configs);
    const existingConfigs = await this.configRepository.find({
      where: { key: In(keys), namespaceId },
    });

    const existingMap = new Map(existingConfigs.map((c) => [c.key, c]));
    const results: Config[] = [];

    for (const [key, value] of Object.entries(configs)) {
      let config = existingMap.get(key);

      if (config) {
        this.setConfigValue(config, { value } as any);
      } else {
        const dataType = this.inferDataType(value);
        config = this.configRepository.create({
          key,
          namespaceId,
          namespace,
          dataType,
        });
        this.setConfigValue(config, { value } as any);
      }

      results.push(config);
    }

    await this.configRepository.save(results);
    return results.map((c) => this.convertToValueDto(c));
  }

  private setConfigValue(config: Config, dto: any): void {
    const value = dto.value ?? this.getValueFromDto(dto);

    switch (config.dataType) {
      case ConfigDataType.STRING:
        config.stringValue = value !== undefined ? String(value) : config.stringValue;
        break;
      case ConfigDataType.NUMBER:
        config.numberValue = value !== undefined ? Number(value) : config.numberValue;
        break;
      case ConfigDataType.BOOLEAN:
        config.booleanValue = value !== undefined ? Boolean(value) : config.booleanValue;
        break;
      case ConfigDataType.JSON:
      case ConfigDataType.ARRAY:
        config.jsonValue = value !== undefined ? value : config.jsonValue;
        break;
      case ConfigDataType.DATE:
        config.stringValue = value !== undefined ? new Date(value).toISOString() : config.stringValue;
        break;
    }
  }

  private getValueFromDto(dto: any): any {
    if (dto.stringValue !== undefined) return dto.stringValue;
    if (dto.numberValue !== undefined) return dto.numberValue;
    if (dto.booleanValue !== undefined) return dto.booleanValue;
    if (dto.jsonValue !== undefined) return dto.jsonValue;
    return undefined;
  }

  private hasValueInDto(dto: UpdateConfigDto): boolean {
    return (
      dto.stringValue !== undefined ||
      dto.numberValue !== undefined ||
      dto.booleanValue !== undefined ||
      dto.jsonValue !== undefined
    );
  }

  private convertToValueDto(config: Config): ConfigValueDto {
    let value: any;

    switch (config.dataType) {
      case ConfigDataType.STRING:
        value = config.stringValue;
        break;
      case ConfigDataType.NUMBER:
        value = config.numberValue;
        break;
      case ConfigDataType.BOOLEAN:
        value = config.booleanValue;
        break;
      case ConfigDataType.JSON:
      case ConfigDataType.ARRAY:
        value = config.jsonValue;
        break;
      case ConfigDataType.DATE:
        value = config.stringValue ? new Date(config.stringValue) : null;
        break;
    }

    return {
      key: config.key,
      value,
      dataType: config.dataType,
      description: config.description,
    };
  }

  private inferDataType(value: any): ConfigDataType {
    if (value === null || value === undefined) {
      return ConfigDataType.STRING;
    }

    if (typeof value === 'string') {
      if (!isNaN(Date.parse(value)) && value.length > 8) {
        return ConfigDataType.DATE;
      }
      return ConfigDataType.STRING;
    }

    if (typeof value === 'number') {
      return ConfigDataType.NUMBER;
    }

    if (typeof value === 'boolean') {
      return ConfigDataType.BOOLEAN;
    }

    if (Array.isArray(value)) {
      return ConfigDataType.ARRAY;
    }

    if (typeof value === 'object') {
      return ConfigDataType.JSON;
    }

    return ConfigDataType.STRING;
  }
}
