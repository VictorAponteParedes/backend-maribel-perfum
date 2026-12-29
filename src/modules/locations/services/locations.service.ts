import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DepartmentEntity } from '@/modules/locations/entities/department.entity';
import { CityEntity } from '@/modules/locations/entities/city.entity';
import { UpdateDepartmentDto } from '@/modules/locations/dto/update-department.dto';
import { CreateCityDto } from '@/modules/locations/dto/create-city.dto';
import { UpdateCityDto } from '@/modules/locations/dto/update-city.dto';
import { PARAGUAY_LOCATIONS_SEED } from '@/modules/locations/seeds/paraguay-locations.seed';

export interface MappedCityResponse {
  id: string;
  departmentId: string;
  name: string;
  deliveryFee: number | null;
  effectiveDeliveryFee: number;
  isActive: boolean;
}

export interface MappedDepartmentResponse {
  id: string;
  code: string;
  name: string;
  defaultDeliveryFee: number;
  isActive: boolean;
  displayOrder: number;
  cities: MappedCityResponse[];
}

@Injectable()
export class LocationsService implements OnModuleInit {
  constructor(
    @InjectRepository(DepartmentEntity)
    private readonly departmentRepository: Repository<DepartmentEntity>,
    @InjectRepository(CityEntity)
    private readonly cityRepository: Repository<CityEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    const count = await this.departmentRepository.count();
    if (count > 0) return;

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (const deptSeed of PARAGUAY_LOCATIONS_SEED) {
        const department = queryRunner.manager.create(DepartmentEntity, {
          code: deptSeed.code,
          name: deptSeed.name,
          defaultDeliveryFee: deptSeed.defaultDeliveryFee,
          displayOrder: deptSeed.displayOrder,
          isActive: true,
        });
        const savedDept = await queryRunner.manager.save(
          DepartmentEntity,
          department,
        );

        const cityEntities = deptSeed.cities.map((cityItem) => {
          const isObj = typeof cityItem !== 'string';
          return queryRunner.manager.create(CityEntity, {
            departmentId: savedDept.id,
            name: isObj ? cityItem.name : cityItem,
            deliveryFee: isObj ? (cityItem.deliveryFee ?? null) : null,
            isActive: true,
          });
        });

        await queryRunner.manager.save(CityEntity, cityEntities);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private mapDepartment(
    dept: DepartmentEntity,
    activeOnly: boolean,
  ): MappedDepartmentResponse {
    const defaultFee = Number(dept.defaultDeliveryFee ?? 0);
    const cities = (dept.cities || [])
      .filter((c) => (!activeOnly ? true : c.isActive))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .map((city) => {
        const customFee =
          city.deliveryFee !== null && city.deliveryFee !== undefined
            ? Number(city.deliveryFee)
            : null;
        return {
          id: city.id,
          departmentId: city.departmentId,
          name: city.name,
          deliveryFee: customFee,
          effectiveDeliveryFee: customFee !== null ? customFee : defaultFee,
          isActive: city.isActive,
        };
      });

    return {
      id: dept.id,
      code: dept.code,
      name: dept.name,
      defaultDeliveryFee: defaultFee,
      isActive: dept.isActive,
      displayOrder: dept.displayOrder,
      cities,
    };
  }

  async findAllDepartments(
    activeOnly = false,
  ): Promise<MappedDepartmentResponse[]> {
    const where: { isActive?: boolean } = {};
    if (activeOnly) {
      where.isActive = true;
    }

    const departments = await this.departmentRepository.find({
      where,
      relations: { cities: true },
      order: { displayOrder: 'ASC', name: 'ASC' },
    });

    return departments
      .map((dept) => this.mapDepartment(dept, activeOnly))
      .filter((dept) => (!activeOnly ? true : dept.cities.length > 0));
  }

  async updateDepartment(
    id: string,
    dto: UpdateDepartmentDto,
  ): Promise<MappedDepartmentResponse> {
    const department = await this.departmentRepository.findOne({
      where: { id },
      relations: { cities: true },
    });

    if (!department) {
      throw new NotFoundException(`Departamento con ID "${id}" no encontrado.`);
    }

    if (dto.name !== undefined) department.name = dto.name.trim();
    if (dto.defaultDeliveryFee !== undefined) {
      department.defaultDeliveryFee = dto.defaultDeliveryFee;
    }
    if (dto.isActive !== undefined) department.isActive = dto.isActive;
    if (dto.displayOrder !== undefined) {
      department.displayOrder = dto.displayOrder;
    }

    await this.departmentRepository.save(department);

    const updated = await this.departmentRepository.findOne({
      where: { id },
      relations: { cities: true },
    });

    return this.mapDepartment(updated!, false);
  }

  async createCity(dto: CreateCityDto): Promise<MappedCityResponse> {
    const department = await this.departmentRepository.findOne({
      where: { id: dto.departmentId },
    });

    if (!department) {
      throw new NotFoundException(
        `Departamento con ID "${dto.departmentId}" no encontrado.`,
      );
    }

    const normalizedName = dto.name.trim();
    const duplicate = await this.cityRepository
      .createQueryBuilder('city')
      .where('city.departmentId = :departmentId', {
        departmentId: dto.departmentId,
      })
      .andWhere('LOWER(city.name) = LOWER(:name)', { name: normalizedName })
      .getOne();

    if (duplicate) {
      throw new ConflictException(
        `La ciudad "${normalizedName}" ya existe en ${department.name}.`,
      );
    }

    const city = this.cityRepository.create({
      departmentId: dto.departmentId,
      name: normalizedName,
      deliveryFee: dto.deliveryFee ?? null,
      isActive: dto.isActive ?? true,
    });

    const saved = await this.cityRepository.save(city);
    const defaultFee = Number(department.defaultDeliveryFee ?? 0);
    const customFee =
      saved.deliveryFee !== null && saved.deliveryFee !== undefined
        ? Number(saved.deliveryFee)
        : null;

    return {
      id: saved.id,
      departmentId: saved.departmentId,
      name: saved.name,
      deliveryFee: customFee,
      effectiveDeliveryFee: customFee !== null ? customFee : defaultFee,
      isActive: saved.isActive,
    };
  }

  async updateCity(
    id: string,
    dto: UpdateCityDto,
  ): Promise<MappedCityResponse> {
    const city = await this.cityRepository.findOne({
      where: { id },
      relations: { department: true },
    });

    if (!city) {
      throw new NotFoundException(`Ciudad con ID "${id}" no encontrada.`);
    }

    if (dto.name !== undefined) city.name = dto.name.trim();
    if (dto.deliveryFee !== undefined) city.deliveryFee = dto.deliveryFee;
    if (dto.isActive !== undefined) city.isActive = dto.isActive;

    const saved = await this.cityRepository.save(city);
    const defaultFee = Number(city.department?.defaultDeliveryFee ?? 0);
    const customFee =
      saved.deliveryFee !== null && saved.deliveryFee !== undefined
        ? Number(saved.deliveryFee)
        : null;

    return {
      id: saved.id,
      departmentId: saved.departmentId,
      name: saved.name,
      deliveryFee: customFee,
      effectiveDeliveryFee: customFee !== null ? customFee : defaultFee,
      isActive: saved.isActive,
    };
  }

  async deleteCity(id: string): Promise<{ id: string; deleted: boolean }> {
    const city = await this.cityRepository.findOne({ where: { id } });
    if (!city) {
      throw new NotFoundException(`Ciudad con ID "${id}" no encontrada.`);
    }
    await this.cityRepository.delete(id);
    return { id, deleted: true };
  }
}
