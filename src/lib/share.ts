import type { WorkoutDatabase } from '../types/workout';

export async function shareOrDownloadWorkoutDb(
  db: WorkoutDatabase
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const content = JSON.stringify(db, null, 2);
  const fileName = 'workout_db.json';

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    typeof File === 'function'
  ) {
    const jsonFile = new File([content], fileName, { type: 'application/json' });
    const textFile = new File([content], fileName, { type: 'text/plain' });

    let chosenFile: File | null = null;
    try {
      if (navigator.canShare({ files: [jsonFile] })) {
        chosenFile = jsonFile;
      } else if (navigator.canShare({ files: [textFile] })) {
        chosenFile = textFile;
      }
    } catch {
      chosenFile = null;
    }

    if (chosenFile) {
      try {
        await navigator.share({
          files: [chosenFile],
          title: 'workout_db.json',
        });
        return 'shared';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return 'cancelled';
        }
        // If share failed unexpectedly, fall through to download
      }
    }
  }

  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'downloaded';
}
