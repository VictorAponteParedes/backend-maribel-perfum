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
import { WebSectionsService } from '@/modules/web-sections/services/web-sections.service';
import { CreateWebSectionDto } from '@/modules/web-sections/dto/create-web-section.dto';
import { UpdateWebSectionDto } from '@/modules/web-sections/dto/update-web-section.dto';
import { Public } from '@/common/decorators/public.decorator';
import { RequirePermissions } from '@/common/decorators/permissions.decorator';
import { Permission } from '@/common/enums/permission.enum';

@Controller('web-sections')
export class WebSectionsController {
  constructor(private readonly webSectionsService: WebSectionsService) {}

  @Public()
  @Get()
  async findAll(@Query('activeOnly') activeOnly?: string) {
    return await this.webSectionsService.findAll(activeOnly === 'true');
  }

  @Public()
  @Get('slug/:slug')
  async findBySlug(@Param('slug') slug: string) {
    return await this.webSectionsService.findBySlug(slug);
  }

  @Public()
  @Get(':id')
  async findById(@Param('id') id: string) {
    return await this.webSectionsService.findById(id);
  }

  @RequirePermissions(Permission.COMBOS_MANAGE)
  @Post()
  async create(@Body() createWebSectionDto: CreateWebSectionDto) {
    return await this.webSectionsService.create(createWebSectionDto);
  }

  @RequirePermissions(Permission.COMBOS_MANAGE)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateWebSectionDto: UpdateWebSectionDto,
  ) {
    return await this.webSectionsService.update(id, updateWebSectionDto);
  }

  @RequirePermissions(Permission.COMBOS_MANAGE)
  @Patch(':id/toggle')
  async toggleActive(@Param('id') id: string) {
    return await this.webSectionsService.toggleActive(id);
  }

  @RequirePermissions(Permission.COMBOS_DELETE)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return await this.webSectionsService.remove(id);
  }
}
