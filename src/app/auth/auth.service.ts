import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { jwtDecode } from 'jwt-decode';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { RestService } from '../../core/services/rest.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import {
  IAuthResult,
  IJwtClaims,
  ITokens,
  IUser,
} from '../../core/interfaces/i-user';
import { IRestResponse } from '../../core/interfaces/i-base';

@Injectable({ providedIn: 'root' })
export class AuthService extends RestService<IUser> {
  private readonly storage = inject(LocalStorageService);
  private readonly router = inject(Router);

  private readonly _currentUser = signal<IUser | null>(null);
  private readonly _claims = signal<IJwtClaims | null>(null);

  readonly currentUser = this._currentUser.asReadonly();
  readonly claims = this._claims.asReadonly();
  readonly isAuthenticated = computed(() => !!this.getAccessToken());

  constructor() {
    super();
    this.setResourceUri('auth');
    this.hydrateFromStorage();
  }

  register(dto: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    mobile?: string;
  }): Observable<IRestResponse<IAuthResult>> {
    return this.post<IAuthResult>('register', dto).pipe(
      tap((res) => this.handleAuthResult(res.data)),
    );
  }

  login(dto: {
    email: string;
    password: string;
  }): Observable<IRestResponse<IAuthResult>> {
    return this.post<IAuthResult>('login', dto).pipe(
      tap((res) => this.handleAuthResult(res.data)),
    );
  }

  refresh(): Observable<IRestResponse<ITokens>> {
    const refreshToken = this.getRefreshToken();
    return this.post<ITokens>('refresh', { refreshToken }).pipe(
      tap((res) => {
        if (res.data) this.storeTokens(res.data);
      }),
    );
  }

  fetchMe(): Observable<IRestResponse<IUser>> {
    return this.get<IUser>('me').pipe(
      tap((res) => {
        if (res.data) this._currentUser.set(res.data);
      }),
    );
  }

  logout(): void {
    this.storage.remove(environment.tokenKey);
    this.storage.remove(environment.refreshTokenKey);
    this._currentUser.set(null);
    this._claims.set(null);
    void this.router.navigate(['/login']);
  }

  getAccessToken(): string | null {
    return this.storage.getString(environment.tokenKey);
  }

  getRefreshToken(): string | null {
    return this.storage.getString(environment.refreshTokenKey);
  }

  isTokenExpired(token = this.getAccessToken()): boolean {
    if (!token) return true;
    try {
      const claims = jwtDecode<IJwtClaims>(token);
      if (!claims.exp) return false;
      return claims.exp * 1000 < Date.now();
    } catch {
      return true;
    }
  }

  private handleAuthResult(result?: IAuthResult): void {
    if (!result) return;
    this.storeTokens(result.tokens);
    this._currentUser.set(result.user);
  }

  private storeTokens(tokens: ITokens): void {
    this.storage.set(environment.tokenKey, tokens.accessToken);
    this.storage.set(environment.refreshTokenKey, tokens.refreshToken);
    try {
      this._claims.set(jwtDecode<IJwtClaims>(tokens.accessToken));
    } catch {
      this._claims.set(null);
    }
  }

  private hydrateFromStorage(): void {
    const token = this.getAccessToken();
    if (!token) return;
    try {
      this._claims.set(jwtDecode<IJwtClaims>(token));
    } catch {
      this.logout();
    }
  }
}

/**
 * Injected via HttpClient because AuthService.refresh() must NOT re-enter the interceptor
 * with an expired token. This is a pure HTTP helper used only by the interceptor.
 */
@Injectable({ providedIn: 'root' })
export class RawAuthApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl + environment.apiPrefix;

  refresh(refreshToken: string): Observable<IRestResponse<ITokens>> {
    return this.http.post<IRestResponse<ITokens>>(`${this.base}/auth/refresh`, {
      refreshToken,
    });
  }
}
