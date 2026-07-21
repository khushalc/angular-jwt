import { HttpClient, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { IRestResponse } from '../interfaces/i-base';

export interface IHttpOptions {
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  responseType?: 'json' | 'blob' | 'text';
}

/**
 * Mirror of matchlog's RestService<T>. Child services call setResourceUri('users')
 * and inherit CRUD helpers. All returns follow the backend's IRestResponse envelope.
 */
export abstract class RestService<T> {
  protected readonly http = inject(HttpClient);
  private resourceUri = '';
  private apiEndPoint =
    (environment.apiBaseUrl ?? '') + (environment.apiPrefix ?? '');

  protected setResourceUri(uri: string): void {
    this.resourceUri = uri.replace(/^\/+|\/+$/g, '');
  }

  protected setApiEndPoint(endpoint: string): void {
    this.apiEndPoint = endpoint;
  }

  protected buildUrl(suffix = ''): string {
    const trimmedSuffix = suffix.replace(/^\/+/, '');
    const joined = [this.apiEndPoint, this.resourceUri, trimmedSuffix]
      .filter(Boolean)
      .join('/');
    return joined.replace(/([^:]\/)\/+/g, '$1');
  }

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

  get<R = T>(
    uri = '',
    params?: Record<string, string | number | boolean>,
  ): Observable<IRestResponse<R>> {
    return this.http.get<IRestResponse<R>>(this.buildUrl(uri), {
      params: this.toParams(params),
    });
  }

  getAll(
    params?: Record<string, string | number | boolean>,
  ): Observable<IRestResponse<T[]>> {
    return this.get<T[]>('', params);
  }

  getById(id: number | string): Observable<IRestResponse<T>> {
    return this.get<T>(String(id));
  }

  post<R = T>(uri = '', body: unknown): Observable<IRestResponse<R>> {
    return this.http.post<IRestResponse<R>>(this.buildUrl(uri), body);
  }

  save(body: Partial<T>): Observable<IRestResponse<T>> {
    return this.post<T>('', body);
  }

  put<R = T>(
    id: number | string,
    body: unknown,
  ): Observable<IRestResponse<R>> {
    return this.http.put<IRestResponse<R>>(this.buildUrl(String(id)), body);
  }

  patch<R = T>(
    id: number | string,
    body: unknown,
  ): Observable<IRestResponse<R>> {
    return this.http.patch<IRestResponse<R>>(this.buildUrl(String(id)), body);
  }

  delete<R = T>(id: number | string): Observable<IRestResponse<R>> {
    return this.http.delete<IRestResponse<R>>(this.buildUrl(String(id)));
  }
}
