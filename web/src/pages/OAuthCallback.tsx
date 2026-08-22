import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const OAuthCallback: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { exchangeGoogleCode } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (!code || !state) {
      setError('Missing authorization code or state from Google.');
      return;
    }

    const processOAuth = async () => {
      try {
        await exchangeGoogleCode(code, state);
        navigate('/', { replace: true });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
      }
    };

    processOAuth();
  }, [searchParams, exchangeGoogleCode, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
          <svg className="w-8 h-8 text-primary-600 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
        </div>
        <p className="text-gray-600 text-sm font-medium">Completing sign-in…</p>
        {error && (
          <div className="mt-3">
            <p className="text-red-600 text-sm">{error}</p>
            <Link to="/login" className="mt-4 inline-block text-sm text-primary-600 hover:text-primary-700 font-medium">
              Back to login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
