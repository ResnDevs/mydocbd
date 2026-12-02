# 02 — Domain Model

> Updated 2026-12-01 to match `backend/packages/db/prisma/schema.prisma`. For the authoritative table/column definitions and partial unique indexes, read `schema.prisma` and `backend/packages/db/prisma/migrations/`.

## Tenancy & Branches

Every clinical, operational, and financial table is scoped to `Organization` (`organizationId`), except `Prescription`, which is tenant-scoped through its `Patient`. Nullable tenant keys (such as `Drug.organizationId`, where `null` means the shared global drug catalogue) use `onDelete: Cascade` so deleting a clinic never promotes private rows to the global catalogue.

`Branch` sits under `Organization` (with a partial unique index ensuring at most one default branch per clinic and database triggers assigning/enforcing same-clinic branches). `Chamber`, `Ward`, `Theatre`, `InventoryItem`, `CashierShift`, `Equipment`, and `Employee` carry `branchId`; `UserBranch` restricts staff to specific branches.

## Identity Roles & RBAC

- **7 Identity Roles:** `doctor`, `assistant`, `admin` (clinic administrator), `patient`, `lab_tech`, `org_owner`, `backend_admin` (platform operator).
- **RBAC Tables:** `Permission` (147 keys), `AccessRole` (91 presets + clinic-defined facility roles), `AccessRolePermission`, `UserAccessRole` (optional ward/department scope and expiry). See `docs/permissions-matrix.md`.
- **Auth & Security:** `User`, `UserTwoFactor` (TOTP secrets & replay protection), `LoginLog`, `AuditLog`, `DoctorProfile`, `AssistantProfile`, `PatientProfile`.

## Core Domains & Models

| Domain | Key Prisma Models & Invariants |
|---|---|
| **Organization & CMS** | `Organization`, `Branch`, `UserBranch`, `ContentEntry`, `FaqItem`, `Announcement`, `BackupRun` |
| **Patient Registry** | `Patient` (human-readable `P-XXXXXXXX` ID, `nameKey`/`nameKeyFor` phonetic matching), `PatientAlias` (post-merge resolution), `VitalReading`, `HistoryEvent`, `IntakeForm`, `VaccinationRecord`, `PatientRecordShare`, `DirectMessage` |
| **Scheduling & Queue** | `Chamber`, `QueueState`, `QueueEntry`, `Appointment`, `AppointmentSlot`, `AppointmentRequest`, `DoctorAvailability`, `DoctorDayOverride`, `DoctorReview` |
| **Prescriptions & Notes** | `Prescription` (`draft -> issued -> amended | voided`, `amendsId` unique, C/C, O/E, history, Ix, follow-up), `PrescriptionLine`, `ClinicalNote` (`draft -> signed -> amended`, `amendsId` unique), `ReferralLetter`, `MedicalCertificate`, `ConsentLog`, `MedicationReminder`, `MedicationDoseLog`, `RefillRequest` |
| **Reports & OCR** | `ReportUpload`, `ReportExtraction` (raw OCR/vision text + review state), `ReportValue` |
| **Laboratory (LIS)** | `LabTest`, `LabOrder` (`reportVersion`, `verifiedAt`, `deliveredAt`), `LabOrderItem`, `LabResult` (`version`, `supersededAt`), `LabReportAmendment`, `Specimen` (unique `accession`, collect/receive/reject), `LabQcLot`, `LabQcRun` (Westgard verdicts) |
| **Radiology & PACS** | `ImagingOrder` (`ordered -> performed -> reported -> signed`, `studyInstanceUid`), `ImagingImage`, `ReportTemplate`, `PacsConnection` |
| **Pharmacy & Inventory** | `Drug`, `DoctorFavoriteDrug`, `PharmacyOrder`, `PharmacyDispenseLine`, `PharmacyReturn`, `PharmacyReturnLine`, `InventoryItem` (`controlled`, `controlledSince`), `StockBatch`, `StockMovement` (immutable ledger), `StockCount`, `StockCountLine`, `StockTransfer` |
| **Procurement** | `Supplier`, `SupplierContract`, `PurchaseRequisition` (optional sealed tender `quotesDueAt`), `PurchaseRequisitionLine`, `SupplierQuotation`, `SupplierQuotationLine`, `PurchaseOrder`, `PurchaseOrderLine`, `GoodsReceipt`, `GoodsReceiptLine` (`rejectedQty`, `rejectReason`), `SupplierPayment`, `PurchaseReturn`, `PurchaseReturnLine` |
| **Billing & Cashier** | `ServiceItem`, `Invoice`, `InvoiceLine`, `InvoicePayment` (negative for refunds), `CreditNote` (`pending -> approved | rejected`), `CashierShift` (one open shift per cashier via partial unique index), `SubscriptionPlan`, `OrganizationSubscription`, `DoctorSubscription`, `Payment` |
| **General Ledger** | `LedgerAccount`, `JournalEntry` (balanced, immutable, reversed once), `JournalLine`, `LedgerPeriod` (forward-only close), `CostCentre`, `BankStatementLine`, `Budget` |
| **HR & Payroll** | `Employee`, `AttendanceRecord`, `LeavePolicy`, `LeaveRequest`, `PayrollRun`, `Payslip`, `TaxPolicy`, `EmployeeLoan`, `LoanRepayment`, `GratuityPolicy`, `GratuityAccrual`, `GratuitySettlement`, `ShiftRoster` |
| **Wards & Critical Care** | `Department`, `Ward`, `Bed` (partial unique index: one active admission per bed/patient), `Admission` (`spo2Scale`), `Observation` (NEWS2), `EscalationAlert`, `WardOnCall`, `FluidEntry`, `VentilatorSetting`, `Infusion`, `InfusionRate` |
| **Operation Theatre** | `Theatre`, `SurgeryCase`, `PreOpAssessment`, `SurgeryChecklist`, `AnaesthesiaRecord`, `AnaesthesiaReading`, `SurgeryConsumable`, `SurgeryImplant`, `RecoveryRecord`, `RecoveryScore` (Modified Aldrete) |
| **Blood Bank & Support** | `BloodDonor`, `BloodRequest`, `BloodContactSubmission`, `BloodEmailLog`, `BloodUnit` (`parentUnitId`, `fridgeId`), `BloodCrossmatch`, `BloodIssue`, `BloodTransfusion`, `BloodFridge`, `BloodFridgeReading`, `BloodColdChainHold` |
| **Equipment & Safety** | `Equipment`, `EquipmentServiceRecord`, `EquipmentPartUse`, `EquipmentContract`, `WorkOrder`, `Incident` (unique per transfusion reaction) |
| **Notifications & Interop** | `Notification`, `NotificationOutbox` (idempotent `eventKey`, retry/park), `PushToken`, `AnalyserDevice` (SHA-256 `keyHash`) |
