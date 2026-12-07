import { apiRequest } from "./api";

export type RecommendationSection = "curated" | "featured";

export type RecommendedStoreItem = {
  id: number;
  storeId: number;
  storeName: string;
  storeSlug: string;
  zone: string;
  categoryName: string;
  storeStatus: string;
  photoUrl: string | null;
  rating?: number;
  reviewCount?: number;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type RecommendedProductItem = {
  id: number;
  productId: number;
  section: RecommendationSection;
  productName: string;
  storeId: number;
  storeName: string;
  categoryName: string;
  price: number;
  photoUrl: string | null;
  badgeLabel: string;
  shortDescription: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type StorePickerOption = {
  id: number;
  name: string;
  slug: string;
  zone: string;
  categoryName: string;
  status: string;
  photoUrl: string | null;
};

export type ProductPickerOption = {
  id: number;
  name: string;
  storeId: number;
  storeName: string;
  categoryName: string;
  price: number;
  description: string;
  photoUrl: string | null;
};

export type AdminRecommendationsData = {
  tableReady: boolean;
  warning: string | null;
  recommendedStores: RecommendedStoreItem[];
  curatedProducts: RecommendedProductItem[];
  featuredProducts: RecommendedProductItem[];
  storeOptions: StorePickerOption[];
  productOptions: ProductPickerOption[];
  maxStoreSlots: number;
};

export async function getRecommendationsAdminData(): Promise<AdminRecommendationsData> {
  const response = await apiRequest<{
    success: boolean;
    data: AdminRecommendationsData;
  }>("/api/recommendations/manage");
  return response.data;
}

export async function addRecommendedStore(input: {
  storeId: number;
  sortOrder?: number;
  isActive: boolean;
}) {
  return apiRequest<{ success: boolean; data: unknown }>(
    "/api/recommendations/manage/stores",
    {
      method: "POST",
      body: input,
    },
  );
}

export async function updateRecommendedStore(
  id: number,
  input: {
    sortOrder?: number;
    isActive?: boolean;
    direction?: "up" | "down";
  },
) {
  return apiRequest<{ success: boolean }>(
    `/api/recommendations/manage/stores/${id}`,
    {
      method: "PATCH",
      body: input,
    },
  );
}

export async function deleteRecommendedStore(id: number) {
  return apiRequest<{ success: boolean }>(
    `/api/recommendations/manage/stores/${id}`,
    {
      method: "DELETE",
    },
  );
}

export async function addRecommendedProduct(input: {
  productId: number;
  section: RecommendationSection;
  badgeLabel?: string;
  shortDescription?: string;
  sortOrder?: number;
  isActive: boolean;
}) {
  return apiRequest<{ success: boolean; data: unknown }>(
    "/api/recommendations/manage/products",
    {
      method: "POST",
      body: input,
    },
  );
}

export async function updateRecommendedProduct(
  id: number,
  input: {
    badgeLabel?: string;
    shortDescription?: string;
    sortOrder?: number;
    isActive?: boolean;
    direction?: "up" | "down";
  },
) {
  return apiRequest<{ success: boolean }>(
    `/api/recommendations/manage/products/${id}`,
    {
      method: "PATCH",
      body: input,
    },
  );
}

export async function deleteRecommendedProduct(id: number) {
  return apiRequest<{ success: boolean }>(
    `/api/recommendations/manage/products/${id}`,
    {
      method: "DELETE",
    },
  );
}
