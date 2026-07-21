import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../app/auth/auth.service';

/**
 * Route guard for authenticated-only routes. Redirects to /login with the
 * attempted URL preserved as ?returnUrl=... so a post-login redirect can send
 * the user back where they wanted to go.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.getAccessToken();
  if (token && !auth.isTokenExpired(token)) return true;
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

/**
 * Inverse of authGuard: bounces already-authenticated users away from the
 * login/register pages so they can't re-authenticate on top of an active
 * session.
 */
export const publicOnlyGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.getAccessToken();
  if (token && !auth.isTokenExpired(token)) return router.createUrlTree(['/']);
  return true;
};
