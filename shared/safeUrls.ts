// Copiado de Ordizia_Rugby/utils/safeUrls.ts sin cambios.
/** Accept only HTTPS URLs and same-origin root paths, never executable schemes. */
export function safeWebUrl(value: unknown, allowLocal = true): string {
  if (typeof value !== 'string') return '';
  const input = value.trim();
  if (!input || /[\u0000-\u0020\u007f\\]/.test(input)) return '';
  if (allowLocal && input.startsWith('/') && !input.startsWith('//')) return input;
  try {
    const url = new URL(input);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function youtubeEmbedUrl(value: string): string {
  const safe = safeWebUrl(value, false);
  if (!safe) return '';
  const url = new URL(safe);
  let id: string | null = null;
  if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
    id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:embed|live|shorts)\/([^/]+)\/?$/)?.[1] ?? null;
  }
  return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : '';
}

/** Extract a known Instagram post URL; imported embed HTML is never executed. */
export function instagramPostUrl(html: string): string {
  const candidates = html.match(/https:\/\/(?:www\.)?instagram\.com\/[^\s"'<>]+/g) ?? [];
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate.replace(/&amp;/g, '&'));
      const match = url.pathname.match(/^\/(p|reel|tv)\/([a-zA-Z0-9_-]+)\/?$/);
      if (match) return `https://www.instagram.com/${match[1]}/${match[2]}/`;
    } catch { /* An invalid permalink must not become an embed. */ }
  }
  return '';
}
