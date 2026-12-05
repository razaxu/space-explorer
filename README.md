# SPACE EXPLORER

**EXPLORE BEYOND THE UNIVERSE.**

- **Studio:** RAZA STUDIOS
- **Founder & Developer:** Raza Ansari
- **Target Platform:** Android 8.0+ (API Level 26+) via Capacitor 6
- **Stack:** HTML5, CSS3, Vanilla JavaScript (ES6+), Three.js, IndexedDB, Service Worker

## Folder Structure

```text
space-explorer/
├── package.json              # Capacitor dependencies & build scripts
├── capacitor.config.json     # Android app ID, matte-black splash & status bar config
├── .gitignore
├── README.md
└── www/
    ├── index.html            # Main application shell & 6 sections
    ├── manifest.json         # Standalone app metadata
    ├── sw.js                 # Offline cache Service Worker
    ├── css/
    │   └── style.css         # Pure matte-black & silver-white responsive UI
    └── js/
        ├── data.js           # 16 destinations, missions, gallery plates & quiz bank
        ├── db.js             # IndexedDB offline persistence with graceful fallback
        ├── scene3d.js        # Three.js interactive 3D space viewer + 2D WebGL fallback
        └── app.js            # Black hole intro, navigation, state & UI controllers
```

## Step-by-Step: Run & Test on an Android Phone

### 1. Prerequisites
- **Node.js 18+** (`node -v` and `npm -v`)
- **Android Studio** (with Android SDK Platform 34 and SDK Build-Tools installed)
- **Java JDK 17** (bundled with modern Android Studio)
- An **Android 8.0+ phone** with **Developer Options** and **USB Debugging** enabled

### 2. Install Project Dependencies
```bash
cd space-explorer
npm install
```

### 3. Test Locally in Browser First (Optional)
```bash
npm run dev
```
Open `http://localhost:8080` in Chrome and toggle Device Toolbar (`Ctrl+Shift+M`) to preview Android viewport dimensions.

### 4. Bundle Three.js for 100% Offline APK (Recommended)
By default, `www/index.html` loads Three.js r128 from Cloudflare CDN with an automatic 2D canvas fallback if offline. To make full WebGL 3D work completely offline inside the APK:
1. Download `three.min.js` (r128) into `www/js/three.min.js`.
2. In `www/index.html`, change the Three.js `<script>` tag to `<script src="js/three.min.js"></script>`.

### 5. Add the Android Native Project
```bash
npm run cap:init
npm run cap:sync
```

### 6. Verify Android 8.0+ Minimum SDK
Open `android/variables.gradle` and verify:
```gradle
minSdkVersion = 26
```
(API 26 corresponds to Android 8.0 Oreo.)

### 7. Run on Your Android Phone
1. Connect your Android phone via USB and accept the **Allow USB debugging** prompt.
2. Open the native project in Android Studio:
   ```bash
   npm run cap:open
   ```
3. Wait for Gradle Sync to finish, select your connected phone in the top device dropdown, and click **Run (▶)**.

### 8. Build a Standalone Debug APK
```bash
npm run android:build:debug
```
The generated APK will be located at:
`android/app/build/outputs/apk/debug/app-debug.apk`

Transfer it to your Android phone and install it (enable **Install unknown apps** if prompted).
