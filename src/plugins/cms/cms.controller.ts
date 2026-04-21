import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CmsService } from './cms.service';
import { CreateArticleDto, CreateCategoryDto } from './dto/cms.dto';

@Controller('cms')
@UseGuards(AuthGuard('jwt'))
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  @Get('info')
  getInfo() {
    return {
      plugin: 'cms',
      version: '1.0.0',
      status: 'active',
      description: 'Content Management System Plugin',
    };
  }

  @Get('categories')
  async getCategories(@Request() req) {
    const namespaceId = req.query.namespaceId || req.headers['x-namespace-id'];
    if (!namespaceId) {
      return { success: false, message: 'namespaceId is required' };
    }
    const categories = await this.cmsService.findAllCategories(namespaceId);
    return {
      success: true,
      data: categories,
    };
  }

  @Post('categories')
  async createCategory(@Body() createCategoryDto: CreateCategoryDto) {
    const category = await this.cmsService.createCategory(createCategoryDto);
    return {
      success: true,
      data: category,
    };
  }

  @Get('articles')
  async getArticles(@Request() req) {
    const namespaceId = req.query.namespaceId || req.headers['x-namespace-id'];
    if (!namespaceId) {
      return { success: false, message: 'namespaceId is required' };
    }
    const articles = await this.cmsService.findAllArticles(namespaceId);
    return {
      success: true,
      data: articles,
    };
  }

  @Get('articles/published')
  async getPublishedArticles(@Request() req) {
    const namespaceId = req.query.namespaceId || req.headers['x-namespace-id'];
    if (!namespaceId) {
      return { success: false, message: 'namespaceId is required' };
    }
    const articles = await this.cmsService.findPublishedArticles(namespaceId);
    return {
      success: true,
      data: articles,
    };
  }

  @Post('articles')
  async createArticle(@Body() createArticleDto: CreateArticleDto, @Request() req) {
    const article = await this.cmsService.createArticle(createArticleDto, req.user.id);
    return {
      success: true,
      data: article,
    };
  }

  @Get('articles/slug/:slug')
  async getArticleBySlug(@Param('slug') slug: string, @Request() req) {
    const namespaceId = req.query.namespaceId || req.headers['x-namespace-id'];
    if (!namespaceId) {
      return { success: false, message: 'namespaceId is required' };
    }
    const article = await this.cmsService.findArticleBySlug(namespaceId, slug);
    await this.cmsService.incrementViewCount(article.id);
    return {
      success: true,
      data: article,
    };
  }

  @Get('articles/:id')
  async getArticleById(@Param('id') id: string) {
    const article = await this.cmsService.findArticleById(id);
    return {
      success: true,
      data: article,
    };
  }

  @Delete('articles/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteArticle(@Param('id') id: string) {
    await this.cmsService.deleteArticle(id);
  }
}
