# Google Play — Data Safety form answers

Fill these into Play Console → App content → Data safety. Confirm against the backend before submitting.

## Data collected / shared
| Data type | Collected | Shared | Purpose | Optional? |
|-----------|-----------|--------|---------|-----------|
| Name | Yes | No | Account, app functionality | Required |
| Phone number | Yes | No | Account, sign-in (PNV/OTP), app functionality | Required |
| Email (optional) | Yes | No | Account, password recovery | Optional |
| Health info (appointments, prescriptions, medical history) | Yes | No | App functionality (core healthcare features) | Required for patients |
| App interactions / diagnostics | Yes | No | Analytics, crash diagnostics | Optional |

## Security practices
- **Encryption in transit:** Yes (HTTPS/TLS to `drchamber-api.vercel.app`; cleartext disabled).
- **Encryption at rest (device):** Auth token stored in EncryptedSharedPreferences (AES256-GCM, Android Keystore).
- **User can request deletion:** Yes — via clinic admin / account settings (backend-enforced).
- **Committed to Play Families policy:** N/A (not a children's app).
- **Independent security review:** state actual status.

## Notes
- Health data is processed to provide clinical features and is isolated per clinic (backend-enforced). It is **not** sold or shared with third parties.
- Update this file if backend data handling changes.
