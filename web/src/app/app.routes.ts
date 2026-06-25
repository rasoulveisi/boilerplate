import { Routes } from '@angular/router';
import { authGuard, unauthGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home').then((m) => m.HomeComponent),
  },
  {
    path: 'login',
    canActivate: [unauthGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [unauthGuard],
    loadComponent: () => import('./features/auth/register/register').then((m) => m.RegisterComponent),
  },
  {
    path: 'auth/callback/google',
    loadComponent: () => import('./features/auth/callback/callback').then((m) => m.OAuthCallbackComponent),
  },
  {
    path: '**',
    redirectTo: '/',
  },
];
