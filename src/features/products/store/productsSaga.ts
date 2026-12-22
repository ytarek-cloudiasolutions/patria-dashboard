import { all, call, put, takeLatest } from "redux-saga/effects";
import type { PayloadAction } from "@reduxjs/toolkit";
import {
  getProducts,
  getAllProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProductStatus,
} from "../api/productsApi";
import { getProductErrorMessage } from "../utils/productHelpers";
import { showErrorToast, showSuccessToast } from "@/shared/utils/toast";
import { productsActions } from "./productsSlice";
import type {
  GetProductsRequest,
  GetProductsResponse,
  CreateProductResponse,
  UpdateProductResponse,
  DeleteProductResponse,
} from "./productTypes";

function* handleGetProducts(
  action: PayloadAction<GetProductsRequest | undefined>,
): Generator<any, void, any> {
  try {
    const { fetchAllPages, ...requestParams } = action.payload || {};
    const response: any = fetchAllPages
      ? yield call(getAllProducts, requestParams)
      : yield call(getProducts, requestParams);
    const firstPageProducts =
      response.products || response.data?.products || response.data || [];
    const rawProds = Array.isArray(firstPageProducts)
      ? [...firstPageProducts]
      : [];
    const pag = response.pagination || response.data?.pagination || response;
    const rawPageNum = Number(pag.page || response.page || requestParams.page || 1);
    const pageNum =
      Number.isFinite(rawPageNum) && rawPageNum > 0 ? rawPageNum : 1;
    const rawTotalPages = Number(
      pag.pages || pag.totalPages || response.pages || response.totalPages || 1,
    );
    const totalPages =
      Number.isFinite(rawTotalPages) && rawTotalPages > 0
        ? rawTotalPages
        : 1;
    const totalItems = pag.total || response.total || rawProds.length;

    yield put(
      productsActions.getProductsSuccess({
        products: rawProds,
        pagination: {
          page: pageNum,
          pages: totalPages,
          total: totalItems,
        },
      }),
    );
  } catch (error) {
    const errorMessage = getProductErrorMessage(error);
    yield call(showErrorToast, errorMessage);
    yield put(productsActions.getProductsFailure(errorMessage));
  }
}

function* handleCreateProduct(
  action: PayloadAction<FormData>,
): Generator<any, void, any> {
  try {
    const response: CreateProductResponse = (yield call(
      createProduct,
      action.payload,
    )) as CreateProductResponse;
    const product = response.data?.product || (response as any).product || response;
    yield call(showSuccessToast, "Product created successfully");
    yield put(
      productsActions.createProductSuccess({
        product,
        message: "Product created successfully",
      }),
    );
  } catch (error) {
    const errorMessage = getProductErrorMessage(error);
    yield call(showErrorToast, errorMessage);
    yield put(productsActions.createProductFailure(errorMessage));
  }
}

function* handleUpdateProduct(
  action: PayloadAction<{ productId: string; formData: FormData }>,
): Generator<any, void, any> {
  try {
    const { productId, formData } = action.payload;
    const response: UpdateProductResponse = (yield call(
      updateProduct,
      productId,
      formData,
    )) as UpdateProductResponse;
    const product = response.data?.product || (response as any).product || response;

    yield call(showSuccessToast, "Product updated successfully");
    yield put(
      productsActions.updateProductSuccess({
        product,
        message: "Product updated successfully",
      }),
    );
  } catch (error) {
    const errorMessage = getProductErrorMessage(error);
    yield call(showErrorToast, errorMessage);
    yield put(productsActions.updateProductFailure(errorMessage));
  }
}

function* handleDeleteProduct(
  action: PayloadAction<{ productId: string }>,
): Generator<any, void, any> {
  try {
    const { productId } = action.payload;
    const response: DeleteProductResponse = (yield call(
      deleteProduct,
      productId,
    )) as DeleteProductResponse;
    yield call(showSuccessToast, response.message || "Product deleted successfully");
    yield put(
      productsActions.deleteProductSuccess({
        productId,
        message: response.message || "Product deleted successfully",
      }),
    );
  } catch (error) {
    const errorMessage = getProductErrorMessage(error);
    yield call(showErrorToast, errorMessage);
    yield put(productsActions.deleteProductFailure(errorMessage));
  }
}

function* handleToggleProductActive(
  action: PayloadAction<{ productId: string; isActive: boolean }>,
): Generator<any, void, any> {
  try {
    const { productId } = action.payload;
    const response: UpdateProductResponse = (yield call(
      toggleProductStatus,
      productId,
    )) as UpdateProductResponse;
    const updatedProduct = response.data?.product || (response as any).product || response;
    yield call(showSuccessToast, "Product status updated successfully");
    yield put(
      productsActions.toggleProductActiveSuccess({
        product: updatedProduct,
        message: "Product status updated successfully",
      }),
    );
  } catch (error) {
    const errorMessage = getProductErrorMessage(error);
    yield call(showErrorToast, errorMessage);
    yield put(productsActions.toggleProductActiveFailure(errorMessage));
  }
}

function* handleGetIngredients(): Generator<any, void, any> {
  try {
    const response: GetProductsResponse = (yield call(getAllProducts, {
      productKind: "ingredient",
      limit: 100,
    })) as GetProductsResponse;
    yield put(productsActions.getIngredientsSuccess(response.products || []));
  } catch (error) {
    const errorMessage = getProductErrorMessage(error);
    yield call(showErrorToast, errorMessage);
    yield put(productsActions.getIngredientsFailure(errorMessage));
  }
}

export default function* productsSaga(): Generator<any, void, any> {
  yield all([
    takeLatest(productsActions.getProductsRequest.type, handleGetProducts),
    takeLatest(productsActions.getIngredientsRequest.type, handleGetIngredients),
    takeLatest(productsActions.createProductRequest.type, handleCreateProduct),
    takeLatest(productsActions.updateProductRequest.type, handleUpdateProduct),
    takeLatest(productsActions.deleteProductRequest.type, handleDeleteProduct),
    takeLatest(
      productsActions.toggleProductActiveRequest.type,
      handleToggleProductActive,
    ),
  ]);
}
