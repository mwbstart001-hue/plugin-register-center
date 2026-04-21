import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Patch,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { MemberService } from './member.service';
import { CreateMemberDto, AddPointsDto } from './dto/member.dto';

@Controller('members')
@UseGuards(AuthGuard('jwt'))
export class MemberController {
  constructor(private readonly memberService: MemberService) {}

  @Get('info')
  getInfo() {
    return {
      plugin: 'member',
      version: '1.0.0',
      status: 'active',
      description: 'Member Management System Plugin',
    };
  }

  @Post()
  async create(@Body() createMemberDto: CreateMemberDto) {
    const member = await this.memberService.create(createMemberDto);
    return {
      success: true,
      data: member,
    };
  }

  @Get()
  async findAll(@Request() req) {
    const namespaceId = req.query.namespaceId || req.headers['x-namespace-id'];
    if (!namespaceId) {
      return { success: false, message: 'namespaceId is required' };
    }
    const members = await this.memberService.findAll(namespaceId);
    return {
      success: true,
      data: members,
    };
  }

  @Get('statistics')
  async getStatistics(@Request() req) {
    const namespaceId = req.query.namespaceId || req.headers['x-namespace-id'];
    if (!namespaceId) {
      return { success: false, message: 'namespaceId is required' };
    }
    const stats = await this.memberService.getStatistics(namespaceId);
    return {
      success: true,
      data: stats,
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const member = await this.memberService.findOne(id);
    return {
      success: true,
      data: member,
    };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateData: any) {
    const member = await this.memberService.update(id, updateData);
    return {
      success: true,
      data: member,
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string) {
    await this.memberService.delete(id);
  }

  @Post(':id/add-points')
  async addPoints(
    @Param('id') memberId: string,
    @Body() addPointsDto: AddPointsDto,
    @Request() req,
  ) {
    const log = await this.memberService.addPoints(memberId, addPointsDto, req.user.id);
    return {
      success: true,
      data: log,
    };
  }

  @Post(':id/consume-points')
  async consumePoints(
    @Param('id') memberId: string,
    @Body() addPointsDto: AddPointsDto,
    @Request() req,
  ) {
    const log = await this.memberService.consumePoints(memberId, addPointsDto, req.user.id);
    return {
      success: true,
      data: log,
    };
  }

  @Get(':id/points-logs')
  async getPointsLogs(@Param('id') memberId: string) {
    const logs = await this.memberService.getPointsLogs(memberId);
    return {
      success: true,
      data: logs,
    };
  }
}
