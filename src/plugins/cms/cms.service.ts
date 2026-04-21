import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CmsArticle, CmsCategory } from './entities/cms.entity';
import { CreateArticleDto, CreateCategoryDto } from './dto/cms.dto';

@Injectable()
export class CmsService {
  constructor(
    @InjectRepository(CmsArticle)
    private readonly articleRepository: Repository<CmsArticle>,
    @InjectRepository(CmsCategory)
    private readonly categoryRepository: Repository<CmsCategory>,
  ) {}

  async createCategory(
    createCategoryDto: CreateCategoryDto,
  ): Promise<CmsCategory> {
    const category = this.categoryRepository.create(createCategoryDto);
    return this.categoryRepository.save(category);
  }

  async findAllCategories(namespaceId: string): Promise<CmsCategory[]> {
    return this.categoryRepository.find({
      where: { namespaceId, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  async findCategoryById(id: string): Promise<CmsCategory> {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }
    return category;
  }

  async createArticle(
    createArticleDto: CreateArticleDto,
    authorId: string,
  ): Promise<CmsArticle> {
    const article = this.articleRepository.create({
      ...createArticleDto,
      authorId,
    });
    return this.articleRepository.save(article);
  }

  async findAllArticles(namespaceId: string): Promise<CmsArticle[]> {
    return this.articleRepository.find({
      where: { namespaceId },
      relations: ['category'],
      order: { createdAt: 'DESC' },
    });
  }

  async findPublishedArticles(namespaceId: string): Promise<CmsArticle[]> {
    return this.articleRepository.find({
      where: { namespaceId, status: 'published' },
      relations: ['category'],
      order: { publishedAt: 'DESC' },
    });
  }

  async findArticleById(id: string): Promise<CmsArticle> {
    const article = await this.articleRepository.findOne({
      where: { id },
      relations: ['category'],
    });

    if (!article) {
      throw new NotFoundException(`Article with ID ${id} not found`);
    }

    return article;
  }

  async findArticleBySlug(namespaceId: string, slug: string): Promise<CmsArticle> {
    const article = await this.articleRepository.findOne({
      where: { namespaceId, slug },
      relations: ['category'],
    });

    if (!article) {
      throw new NotFoundException(`Article with slug "${slug}" not found`);
    }

    return article;
  }

  async incrementViewCount(id: string): Promise<void> {
    await this.articleRepository.increment({ id }, 'viewCount', 1);
  }

  async deleteArticle(id: string): Promise<void> {
    const article = await this.findArticleById(id);
    await this.articleRepository.remove(article);
  }
}
