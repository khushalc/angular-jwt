import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthorizationService } from '../services/authorization.service';
import { SnackbarService } from '../services/snackbar.service';

/**
 * Route guard that reads `data.permission` (single string) or
 * `data.permissions` (array — user must hold ALL) and blocks navigation with
 * a snackbar if the user lacks any. Chain after `authGuard`:
 *
 *   { path: 'roles', canActivate: [authGuard, permissionGuard],
 *     data: { permission: 'roles.list' }, ... }
 */
export const permissionGuard: CanActivateFn = (route) => {
  const authz = inject(AuthorizationService);
  const router = inject(Router);
  const snack = inject(SnackbarService);

  const data = route.data ?? {};
  const required: string[] = Array.isArray(data['permissions'])
    ? (data['permissions'] as string[])
    : data['permission']
      ? [data['permission'] as string]
      : [];
  if (required.length === 0) return true;

  const missing = required.filter((p) => !authz.hasPermission(p));
  if (missing.length === 0) return true;

  snack.error(`You lack permission: ${missing.join(', ')}`);
  return router.createUrlTree(['/']);
};
