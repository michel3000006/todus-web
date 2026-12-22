import { apiRequest } from './client';
import type { components } from './schema';

export type ProductDTO = components['schemas']['ProductDTO'];
export type ProductListResponse = components['schemas']['ProductListResponse'];

export const catalogApi = {
  list: (limit = 50, offset = 0): Promise<ProductListResponse> =>
    apiRequest<ProductListResponse>(`/catalog?limit=${limit}&offset=${offset}`),
};