import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebSettingEntity } from '@/modules/web-settings/entities/web-setting.entity';
import { CampaignEntity } from '@/modules/web-settings/entities/campaign.entity';
import { WebSettingsService } from '@/modules/web-settings/services/web-settings.service';
import { WebSettingsController } from '@/modules/web-settings/controllers/web-settings.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([WebSettingEntity, CampaignEntity]),
  ],
  controllers: [WebSettingsController],
  providers: [WebSettingsService],
  exports: [WebSettingsService, TypeOrmModule],
})
export class WebSettingsModule {}
