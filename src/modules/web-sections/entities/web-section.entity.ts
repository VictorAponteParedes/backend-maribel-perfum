import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WebSectionProductEntity } from '@/modules/web-sections/entities/web-section-product.entity';
import type { WebSectionFilterMode } from '@/modules/web-sections/interfaces/web-section.interface';

@Entity('web_sections')
export class WebSectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'varchar', length: 140, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  kicker: string | null;

  @Column({ type: 'text', nullable: true })
  subtitle: string | null;

  @Column({ type: 'varchar', length: 40, default: 'sparkles' })
  icon: string;

  @Column({
    name: 'filter_mode',
    type: 'varchar',
    length: 20,
    default: 'MANUAL',
  })
  filterMode: WebSectionFilterMode;

  @Column({
    name: 'category_name',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  categoryName: string | null;

  @Column({ name: 'show_in_home', type: 'boolean', default: true })
  showInHome: boolean;

  @Column({ name: 'show_in_header', type: 'boolean', default: true })
  showInHeader: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'display_order', type: 'int', default: 0 })
  displayOrder: number;

  @OneToMany(() => WebSectionProductEntity, (item) => item.section, {
    cascade: true,
    eager: true,
  })
  items: WebSectionProductEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
