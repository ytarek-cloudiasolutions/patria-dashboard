export type KitchenType = "barista" | "pastry" | "hot_food" | string | null;

export interface Category {
  id: string;
  name: string;
  nameAr?: string;
  imageUrl: string;
  image?: string;
  itemCount: number;
  active: boolean;
  kitchenType?: KitchenType;
}

export interface GetCategoryResponseItem {
  _id: string;
  name: string;
  nameAr?: string;
  order: number;
  isActive: boolean;
  productsCount: number;
}

export type GetCategoriesResponse = GetCategoryResponseItem[];

export interface CategoryMutationItem {
  _id: string;
  name: string;
  nameAr?: string;
  image?: string | null;
  isActive: boolean;
  kitchenType?: KitchenType;
  productsCount?: number;
}

export interface CreateCategoryRequest {
  name: string;
  nameAr?: string;
  image?: string;
}

export interface UpdateCategoryRequest {
  categoryId: string;
  name?: string;
  nameAr?: string;
  image?: string;
  removeImage?: boolean;
}

export interface CreateCategoryResponse {
  statusCode?: number;
  success?: boolean;
  message?: string;
  data: {
    category: CategoryMutationItem;
  };
}

export interface ToggleCategoryStatusRequest {
  categoryId: string;
  isActive: boolean;
}

export interface ToggleCategoryStatusResponse {
  statusCode?: number;
  success?: boolean;
  message?: string;
  data: {
    category: CategoryMutationItem;
  };
}

export interface DeleteCategoryResponse {
  message: string;
}

export type CategoriesOperation = "fetch" | "create" | "update" | "toggle" | "delete";

export type CategoriesLoadingState = Record<CategoriesOperation, boolean>;
export type CategoriesErrorState = Record<CategoriesOperation, string | null>;

export interface CategoriesState {
  categories: Category[];
  togglingCategoryId: string | null;
  loading: CategoriesLoadingState;
  errors: CategoriesErrorState;
  successMessage: string | null;
}
