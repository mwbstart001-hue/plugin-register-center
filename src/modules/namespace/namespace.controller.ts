import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NamespaceService } from './namespace.service';
import { CreateNamespaceDto, UpdateNamespaceDto, AssignUserDto } from './dto/namespace.dto';

@Controller('namespaces')
@UseGuards(AuthGuard('jwt'))
export class NamespaceController {
  constructor(private readonly namespaceService: NamespaceService) {}

  @Post()
  async create(@Body() createNamespaceDto: CreateNamespaceDto) {
    const namespace = await this.namespaceService.create(createNamespaceDto);
    return {
      success: true,
      data: namespace,
    };
  }

  @Get()
  async findAll() {
    const namespaces = await this.namespaceService.findAll();
    return {
      success: true,
      data: namespaces,
    };
  }

  @Get('default')
  async getDefaultNamespace() {
    const namespace = await this.namespaceService.getDefaultNamespace();
    return {
      success: true,
      data: namespace,
    };
  }

  @Get('my')
  async getMyNamespaces(@Request() req) {
    const namespaces = await this.namespaceService.getUserNamespaces(req.user.id);
    return {
      success: true,
      data: namespaces,
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const namespace = await this.namespaceService.findOne(id);
    return {
      success: true,
      data: namespace,
    };
  }

  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    const namespace = await this.namespaceService.findByCode(code);
    return {
      success: true,
      data: namespace,
    };
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateNamespaceDto: UpdateNamespaceDto,
  ) {
    const namespace = await this.namespaceService.update(id, updateNamespaceDto);
    return {
      success: true,
      data: namespace,
    };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.namespaceService.remove(id);
    return {
      success: true,
      message: 'Namespace deleted successfully',
    };
  }

  @Post(':id/assign-user')
  async assignUser(
    @Param('id') namespaceId: string,
    @Body() assignUserDto: AssignUserDto,
  ) {
    const assignment = await this.namespaceService.assignUser(namespaceId, assignUserDto);
    return {
      success: true,
      data: assignment,
    };
  }

  @Delete(':id/assign-user/:userId')
  async removeUserAssignment(
    @Param('id') namespaceId: string,
    @Param('userId') userId: string,
  ) {
    await this.namespaceService.removeUserAssignment(namespaceId, userId);
    return {
      success: true,
      message: 'User assignment removed successfully',
    };
  }

  @Get(':id/users')
  async getNamespaceUsers(@Param('id') namespaceId: string) {
    const users = await this.namespaceService.getNamespaceUsers(namespaceId);
    return {
      success: true,
      data: users,
    };
  }
}
