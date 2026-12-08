import type { APIRoute } from 'astro';
import { isAdmin, json, unauthorized } from '../../../../lib/auth';
import { listOverrides } from '../../../../lib/catalog-store';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  if (!isAdmin(cookies)) return unauthorized();
  return json({ overrides: await listOverrides() });
};
