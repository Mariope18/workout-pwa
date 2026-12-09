/**
 * Google Apps Script standalone · Bridge HTTPS per workout_db.json su Google Drive
 * File ID: 1wKCcPrqqBTYfNijU4hPenFRgbs23YorB
 *
 * Istruzioni rapide su https://script.google.com:
 * 1. Crea un nuovo progetto e incolla questo codice sostituendo il contenuto di Code.gs.
 * 2. Modifica SECRET_TOKEN con un tuo PIN/token segreto personale.
 * 3. Esegui Deployment -> Nuovo deployment -> Tipo: "App web":
 *    - Esegui come: "Me (il tuo account Google)"
 *    - Chi ha accesso: "Chiunque"
 * 4. Autorizza l'accesso a Google Drive, copia l'URL /exec e inseriscilo nelle Impostazioni della PWA.
 */

const FILE_ID = '1wKCcPrqqBTYfNijU4hPenFRgbs23YorB';
const SECRET_TOKEN = 'CAMBIA_CON_IL_TUO_PIN_SEGRETO';

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized(token) {
  return (
    SECRET_TOKEN !== 'CAMBIA_CON_IL_TUO_PIN_SEGRETO' &&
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
