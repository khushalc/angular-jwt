import { HttpClient, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { IRestResponse } from '../interfaces/i-base';

/**
 * Optional extras any HTTP call can accept — currently used only by callers
 * that need a non-JSON responseType or per-request headers.
 */
export interface IHttpOptions {
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  responseType?: 'json' | 'blob' | 'text';
}

/**
 * Shape every paginated list endpoint on this backend accepts. Kept as a
 * shared type so child services (users, roles, whatever comes next) can
 * standardise their listAll signatures without redeclaring the fields.
 */
export interface IPaginationParams {
  pageNumber?: number;
  pageSize?: number;
  sortField?: string;
  sortDirection?: 'ASC' | 'DESC';
  search?: string;
}

/**
 * Mirror of matchlog's RestService<T>. Child services call
 * `setResourceUri('users')` in their constructor and inherit CRUD helpers
 * (get/getById/getAll/save/put/patch/delete) plus the paginated list helper.
 * Every method returns the backend's IRestResponse envelope so callers
 * read `res.data` / `res.count` / `res.status` uniformly.
 */
export abstract class RestService<T> {
  /** Shared HttpClient. Interceptor attaches JWT + handles 401 refresh. */
  protected readonly http = inject(HttpClient);
  /** Trailing path segment after the API prefix (e.g. `users`). Set via setResourceUri. */
  private resourceUri = '';
  /** Base URL prefix. Defaults from environment; overridable via setApiEndPoint. */
  private apiEndPoint =
    (environment.apiBaseUrl ?? '') + (environment.apiPrefix ?? '');

  /**
   * Set the resource segment appended to `apiEndPoint`. Strips leading/
   * trailing slashes so callers can pass either `'users'` or `'/users/'`.
   */
  protected setResourceUri(uri: string): void {
    this.resourceUri = uri.replace(/^\/+|\/+$/g, '');
  }

  /**
   * Override the API base (useful for services that hit a sibling backend).
   * Called AFTER setResourceUri if used at all.
   */
  protected setApiEndPoint(endpoint: string): void {
    this.apiEndPoint = endpoint;
  }

  /**
   * Compose the final URL from apiEndPoint + resourceUri + optional suffix,
   * collapsing accidental double-slashes (except after `:` in the protocol).
   */
  protected buildUrl(suffix = ''): string {
    const trimmedSuffix = suffix.replace(/^\/+/, '');
    const joined = [this.apiEndPoint, this.resourceUri, trimmedSuffix]
      .filter(Boolean)
      .join('/');
    return joined.replace(/([^:]\/)\/+/g, '$1');
  }

  /**
   * Convert a plain-object params bag into `HttpParams`, skipping keys with
   * undefined/null/empty-string values so the query string stays tidy.
   */
  private toParams(
    params?: Record<string, string | number | boolean>,
  ): HttpParams | undefined {
    if (!params) return undefined;
    let httpParams = new HttpParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      httpParams = httpParams.set(k, String(v));
    }
    return httpParams;
  }

  /**
   * Serialise IPaginationParams into the query-string keys the backend
   * expects. Extracted so child services can add their own params on top
   * (e.g. filters) without re-implementing the mapping.
   */
  protected buildPaginationParams(
    params: IPaginationParams,
  ): Record<string, string | number> {
    const query: Record<string, string | number> = {};
    if (params.pageNumber !== undefined) query['pageNumber'] = params.pageNumber;
    if (params.pageSize !== undefined) query['pageSize'] = params.pageSize;
    if (params.sortField) query['sortField'] = params.sortField;
    if (params.sortDirection) query['sortDirection'] = params.sortDirection;
    if (params.search) query['search'] = params.search;
    return query;
  }

  /**
   * Standard GET on this service's resource. Suffix appended to the base URL;
   * params serialized into the query string.
   */
  get<R = T>(
    uri = '',
    params?: Record<string, string | number | boolean>,
  ): Observable<IRestResponse<R>> {
    return this.http.get<IRestResponse<R>>(this.buildUrl(uri), {
      params: this.toParams(params),
    });
  }

  /** Convenience: GET the collection root with arbitrary query params. */
  getAll(
    params?: Record<string, string | number | boolean>,
  ): Observable<IRestResponse<T[]>> {
    return this.get<T[]>('', params);
  }

  /**
   * GET the collection with the standard pagination/sort/search params.
   * Response envelope carries `data` (rows) and `count` (total row count).
   * Prefer this over getAll() for any endpoint that supports pagination.
   */
  listPaginated(
    params: IPaginationParams = {},
  ): Observable<IRestResponse<T[]>> {
    return this.get<T[]>('', this.buildPaginationParams(params));
  }

  /** GET a single record by id. */
  getById(id: number | string): Observable<IRestResponse<T>> {
    return this.get<T>(String(id));
  }

  /** POST to `<resource>/<uri>`. Generic response so callers can widen `R`. */
  post<R = T>(uri = '', body: unknown): Observable<IRestResponse<R>> {
    return this.http.post<IRestResponse<R>>(this.buildUrl(uri), body);
  }

  /** POST to the collection root — used for creates. */
  save(body: Partial<T>): Observable<IRestResponse<T>> {
    return this.post<T>('', body);
  }

  /** PUT to a single record — full replace semantics. */
  put<R = T>(
    id: number | string,
    body: unknown,
  ): Observable<IRestResponse<R>> {
    return this.http.put<IRestResponse<R>>(this.buildUrl(String(id)), body);
  }

  /** PATCH a single record — partial update. */
  patch<R = T>(
    id: number | string,
    body: unknown,
  ): Observable<IRestResponse<R>> {
    return this.http.patch<IRestResponse<R>>(this.buildUrl(String(id)), body);
  }

  /** DELETE a single record by id. */
  delete<R = T>(id: number | string): Observable<IRestResponse<R>> {
    return this.http.delete<IRestResponse<R>>(this.buildUrl(String(id)));
  }
}
