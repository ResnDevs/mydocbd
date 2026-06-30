# Connected Care — Android Native

<p>
  <img src="https://img.shields.io/badge/Language-Kotlin-7F52FF?style=flat-square" />
  <img src="https://img.shields.io/badge/UI-Jetpack%20Compose-4285F4?style=flat-square" />
  <img src="https://img.shields.io/badge/Material-M3-6750A4?style=flat-square" />
  <img src="https://img.shields.io/badge/Min%20SDK-26%20(Android%208.0)-3DDC84?style=flat-square" />
  <img src="https://img.shields.io/badge/Architecture-MVVM%20%2B%20Hilt-FF6D00?style=flat-square" />
  <img src="https://img.shields.io/badge/Security-AES--256--GCM%20Keystore-FF4040?style=flat-square" />
</p>

Fully native Android app (no WebView). All 8 Connected Care portals in Kotlin Jetpack Compose with Material 3, MVVM + Hilt DI, Retrofit, Firebase PNV + FCM, and AES-256-GCM encrypted session storage.

**Package:** `health.connectedcare.app` | **Min SDK:** 26 | **Target SDK:** 35

---

## Portals Included

| Portal | Screens | Key Features |
|---|---|---|
| 🔐 Auth | Login, Register, Forgot, Reset | OTP + Password + Firebase PNV |
| 🏥 Patient | Home, Appointments, Medicines, History, Profile, Help | Full care plan access |
| 👨‍⚕️ Doctor | Queue, Prescribe, Analytics, Chambers, Assistants, Messages, Billing, Settings, FAQ | Live queue + Rx |
| 🖥 Assistant | Queue, Patients, Visits, Register, Billing, Settings, FAQ | Front-desk check-in |
| ⚙️ Admin | Home, Patients, Doctors, Visits, Prescriptions, LoginLogs, Blood, Billing, Settings, FAQ | Full org management |
| 🏢 Org Owner | Overview, Doctors, Billing | Seat + subscription mgmt |
| 🔧 Backend | Overview, Users, Orgs, Subscriptions, Flags, LoginLogs, Payments, Audit, Status | Platform admin |
| 🩸 Blood | Home, Search, Register, Request | Public blood support |

---

## Architecture

```
connected-care-native/
├── app/                          # Application shell, Hilt setup, NavHost
├── core/
│   ├── auth/                     # SessionStore (EncryptedSharedPreferences)
│   │                             # FirebasePnv, AuthState, AuthViewModel
│   ├── common/                   # PhoneFormatter, Async<T>, LanguageManager
│   ├── data/                     # Retrofit API interfaces + repositories
│   ├── model/                    # Shared domain models
│   ├── designsystem/             # CcTheme, components (LOCKED — do not modify)
│   └── ui/                       # Shared composables (AsyncContent, PortalScaffold)
└── feature/
    ├── auth/                     # Login, Register, Forgot, Reset screens
    ├── site/                     # Landing screen
    ├── patient/                  # 6-tab patient portal
    ├── doctor/                   # 5-tab doctor portal + sub-screens
    ├── assistant/                # 6-tab assistant portal
    ├── admin/                    # 5-tab admin portal + sub-screens
    ├── org/                      # 3-tab org owner portal
    ├── backend/                  # 4-tab backend portal + sub-screens
    └── blood/                    # Blood support module
```

### MVVM Pattern
```
Screen (Composable)
  ↓ observes
ViewModel (StateFlow<Async<T>>)
  ↓ calls
Repository
  ↓ calls
API (Retrofit interface)
  ↓ HTTP
Backend API (https://drchamber-api.vercel.app/api/v1)
```

### `Async<T>` Sealed Class
```kotlin
sealed interface Async<out T> {
    object Loading : Async<Nothing>
    data class Success<T>(val data: T) : Async<T>
    data class Error(val message: String) : Async<Nothing>
}
// Used with: AsyncContent(state, onRetry) { data -> ... }
```

---

## Design System (LOCKED — do not modify)

The design system in `core/designsystem/` is locked. Colors, tokens, typography, component APIs — do not change.

| Token | Purpose |
|---|---|
| `CcTheme` | Material 3 theme wrapper |
| `LocalCcColors` | heading, text, muted, primary, success, danger, warn |
| `LocalPortalAccent` | Per-portal accent color injection |
| `CcCard` | Standard card container |
| `CcButton` | Button with variants: SOFT, GHOST, DANGER, FILLED |
| `CcTextField` | Styled input field |
| `CcBadge` | Badge with `label`, `dotColor: Color`, `background: Color` |
| `AsyncContent` | State wrapper: Loading → Success → Error with retry |
| `PortalScaffold` | Scaffold with bottom nav + sub-route pattern |

---

## Security

| Layer | Implementation |
|---|---|
| Token storage | `EncryptedSharedPreferences` — AES-256-GCM, Android Keystore |
| Network | `res/xml/network_security_config.xml` — HTTPS-only, domain-pinned |
| Screenshots | `WindowManager.LayoutParams.FLAG_SECURE` in MainActivity |
| WebView (WebShell) | Debug disabled in release, Safe Browsing on, file access off |
| Build | ProGuard/R8 enabled in release via `buildTypes { release { minifyEnabled = true } }` |

---

## Build

> **Requires Java 21** (Java 25 breaks the Kotlin compiler — use Android Studio's bundled JDK)

```bash
# Set JAVA_HOME to Android Studio's bundled Java 21
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"

cd android/connected-care-native

# Debug APK (for testing)
./gradlew assembleDebug

# Release APK (signed)
./gradlew assembleRelease

# Release AAB (Play Store)
./gradlew bundleRelease
```

**Outputs:**
- Debug APK: `app/build/outputs/apk/debug/app-debug.apk`
- Release APK: `app/build/outputs/apk/release/app-release.apk`
- Release AAB: `app/build/outputs/bundle/release/app-release.aab`

### Keystore Setup
```bash
cp keystore.properties.example keystore.properties
# Edit keystore.properties:
#   storeFile=../../connected-care-upload.jks
#   storePassword=...
#   keyAlias=upload
#   keyPassword=...
```

### Firebase Setup
Place `google-services.json` from Firebase console in `app/`:
```
app/google-services.json
```

---

## Running in Android Studio

1. Open `android/connected-care-native` in Android Studio
2. File → Project Structure → SDK Location: use **Android Studio's bundled JDK** (not system Java)
3. Gradle sync
4. Run on device or emulator (API 26+)

---

## API Configuration

Base URL is set in `app/src/main/res/values/strings.xml`:
```xml
<string name="api_base_url">https://drchamber-api.vercel.app/api/v1/</string>
```

For local development, change to `http://10.0.2.2:3001/api/v1/` (Android emulator localhost).

---

## Firebase SHA-1 (for Phone Verification)

```
AF:FC:7F:2B:6F:3B:C2:D2:DD:95:65:54:AC:08:CE:30:69:F1:D7:FB
```

Add this SHA-1 to Firebase Console → Project Settings → Android App.
