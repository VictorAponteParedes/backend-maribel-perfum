import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export type ProfitabilitySortBy =
  | 'marginPercent'
  | 'profit'
  | 'price'
  | 'costPrice'
  | 'stock'
  | 'name';

export type ProfitabilitySortOrder = 'ASC' | 'DESC';
export type ProfitabilityStockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type ProfitabilityMarginLevel = 'high' | 'medium' | 'low';

export class FilterProfitabilityDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsIn(['in_stock', 'low_stock', 'out_of_stock'])
  stockStatus?: ProfitabilityStockStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @IsOptional()
  @IsIn(['high', 'medium', 'low'])
  marginLevel?: ProfitabilityMarginLevel;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  minProfit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxProfit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  minMargin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxMargin?: number;

  @IsOptional()
  @IsIn(['marginPercent', 'profit', 'price', 'costPrice', 'stock', 'name'])
  sortBy?: ProfitabilitySortBy = 'marginPercent';

  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sortOrder?: ProfitabilitySortOrder = 'DESC';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 15;
}
