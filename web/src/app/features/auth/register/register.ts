import { Component, signal, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100 px-4">
      <div class="w-full max-w-md">
        <div class="bg-white rounded-2xl shadow-xl border border-primary-100 overflow-hidden">
          <div class="bg-gradient-to-r from-primary-600 to-primary-500 px-8 py-8 text-white text-center">
            <div class="text-3xl font-bold tracking-tight">Create account</div>
            <p class="mt-1 text-primary-200 text-sm">Get started for free</p>
          </div>

          <div class="px-8 py-8 space-y-5">
            @if (errorMessage()) {
              <div class="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {{ errorMessage() }}
              </div>
            }

            <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-4">
              <div>
                <label for="reg-name" class="block text-sm font-medium text-gray-700 mb-1">
                  Name <span class="text-gray-400">(optional)</span>
                </label>
                <input
                  id="reg-name"
                  type="text"
                  formControlName="displayName"
                  autocomplete="name"
                  class="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label for="reg-email" class="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  formControlName="email"
                  autocomplete="email"
                  class="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label for="reg-password" class="block text-sm font-medium text-gray-700 mb-1">
                  Password <span class="text-gray-400">(min 8 chars)</span>
                </label>
                <input
                  id="reg-password"
                  type="password"
                  formControlName="password"
                  autocomplete="new-password"
                  class="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                  placeholder="••••••••"
                />
              </div>

              <button
                id="reg-submit"
                type="submit"
                [disabled]="loading() || form.invalid"
                class="w-full bg-primary-600 hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors duration-200 text-sm"
              >
                @if (loading()) { Creating account… } @else { Create account }
              </button>
            </form>

            <p class="text-center text-sm text-gray-500">
              Already have an account?
              <a routerLink="/login" class="text-primary-600 hover:text-primary-700 font-medium">Sign in</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  form = this.fb.nonNullable.group({
    displayName: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  loading = signal(false);
  errorMessage = signal<string | null>(null);

  async onSubmit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const { displayName, email, password } = this.form.getRawValue();
      await this.auth.register({ email, password, displayName: displayName || undefined });
      await this.router.navigate(['/']);
    } catch (e: unknown) {
      const err = e as { error?: { error?: { message?: string } } };
      this.errorMessage.set(err?.error?.error?.message ?? 'Registration failed. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
