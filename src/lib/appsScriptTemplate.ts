const DRIVE_FILE_ID = '1wKCcPrqqBTYfNijU4hPenFRgbs23YorB';

export function generateRandomPin(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `workout-${num}`;
}

export function buildAppsScriptCode(secretToken: string): string {
  const safeTokenLiteral = JSON.stringify(secretToken.trim());

  return `const FILE_ID = '${DRIVE_FILE_ID}';
const SECRET_TOKEN = ${safeTokenLiteral};
const CALENDAR_NAME = 'Workout';
const CALENDAR_COLOR = '#0B57D0';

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

function getOrCreateWorkoutCalendar() {
  const existing = CalendarApp.getCalendarsByName(CALENDAR_NAME);
  if (existing && existing.length > 0) {
    return existing[0];
  }
  return CalendarApp.createCalendar(CALENDAR_NAME, {
    summary: 'Allenamenti sincronizzati da Workout PWA',
    color: CALENDAR_COLOR,
  });
}

function parseIsoDateLocal(isoDate) {
  if (typeof isoDate !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(isoDate)) {
    return null;
  }
  const parts = isoDate.split('-');
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function toIsoDateLocal(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function collectDatedSessions(db) {
  const cycles = [];
  if (Array.isArray(db.archivedCycles)) {
    for (let i = 0; i < db.archivedCycles.length; i++) {
      if (db.archivedCycles[i] && Array.isArray(db.archivedCycles[i].weeks)) {
        cycles.push(db.archivedCycles[i]);
      }
    }
  }
  if (db.activeCycle && Array.isArray(db.activeCycle.weeks)) {
    cycles.push(db.activeCycle);
  }

  const sessions = [];
  for (let c = 0; c < cycles.length; c++) {
    const cycle = cycles[c];
    for (let w = 0; w < cycle.weeks.length; w++) {
      const week = cycle.weeks[w];
      const days = Array.isArray(week.days) ? week.days : [];
      for (let d = 0; d < days.length; d++) {
        const day = days[d];
        const dateObj = parseIsoDateLocal(day.date);
        if (!dateObj) continue;

        const exercises = Array.isArray(day.exercises) ? day.exercises : [];
        let completedSets = 0;
        let totalSets = 0;
        let totalVolumeKg = 0;
        const exLines = [];

        for (let e = 0; e < exercises.length; e++) {
          const ex = exercises[e];
          const sets = Array.isArray(ex.sets) ? ex.sets : [];
          totalSets += sets.length;
          const setParts = [];
          for (let s = 0; s < sets.length; s++) {
            const setItem = sets[s];
            if (setItem.completed) {
              completedSets += 1;
              if (ex.loadType === 'bodyweight') {
                setParts.push((setItem.reps != null ? setItem.reps : '-') + 'r');
              } else {
                const kgStr = setItem.kg != null ? String(setItem.kg).replace('.', ',') : '-';
                setParts.push(kgStr + 'kg×' + (setItem.reps != null ? setItem.reps : '-'));
                if (setItem.kg && setItem.reps) {
                  const handFactor = ex.loadType === 'dumbbell_pair' ? 2 : 1;
                  const sideFactor = ex.target && ex.target.perSide ? 2 : 1;
                  totalVolumeKg += setItem.kg * setItem.reps * handFactor * sideFactor;
                }
              }
            }
          }
          if (setParts.length > 0) {
            exLines.push('• ' + ex.name + ': ' + setParts.join(', '));
          }
        }

        if (day.status !== 'completed' && day.status !== 'in_progress' && completedSets === 0) {
          continue;
        }

        const tag = '[workout-pwa:' + cycle.id + ':w' + week.weekNumber + ':d' + day.dayNumber + ']';
        const statusLabel = day.status === 'completed' ? 'Completata' : 'In corso';
        const title = 'Workout · Seduta ' + day.sessionCode + ' (S' + week.weekNumber + '·G' + day.dayNumber + ')';
        const descLines = [
          cycle.title + ' · Sett. ' + week.weekNumber + ' G' + day.dayNumber + ' (' + day.sessionCode + ')',
          day.title || '',
          'Stato: ' + statusLabel + ' · Semaforo LCA: ' + (day.lcaStatus || 'Verde'),
          'Serie completate: ' + completedSets + '/' + totalSets +
            (totalVolumeKg > 0 ? ' · Volume: ' + Math.round(totalVolumeKg) + ' kg' : '') +
            (week.bodyweightKg != null ? ' · Peso: ' + String(week.bodyweightKg).replace('.', ',') + ' kg' : ''),
        ];
        if (day.sessionNote && String(day.sessionNote).trim()) {
          descLines.push('Nota seduta: ' + String(day.sessionNote).trim());
        }
        if (exLines.length > 0) {
          descLines.push('', 'Esercizi:');
          for (let k = 0; k < exLines.length; k++) {
            descLines.push(exLines[k]);
          }
        }
        descLines.push('', tag);

        sessions.push({
          tag: tag,
          isoDate: day.date,
          dateObj: dateObj,
          title: title,
          description: descLines.join('\\n'),
        });
      }
    }
  }
  return sessions;
}

function syncWorkoutsToCalendar(db) {
  const sessions = collectDatedSessions(db);
  const calendar = getOrCreateWorkoutCalendar();

  const nowMs = Date.now();
  const yearMs = 365 * 24 * 60 * 60 * 1000;
  let minTime = nowMs - yearMs;
  let maxTime = nowMs + Math.round(yearMs / 2);
  for (let i = 0; i < sessions.length; i++) {
    const t = sessions[i].dateObj.getTime();
    if (t < minTime) minTime = t;
    if (t > maxTime) maxTime = t;
  }

  const padMs = 14 * 24 * 60 * 60 * 1000;
  const existingEvents = calendar.getEvents(new Date(minTime - padMs), new Date(maxTime + padMs));
  const eventByTag = {};
  for (let i = 0; i < existingEvents.length; i++) {
    const desc = existingEvents[i].getDescription() || '';
    const match = desc.match(/\\[workout-pwa:[^\\]]+\\]/);
    if (match) {
      eventByTag[match[0]] = existingEvents[i];
    }
  }

  const activeTags = {};
  let created = 0;
  let updated = 0;
  let deleted = 0;

  for (let i = 0; i < sessions.length; i++) {
    const s = sessions[i];
    activeTags[s.tag] = true;
    const existing = eventByTag[s.tag];
    if (existing) {
      let changed = false;
      if (existing.getTitle() !== s.title) {
        existing.setTitle(s.title);
        changed = true;
      }
      if (existing.getDescription() !== s.description) {
        existing.setDescription(s.description);
        changed = true;
      }
      if (!existing.isAllDayEvent() || toIsoDateLocal(existing.getAllDayStartDate()) !== s.isoDate) {
        existing.setAllDayDate(s.dateObj);
        changed = true;
      }
      if (changed) updated += 1;
    } else {
      calendar.createAllDayEvent(s.title, s.dateObj, { description: s.description });
      created += 1;
    }
  }

  const existingTags = Object.keys(eventByTag);
  for (let i = 0; i < existingTags.length; i++) {
    const tag = existingTags[i];
    if (!activeTags[tag]) {
      eventByTag[tag].deleteEvent();
      deleted += 1;
    }
  }

  return {
    ok: true,
    synced: sessions.length,
    created: created,
    updated: updated,
    deleted: deleted,
    calendarName: CALENDAR_NAME,
  };
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action === 'get' && isAuthorized(params.token)) {
    const data = readDbFromDrive();
    return jsonResponse({ ok: true, updatedAt: data.db.updatedAt || null, db: data.db });
  }
  return jsonResponse({ ok: true, service: 'workout-pwa-drive-bridge', calendarSupport: true });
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

    if (body.action === 'sync_calendar') {
      const targetDb = body.db && body.db.schemaVersion === 1 && body.db.activeCycle ? body.db : current.db;
      const calRes = syncWorkoutsToCalendar(targetDb);
      return jsonResponse(calRes);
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

      let calendarSync = null;
      if (body.syncCalendar === true) {
        try {
          calendarSync = syncWorkoutsToCalendar(incoming);
        } catch (calErr) {
          calendarSync = { ok: false, error: String(calErr) };
        }
      }

      return jsonResponse({
        ok: true,
        updatedAt: incoming.updatedAt,
        db: incoming,
        calendarSync: calendarSync,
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
