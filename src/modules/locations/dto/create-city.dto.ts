import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCityDto {
  @IsUUID('4')
  @IsNotEmpty()
  departmentId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  name: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deliveryFee?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
