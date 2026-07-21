import { TestBed } from '@angular/core/testing';
import { beforeAll, describe, expect, it, beforeEach } from 'vitest';
import { environment } from '../../environments/environment';
import { AuthorizationService } from './authorization.service';

// vitest under this Angular setup runs on Node without the experimental
// localStorage flag, so we stub a Map-backed impl once before the suite.
beforeAll(() => {
  if (typeof globalThis.localStorage === 'undefined') {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
        key: (i: number) => Array.from(store.keys())[i] ?? null,
        get length() {
          return store.size;
        },
      },
      writable: false,
    });
  }
});

/**
 * The hasPermission() matcher is the single source of truth for every UI gate
 * (route guard, *hasPermission directive, nav visibility). Keep this test
 * exhaustive across the wildcard shapes the backend can emit.
 *
 * Note on the cache: the service hydrates from localStorage in its constructor
 * and setFromServer writes back to it, so we clear the key before every test
 * to avoid cross-test bleed.
 */
describe('AuthorizationService', () => {
  let authz: AuthorizationService;

  beforeEach(() => {
    localStorage.removeItem(environment.authCacheKey);
    TestBed.configureTestingModule({});
    authz = TestBed.inject(AuthorizationService);
  });

  it('starts empty when no cache exists', () => {
    expect(authz.roles()).toEqual([]);
    expect(authz.permissions()).toEqual([]);
    expect(authz.isSuperAdmin()).toBe(false);
  });

  it('setFromServer populates signals AND persists to localStorage', () => {
    authz.setFromServer(['superadmin'], ['*.*']);
    expect(authz.roles()).toEqual(['superadmin']);
    expect(authz.isSuperAdmin()).toBe(true);
    const raw = localStorage.getItem(environment.authCacheKey);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!)).toEqual({
      roles: ['superadmin'],
      permissions: ['*.*'],
    });
  });

  it('constructor hydrates from a pre-existing cache entry', () => {
    localStorage.setItem(
      environment.authCacheKey,
      JSON.stringify({ roles: ['viewer'], permissions: ['users.list'] }),
    );
    // Fresh service instance so its constructor sees the seeded cache.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const svc = TestBed.inject(AuthorizationService);
    expect(svc.roles()).toEqual(['viewer']);
    expect(svc.permissions()).toEqual(['users.list']);
  });

  it('clear() empties signals and removes the cache entry', () => {
    authz.setFromServer(['admin'], ['users.list']);
    authz.clear();
    expect(authz.roles()).toEqual([]);
    expect(authz.permissions()).toEqual([]);
    expect(localStorage.getItem(environment.authCacheKey)).toBeNull();
  });

  describe('hasPermission', () => {
    it('returns true when permission is empty/undefined (nothing required)', () => {
      expect(authz.hasPermission(undefined)).toBe(true);
      expect(authz.hasPermission('')).toBe(true);
    });

    it('exact match grants', () => {
      authz.setFromServer([], ['users.list']);
      expect(authz.hasPermission('users.list')).toBe(true);
    });

    it('missing permission denies', () => {
      authz.setFromServer([], ['users.list']);
      expect(authz.hasPermission('users.delete')).toBe(false);
    });

    it('wildcard *.* grants any permission', () => {
      authz.setFromServer(['superadmin'], ['*.*']);
      expect(authz.hasPermission('anything.here')).toBe(true);
    });

    it('bare * also acts as full wildcard', () => {
      authz.setFromServer([], ['*']);
      expect(authz.hasPermission('roles.add')).toBe(true);
    });

    it('item-scoped wildcard users.* grants any users action', () => {
      authz.setFromServer([], ['users.*']);
      expect(authz.hasPermission('users.delete')).toBe(true);
      expect(authz.hasPermission('users.list')).toBe(true);
      expect(authz.hasPermission('roles.list')).toBe(false);
    });
  });

  describe('initFromToken', () => {
    it('clears roles on null token', () => {
      authz.setFromServer(['a'], ['b']);
      authz.initFromToken(null);
      expect(authz.roles()).toEqual([]);
    });

    it('clears on malformed token instead of throwing', () => {
      authz.initFromToken('not-a-real-jwt');
      expect(authz.roles()).toEqual([]);
    });

    it('leaves permissions untouched (they no longer live in the JWT)', () => {
      authz.setFromServer([], ['users.list']);
      // A valid-looking JWT payload with only sub/email/roles — no perms.
      const b64url = (s: string) =>
        btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = b64url(
        JSON.stringify({ sub: 1, email: 'x@y.z', roles: ['viewer'] }),
      );
      const token = `${header}.${payload}.sig`;
      authz.initFromToken(token);
      expect(authz.roles()).toEqual(['viewer']);
      expect(authz.permissions()).toEqual(['users.list']);
    });
  });
});
