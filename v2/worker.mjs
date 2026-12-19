import { activity } from './lib/activity.mjs';
import { stories, storyPage } from './lib/stories.mjs';

// Assets are served first. These destinations keep old bookmarks useful
// without publishing the archived pages or the old editor and API routes.
const bookmarks = new Map([
  ['/about', '/#about'],
  ['/contact', '/#contact'],
  ['/projects', '/#projects'],
  ['/projects/performance-coach', '/#performance-coach'],
  ['/projects/boris', '/#boris'],
  ['/projects/nikocruz', '/'],
  ['/projects/little-guy-studio', '/'],
  ['/letters', '/'],
  ['/playground', '/'],
  ['/playground/little-guy-studio', '/'],
  ['/playground/grass-letters', '/']
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const head = request.method === 'HEAD';
    if (!head && request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (url.pathname === '/api/github') {
      try {
        const data = await activity();
        return new Response(head ? null : JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' }
        });
      } catch {
        return new Response(head ? null : JSON.stringify({error:'Activity unavailable'}), {
          status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      }
    }
    const match = stories.size && /^\/projects\/([a-z0-9-]+)\/story\/?$/.exec(url.pathname);
    if (match && stories.has(match[1])) {
      const slug = match[1];
      return new Response(head ? null : storyPage(slug, stories.get(slug)), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      });
    }
    const destination = bookmarks.get(url.pathname.replace(/(?:\.html|\/)$/, ''));
    if (destination) return Response.redirect(new URL(destination, url), 302);
    return env.ASSETS.fetch(request);
  }
};
