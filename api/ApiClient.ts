import type { APIRequestContext } from '@playwright/test';
import type {
  AccountPayload,
  ApiEnvelope,
  ApiResult,
  BrandsListResponse,
  ProductsListResponse,
  UserDetailResponse,
} from './types';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/**
 * Typed wrapper around the automationexercise REST API.
 *
 * Why a client instead of raw request calls in specs:
 *  - every request shape lives in one file, so a contract change is a one-line fix;
 *  - the "HTTP 200 with responseCode 400 in the body" quirk is handled once;
 *  - responses are typed, so a spec cannot assert on a field that does not exist;
 *  - a spec reads like a sentence: api.createAccount(payload).
 *
 * The client deliberately returns BOTH the HTTP status and the parsed body. The
 * docs promise a specific HTTP status per endpoint and a specific responseCode in
 * the body, and this API does not always honour the HTTP part (POST /productsList
 * answers HTTP 200 with responseCode 405). Tests assert both so the divergence is
 * visible rather than assumed away.
 */
export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly baseURL: string,
  ) {}

  // ---------------------------------------------------------------- products
  getProductsList(): Promise<ApiResult<ProductsListResponse>> {
    return this.send<ProductsListResponse>('GET', '/api/productsList');
  }

  /** Negative check from API 2: POST is not supported on productsList. */
  postToProductsList(): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('POST', '/api/productsList');
  }

  getBrandsList(): Promise<ApiResult<BrandsListResponse>> {
    return this.send<BrandsListResponse>('GET', '/api/brandsList');
  }

  /** Negative check from API 4: PUT is not supported on brandsList. */
  putToBrandsList(): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('PUT', '/api/brandsList');
  }

  // ------------------------------------------------------------------ search
  searchProduct(term: string): Promise<ApiResult<ProductsListResponse>> {
    return this.send<ProductsListResponse>('POST', '/api/searchProduct', { search_product: term });
  }

  /** Negative check from API 6: the mandatory search_product parameter is absent. */
  searchProductWithoutTerm(): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('POST', '/api/searchProduct');
  }

  // ----------------------------------------------------------------- account
  createAccount(payload: AccountPayload): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('POST', '/api/createAccount', { ...payload });
  }

  deleteAccount(email: string, password: string): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('DELETE', '/api/deleteAccount', { email, password });
  }

  getUserDetailByEmail(email: string): Promise<ApiResult<UserDetailResponse>> {
    return this.send<UserDetailResponse>('GET', `/api/getUserDetailByEmail?email=${encodeURIComponent(email)}`);
  }

  /** Negative check: the mandatory email parameter is absent. */
  getUserDetailWithoutEmail(): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('GET', '/api/getUserDetailByEmail');
  }

  updateAccount(payload: AccountPayload): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('PUT', '/api/updateAccount', { ...payload });
  }

  // ------------------------------------------------------------------- login
  verifyLogin(email: string, password: string): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('POST', '/api/verifyLogin', { email, password });
  }

  /** Negative check from API 8: the mandatory email parameter is absent. */
  verifyLoginWithoutEmail(password: string): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('POST', '/api/verifyLogin', { password });
  }

  /** Negative check from API 9: DELETE is not supported on verifyLogin. */
  deleteVerifyLogin(): Promise<ApiResult<ApiEnvelope>> {
    return this.send<ApiEnvelope>('DELETE', '/api/verifyLogin');
  }

  // ------------------------------------------------------------------ private
  /**
   * Up to three attempts, transport errors only.
   *
   * Why: the demo API sits behind Cloudflare on a shared host and drops connections
   * under parallel load (`socket hang up`). That is infrastructure noise, not a
   * defect in the code under test. A wrong answer is never retried: an unexpected
   * responseCode, a 400/404 or a non-JSON body fails on the first attempt.
   */
  private async send<T>(method: Method, path: string, form?: Record<string, string>): Promise<ApiResult<T>> {
    const backoffMs = [300, 800];
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.sendOnce<T>(method, path, form);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const transportFailure = /ECONNRESET|socket hang up|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|apiRequestContext/i.test(
          message,
        );
        if (!transportFailure || attempt >= backoffMs.length) throw error;
        await new Promise((resolve) => setTimeout(resolve, backoffMs[attempt]));
      }
    }
  }

  private async sendOnce<T>(method: Method, path: string, form?: Record<string, string>): Promise<ApiResult<T>> {
    const url = new URL(path, this.baseURL).toString();
    const response = await this.request.fetch(url, {
      method,
      // Playwright serialises `form` to application/x-www-form-urlencoded, which is
      // what this API expects. Sending JSON would be silently ignored by it.
      form,
      failOnStatusCode: false,
      headers: { Accept: 'application/json' },
    });

    const raw = await response.text();
    let body: T;
    try {
      body = JSON.parse(raw) as T;
    } catch {
      // A Cloudflare challenge or an HTML error page is not a JSON contract
      // failure, and a bare "Unexpected token <" would hide that. Say what arrived.
      throw new Error(
        `${method} ${path} did not return JSON (HTTP ${response.status()}). First 200 characters: ${raw.slice(0, 200)}`,
      );
    }

    return { httpStatus: response.status(), body };
  }
}
