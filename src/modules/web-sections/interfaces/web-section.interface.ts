export type WebSectionFilterMode = 'MANUAL' | 'CATEGORY' | 'DISCOUNT';

export interface MappedSectionProduct {
  id: string;
  barcode: string;
  brand: string;
  name: string;
  size: string;
  descriptionTitle: string | null;
  description: string | null;
  category: string;
  stock: number;
  price: number;
  webPrice: number | null;
  isWebVisible: boolean;
  webBadge: string | null;
  imageUrl: string | null;
  images: string[];
}

export interface WebSectionResponse {
  id: string;
  title: string;
  slug: string;
  kicker: string | null;
  subtitle: string | null;
  icon: string;
  filterMode: WebSectionFilterMode;
  categoryName: string | null;
  showInHome: boolean;
  showInHeader: boolean;
  isActive: boolean;
  displayOrder: number;
  productIds: string[];
  products: MappedSectionProduct[];
  productsCount: number;
  createdAt: Date;
  updatedAt: Date;
}
