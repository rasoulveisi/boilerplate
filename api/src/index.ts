import type { WorkerBindings } from './env';
import { DEFAULT_CORS_ORIGIN, isCorsOriginAllowed } from './middleware/cors';

const handler: ExportedHandler<WorkerBindings> = {
  async fetch(request, env, executionContext) {
    const corsHeaders = buildCorsHeaders(request, env);

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      const { createApp } = await import('./app');
      const response = await createApp().fetch(request, env, executionContext);
      const headers = new Headers(response.headers);
      for (const [k, v] of corsHeaders) {
        headers.set(k, v);
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch (error) {
      console.error('Worker fetch error', {
        reason: error instanceof Error ? error.message : 'Unknown',
      });
      return Response.json(
        { error: { code: 'internal_server_error', message: 'Unexpected API error.' } },
        { status: 500, headers: corsHeaders },
      );
    }
  },
};

function buildCorsHeaders(request: Request, env: WorkerBindings): Headers {
  const headers = new Headers({
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '600',
  });
  const origin = request.headers.get('Origin');
  const configured = env.CORS_ORIGIN ?? DEFAULT_CORS_ORIGIN;
  if (isCorsOriginAllowed(origin, configured)) {
    headers.set('Access-Control-Allow-Origin', origin!);
  }
  return headers;
}

export default handler;
