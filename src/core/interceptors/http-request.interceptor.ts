import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  BehaviorSubject,
  Observable,
  catchError,
  filter,
  finalize,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { AuthService, RawAuthApi } from '../../app/auth/auth.service';
import { environment } from '../../environments/environment';
import { LocalStorageService } from '../services/local-storage.service';
import { SnackbarService } from '../services/snackbar.service';

const AUTH_FREE_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

// Module-level state so concurrent requests can coordinate a single refresh.
// When the first 401 hits: isRefreshing flips true, refreshedToken$ resets to
// null, one refresh call fires. Subsequent 401s see isRefreshing=true and
// simply wait on refreshedToken$ instead of firing more refreshes.
let isRefreshing = false;
const refreshedToken$ = new BehaviorSubject<string | null>(null);

/**
 * Functional HTTP interceptor. Adds three behaviours to every outgoing call:
 *   1. Attach `Authorization: Bearer <accessToken>` from localStorage
 *      (skipped for /auth/login|register|refresh so they can go unauth'd).
 *   2. On 401, try one silent refresh; if that fails, log the user out.
 *      Concurrent 401s queue on a single refresh via refreshedToken$.
 *   3. On 403, surface a snackbar — the user is logged in but lacks perms.
 */
export function httpRequestInterceptor(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> {
  const auth = inject(AuthService);
  const raw = inject(RawAuthApi);
  const storage = inject(LocalStorageService);
  const snack = inject(SnackbarService);
  const router = inject(Router);

  const skipAuth = AUTH_FREE_PATHS.some((p) => req.url.includes(p));
  const authed = skipAuth
    ? req
    : addAuth(req, auth.getAccessToken());

  return next(authed).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !skipAuth) {
        return handle401(req, next, auth, raw, storage, router);
      }
      if (err.status === 403) {
        snack.error('You do not have permission to perform this action.');
      }
      return throwError(() => err);
    }),
  );
}

function addAuth(
  req: HttpRequest<unknown>,
  token: string | null,
): HttpRequest<unknown> {
  if (!token) return req;
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function handle401(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  auth: AuthService,
  raw: RawAuthApi,
  storage: LocalStorageService,
  router: Router,
): Observable<HttpEvent<unknown>> {
  const refreshToken = auth.getRefreshToken();
  if (!refreshToken) return failAndRedirect(auth, router);

  if (isRefreshing) {
    return refreshedToken$.pipe(
      filter((t): t is string => t !== null),
      take(1),
      switchMap((newToken) => next(addAuth(req, newToken))),
    );
  }

  isRefreshing = true;
  refreshedToken$.next(null);

  return raw.refresh(refreshToken).pipe(
    switchMap((res) => {
      const newAccess = res.data?.accessToken;
      const newRefresh = res.data?.refreshToken;
      if (!newAccess) return failAndRedirect(auth, router);
      storage.set(environment.tokenKey, newAccess);
      if (newRefresh) storage.set(environment.refreshTokenKey, newRefresh);
      refreshedToken$.next(newAccess);
      return next(addAuth(req, newAccess));
    }),
    catchError(() => failAndRedirect(auth, router)),
    finalize(() => {
      isRefreshing = false;
    }),
  );
}

function failAndRedirect(
  auth: AuthService,
  router: Router,
): Observable<never> {
  auth.logout();
  void router.navigate(['/login']);
  return throwError(() => new Error('Session expired'));
}
