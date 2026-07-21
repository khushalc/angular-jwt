import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { jwtDecode } from 'jwt-decode';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthorizationService } from '../../core/services/authorization.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import { RestService } from '../../core/services/rest.service';
import {
  IAuthResult,
  IJwtClaims,
  IMeResult,
  ITokens,
  IUser,
} from '../../core/interfaces/i-user';
import { IRestResponse } from '../../core/interfaces/i-base';

/**
 * Client-side auth state. Extends RestService<IUser> so it inherits the
 * generic HTTP helpers (get/post/patch/…) with the resource URI set to
 * "/api/v1/auth". Holds the current user + JWT claims in Angular signals so
 * templates re-render automatically when login / refresh / logout happens.
 *
 * Roles + permissions are pushed to AuthorizationService on every state
 * change so the *hasPermission directive and permissionGuard stay in sync.
 */
@Injectable({ providedIn: 'root' })
export class AuthService extends RestService<IUser> {
  private readonly storage = inject(LocalStorageService);
  private readonly router = inject(Router);
  private readonly authz = inject(AuthorizationService);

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

  fetchMe(): Observable<IRestResponse<IMeResult>> {
    return this.get<IMeResult>('me').pipe(
      tap((res) => {
        if (res.data) {
          this._currentUser.set(res.data.user);
          this.authz.setFromServer(
            res.data.roles ?? [],
            res.data.permissions ?? [],
          );
        }
      }),
    );
  }

  logout(): void {
    this.storage.remove(environment.tokenKey);
    this.storage.remove(environment.refreshTokenKey);
    this._currentUser.set(null);
    this._claims.set(null);
    this.authz.clear();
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
    this.authz.setFromServer(result.roles ?? [], result.permissions ?? []);
  }

  private storeTokens(tokens: ITokens): void {
    this.storage.set(environment.tokenKey, tokens.accessToken);
    this.storage.set(environment.refreshTokenKey, tokens.refreshToken);
    try {
      const claims = jwtDecode<IJwtClaims>(tokens.accessToken);
      this._claims.set(claims);
      // Roles come from the JWT (small). Permissions do NOT — they were
      // pulled out of the payload to keep the header short. handleAuthResult
      // (login/register path) sets them from the response body; on other
      // paths (refresh) permissions stay whatever was previously loaded
      // and only get refreshed the next time fetchMe() runs.
    } catch {
      this._claims.set(null);
    }
  }

  /**
   * Constructor path. Two-stage:
   *   1. AuthorizationService already hydrated from localStorage in its own
   *      constructor, so *hasPermission etc. work on the first paint.
   *   2. Fire fetchMe() async to refresh the snapshot from the server. If it
   *      fails (token invalid / user deleted), log out.
   */
  private hydrateFromStorage(): void {
    const token = this.getAccessToken();
    if (!token) return;
    try {
      const claims = jwtDecode<IJwtClaims>(token);
      this._claims.set(claims);
      // Kick off a background refresh — we don't await it because the cached
      // permissions are good enough for the initial render, and if the
      // request fails the interceptor will handle 401 → logout.
      this.fetchMe().subscribe({
        error: () => {
          /* interceptor / logout handles the flow */
        },
      });
    } catch {
      this.logout();
    }
  }
}

/**
 * Bare HTTP client for /auth/refresh used ONLY by the interceptor. Using
 * AuthService.refresh() inside the interceptor would create an infinite loop:
 * the refresh request would re-enter the interceptor with the expired token,
 * fail with 401, trigger another refresh, and so on. This class bypasses the
 * interceptor by owning its own HttpClient call.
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
