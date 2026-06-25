import { inject } from '@angular/core';
import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { throwError, from, switchMap, catchError } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * HTTP interceptor that:
 * 1. Attaches the Bearer access token to every request.
 * 2. On 401, attempts a single token refresh and retries.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();

  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // Avoid infinite loop if refresh itself fails with 401
      if (error.status === 401 && token && !req.url.endsWith('/auth/refresh')) {
        return from(auth.refresh()).pipe(
          switchMap(() => {
            const retryToken = auth.accessToken();
            if (retryToken) {
              const retryReq = req.clone({
                setHeaders: { Authorization: `Bearer ${retryToken}` },
              });
              return next(retryReq);
            }
            return throwError(() => error);
          }),
          catchError(() => {
            auth.clearSession();
            return throwError(() => error);
          })
        );
      }
      return throwError(() => error);
    }),
  );
};
