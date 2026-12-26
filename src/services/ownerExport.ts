import { auth } from '../lib/firebase';

export async function downloadOwnerExport(
  pathWithQuery: string,
  fallbackFilename: string
): Promise<void> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
  if (!token) {
    throw new Error('Authentication required to export owner data.');
  }

  const resp = await fetch(pathWithQuery, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    let message = `Export failed (HTTP ${resp.status}).`;
    try {
      const body = (await resp.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Keep default HTTP message
    }
    throw new Error(message);
  }

  const disposition = resp.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || fallbackFilename;

  const blob = await resp.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}
