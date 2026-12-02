package com.mydocbd.feature.admin

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private data class HospitalRolePreset(
    val slug: String,
    val label: String,
    val portalRole: String,
    val portalPath: String,
)

private val HOSPITAL_ROLE_PRESETS = listOf(
    HospitalRolePreset("receptionist", "Receptionist / Registration", "assistant", "/desk"),
    HospitalRolePreset("cashier", "Cashier & Billing", "assistant", "/desk/billing"),
    HospitalRolePreset("icu_staff", "Staff Nurse (ICU)", "assistant", "/desk/critical-care"),
    HospitalRolePreset("pharmacist", "Pharmacist & Stores", "assistant", "/desk/pharmacy"),
    HospitalRolePreset("lab_technologist", "Lab Technologist", "lab_tech", "/lab"),
    HospitalRolePreset("pathologist", "Pathologist", "lab_tech", "/lab"),
    HospitalRolePreset("radiology_technician", "Radiology Technician", "assistant", "/desk/imaging"),
    HospitalRolePreset("accountant", "Accountant / CFO", "admin", "/admin/ledger"),
    HospitalRolePreset("hr_manager", "HR Manager", "admin", "/admin/hr"),
    HospitalRolePreset("biomedical_engineer", "Biomedical Engineer", "assistant", "/desk/equipment"),
    HospitalRolePreset("blood_bank_officer", "Blood Bank Officer", "assistant", "/desk/blood-bank"),
    HospitalRolePreset("procurement_manager", "Procurement", "admin", "/admin/procurement"),
    HospitalRolePreset("infection_control_officer", "Quality & Infection Control", "admin", "/admin/incidents"),
    HospitalRolePreset("ot_nurse", "OT Nurse", "assistant", "/desk/theatre"),
)

private val STAFF_CREATE_MODES = listOf("hospital_role", "admin", "assistant", "lab_tech")

private fun modeLabel(mode: String): String = when (mode) {
    "hospital_role" -> "Hospital role"
    "admin" -> "Clinic admin"
    "assistant" -> "Assistant"
    "lab_tech" -> "Lab tech"
    else -> humanizeKey(mode)
}

/**
 * Staff directory & creation inside the Hospital / Admin Portal.
 *
 * Supports creating any of the 14 individual hospital department logins (each
 * with its own portal and preset permissions), editing staff name/email, and
 * enabling or disabling accounts inline.
 */
@Composable
fun AdminStaffScreen(repo: DynamicRepository) {
    val remote = rememberRemote("staff") { repo.get("admin/staff") }
    val scope = rememberCoroutineScope()

    var mode by remember { mutableStateOf("hospital_role") }
    var presetSlug by remember { mutableStateOf(HOSPITAL_ROLE_PRESETS.first().slug) }
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }

    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val selectedPreset = HOSPITAL_ROLE_PRESETS.firstOrNull { it.slug == presetSlug } ?: HOSPITAL_ROLE_PRESETS.first()
    val cleanPhone = phone.replace(" ", "").trim()
    val phoneValid = Regex("^01\\d{9}$").matches(cleanPhone)

    val createStaff = rememberAction(onDone = remote.reload) {
        val targetRole = if (mode == "hospital_role") selectedPreset.portalRole else mode
        repo.post(
            "admin/staff",
            buildJsonObject {
                put("name", name.trim())
                put("phone", cleanPhone)
                if (email.isNotBlank()) put("email", email.trim())
                put("password", password)
                put("role", targetRole)
                if (mode == "hospital_role") put("presetSlug", selectedPreset.slug)
            },
        ).map {
            val createdLabel = if (mode == "hospital_role") "${selectedPreset.label} (${selectedPreset.portalPath})" else modeLabel(targetRole)
            name = ""; phone = ""; email = ""; password = ""
            "Created $createdLabel login. Adjust permissions anytime under Roles & permissions."
        }
    }

    MdScreen {
        createStaff.message?.let {
            MdBanner(it, if (createStaff.failed) MdTone.Danger else MdTone.Success, onDismiss = createStaff.clear)
        }
        banner?.let {
            MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null })
        }

        MdCard {
            MdCardHeader("Add hospital staff")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Account type", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(STAFF_CREATE_MODES, mode, { mode = it }, labels = ::modeLabel)

                if (mode == "hospital_role") {
                    Text("Department role (individual login)", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = HOSPITAL_ROLE_PRESETS.map { it.slug },
                        selected = presetSlug,
                        onSelect = { presetSlug = it },
                        labels = { slug -> HOSPITAL_ROLE_PRESETS.firstOrNull { it.slug == slug }?.label ?: humanizeKey(slug) },
                    )
                    Text(
                        "Portal: ${selectedPreset.portalPath} · Base role: ${humanizeKey(selectedPreset.portalRole)}",
                        fontSize = CcType.xs,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                MdField("Full name", name, { name = it }, placeholder = "Farhana Yasmin")
                MdField("Mobile (login)", phone, { phone = it }, placeholder = "01XXXXXXXXX", numeric = true)
                MdField("Email (optional)", email, { email = it }, placeholder = "staff@hospital.com")
                MdField("Temporary password (min 6 chars)", password, { password = it }, password = true)

                MdPrimaryButton(
                    if (mode == "hospital_role") "Create ${selectedPreset.label}" else "Create staff login",
                    createStaff.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().length >= 2 && phoneValid && password.length >= 6,
                    loading = createStaff.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val allRows = remote.data.findRows().filterIsInstance<JsonObject>()
            val query = search.trim().lowercase()
            val rows = if (query.isEmpty()) {
                allRows
            } else {
                allRows.filter { s ->
                    val hay = listOfNotNull(
                        s.firstText("name"),
                        s.firstText("phone"),
                        s.firstText("email"),
                        s.firstText("role"),
                        s.at("grantedRoles").asText(),
                    ).joinToString(" ").lowercase()
                    hay.contains(query)
                }
            }

            MdCard {
                MdCardHeader("Staff directory", badge = { MdBadge("${rows.size}") })
                Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                    MdSearchField(search, { search = it }, placeholder = "Search name, phone or role")
                }
                if (rows.isEmpty()) {
                    MdEmptyState("No matching staff")
                } else {
                    rows.forEach { s ->
                        val id = s.firstText("id")
                        val staffName = s.firstText("name") ?: "Staff"
                        val staffPhone = s.firstText("phone")
                        val staffEmail = s.firstText("email")
                        val baseRole = s.firstText("role")
                        val granted = s.at("grantedRoles").list().mapNotNull { it.asText() }
                        val active = s.bool("active") != false
                        val roleSummary = (granted.ifEmpty { listOfNotNull(baseRole?.let(::humanizeKey)) }).joinToString(", ")

                        MdRow(
                            title = staffName,
                            subtitle = listOfNotNull(roleSummary.ifBlank { null }, staffPhone).joinToString(" · ").ifBlank { null },
                            meta = listOfNotNull(staffEmail, s.firstText("branch")?.takeIf { it != "—" }).joinToString(" · ").ifBlank { null },
                            badge = { MdBadge(if (active) "Active" else "Disabled", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = {
                                if (id != null) {
                                    StaffInlineEditor(
                                        initialName = staffName,
                                        initialEmail = staffEmail ?: "",
                                        active = active,
                                        baseRole = baseRole,
                                        grantedRoles = granted,
                                        onSave = { newName, newEmail ->
                                            scope.launch {
                                                repo.patch(
                                                    "admin/users/$id",
                                                    buildJsonObject {
                                                        put("name", newName.trim())
                                                        if (newEmail.isBlank()) put("email", JsonNull) else put("email", newEmail.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Updated $newName."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Update failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        onToggleActive = {
                                            scope.launch {
                                                repo.patch(
                                                    "admin/users/$id",
                                                    buildJsonObject { put("active", !active) },
                                                ).fold(
                                                    {
                                                        banner = if (active) "$staffName disabled." else "$staffName re-enabled."
                                                        bannerError = false
                                                        remote.reload()
                                                    },
                                                    { banner = it.message ?: "Could not update status."; bannerError = true },
                                                )
                                            }
                                        },
                                    )
                                }
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

@Composable
private fun StaffInlineEditor(
    initialName: String,
    initialEmail: String,
    active: Boolean,
    baseRole: String?,
    grantedRoles: List<String>,
    onSave: (String, String) -> Unit,
    onToggleActive: () -> Unit,
) {
    var editName by remember(initialName) { mutableStateOf(initialName) }
    var editEmail by remember(initialEmail) { mutableStateOf(initialEmail) }

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
        baseRole?.let { MdKeyValue("Base portal role", humanizeKey(it)) }
        if (grantedRoles.isNotEmpty()) {
            MdKeyValue("Assigned hospital roles", grantedRoles.joinToString(", "))
        }
        MdField("Full name", editName, { editName = it })
        MdField("Email", editEmail, { editEmail = it }, placeholder = "optional")
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
            MdPrimaryButton(
                "Save changes",
                onClick = { onSave(editName, editEmail) },
                enabled = editName.trim().isNotEmpty(),
                modifier = Modifier.weight(1f),
            )
            MdConfirmButton(
                text = if (active) "Disable" else "Enable",
                confirmTitle = if (active) "Disable $initialName?" else "Re-enable $initialName?",
                confirmBody = if (active) {
                    "They will not be able to sign in until re-enabled."
                } else {
                    "They will be able to sign in again with their assigned permissions."
                },
                onConfirm = onToggleActive,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

/**
 * Feature flags for this organisation.
 *
 * The endpoint replaces the whole map, so the screen sends every flag back —
 * sending only the one that changed would silently clear the rest.
 */
@Composable
fun FeatureFlagsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("flags") { repo.get("admin/feature-flags") }
    val edits = remember { mutableStateMapOf<String, Boolean>() }
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }

    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val flags = (remote.data.at("flags") ?: remote.data).jobj()
        val entries = flags?.entries
            ?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.content?.let { c -> k to (c == "true") } }
            .orEmpty()

        MdScreen {
            note?.let { MdBanner(it, if (failed) MdTone.Danger else MdTone.Success, onDismiss = { note = null }) }
            MdCard {
                MdCardHeader("Feature flags", badge = { MdBadge("${entries.size}") })
                if (entries.isEmpty()) {
                    MdEmptyState("No flags set", "Flags created on the web appear here.")
                } else {
                    entries.forEach { (key, serverValue) ->
                        val value = edits[key] ?: serverValue
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s4, vertical = CcSpace.s2),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                humanizeKey(key),
                                fontSize = CcType.base,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(1f),
                            )
                            Switch(checked = value, onCheckedChange = { edits[key] = it })
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }
            if (edits.isNotEmpty()) {
                MdPrimaryButton(
                    "Save ${edits.size} change${if (edits.size == 1) "" else "s"}",
                    onClick = {
                        scope.launch {
                            val merged = buildJsonObject {
                                put("flags", buildJsonObject {
                                    entries.forEach { (k, v) -> put(k, edits[k] ?: v) }
                                })
                            }
                            repo.put("admin/feature-flags", merged).fold(
                                { note = "Flags saved."; failed = false; edits.clear() },
                                { note = it.message; failed = true },
                            )
                            remote.reload()
                        }
                    },
                    Modifier.fillMaxWidth(),
                )
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
