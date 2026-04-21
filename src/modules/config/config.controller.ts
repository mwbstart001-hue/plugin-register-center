import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from './config.service';
import { CreateConfigDto, UpdateConfigDto, SetConfigValueDto } from './dto/config.dto';

@Controller('configs')
@UseGuards(AuthGuard('jwt'))
export class ConfigController {
  constructor(private readonly configService: ConfigService) {}

  @Post()
  async create(@Body() createConfigDto: CreateConfigDto) {
    const config = await this.configService.create(createConfigDto);
    return {
      success: true,
      data: config,
    };
  }

  @Get()
  async findAll(@Query('namespaceId') namespaceId?: string) {
    const configs = await this.configService.findAll(namespaceId);
    return {
      success: true,
      data: configs,
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const config = await this.configService.findOne(id);
    return {
      success: true,
      data: config,
    };
  }

  @Get('namespace/:namespaceId/values')
  async getNamespaceConfig(@Param('namespaceId') namespaceId: string) {
    const configs = await this.configService.getNamespaceConfig(namespaceId);
    return {
      success: true,
      data: configs,
    };
  }

  @Get('namespace/:namespaceId/map')
  async getNamespaceConfigMap(@Param('namespaceId') namespaceId: string) {
    const configMap = await this.configService.getNamespaceConfigMap(namespaceId);
    return {
      success: true,
      data: configMap,
    };
  }

  @Get('namespace/:namespaceId/key/:key')
  async getValue(
    @Param('namespaceId') namespaceId: string,
    @Param('key') key: string,
  ) {
    const config = await this.configService.getValue(namespaceId, key);
    return {
      success: true,
      data: config,
    };
  }

  @Post('namespace/:namespaceId/key/:key')
  async setValue(
    @Param('namespaceId') namespaceId: string,
    @Param('key') key: string,
    @Body() dto: SetConfigValueDto,
  ) {
    const config = await this.configService.setValue(namespaceId, key, dto);
    return {
      success: true,
      data: config,
    };
  }

  @Post('namespace/:namespaceId/bulk')
  async bulkSet(
    @Param('namespaceId') namespaceId: string,
    @Body() configs: Record<string, any>,
  ) {
    const results = await this.configService.bulkSet(namespaceId, configs);
    return {
      success: true,
      data: results,
    };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateConfigDto: UpdateConfigDto) {
    const config = await this.configService.update(id, updateConfigDto);
    return {
      success: true,
      data: config,
    };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.configService.remove(id);
    return {
      success: true,
      message: 'Config deleted successfully',
    };
  }
}
