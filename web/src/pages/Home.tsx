import React from 'react';
import { useAuth } from '../context/AuthContext';

export const Home: React.FC = () => {
  const { user, logout } = useAuth();

  if (!user) return null;

  const initial = (user.displayName || user.email)[0].toUpperCase();

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-50">
      {/* Navbar */}
      <header className="border-b border-gray-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold text-primary-600 tracking-tight">CF Boilerplate</span>
          </div>
          <button
            onClick={logout}
            className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors duration-150 cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 sm:p-12 text-center max-w-2xl mx-auto">
          {/* Avatar */}
          <div className="w-20 h-20 bg-primary-600 text-white rounded-full flex items-center justify-center text-3xl font-bold mx-auto mb-6 shadow-md">
            {initial}
          </div>

          <h1 className="text-2xl font-bold text-gray-900">
            Hello, {user.displayName || user.email}!
          </h1>
          <p className="mt-2 text-gray-500 text-sm">{user.email}</p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
            <div className="rounded-xl bg-primary-50 border border-primary-100 p-5">
              <div className="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-1">Frontend</div>
              <div className="text-sm text-gray-700 font-medium">React + Vite + Tailwind</div>
              <div className="text-xs text-gray-400 mt-0.5">Cloudflare Pages</div>
            </div>
            <div className="rounded-xl bg-primary-50 border border-primary-100 p-5">
              <div className="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-1">Backend</div>
              <div className="text-sm text-gray-700 font-medium">Express on CF Workers</div>
              <div className="text-xs text-gray-400 mt-0.5">JWT + Google OAuth</div>
            </div>
            <div className="rounded-xl bg-primary-50 border border-primary-100 p-5">
              <div className="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-1">Database</div>
              <div className="text-sm text-gray-700 font-medium">Neon PostgreSQL + Hyperdrive</div>
              <div className="text-xs text-gray-400 mt-0.5">Drizzle ORM at the edge</div>
            </div>
          </div>

          <p className="mt-8 text-xs text-gray-400">
            User ID: <code className="font-mono bg-gray-100 px-2 py-0.5 rounded text-gray-600">{user.id}</code>
          </p>
        </div>
      </main>
    </div>
  );
};
