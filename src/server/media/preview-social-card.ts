import type { APIRoute } from 'astro';
import font from './assets/Poppins-ExtraBold.ttf?inline';
import logo from './assets/horizontal-logo.svg?raw';
import { getBlogs, getConditions } from '../content/loaders.ts';
import { renderPageSocialCard } from './social-cards.ts';

const fontBytes = Buffer.from(font.split(',')[1], 'base64');
const logoBytes = Buffer.from(logo);

export const GET: APIRoute = async ({ url }) => {
  const title = url.searchParams.get('title')?.trim();
  if (!title || title.length > 1000) {
    return new Response(null, { status: 400 });
  }
  const page = url.searchParams.get('page')?.replace(/\/+$/, '');
  const collection = page === '/blog' ? getBlogs : page === '/conditions' ? getConditions : undefined;
  let photo: string | undefined;
  if (collection) {
    for await (const record of collection('published', { pageSize: 1 })) {
      photo = record.thumbnail?.src;
      break;
    }
  }
  const card = await renderPageSocialCard(title, fontBytes, logoBytes, photo, import.meta.env.AASC_PREVIEW_MEDIA_ORIGINS);
  return new Response(new Uint8Array(card), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
};
