import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, from, map, of } from 'rxjs';
import { AuthService } from './auth.service';
import { AuthStore } from './auth.store';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const authStore = inject(AuthStore);
  const router = inject(Router);

  return from(auth.initialize()).pipe(
    map(() => (authStore.isAuthenticated() ? true : router.createUrlTree(['/login']))),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};

export const unauthGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const authStore = inject(AuthStore);
  const router = inject(Router);

  return from(auth.initialize()).pipe(
    map(() => (authStore.isAuthenticated() ? router.createUrlTree(['/']) : true)),
    catchError(() => of(true)),
  );
};
