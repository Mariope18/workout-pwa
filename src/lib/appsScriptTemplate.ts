const DRIVE_FILE_ID = '1wKCcPrqqBTYfNijU4hPenFRgbs23YorB';

export function generateRandomPin(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `workout-${num}`;
}

export function buildAppsScriptCode(secretToken: string): string {
  const safeTokenLiteral = JSON.stringify(secretToken.trim());

  return `const FILE_ID = '${DRIVE_FILE_ID}';
const SECRET_TOKEN = ${safeTokenLiteral};

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized(token) {
  return (
    typeof SECRET_TOKEN === 'string' &&
    SECRET_TOKEN.length > 0 &&
    typeof token === 'string' &&
    token.trim() === SECRET_TOKEN
  );
}

function readDbFromDrive() {
  const file = DriveApp.getFileById(FILE_ID);
  const content = file.getBlob().getDataAsString('UTF-8');
  return { file: file, db: JSON.parse(content) };
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action === 'get' && isAuthorized(params.token)) {
    const data = readDbFromDrive();
    return jsonResponse({ ok: true, updatedAt: data.db.updatedAt || null, db: data.db });
  }
  return jsonResponse({ ok: true, service: 'workout-pwa-drive-bridge' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!isAuthorized(body.token)) {
      return jsonResponse({ ok: false, error: 'AUTH', message: 'Token non valido o non configurato.' });
    }

    const current = readDbFromDrive();

    if (body.action === 'get') {
      return jsonResponse({
        ok: true,
        updatedAt: current.db.updatedAt || null,
        db: current.db,
      });
    }

    if (body.action === 'save') {
      const incoming = body.db;
      if (!incoming || incoming.schemaVersion !== 1 || !incoming.activeCycle) {
        return jsonResponse({ ok: false, error: 'INVALID', message: 'Payload workout_db.json non valido.' });
      }

      const remoteUpdatedAt = current.db.updatedAt || null;
      if (!body.force && body.baseUpdatedAt && remoteUpdatedAt && body.baseUpdatedAt !== remoteUpdatedAt) {
        return jsonResponse({
          ok: false,
          error: 'CONFLICT',
          remoteUpdatedAt: remoteUpdatedAt,
          remoteDb: current.db,
        });
      }

      incoming.updatedAt = new Date().toISOString();
      incoming.updatedBy = 'athlete';
      current.file.setContent(JSON.stringify(incoming, null, 2));

      return jsonResponse({
        ok: true,
        updatedAt: incoming.updatedAt,
        db: incoming,
      });
    }

    return jsonResponse({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) {
    return jsonResponse({ ok: false, error: 'SERVER_ERROR', message: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
