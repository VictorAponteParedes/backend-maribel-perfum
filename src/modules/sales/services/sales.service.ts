import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SaleEntity, SaleStatus } from '@/modules/sales/entities/sale.entity';
import { SaleItemEntity } from '@/modules/sales/entities/sale-item.entity';
import { CreateSaleDto } from '@/modules/sales/dto/create-sale.dto';
import { FilterSalesDto } from '@/modules/sales/dto/filter-sales.dto';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import { InventoryStockEntity } from '@/modules/products/entities/inventory-stock.entity';
import {
  OrderEntity,
  OrderStatus,
  PaymentStatus,
} from '@/modules/orders/entities/order.entity';
import { ComboEntity } from '@/modules/combos/entities/combo.entity';

function normalizeDate(str?: string): string | null {
  if (!str) return null;
  const trimmed = str.trim();
  if (!trimmed) return null;
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length === 3) {
      const [d, m, y] = parts;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  return trimmed;
}

@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(SaleEntity)
    private readonly saleRepository: Repository<SaleEntity>,
    @InjectRepository(SaleItemEntity)
    private readonly saleItemRepository: Repository<SaleItemEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(filterDto: FilterSalesDto) {
    const {
      search,
      startDate,
      endDate,
      status,
      page = 1,
      limit = 50,
    } = filterDto;

    const query = this.saleRepository
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.items', 'items')
      .leftJoinAndSelect('sale.order', 'order');

    if (status) {
      query.andWhere('sale.status = :status', { status });
    }

    if (search) {
      query.andWhere(
        `(
          LOWER(sale.saleNumber) LIKE LOWER(:search) OR
          LOWER(sale.customerName) LIKE LOWER(:search) OR
          sale.customerPhone LIKE :search OR
          sale.customerCode LIKE :search OR
          EXISTS (
            SELECT 1 FROM sale_items si
            WHERE si.sale_id = sale.id AND (
              LOWER(si.name) LIKE LOWER(:search) OR
              LOWER(si.brand) LIKE LOWER(:search) OR
              si.barcode LIKE :search
            )
          )
        )`,
        { search: `%${search}%` },
      );
    }

    const normalizedStart = normalizeDate(startDate);
    if (normalizedStart) {
      query.andWhere(
        "TO_CHAR(sale.createdAt, 'YYYY-MM-DD') >= :normalizedStart",
        {
          normalizedStart,
        },
      );
    }

    const normalizedEnd = normalizeDate(endDate);
    if (normalizedEnd) {
      query.andWhere(
        "TO_CHAR(sale.createdAt, 'YYYY-MM-DD') <= :normalizedEnd",
        {
          normalizedEnd,
        },
      );
    }

    query
      .orderBy('sale.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [sales, total] = await query.getManyAndCount();

    const mapped = sales.map((s) => this.mapToFrontendSale(s));

    return {
      items: mapped,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findById(id: string): Promise<SaleEntity> {
    const sale = await this.saleRepository.findOne({
      where: { id },
      relations: {
        items: true,
        customer: true,
        order: true,
      },
    });

    if (!sale) {
      throw new NotFoundException(`Venta con ID "${id}" no encontrada.`);
    }

    return sale;
  }

  async create(createDto: CreateSaleDto) {
    if (!createDto.items || createDto.items.length === 0) {
      throw new BadRequestException(
        'La venta debe incluir al menos un producto.',
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      if (createDto.orderId) {
        const existingSale = await queryRunner.manager.findOne(SaleEntity, {
          where: { orderId: createDto.orderId },
        });

        if (existingSale) {
          throw new BadRequestException(
            `Este pedido ya fue facturado previamente en el comprobante "${existingSale.saleNumber}". No se permite duplicar la facturación.`,
          );
        }
      }

      const saleNumber = await this.generateSaleNumber();

      let total = 0;
      let totalQuantity = 0;

      const saleItems: SaleItemEntity[] = [];

      for (const item of createDto.items) {
        const itemSubtotal = item.unitPrice * item.quantity;
        total += itemSubtotal;
        totalQuantity += item.quantity;

        // 1. Buscar producto por código de barras o UUID si no viene productId
        let productId = item.productId ?? null;
        let resolvedBarcode = item.barcode;
        const isUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            item.barcode.trim(),
          );

        if (!productId) {
          const whereConditions: Array<{ barcode?: string; id?: string }> = [
            { barcode: item.barcode.trim() },
          ];
          if (isUuid) {
            whereConditions.push({ id: item.barcode.trim().toLowerCase() });
          }
          const product = await queryRunner.manager.findOne(ProductEntity, {
            where: whereConditions,
          });
          if (product) {
            productId = product.id;
            resolvedBarcode = product.barcode || item.barcode;
          }
        }

        const saleItem = queryRunner.manager.create(SaleItemEntity, {
          barcode: resolvedBarcode,
          brand: item.brand,
          name: item.name,
          size: item.size ?? '100 ml',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: itemSubtotal,
          productId,
        });

        saleItems.push(saleItem);

        // 2. Validar y descontar stock de inventario automáticamente
        if (productId) {
          const stock = await queryRunner.manager.findOne(
            InventoryStockEntity,
            {
              where: { productId },
            },
          );

          const availableStock = stock ? stock.currentStock : 0;
          if (availableStock < item.quantity) {
            throw new BadRequestException(
              `Stock insuficiente para "${item.name}". Disponible en inventario: ${availableStock} uds, intentas facturar: ${item.quantity} uds.`,
            );
          }

          if (stock) {
            stock.currentStock -= item.quantity;
            stock.totalSold += item.quantity;
            await queryRunner.manager.save(InventoryStockEntity, stock);
          }
        } else if (isUuid) {
          const combo = await queryRunner.manager.findOne(ComboEntity, {
            where: { id: item.barcode.trim().toLowerCase() },
            relations: { items: true },
          });
          if (combo && combo.items) {
            for (const cItem of combo.items) {
              const stock = await queryRunner.manager.findOne(
                InventoryStockEntity,
                {
                  where: { productId: cItem.productId },
                },
              );
              const qtyToDeduct = cItem.quantity * item.quantity;
              const availableStock = stock ? stock.currentStock : 0;
              if (availableStock < qtyToDeduct) {
                throw new BadRequestException(
                  `Stock insuficiente para cubrir el combo "${item.name}". Disponible: ${availableStock} uds, requerido: ${qtyToDeduct} uds.`,
                );
              }
              if (stock) {
                stock.currentStock -= qtyToDeduct;
                stock.totalSold += qtyToDeduct;
                await queryRunner.manager.save(InventoryStockEntity, stock);
              }
            }
          }
        }
      }

      // 3. Crear cabecera de venta (total = solo productos; deliveryFee se guarda separado como respaldo del repartidor)
      let linkedOrder: OrderEntity | null = null;
      if (createDto.orderId) {
        linkedOrder = await queryRunner.manager.findOne(OrderEntity, {
          where: { id: createDto.orderId },
        });
      }

      const dtoDeliveryFee = Number(createDto.deliveryFee ?? 0);
      const orderDeliveryFee = Number(linkedOrder?.deliveryFee ?? 0);
      const deliveryFee =
        dtoDeliveryFee > 0 ? dtoDeliveryFee : orderDeliveryFee;

      const sale = queryRunner.manager.create(SaleEntity, {
        saleNumber,
        orderId: createDto.orderId ?? null,
        customerId: createDto.customerId ?? null,
        customerCode: createDto.customerCode ?? null,
        customerName: createDto.customerName,
        customerPhone: createDto.customerPhone ?? null,
        customerAddress: createDto.customerAddress ?? null,
        totalQuantity,
        deliveryFee,
        total,
        status: createDto.status ?? SaleStatus.CONFIRMED,
        paymentMethod: createDto.paymentMethod ?? null,
      });

      const savedSale = await queryRunner.manager.save(SaleEntity, sale);

      // 4. Guardar items de venta
      for (const si of saleItems) {
        si.saleId = savedSale.id;
        await queryRunner.manager.save(SaleItemEntity, si);
      }

      // 5. Si la venta proviene de un pedido, actualizar el pedido a DELIVERED y PAID
      if (linkedOrder) {
        linkedOrder.status = OrderStatus.DELIVERED;
        linkedOrder.paymentStatus = PaymentStatus.PAID;
        await queryRunner.manager.save(OrderEntity, linkedOrder);
      }

      await queryRunner.commitTransaction();

      const completeSale = await this.findById(savedSale.id);
      return this.mapToFrontendSale(completeSale);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getMetrics() {
    const totalCount = await this.saleRepository.count({
      where: { status: SaleStatus.CONFIRMED },
    });

    const sumResult = await this.saleRepository
      .createQueryBuilder('sale')
      .select('SUM(sale.total)', 'totalAmount')
      .addSelect('SUM(sale.totalQuantity)', 'totalUnits')
      .where('sale.status = :status', { status: SaleStatus.CONFIRMED })
      .getRawOne();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayResult = await this.saleRepository
      .createQueryBuilder('sale')
      .select('SUM(sale.total)', 'todayAmount')
      .where('sale.status = :status', { status: SaleStatus.CONFIRMED })
      .andWhere('sale.createdAt >= :today', { today })
      .getRawOne();

    return {
      totalCount,
      totalAmount: Number(sumResult?.totalAmount || 0),
      totalUnits: Number(sumResult?.totalUnits || 0),
      todayAmount: Number(todayResult?.todayAmount || 0),
    };
  }

  async delete(id: string): Promise<{ id: string; deleted: boolean }> {
    const sale = await this.findById(id);
    await this.saleRepository.softDelete(sale.id);
    return { id, deleted: true };
  }

  private async generateSaleNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.saleRepository.count();
    const sequence = String(count + 1).padStart(4, '0');
    return `VTA-${year}-${sequence}`;
  }

  public mapToFrontendSale(s: SaleEntity) {
    const dateFormatted = s.createdAt
      ? new Date(s.createdAt).toLocaleDateString('es-ES')
      : '';
    const timeFormatted = s.createdAt
      ? new Date(s.createdAt).toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

    return {
      id: s.id,
      saleNumber: s.saleNumber,
      date: dateFormatted,
      time: timeFormatted,
      customerCode: s.customerCode ?? undefined,
      customerName: s.customerName,
      customerPhone: s.customerPhone ?? undefined,
      customerAddress: s.customerAddress ?? undefined,
      items: (s.items || []).map((it) => ({
        barcode: it.barcode,
        brand: it.brand,
        name: it.name,
        size: it.size,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        subtotal: Number(it.subtotal),
      })),
      totalQuantity: s.totalQuantity,
      deliveryFee:
        Number(s.deliveryFee || 0) > 0
          ? Number(s.deliveryFee)
          : Number(s.order?.deliveryFee || 0),
      total: Number(s.total),
      status: s.status,
    };
  }
}
