import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthorizationService } from '../services/authorization.service';
import { SnackbarService } from '../services/snackbar.service';

/**
 * Route guard that reads `data.permission` (single) or `data.permissions`
 * (array — user must hold ALL) and blocks navigation when the user lacks any.
 *
 * Deny behaviour:
 *   - in-app navigation → cancel (return false). User stays on the page they
 *     were viewing; Angular Router discards the pending nav. This is what
 *     "user remains on the same page" means.
 *   - cold-load (browser first paint, no previous route) → redirect to '/'
 *     because returning false on the very first nav leaves the app blank.
 *
 * IMPORTANT: declare every permission a page needs — not just the primary one.
 * `/users/:id/edit` needs both `users.edit` (to save) AND `users.view` (to
 * fetch the initial record). Missing declarations = the guard passes and the
 * page's own API call hits a 403 later. Combine with *hasPermission on every
 * button that triggers a permissioned action so denied users never see the
 * option in the first place.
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
  return router.navigated ? false : router.createUrlTree(['/']);
};
