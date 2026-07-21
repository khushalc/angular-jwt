import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { AuthorizationService } from './authorization.service';

/**
 * The hasPermission() matcher is the single source of truth for every UI gate
 * (route guard, *hasPermission directive, nav visibility). Keep this test
 * exhaustive across the wildcard shapes the backend can emit.
 */
describe('AuthorizationService', () => {
  let authz: AuthorizationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    authz = TestBed.inject(AuthorizationService);
  });

  it('starts empty', () => {
    expect(authz.roles()).toEqual([]);
    expect(authz.permissions()).toEqual([]);
    expect(authz.isSuperAdmin()).toBe(false);
  });

  it('setFromServer populates roles + permissions and updates isSuperAdmin', () => {
    authz.setFromServer(['superadmin'], ['*.*']);
    expect(authz.roles()).toEqual(['superadmin']);
    expect(authz.isSuperAdmin()).toBe(true);
  });

  it('clear() empties both signals', () => {
    authz.setFromServer(['admin'], ['users.list']);
    authz.clear();
    expect(authz.roles()).toEqual([]);
    expect(authz.permissions()).toEqual([]);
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
    it('clears on null token', () => {
      authz.setFromServer(['a'], ['b']);
      authz.initFromToken(null);
      expect(authz.roles()).toEqual([]);
    });

    it('clears on malformed token instead of throwing', () => {
      authz.initFromToken('not-a-real-jwt');
      expect(authz.roles()).toEqual([]);
      expect(authz.permissions()).toEqual([]);
    });
  });
});
