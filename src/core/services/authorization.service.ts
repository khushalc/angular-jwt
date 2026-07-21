import { computed, Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { jwtDecode } from 'jwt-decode';
import { IJwtClaims } from '../interfaces/i-user';

/**
 * Mirror of matchlog's AuthorizationService. Holds the current user's roles +
 * permissions in a signal so templates re-render when they change, and exposes
 * a synchronous hasPermission() for use in guards + the *hasPermission directive.
 */
@Injectable({ providedIn: 'root' })
export class AuthorizationService {
  private readonly _roles = signal<string[]>([]);
  private readonly _permissions = signal<string[]>([]);

  readonly roles = this._roles.asReadonly();
  readonly permissions = this._permissions.asReadonly();
  readonly isSuperAdmin = computed(
    () =>
      this._permissions().includes('*') || this._permissions().includes('*.*'),
  );

  /**
   * Subject emits `true` after any successful init/update. Templates that need
   * to reactively refresh subscribe via `AuthorizationService.permissionsUpdated`.
   */
  readonly permissionsUpdated = new Subject<boolean>();

  initFromToken(token: string | null): void {
    if (!token) {
      this.clear();
      return;
    }
    try {
      const claims = jwtDecode<IJwtClaims>(token);
      this._roles.set(claims.roles ?? []);
      this._permissions.set(claims.permissions ?? []);
      this.permissionsUpdated.next(true);
    } catch {
      this.clear();
    }
  }

  setFromServer(roles: string[], permissions: string[]): void {
    this._roles.set(roles);
    this._permissions.set(permissions);
    this.permissionsUpdated.next(true);
  }

  clear(): void {
    this._roles.set([]);
    this._permissions.set([]);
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
