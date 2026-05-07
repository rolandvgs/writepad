Writepad (Capacitor Android Setup)

This project keeps your existing web app (`index.html`, `styles.css`, `app.js`) and wraps it as an Android app using Capacitor.

## What was added

- `package.json` with Capacitor dependencies and helper scripts
- `capacitor.config.json`
- `android/` native Android project
- `www/` web build output used by Capacitor
- `scripts/build-web.js` to copy web files into `www/`

## Prerequisites

1. Node.js LTS
2. Android Studio (SDK + emulator)
3. Java 17+ (installed with modern Android Studio setups)

## Step-by-step workflow

1. Install dependencies (first time only):

```bash
npm install
```

2. Build web assets for mobile wrapper:

```bash
npm run build
```

3. Sync changes to Android project:

```bash
npm run cap:sync
```

4. Open native Android project:

```bash
npm run android:open
```

5. In Android Studio, run on emulator/device.

## Notes

- Edit your app in `index.html`, `styles.css`, and `app.js`.
- After every web change, run `npm run cap:sync` before testing in Android.
- If `node`/`npm` is not found in terminal, restart VS Code terminal so PATH is refreshed.
