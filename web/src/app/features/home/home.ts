import { Component, OnInit, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { getRuntimeConfig } from '../../core/config';

interface UserProfile {
  id: string;
  email: string;
  displayName: string | null;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [],
  template: `
    <div class="min-h-screen bg-gradient-to-br from-primary-50 to-primary-100">
      <!-- Nav -->
      <header class="bg-white border-b border-primary-100 shadow-sm">
        <div class="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <span class="font-bold text-primary-700 text-lg tracking-tight">CF Boilerplate</span>
          <button
            id="logout-btn"
            (click)="logout()"
            class="text-sm text-gray-500 hover:text-gray-800 font-medium transition-colors"
          >
            Sign out
          </button>
        </div>
      </header>

      <!-- Content -->
      <main class="max-w-5xl mx-auto px-6 py-12">
        @if (user()) {
          <div class="bg-white rounded-2xl shadow-lg border border-primary-100 p-8 text-center">
            <!-- Avatar -->
            <div class="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 text-white text-3xl font-bold mb-5 shadow-md">
              {{ (user()!.displayName || user()!.email)[0].toUpperCase() }}
            </div>

            <h1 class="text-2xl font-bold text-gray-900">
              Hello, {{ user()!.displayName || user()!.email }}!
            </h1>
            <p class="mt-2 text-gray-500 text-sm">{{ user()!.email }}</p>

            <div class="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              <div class="rounded-xl bg-primary-50 border border-primary-100 p-5">
                <div class="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-1">Frontend</div>
                <div class="text-sm text-gray-700 font-medium">Angular 21 + Tailwind v4</div>
                <div class="text-xs text-gray-400 mt-0.5">Cloudflare Pages</div>
              </div>
              <div class="rounded-xl bg-primary-50 border border-primary-100 p-5">
                <div class="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-1">Backend</div>
                <div class="text-sm text-gray-700 font-medium">Hono on CF Workers</div>
                <div class="text-xs text-gray-400 mt-0.5">JWT + Google OAuth</div>
              </div>
              <div class="rounded-xl bg-primary-50 border border-primary-100 p-5">
                <div class="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-1">Database</div>
                <div class="text-sm text-gray-700 font-medium">Cloudflare D1 + Drizzle</div>
                <div class="text-xs text-gray-400 mt-0.5">SQLite at the edge</div>
              </div>
            </div>

            <p class="mt-8 text-xs text-gray-400">
              User ID: <code class="font-mono bg-gray-100 px-2 py-0.5 rounded">{{ user()!.id }}</code>
            </p>
          </div>
        } @else {
          <div class="flex items-center justify-center py-24">
            <svg class="w-8 h-8 text-primary-400 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
          </div>
        }
      </main>
    </div>
  `,
})
export class HomeComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly user = signal<UserProfile | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const baseUrl = getRuntimeConfig().apiBaseUrl;
      const profile = await firstValueFrom(
        this.http.get<UserProfile>(`${baseUrl}/me`),
      );
      this.user.set(profile);
    } catch {
      // Guard will handle redirect on expired token
    }
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }
}
