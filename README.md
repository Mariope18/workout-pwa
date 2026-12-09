# Personal Training Tracker · Workout PWA (v1)

PWA mobile-first in stile **Google Material Design 3** (Light + Dark automatico) progettata per l'utilizzo con una sola mano durante gli allenamenti, con persistenza offline (`IndexedDB` + `localStorage`) e sincronizzazione bidirezionale verso un unico file `workout_db.json` su **Google Drive**.

- **App Web / PWA**: `https://mariope18.github.io/workout-pwa/`
- **Sicurezza**: questo repository pubblico contiene **solo codice UI** (nessun token, PIN o URL privato salvato). Le credenziali di sincronizzazione vengono salvate esclusivamente in locale sul telefono tramite il pannello **Impostazioni**.

## Installazione sul Telefono

- **iPhone / iPad (Safari)**: apri `https://mariope18.github.io/workout-pwa/`, tocca **Condividi** → **Aggiungi a schermata Home**.
- **Android (Chrome)**: apri `https://mariope18.github.io/workout-pwa/`, tocca **⋮** → **Installa app** (o **Aggiungi a schermata Home**).

## Collegamento a Google Drive (`workout_db.json`)

1. Vai su [script.google.com](https://script.google.com) con lo stesso account Google proprietario di `workout_db.json` e crea un **Nuovo progetto**.
2. Incolla il contenuto di [`google-apps-script/Code.gs`](./google-apps-script/Code.gs) nel file `Code.gs`.
3. Sostituisci `CAMBIA_CON_IL_TUO_PIN_SEGRETO` con un tuo PIN/token personale.
4. Clicca **Deployment → Nuovo deployment → App web**:
   - **Esegui come**: `Me`
   - **Chi ha accesso**: `Chiunque`
5. Autorizza l'accesso a Google Drive, copia l'URL `/exec` generato e inserisci URL + PIN nelle **Impostazioni** dell'app.

## Sviluppo Locale

```bash
npm install
npm run dev
npm run build
```
