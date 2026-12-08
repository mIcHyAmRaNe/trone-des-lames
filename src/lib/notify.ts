/** Notification best-effort vers un webhook (Discord ou compatible), sans bloquer la requête. */
export function notify(message: string): void {
  const url = process.env.NOTIFY_WEBHOOK_URL || import.meta.env.NOTIFY_WEBHOOK_URL;
  if (!url) return;
  void fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: message.slice(0, 1500) }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {
    /* la notification ne doit jamais faire échouer l'action de l'utilisateur */
  });
}
