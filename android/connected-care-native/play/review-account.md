# Google Play — App access (for reviewers)

Reviewers cannot complete Bangladesh carrier phone verification, so provide a demo account that signs in with **password** (or a fixed demo OTP).

Provide in Play Console → App content → App access → "All or some functionality is restricted":

```
Login type: Password (or demo OTP)
Portal: Patient
Mobile/email: __DEMO_CONTACT__
Password:     __DEMO_PASSWORD__
```

Steps for the reviewer:
1. Open the app → Login.
2. Choose "Patient", enter the demo mobile/email + password above.
3. (If prompted for OTP in demo mode, use code `__DEMO_OTP__`.)
4. Land on the patient home; browse appointments, prescriptions, medicines.

Notes:
- Create the demo account in the backend with a known password and (if needed) enable `DEMO_OTP` for it.
- Do NOT use a real patient's data for the demo account.
- Provide one demo account per portal if Google asks to review staff features (doctor/admin).
