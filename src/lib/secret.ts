/** Un seul endroit pour les secrets et le mode production (cookies cohérents). */
export function isProd(): boolean {
  // `import.meta.env` n'existe pas hors Vite (tests Node) : ne pas y croire dur.
  return Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD) || process.env.NODE_ENV === 'production';
}

export function appSecret(): string {
  const s = process.env.ADMIN_SECRET;
  if (s) return s;
  if (isProd()) throw new Error('ADMIN_SECRET non défini');
  return 'dev-secret-change-me';
}

export function adminPassword(): string {
  const p = process.env.ADMIN_PASSWORD;
  if (p) return p;
  if (isProd()) throw new Error('ADMIN_PASSWORD non défini');
  return 'trone';
}

/** Identité de l'opérateur, journalisée dans les actions d'administration. */
export function adminUser(): string {
  return process.env.ADMIN_USER?.trim() || 'admin';
}
