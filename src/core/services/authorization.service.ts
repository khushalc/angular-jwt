import { computed, inject, Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { jwtDecode } from 'jwt-decode';
import { environment } from '../../environments/environment';
import { IJwtClaims } from '../interfaces/i-user';
import { LocalStorageService } from './local-storage.service';

interface AuthorizationCache {
  roles: string[];
  permissions: string[];
}

/**
 * Client-side authorization state.
 *
 * Permissions can grow large (N modules × M actions), so we deliberately do
 * NOT round-trip them through the JWT header. Instead they're cached in
 * localStorage under `environment.authCacheKey` and refreshed:
 *   - after login / register (setFromServer from the response body),
 *   - on cold page-load (hydrateFromCache reads the last snapshot immediately
 *     so *hasPermission and permissionGuard render correctly before /auth/me
 *     completes),
 *   - and after any role / permission / user-role mutation, by callers who
 *     invoke AuthService.fetchMe() → setFromServer().
 *
 * `permissionsUpdated` fires on every state change; the *hasPermission
 * directive re-evaluates via its signal effect and doesn't need to subscribe.
 */
@Injectable({ providedIn: 'root' })
export class AuthorizationService {
  private readonly storage = inject(LocalStorageService);

  private readonly _roles = signal<string[]>([]);
  private readonly _permissions = signal<string[]>([]);

  readonly roles = this._roles.asReadonly();
  readonly permissions = this._permissions.asReadonly();
  readonly isSuperAdmin = computed(
    () =>
      this._permissions().includes('*') || this._permissions().includes('*.*'),
  );

  readonly permissionsUpdated = new Subject<boolean>();

  constructor() {
    this.hydrateFromCache();
  }

  /**
   * Reads the last-known authorization snapshot from localStorage so the app
   * has non-empty roles/permissions on the very first render, before any
   * /auth/me round-trip completes. Called once from the constructor.
   */
  hydrateFromCache(): void {
    const cached = this.storage.get<AuthorizationCache>(
      environment.authCacheKey,
    );
    if (!cached) return;
    this._roles.set(cached.roles ?? []);
    this._permissions.set(cached.permissions ?? []);
    this.permissionsUpdated.next(true);
  }

  /**
   * Populate from the server response (login / register / /auth/me) and
   * persist to localStorage so hydrateFromCache has data on the next load.
   */
  setFromServer(roles: string[], permissions: string[]): void {
    this._roles.set(roles);
    this._permissions.set(permissions);
    this.storage.set(environment.authCacheKey, { roles, permissions });
    this.permissionsUpdated.next(true);
  }

  /** Reads only the roles from a JWT (permissions no longer live there). */
  initFromToken(token: string | null): void {
    if (!token) {
      this.clear();
      return;
    }
    try {
      const claims = jwtDecode<IJwtClaims>(token);
      this._roles.set(claims.roles ?? []);
      // Permissions come from setFromServer / hydrateFromCache — not the JWT.
      this.permissionsUpdated.next(true);
    } catch {
      this.clear();
    }
  }

  clear(): void {
    this._roles.set([]);
    this._permissions.set([]);
    this.storage.remove(environment.authCacheKey);
    this.permissionsUpdated.next(true);
  }

  hasPermission(permission: string | undefined | null): boolean {
    if (!permission) return true;
    const held = this._permissions();
    if (held.includes('*') || held.includes('*.*')) return true;
    if (held.includes(permission)) return true;
    const [item] = permission.split('.');
    return held.includes(`${item}.*`);
  }

  hasRole(role: string): boolean {
    return this._roles().includes(role);
  }
}
