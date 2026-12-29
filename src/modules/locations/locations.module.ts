import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepartmentEntity } from '@/modules/locations/entities/department.entity';
import { CityEntity } from '@/modules/locations/entities/city.entity';
import { LocationsController } from '@/modules/locations/controllers/locations.controller';
import { LocationsService } from '@/modules/locations/services/locations.service';

@Module({
  imports: [TypeOrmModule.forFeature([DepartmentEntity, CityEntity])],
  controllers: [LocationsController],
  providers: [LocationsService],
  exports: [LocationsService],
})
export class LocationsModule {}
