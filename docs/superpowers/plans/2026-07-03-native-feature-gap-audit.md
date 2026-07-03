# Native Android — Feature Gap Audit (web vs native)

> Generated 2026-07-03 by endpoint diff: every `apiFetch` in `frontend/apps/web/src/pages/**` vs every `@HTTP` in `android/connected-care/**/ *Api.kt`.
> M = missing mutation (action), R = missing read (data view). Fix waves: G2 backend, G3 admin, G4 shared, G5 rest.

## admin — 18 mutations, 12 reads missing
- **M** `DELETE /platform/organizations/:id`
- **M** `DELETE /platform/users/:id`
- **M** `PATCH /admin/organization`
- **M** `PATCH /platform/organizations/:id`
- **M** `PATCH /platform/organizations/:id/subscription`
- **M** `PATCH /platform/users/:id`
- **M** `POST /admin/chambers`
- **M** `POST /admin/content/:id/revert`
- **M** `POST /billing/verify`
- **M** `POST /platform/messages/:id/:id`
- **M** `POST /platform/organizations`
- **M** `POST /platform/payments/:id/refund`
- **M** `POST /platform/users/:id/reset-password`
- **M** `PUT /admin/content/:id`
- **M** `PUT /admin/feature-flags`
- **M** `PUT /admin/settings`
- **M** `PUT /admin/theme`
- **M** `PUT /integrations/payment`
- R `GET /admin/chambers`
- R `GET /admin/content/:id/history?locale=:id`
- R `GET /admin/content?locale=:id&namespace=:id`
- R `GET /admin/organization`
- R `GET /admin/settings`
- R `GET /admin/theme`
- R `GET /billing/gateway`
- R `GET /billing/payments`
- R `GET /content?locale=:id&namespace=:id`
- R `GET /platform/messages`
- R `GET /platform/messages/:id/:id`
- R `GET /theme`

## assistant — 4 mutations, 2 reads missing
- **M** `PATCH /assistants/profile`
- **M** `POST /assistant/blood-donation`
- **M** `PUT /assistants/context`
- **M** `PUT /assistants/prefs`
- R `GET /assistants/prefs`
- R `GET /assistants/profile`

## backend — 47 mutations, 4 reads missing
- **M** `DELETE /admin/drugs/:id`
- **M** `DELETE /patients/:id`
- **M** `DELETE /platform/organizations/:id`
- **M** `DELETE /platform/users/:id`
- **M** `PATCH /admin/doctors/:id/subscription`
- **M** `PATCH /admin/organization`
- **M** `PATCH /notifications/:id/read`
- **M** `PATCH /patients/:id`
- **M** `PATCH /platform/doctors/:id/subscription`
- **M** `PATCH /platform/organizations/:id`
- **M** `PATCH /platform/organizations/:id/subscription`
- **M** `PATCH /platform/plans/:id`
- **M** `PATCH /platform/users/:id`
- **M** `POST /admin/chambers`
- **M** `POST /admin/drugs`
- **M** `POST /appointments/:id/cancel`
- **M** `POST /appointments/:id/reschedule`
- **M** `POST /billing/verify`
- **M** `POST /integrations/email/test`
- **M** `POST /integrations/push/test`
- **M** `POST /integrations/sms/test`
- **M** `POST /notifications/read-all`
- **M** `POST /patients/:id/purge`
- **M** `POST /platform/backups/run`
- **M** `POST /platform/notifications/broadcast`
- **M** `POST /platform/organizations`
- **M** `POST /platform/payments/:id/refund`
- **M** `POST /platform/plans`
- **M** `POST /platform/reset`
- **M** `POST /platform/staff`
- **M** `POST /platform/users/:id/reset-password`
- **M** `POST /prescriptions/:id/resend-sms`
- **M** `POST /prescriptions/:id/void`
- **M** `PUT /admin/feature-flags`
- **M** `PUT /integrations/ai`
- **M** `PUT /integrations/bkash`
- **M** `PUT /integrations/email`
- **M** `PUT /integrations/nagad`
- **M** `PUT /integrations/payment`
- **M** `PUT /integrations/portwallet`
- **M** `PUT /integrations/push`
- **M** `PUT /integrations/rocket`
- **M** `PUT /integrations/sms`
- **M** `PUT /integrations/sslecommerce`
- **M** `PUT /integrations/storage`
- **M** `PUT /integrations/webhooks`
- **M** `PUT /platform/sms-templates/:id`
- R `GET /appointments/requests/:id/${approve ? `
- R `GET /notifications`
- R `GET /platform/organizations/:id`
- R `GET /platform/sms-templates`

## doctor — 4 mutations, 5 reads missing
- **M** `POST /billing/confirm`
- **M** `POST /billing/demo-complete`
- **M** `POST /billing/pay`
- **M** `POST /doctor/blood-donation`
- R `GET /appointments/:id/teleconsult`
- R `GET /billing/methods`
- R `GET /billing/payments`
- R `GET /doctor/reviews`
- R `GET /patients/:id/intake`

## org — 1 mutations, 0 reads missing
- **M** `POST /org/doctors`

## public — 1 mutations, 0 reads missing
- **M** `POST /billing/demo-complete`

## shared — 9 mutations, 7 reads missing
- **M** `DELETE /me/day-overrides/:id`
- **M** `PATCH /auth/me/contact`
- **M** `POST /auth/2fa/disable`
- **M** `POST /auth/2fa/enable`
- **M** `POST /auth/2fa/setup`
- **M** `POST /auth/change-password`
- **M** `POST /record-shares/import`
- **M** `PUT /me/availability`
- **M** `PUT /me/day-overrides`
- R `GET /auth/2fa/status`
- R `GET /me/availability?chamberId=:id`
- R `GET /me/day-overrides`
- R `GET /notifications`
- R `GET /record-shares/lookup?code=:id`
- R `GET /search?q=:id`
- R `GET /subscription-status`

**TOTAL MISSING: 114**