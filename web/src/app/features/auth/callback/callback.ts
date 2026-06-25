import { Component, OnInit, signal, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-oauth-callback',
  standalone: true,
  imports: [],
  template: `
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100">
      <div class="text-center">
        <div class="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
          <svg class="w-8 h-8 text-primary-600 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
        </div>
        <p class="text-gray-600 text-sm font-medium">Completing sign-in…</p>
        @if (error()) {
          <p class="mt-3 text-red-600 text-sm">{{ error() }}</p>
          <a href="/login" class="mt-4 inline-block text-sm text-primary-600 hover:text-primary-700 font-medium">
            Back to login
          </a>
        }
      </div>
    </div>
  `,
})
export class OAuthCallbackComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const code = this.route.snapshot.queryParamMap.get('code');
    const state = this.route.snapshot.queryParamMap.get('state');

    if (!code || !state) {
      this.error.set('Missing authorization code or state from Google.');
      return;
    }

    try {
      // POST /auth/oauth/exchange — backend verifies state, exchanges code, returns tokens
      await this.auth.exchangeOAuthCode(code, state);
      await this.router.navigate(['/']);
    } catch (e: unknown) {
      const err = e as { error?: { error?: { message?: string } } };
      this.error.set(err?.error?.error?.message ?? 'Authentication failed. Please try again.');
    }
  }
}
