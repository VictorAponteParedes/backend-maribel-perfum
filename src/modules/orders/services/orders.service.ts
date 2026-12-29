import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { OrderEntity, OrderStatus } from '@/modules/orders/entities/order.entity';
import { OrderItemEntity } from '@/modules/orders/entities/order-item.entity';
import { OrderLocationEntity } from '@/modules/orders/entities/order-location.entity';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import { InventoryStockEntity } from '@/modules/products/entities/inventory-stock.entity';
import { CustomerEntity } from '@/modules/customers/entities/customer.entity';
import { CreateOrderDto } from '@/modules/orders/dto/create-order.dto';
import { FilterOrdersDto } from '@/modules/orders/dto/filter-orders.dto';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
    @InjectRepository(OrderItemEntity)
    private readonly orderItemRepository: Repository<OrderItemEntity>,
    @InjectRepository(OrderLocationEntity)
    private readonly locationRepository: Repository<OrderLocationEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(filterDto: FilterOrdersDto) {
    const { search, status, page = 1, limit = 50 } = filterDto;

    const query = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.location', 'location')
      .leftJoinAndSelect('order.items', 'items');

    if (status) {
      query.andWhere('order.status = :status', { status });
    }

    if (search) {
      query.andWhere(
        `(
          LOWER(order.orderNumber) LIKE LOWER(:search) OR
          LOWER(order.customerName) LIKE LOWER(:search) OR
          order.customerPhone LIKE :search OR
          LOWER(location.address) LIKE LOWER(:search) OR
          EXISTS (
            SELECT 1 FROM order_items oi
            WHERE oi.order_id = order.id AND (
              LOWER(oi.name) LIKE LOWER(:search) OR
              LOWER(oi.brand) LIKE LOWER(:search) OR
              oi.barcode LIKE :search
            )
          )
        )`,
        { search: `%${search}%` },
      );
    }

    query
      .orderBy('order.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [orders, total] = await query.getManyAndCount();

    const mapped = orders.map((o) => this.mapToFrontendOrder(o));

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

  async findById(id: string): Promise<OrderEntity> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: {
        items: true,
        location: true,
        customer: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Pedido con ID "${id}" no encontrado.`);
    }

    return order;
  }

  async create(createDto: CreateOrderDto): Promise<OrderEntity> {
    if (!createDto.items || createDto.items.length === 0) {
      throw new BadRequestException('El pedido debe tener al menos un producto.');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const orderNumber = await this.generateOrderNumber();

      let subtotal = 0;
      let totalQuantity = 0;

      const orderItems: OrderItemEntity[] = [];

      for (const item of createDto.items) {
        const itemSubtotal = item.unitPrice * item.quantity;
        subtotal += itemSubtotal;
        totalQuantity += item.quantity;

        // Validar si el producto existe por productId o por barcode (UUID o código real)
        let validProductId: string | null = null;
        let resolvedBarcode = item.barcode;
        const isBarcodeUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            item.barcode?.trim() || '',
          );

        const candidateId = item.productId
          ? item.productId.toLowerCase()
          : isBarcodeUuid
            ? item.barcode.trim().toLowerCase()
            : null;

        let matchedProduct: ProductEntity | null = null;
        if (candidateId) {
          matchedProduct = await queryRunner.manager.findOne(ProductEntity, {
            where: { id: candidateId },
          });
        }
        if (!matchedProduct && item.barcode) {
          matchedProduct = await queryRunner.manager.findOne(ProductEntity, {
            where: { barcode: item.barcode.trim() },
          });
        }

        if (matchedProduct) {
          validProductId = matchedProduct.id;
          resolvedBarcode = matchedProduct.barcode || item.barcode;

          const stockRecord = await queryRunner.manager.findOne(
            InventoryStockEntity,
            { where: { productId: matchedProduct.id } },
          );
          const availableStock = stockRecord ? stockRecord.currentStock : 0;

          if (availableStock < item.quantity) {
            throw new BadRequestException(
              availableStock <= 0
                ? `El producto "${matchedProduct.name}" se encuentra agotado actualmente.`
                : `Stock insuficiente para "${matchedProduct.name}". Solo quedan ${availableStock} unidades disponibles y solicitaste ${item.quantity}.`,
            );
          }
        }

        const orderItem = queryRunner.manager.create(OrderItemEntity, {
          barcode: resolvedBarcode,
          brand: item.brand,
          name: item.name,
          size: item.size ?? null,
          variant: item.variant ?? null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: itemSubtotal,
          productId: validProductId,
        });

        orderItems.push(orderItem);
      }

      const deliveryFee = createDto.deliveryFee ?? 0;
      const total = subtotal + deliveryFee;

      // Normalizar coordenadas GPS si vienen en la ubicación
      const lat =
        createDto.location?.latitude !== undefined &&
        createDto.location?.latitude !== null
          ? Number(Number(createDto.location.latitude).toFixed(7))
          : null;

      const lng =
        createDto.location?.longitude !== undefined &&
        createDto.location?.longitude !== null
          ? Number(Number(createDto.location.longitude).toFixed(7))
          : null;

      const gpsUrl =
        lat !== null && lng !== null
          ? `https://www.google.com/maps?q=${lat},${lng}`
          : null;

      // Buscar o crear cliente automáticamente por WhatsApp normalizado (sin duplicar)
      let resolvedCustomerId: string | null = createDto.customerId ?? null;
      const normalizedPhone = this.normalizePhoneForMatch(createDto.customerPhone);

      if (!resolvedCustomerId && normalizedPhone) {
        const existingCustomer = await queryRunner.manager
          .createQueryBuilder(CustomerEntity, 'customer')
          .where('customer.deletedAt IS NULL')
          .andWhere(
            `RIGHT(REGEXP_REPLACE(customer.phone, '[^0-9]', '', 'g'), 9) = :normalizedPhone`,
            { normalizedPhone },
          )
          .getOne();

        if (existingCustomer) {
          resolvedCustomerId = existingCustomer.id;

          // Actualizar dirección/ciudad/GPS si el pedido trae datos nuevos
          let hasUpdates = false;
          if (createDto.location?.address?.trim()) {
            existingCustomer.address = createDto.location.address.trim();
            hasUpdates = true;
          }
          if (createDto.location?.reference?.trim()) {
            existingCustomer.reference = createDto.location.reference.trim();
            hasUpdates = true;
          }
          if (createDto.location?.city?.trim()) {
            existingCustomer.city = createDto.location.city.trim();
            hasUpdates = true;
          }
          if (lat !== null && lng !== null) {
            existingCustomer.latitude = lat;
            existingCustomer.longitude = lng;
            existingCustomer.gpsUrl = gpsUrl;
            hasUpdates = true;
          }
          if (hasUpdates) {
            await queryRunner.manager.save(CustomerEntity, existingCustomer);
          }
        } else {
          const newCustomer = queryRunner.manager.create(CustomerEntity, {
            name: createDto.customerName.trim(),
            phone: createDto.customerPhone.trim(),
            address: createDto.location?.address?.trim() || 'Sin dirección',
            reference: createDto.location?.reference?.trim() || null,
            city: createDto.location?.city?.trim() || null,
            latitude: lat,
            longitude: lng,
            gpsUrl,
            isActive: true,
          });
          const savedCustomer = await queryRunner.manager.save(
            CustomerEntity,
            newCustomer,
          );
          resolvedCustomerId = savedCustomer.id;
        }
      }

      const order = queryRunner.manager.create(OrderEntity, {
        orderNumber,
        customerId: resolvedCustomerId,
        customerName: createDto.customerName,
        customerPhone: createDto.customerPhone,
        deliveryType: createDto.deliveryType,
        totalQuantity,
        subtotal,
        deliveryFee,
        total,
        paymentMethod: createDto.paymentMethod,
        paymentStatus: createDto.paymentStatus,
        status: createDto.status ?? OrderStatus.PENDING,
        notes: createDto.notes ?? null,
      });

      const savedOrder = await queryRunner.manager.save(OrderEntity, order);

      // Guardar items asociados
      for (const oi of orderItems) {
        oi.orderId = savedOrder.id;
        oi.order = savedOrder;
        await queryRunner.manager.save(OrderItemEntity, oi);
      }

      // Guardar ubicación si fue provista
      if (createDto.location) {
        const loc = queryRunner.manager.create(OrderLocationEntity, {
          orderId: savedOrder.id,
          order: savedOrder,
          latitude: lat,
          longitude: lng,
          address: createDto.location.address ?? null,
          reference: createDto.location.reference ?? null,
          city: createDto.location.city ?? null,
        });
        await queryRunner.manager.save(OrderLocationEntity, loc);
      }

      await queryRunner.commitTransaction();

      return await this.findById(savedOrder.id);
    } catch (error: any) {
      await queryRunner.rollbackTransaction();
      console.error('❌ Error en OrdersService.create:', error);
      throw new BadRequestException(
        error?.message || 'Error interno al procesar el pedido'
      );
    } finally {
      await queryRunner.release();
    }
  }

  async updateStatus(id: string, status: OrderStatus): Promise<OrderEntity> {
    const order = await this.findById(id);
    order.status = status;
    await this.orderRepository.save(order);
    return await this.findById(id);
  }

  async getMetrics() {
    const [
      totalCount,
      pendingCount,
      preparingCount,
      shippedCount,
      deliveredCount,
    ] = await Promise.all([
      this.orderRepository.count(),
      this.orderRepository.count({ where: { status: OrderStatus.PENDING } }),
      this.orderRepository.count({ where: { status: OrderStatus.PREPARING } }),
      this.orderRepository.count({ where: { status: OrderStatus.SHIPPED } }),
      this.orderRepository.count({ where: { status: OrderStatus.DELIVERED } }),
    ]);

    return {
      totalCount,
      pendingCount,
      preparingCount,
      shippedCount,
      deliveredCount,
    };
  }

  async delete(id: string): Promise<{ id: string; deleted: boolean }> {
    const order = await this.findById(id);
    await this.orderRepository.softDelete(order.id);
    return { id, deleted: true };
  }

  private async generateOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.orderRepository.count({ withDeleted: true });
    let sequence = count + 1;
    let orderNumber = `ORD-${year}-${String(sequence).padStart(4, '0')}`;

    // Si por alguna razón ese número ya existe, buscar el siguiente disponible
    while (
      await this.orderRepository.findOne({
        where: { orderNumber },
        withDeleted: true,
      })
    ) {
      sequence++;
      orderNumber = `ORD-${year}-${String(sequence).padStart(4, '0')}`;
    }

    return orderNumber;
  }

  private mapToFrontendOrder(o: OrderEntity) {
    const dateFormatted = o.createdAt
      ? new Date(o.createdAt).toLocaleDateString('es-ES', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '';

    return {
      id: o.id,
      orderNumber: o.orderNumber,
      date: dateFormatted,
      rawDate: o.createdAt ? o.createdAt.toISOString() : '',
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      deliveryType: o.deliveryType,
      location: o.location
        ? {
            latitude: o.location.latitude ? Number(o.location.latitude) : 0,
            longitude: o.location.longitude ? Number(o.location.longitude) : 0,
            address: o.location.address ?? '',
            reference: o.location.reference ?? '',
            city: o.location.city ?? '',
          }
        : undefined,
      items: (o.items || []).map((it) => ({
        productId: it.productId ?? undefined,
        barcode: it.barcode,
        brand: it.brand,
        name: it.name,
        size: it.size ?? undefined,
        variant: it.variant ?? undefined,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        subtotal: Number(it.subtotal),
      })),
      totalQuantity: o.totalQuantity,
      subtotal: Number(o.subtotal),
      deliveryFee: Number(o.deliveryFee),
      total: Number(o.total),
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      status: o.status,
      notes: o.notes ?? undefined,
    };
  }

  private normalizePhoneForMatch(phone?: string): string {
    if (!phone) return '';
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) return '';
    return digits.slice(-9);
  }
}
