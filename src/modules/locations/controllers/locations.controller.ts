import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { LocationsService } from '@/modules/locations/services/locations.service';
import { UpdateDepartmentDto } from '@/modules/locations/dto/update-department.dto';
import { CreateCityDto } from '@/modules/locations/dto/create-city.dto';
import { UpdateCityDto } from '@/modules/locations/dto/update-city.dto';
import { Public } from '@/common/decorators/public.decorator';
import { RequirePermissions } from '@/common/decorators/permissions.decorator';
import { Permission } from '@/common/enums/permission.enum';

@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Public()
  @Get('departments')
  async findAllDepartments(@Query('activeOnly') activeOnly?: string) {
    return await this.locationsService.findAllDepartments(
      activeOnly === 'true',
    );
  }

  @RequirePermissions(Permission.SETTINGS_UPDATE)
  @Patch('departments/:id')
  async updateDepartment(
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return await this.locationsService.updateDepartment(id, dto);
  }

  @RequirePermissions(Permission.SETTINGS_UPDATE)
  @Post('cities')
  async createCity(@Body() dto: CreateCityDto) {
    return await this.locationsService.createCity(dto);
  }

  @RequirePermissions(Permission.SETTINGS_UPDATE)
  @Patch('cities/:id')
  async updateCity(@Param('id') id: string, @Body() dto: UpdateCityDto) {
    return await this.locationsService.updateCity(id, dto);
  }

  @RequirePermissions(Permission.SETTINGS_UPDATE)
  @Delete('cities/:id')
  async deleteCity(@Param('id') id: string) {
    return await this.locationsService.deleteCity(id);
  }
}
