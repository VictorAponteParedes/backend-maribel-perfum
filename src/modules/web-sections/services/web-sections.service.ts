import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { WebSectionEntity } from '@/modules/web-sections/entities/web-section.entity';
import { WebSectionProductEntity } from '@/modules/web-sections/entities/web-section-product.entity';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import { CreateWebSectionDto } from '@/modules/web-sections/dto/create-web-section.dto';
import { UpdateWebSectionDto } from '@/modules/web-sections/dto/update-web-section.dto';
import {
  MappedSectionProduct,
  WebSectionResponse,
} from '@/modules/web-sections/interfaces/web-section.interface';

@Injectable()
export class WebSectionsService {
  constructor(
    @InjectRepository(WebSectionEntity)
    private readonly sectionRepository: Repository<WebSectionEntity>,
    @InjectRepository(WebSectionProductEntity)
    private readonly sectionProductRepository: Repository<WebSectionProductEntity>,
    @InjectRepository(ProductEntity)
    private readonly productRepository: Repository<ProductEntity>,
    private readonly dataSource: DataSource,
  ) {}

  private buildSlug(text: string): string {
    return (
      text
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'seccion'
    );
  }

  private async ensureUniqueSlug(
    rawSlug: string,
    excludeId?: string,
  ): Promise<string> {
    const base = this.buildSlug(rawSlug);
    let candidate = base;
    let counter = 2;

    while (true) {
      const existing = await this.sectionRepository.findOne({
        where: { slug: candidate },
      });
      if (!existing || existing.id === excludeId) {
        return candidate;
      }
      candidate = `${base}-${counter}`;
      counter += 1;
    }
  }

  private mapProduct(p: ProductEntity): MappedSectionProduct {
    const sellingPrice = p.sellingPrice ? Number(p.sellingPrice) : 0;
    const webPrice = p.webPrice ? Number(p.webPrice) : null;
    const resolvedImageUrl =
      p.imageUrl ??
      p.image?.url ??
      (Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : null);
    const resolvedImages =
      Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : resolvedImageUrl
          ? [resolvedImageUrl]
          : [];

    return {
      id: p.id,
      barcode: p.barcode,
      brand: p.brand?.name ?? '',
      name: p.name,
      size: p.size,
      descriptionTitle: p.descriptionTitle ?? null,
      description: p.description ?? null,
      category: p.category?.name ?? '',
      stock: p.stock?.currentStock ?? 0,
      price: sellingPrice,
      webPrice,
      isWebVisible: p.isWebVisible ?? false,
      webBadge: p.webBadge ?? null,
      imageUrl: resolvedImageUrl,
      images: resolvedImages,
    };
  }

  private async resolveSectionProducts(
    section: WebSectionEntity,
    onlyWebVisible: boolean,
  ): Promise<MappedSectionProduct[]> {
    if (section.filterMode === 'CATEGORY') {
      if (!section.categoryName?.trim()) return [];
      const query = this.productRepository
        .createQueryBuilder('product')
        .leftJoinAndSelect('product.brand', 'brand')
        .leftJoinAndSelect('product.category', 'category')
        .leftJoinAndSelect('product.image', 'image')
        .leftJoinAndSelect('product.stock', 'stock')
        .where('product.isActive = :isActive', { isActive: true })
        .andWhere(
          '(LOWER(category.name) = LOWER(:cat) OR LOWER(category.slug) = LOWER(:cat))',
          { cat: section.categoryName.trim() },
        )
        .orderBy('product.createdAt', 'DESC');

      if (onlyWebVisible) {
        query.andWhere('product.isWebVisible = :isWebVisible', {
          isWebVisible: true,
        });
      }

      const items = await query.getMany();
      return items.map((p) => this.mapProduct(p));
    }

    if (section.filterMode === 'DISCOUNT') {
      const query = this.productRepository
        .createQueryBuilder('product')
        .leftJoinAndSelect('product.brand', 'brand')
        .leftJoinAndSelect('product.category', 'category')
        .leftJoinAndSelect('product.image', 'image')
        .leftJoinAndSelect('product.stock', 'stock')
        .where('product.isActive = :isActive', { isActive: true })
        .andWhere('product.webPrice IS NOT NULL')
        .andWhere('product.webPrice > 0')
        .andWhere('product.sellingPrice IS NOT NULL')
        .andWhere('product.webPrice < product.sellingPrice')
        .orderBy('product.createdAt', 'DESC');

      if (onlyWebVisible) {
        query.andWhere('product.isWebVisible = :isWebVisible', {
          isWebVisible: true,
        });
      }

      const items = await query.getMany();
      return items.map((p) => this.mapProduct(p));
    }

    // MANUAL
    const sortedItems = [...(section.items || [])].sort(
      (a, b) => a.displayOrder - b.displayOrder,
    );

    return sortedItems
      .map((item) => item.product)
      .filter((p): p is ProductEntity => {
        if (!p || !p.isActive) return false;
        if (onlyWebVisible && !p.isWebVisible) return false;
        return true;
      })
      .map((p) => this.mapProduct(p));
  }

  private async toResponse(
    section: WebSectionEntity,
    onlyWebVisible: boolean,
  ): Promise<WebSectionResponse> {
    const products = await this.resolveSectionProducts(section, onlyWebVisible);
    const productIds =
      section.filterMode === 'MANUAL'
        ? [...(section.items || [])]
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((item) => item.productId)
        : products.map((p) => p.id);

    return {
      id: section.id,
      title: section.title,
      slug: section.slug,
      kicker: section.kicker,
      subtitle: section.subtitle,
      icon: section.icon,
      filterMode: section.filterMode,
      categoryName: section.categoryName,
      showInHome: section.showInHome,
      showInHeader: section.showInHeader,
      isActive: section.isActive,
      displayOrder: section.displayOrder,
      productIds,
      products,
      productsCount: products.length,
      createdAt: section.createdAt,
      updatedAt: section.updatedAt,
    };
  }

  async findAll(activeOnly = false): Promise<WebSectionResponse[]> {
    const where: { isActive?: boolean } = {};
    if (activeOnly) {
      where.isActive = true;
    }

    const sections = await this.sectionRepository.find({
      where,
      relations: {
        items: {
          product: {
            brand: true,
            category: true,
            image: true,
            stock: true,
          },
        },
      },
      order: {
        displayOrder: 'ASC',
        createdAt: 'DESC',
      },
    });

    return await Promise.all(
      sections.map((section) => this.toResponse(section, activeOnly)),
    );
  }

  async findById(id: string): Promise<WebSectionResponse> {
    const section = await this.sectionRepository.findOne({
      where: { id },
      relations: {
        items: {
          product: {
            brand: true,
            category: true,
            image: true,
            stock: true,
          },
        },
      },
    });

    if (!section) {
      throw new NotFoundException(`Sección con ID "${id}" no encontrada.`);
    }

    return await this.toResponse(section, false);
  }

  async findBySlug(slug: string): Promise<WebSectionResponse> {
    const section = await this.sectionRepository.findOne({
      where: { slug, isActive: true },
      relations: {
        items: {
          product: {
            brand: true,
            category: true,
            image: true,
            stock: true,
          },
        },
      },
    });

    if (!section) {
      throw new NotFoundException(`Sección "${slug}" no encontrada.`);
    }

    return await this.toResponse(section, true);
  }

  async create(dto: CreateWebSectionDto): Promise<WebSectionResponse> {
    const uniqueSlug = await this.ensureUniqueSlug(dto.slug || dto.title);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const section = queryRunner.manager.create(WebSectionEntity, {
        title: dto.title.trim(),
        slug: uniqueSlug,
        kicker: dto.kicker?.trim() || null,
        subtitle: dto.subtitle?.trim() || null,
        icon: dto.icon?.trim() || 'sparkles',
        filterMode: dto.filterMode ?? 'MANUAL',
        categoryName: dto.categoryName?.trim() || null,
        showInHome: dto.showInHome ?? true,
        showInHeader: dto.showInHeader ?? true,
        isActive: dto.isActive ?? true,
        displayOrder: dto.displayOrder ?? 0,
      });

      const saved = await queryRunner.manager.save(WebSectionEntity, section);

      if (
        (dto.filterMode ?? 'MANUAL') === 'MANUAL' &&
        Array.isArray(dto.productIds) &&
        dto.productIds.length > 0
      ) {
        const uniqueIds = Array.from(new Set(dto.productIds));
        const items = uniqueIds.map((productId, index) =>
          queryRunner.manager.create(WebSectionProductEntity, {
            sectionId: saved.id,
            productId,
            displayOrder: index,
          }),
        );
        await queryRunner.manager.save(WebSectionProductEntity, items);
      }

      await queryRunner.commitTransaction();
      return await this.findById(saved.id);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async update(
    id: string,
    dto: UpdateWebSectionDto,
  ): Promise<WebSectionResponse> {
    const existing = await this.sectionRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Sección con ID "${id}" no encontrada.`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      if (dto.title !== undefined) existing.title = dto.title.trim();
      if (dto.slug !== undefined && dto.slug.trim()) {
        existing.slug = await this.ensureUniqueSlug(dto.slug, id);
      } else if (dto.title !== undefined && !existing.slug) {
        existing.slug = await this.ensureUniqueSlug(dto.title, id);
      }
      if (dto.kicker !== undefined) existing.kicker = dto.kicker.trim() || null;
      if (dto.subtitle !== undefined)
        existing.subtitle = dto.subtitle.trim() || null;
      if (dto.icon !== undefined) existing.icon = dto.icon.trim() || 'sparkles';
      if (dto.filterMode !== undefined) existing.filterMode = dto.filterMode;
      if (dto.categoryName !== undefined)
        existing.categoryName = dto.categoryName.trim() || null;
      if (dto.showInHome !== undefined) existing.showInHome = dto.showInHome;
      if (dto.showInHeader !== undefined)
        existing.showInHeader = dto.showInHeader;
      if (dto.isActive !== undefined) existing.isActive = dto.isActive;
      if (dto.displayOrder !== undefined)
        existing.displayOrder = dto.displayOrder;

      await queryRunner.manager.save(WebSectionEntity, existing);

      if (dto.productIds !== undefined) {
        await queryRunner.manager.delete(WebSectionProductEntity, {
          sectionId: id,
        });

        if (existing.filterMode === 'MANUAL' && dto.productIds.length > 0) {
          const uniqueIds = Array.from(new Set(dto.productIds));
          const items = uniqueIds.map((productId, index) =>
            queryRunner.manager.create(WebSectionProductEntity, {
              sectionId: id,
              productId,
              displayOrder: index,
            }),
          );
          await queryRunner.manager.save(WebSectionProductEntity, items);
        }
      }

      await queryRunner.commitTransaction();
      return await this.findById(id);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async toggleActive(id: string): Promise<WebSectionResponse> {
    const existing = await this.sectionRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Sección con ID "${id}" no encontrada.`);
    }
    existing.isActive = !existing.isActive;
    await this.sectionRepository.save(existing);
    return await this.findById(id);
  }

  async remove(id: string): Promise<{ id: string; deleted: boolean }> {
    const existing = await this.sectionRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Sección con ID "${id}" no encontrada.`);
    }
    await this.sectionRepository.delete(id);
    return { id, deleted: true };
  }
}
