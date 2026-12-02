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
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/* ── Roles & permissions ───────────────────────────────────────────────────── */

private val ROLES_TABS = listOf("staff_access", "roles")

@Composable
fun RolesPermissionsScreen(repo: DynamicRepository) {
    val rolesRemote = rememberRemote("admin-roles") { repo.get("admin/roles") }
    val staffRemote = rememberRemote("admin-roles-staff") { repo.get("admin/staff") }
    val permsRemote = rememberRemote("admin-permissions") { repo.get("admin/permissions") }
    val scope = rememberCoroutineScope()

    var tab by remember { mutableStateOf("staff_access") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    // Staff access state
    var selectedUserId by remember { mutableStateOf<String?>(null) }
    var grantRoleId by remember { mutableStateOf<String?>(null) }
    var grantReason by remember { mutableStateOf("") }

    // Custom role creation state
    var newRoleName by remember { mutableStateOf("") }
    var newRoleDesc by remember { mutableStateOf("") }
    var permSearch by remember { mutableStateOf("") }
    val pickedPerms = remember { mutableStateListOf<String>() }
    var roleSearch by remember { mutableStateOf("") }

    val allRoles = rolesRemote.data.findRows().filterIsInstance<JsonObject>()
    val grantableRoles = remember(allRoles) {
        allRoles.filter { r ->
            val slug = r.firstText("slug") ?: ""
            !slug.startsWith("legacy_") && slug != "system_owner" && r.bool("active") != false
        }
    }
    val staffRows = staffRemote.data.findRows().filterIsInstance<JsonObject>()
    val activeUserId = selectedUserId ?: staffRows.firstOrNull()?.firstText("id")

    val userGrantsRemote = rememberRemote(activeUserId ?: "none") {
        val uid = activeUserId
        if (uid == null) Result.success(buildJsonObject {}) else repo.get("admin/users/$uid/roles")
    }
    val userPermsRemote = rememberRemote("perms-${activeUserId ?: "none"}") {
        val uid = activeUserId
        if (uid == null) Result.success(buildJsonObject {}) else repo.get("admin/users/$uid/permissions")
    }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdChips(
            options = ROLES_TABS,
            selected = tab,
            onSelect = { tab = it },
            labels = { if (it == "staff_access") "Staff access" else "Role definitions" },
        )

        if (tab == "staff_access") {
            MdPageState(staffRemote.loading || rolesRemote.loading, staffRemote.error ?: rolesRemote.error, onRetry = {
                staffRemote.reload(); rolesRemote.reload()
            }) {
                if (staffRows.isEmpty()) {
                    MdEmptyState("No staff yet", "Create hospital staff first, then assign or revoke roles here.")
                } else {
                    MdCard {
                        MdCardHeader("Select staff member", badge = { MdBadge("${staffRows.size}") })
                        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                            MdChips(
                                options = staffRows.mapNotNull { it.firstText("id") },
                                selected = activeUserId,
                                onSelect = { selectedUserId = it },
                                labels = { uid ->
                                    val u = staffRows.firstOrNull { it.firstText("id") == uid }
                                    u?.firstText("name") ?: uid
                                },
                            )
                            val effectiveCount = userPermsRemote.data.at("permissions").list().size
                            val selectedStaff = staffRows.firstOrNull { it.firstText("id") == activeUserId }
                            if (selectedStaff != null) {
                                Text(
                                    "${selectedStaff.firstText("name") ?: "Staff"} · ${selectedStaff.firstText("phone") ?: ""} · $effectiveCount effective permissions",
                                    fontSize = CcType.sm,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }

                    MdCard {
                        MdCardHeader("Grant role")
                        Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                            val chosenRoleId = grantRoleId ?: grantableRoles.firstOrNull()?.firstText("id")
                            MdChips(
                                options = grantableRoles.mapNotNull { it.firstText("id") },
                                selected = chosenRoleId,
                                onSelect = { grantRoleId = it },
                                labels = { rid -> grantableRoles.firstOrNull { it.firstText("id") == rid }?.firstText("name") ?: rid },
                            )
                            MdField("Reason (optional)", grantReason, { grantReason = it }, placeholder = "e.g. Night shift ICU coverage")
                            MdPrimaryButton(
                                "Assign role",
                                onClick = {
                                    val uid = activeUserId ?: return@MdPrimaryButton
                                    val rid = chosenRoleId ?: return@MdPrimaryButton
                                    scope.launch {
                                        repo.post(
                                            "admin/users/$uid/roles",
                                            buildJsonObject {
                                                put("roleId", rid)
                                                if (grantReason.isNotBlank()) put("reason", grantReason.trim())
                                            },
                                        ).fold(
                                            {
                                                grantReason = ""
                                                banner = "Role assigned."
                                                bannerError = false
                                                userGrantsRemote.reload()
                                                userPermsRemote.reload()
                                                staffRemote.reload()
                                            },
                                            { banner = it.message ?: "Could not assign role."; bannerError = true },
                                        )
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                                enabled = activeUserId != null && chosenRoleId != null,
                            )
                        }
                    }

                    MdPageState(userGrantsRemote.loading, userGrantsRemote.error, onRetry = userGrantsRemote.reload) {
                        val grants = userGrantsRemote.data.at("grants").list().filterIsInstance<JsonObject>()
                        MdCard {
                            MdCardHeader("Active grants", badge = { MdBadge("${grants.size}") })
                            if (grants.isEmpty()) {
                                MdEmptyState("No extra role grants", "This staff member currently uses only their base portal role.")
                            } else {
                                grants.forEach { g ->
                                    val grantId = g.firstText("id")
                                    val roleName = g.firstText("role.name", "roleName") ?: "Role"
                                    val expired = g.bool("expired") == true
                                    MdRow(
                                        title = roleName,
                                        subtitle = listOfNotNull(
                                            g.firstText("ward.name")?.let { "Ward: $it" },
                                            g.firstText("department.name")?.let { "Dept: $it" },
                                            g.firstText("reason"),
                                        ).joinToString(" · ").ifBlank { "Facility-wide" },
                                        meta = g.firstText("createdAt"),
                                        badge = { MdBadge(if (expired) "Expired" else "Active", if (expired) MdTone.Neutral else MdTone.Success) },
                                        detail = {
                                            if (grantId != null && activeUserId != null) {
                                                MdConfirmButton(
                                                    text = "Revoke role",
                                                    confirmTitle = "Revoke $roleName?",
                                                    confirmBody = "This removes the role's permissions from this staff member immediately.",
                                                    onConfirm = {
                                                        scope.launch {
                                                            repo.delete("admin/users/$activeUserId/roles/$grantId").fold(
                                                                {
                                                                    banner = "Revoked $roleName."
                                                                    bannerError = false
                                                                    userGrantsRemote.reload()
                                                                    userPermsRemote.reload()
                                                                    staffRemote.reload()
                                                                },
                                                                { banner = it.message ?: "Could not revoke role."; bannerError = true },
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
                }
            }
        } else {
            MdCard {
                MdCardHeader("Create custom hospital role")
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    MdField("Role name", newRoleName, { newRoleName = it }, placeholder = "e.g. Night Supervisor")
                    MdField("Description (optional)", newRoleDesc, { newRoleDesc = it })
                    MdSearchField(permSearch, { permSearch = it }, placeholder = "Filter permissions (e.g. theatre, billing)")
                    val allPerms = permsRemote.data.findRows().filterIsInstance<JsonObject>()
                    val q = permSearch.trim().lowercase()
                    val filteredPerms = allPerms
                        .filter { p ->
                            val key = p.firstText("key") ?: ""
                            !key.startsWith("platform:") && (q.isEmpty() || key.lowercase().contains(q) || (p.firstText("label") ?: "").lowercase().contains(q))
                        }
                        .take(25)
                    Text(
                        "Selected permissions: ${pickedPerms.size}" + if (allPerms.size > 25 && q.isEmpty()) " (type to filter all ${allPerms.size})" else "",
                        fontSize = CcType.xs,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    filteredPerms.forEach { p ->
                        val key = p.firstText("key") ?: return@forEach
                        val checked = key in pickedPerms
                        Row(
                            Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(
                                checked = checked,
                                onCheckedChange = { on -> if (on) pickedPerms.add(key) else pickedPerms.remove(key) },
                            )
                            Column(Modifier.weight(1f)) {
                                Text(p.firstText("label") ?: key, fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurface)
                                Text(key, fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    MdPrimaryButton(
                        "Create role",
                        onClick = {
                            scope.launch {
                                repo.post(
                                    "admin/roles",
                                    buildJsonObject {
                                        put("name", newRoleName.trim())
                                        if (newRoleDesc.isNotBlank()) put("description", newRoleDesc.trim())
                                        put("permissions", buildJsonArray { pickedPerms.forEach { add(it) } })
                                    },
                                ).fold(
                                    {
                                        newRoleName = ""; newRoleDesc = ""; pickedPerms.clear()
                                        banner = "Custom role created."
                                        bannerError = false
                                        rolesRemote.reload()
                                    },
                                    { banner = it.message ?: "Could not create role."; bannerError = true },
                                )
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = newRoleName.trim().length >= 2 && pickedPerms.isNotEmpty(),
                    )
                }
            }

            MdPageState(rolesRemote.loading, rolesRemote.error, onRetry = rolesRemote.reload) {
                val q = roleSearch.trim().lowercase()
                val visibleRoles = allRoles.filter { r ->
                    val slug = r.firstText("slug") ?: ""
                    !slug.startsWith("legacy_") && (q.isEmpty() || (r.firstText("name") ?: "").lowercase().contains(q))
                }
                MdCard {
                    MdCardHeader("Roles", badge = { MdBadge("${visibleRoles.size}") })
                    Column(Modifier.padding(horizontal = CcSpace.s4, vertical = CcSpace.s3)) {
                        MdSearchField(roleSearch, { roleSearch = it }, placeholder = "Search roles")
                    }
                    visibleRoles.forEach { r ->
                        val id = r.firstText("id")
                        val editable = r.bool("editable") == true
                        val holders = r.int("holders") ?: 0
                        val permCount = r.int("permissions") ?: 0
                        MdRow(
                            title = r.firstText("name") ?: "Role",
                            subtitle = r.firstText("description"),
                            meta = "$permCount permissions · $holders holders",
                            badge = { MdBadge(if (editable) "Custom" else "Preset", if (editable) MdTone.Info else MdTone.Neutral) },
                            detail = if (editable && id != null) {
                                {
                                    MdConfirmButton(
                                        text = "Delete custom role",
                                        confirmTitle = "Delete ${r.firstText("name") ?: "role"}?",
                                        confirmBody = "Only roles with zero holders can be deleted.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.delete("admin/roles/$id").fold(
                                                    { banner = "Role deleted."; bannerError = false; rolesRemote.reload() },
                                                    { banner = it.message ?: "Could not delete role."; bannerError = true },
                                                )
                                            }
                                        },
                                    )
                                }
                            } else {
                                null
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Hospital settings ─────────────────────────────────────────────────────── */

@Composable
fun HospitalSettingsScreen(repo: DynamicRepository) {
    val orgRemote = rememberRemote("admin-org") { repo.get("admin/organization") }
    val settingsRemote = rememberRemote("admin-settings") { repo.get("admin/settings") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var supportPhone by remember { mutableStateOf("") }
    var timezone by remember { mutableStateOf("Asia/Dhaka") }
    var creditLimit by remember { mutableStateOf("") }
    var discountLimit by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    LaunchedEffect(orgRemote.data) {
        val org = orgRemote.data ?: return@LaunchedEffect
        name = org.firstText("name") ?: ""
        supportPhone = org.firstText("supportPhone") ?: ""
        timezone = org.firstText("timezone") ?: "Asia/Dhaka"
    }

    LaunchedEffect(settingsRemote.data) {
        val billing = settingsRemote.data.at("settings.billing")
        creditLimit = billing.int("creditApprovalAboveBdt")?.toString() ?: ""
        discountLimit = billing.int("discountLimitPercent")?.toString() ?: ""
    }

    MdScreen {
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdPageState(orgRemote.loading, orgRemote.error, onRetry = { orgRemote.reload(); settingsRemote.reload() }) {
            val org = orgRemote.data
            if (org != null) {
                val stats = listOf(
                    "Users" to (org.firstText("counts.users") ?: "0"),
                    "Patients" to (org.firstText("counts.patients") ?: "0"),
                    "Chambers" to (org.firstText("counts.chambers") ?: "0"),
                )
                MdStatGrid(stats, perRow = 3)

                MdCard {
                    MdCardHeader(
                        "Hospital profile",
                        badge = org.firstText("slug")?.let { slug -> { MdBadge(slug) } },
                    )
                    Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                        MdField("Hospital name", name, { name = it })
                        MdField("Support phone", supportPhone, { supportPhone = it })
                        MdField("Timezone", timezone, { timezone = it }, placeholder = "Asia/Dhaka")
                        MdPrimaryButton(
                            "Save hospital profile",
                            onClick = {
                                scope.launch {
                                    repo.patch(
                                        "admin/organization",
                                        buildJsonObject {
                                            put("name", name.trim())
                                            put("supportPhone", supportPhone.trim())
                                            put("timezone", timezone.trim())
                                        },
                                    ).fold(
                                        { banner = "Hospital profile saved."; bannerError = false; orgRemote.reload() },
                                        { banner = it.message ?: "Save failed."; bannerError = true },
                                    )
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            enabled = name.trim().isNotEmpty() && timezone.trim().isNotEmpty(),
                        )
                    }
                }

                MdCard {
                    MdCardHeader("Billing policy")
                    Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                        Text(
                            "Leave blank for no limit. Credit notes or discounts above these thresholds require approval.",
                            fontSize = CcType.xs,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        MdField("Credit approval above (BDT)", creditLimit, { creditLimit = it }, placeholder = "no limit", numeric = true)
                        MdField("Discount limit (%)", discountLimit, { discountLimit = it }, placeholder = "no limit", numeric = true)
                        val validPolicy = (creditLimit.isBlank() || creditLimit.trim().toIntOrNull() != null) &&
                            (discountLimit.isBlank() || (discountLimit.trim().toIntOrNull()?.let { it in 0..100 } == true))
                        MdPrimaryButton(
                            "Save billing policy",
                            onClick = {
                                scope.launch {
                                    val cVal = creditLimit.trim().toIntOrNull()
                                    val dVal = discountLimit.trim().toIntOrNull()
                                    repo.put(
                                        "admin/settings",
                                        buildJsonObject {
                                            put("settings", buildJsonObject {
                                                put("billing", buildJsonObject {
                                                    if (cVal == null) put("creditApprovalAboveBdt", JsonNull) else put("creditApprovalAboveBdt", cVal)
                                                    if (dVal == null) put("discountLimitPercent", JsonNull) else put("discountLimitPercent", dVal)
                                                })
                                            })
                                        },
                                    ).fold(
                                        { banner = "Billing policy saved."; bannerError = false; settingsRemote.reload() },
                                        { banner = it.message ?: "Save failed."; bannerError = true },
                                    )
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            enabled = validPolicy,
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Branches ──────────────────────────────────────────────────────────────── */

@Composable
fun BranchesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("branches") { repo.get("branches") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val createBranch = rememberAction(onDone = remote.reload) {
        repo.post(
            "branches",
            buildJsonObject {
                put("name", name.trim())
                if (code.isNotBlank()) put("code", code.trim())
                if (address.isNotBlank()) put("address", address.trim())
            },
        ).map {
            name = ""; code = ""; address = ""
            "Branch created."
        }
    }

    MdScreen {
        createBranch.message?.let { MdBanner(it, if (createBranch.failed) MdTone.Danger else MdTone.Success, onDismiss = createBranch.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Add branch")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Branch name", name, { name = it }, placeholder = "e.g. Dhanmondi Unit")
                MdField("Short code (optional)", code, { code = it }, placeholder = "DHN")
                MdField("Address (optional)", address, { address = it })
                MdPrimaryButton(
                    "Add branch",
                    createBranch.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().isNotEmpty(),
                    loading = createBranch.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows(collection = "branches").filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Branches", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No branches yet", "Add your first hospital branch above.")
                } else {
                    rows.forEach { b ->
                        val id = b.firstText("id")
                        val bName = b.firstText("name") ?: "Branch"
                        val bCode = b.firstText("code")
                        val bAddress = b.firstText("address")
                        val isDefault = b.bool("isDefault") == true
                        val active = b.bool("active") != false
                        MdRow(
                            title = bName,
                            subtitle = listOfNotNull(bCode, bAddress).joinToString(" · ").ifBlank { null },
                            badge = {
                                if (isDefault) MdBadge("Default", MdTone.Info)
                                else MdBadge(if (active) "Active" else "Closed", if (active) MdTone.Success else MdTone.Neutral)
                            },
                            detail = {
                                if (id != null) {
                                    BranchInlineEditor(
                                        initialName = bName,
                                        initialCode = bCode ?: "",
                                        initialAddress = bAddress ?: "",
                                        isDefault = isDefault,
                                        active = active,
                                        onSave = { n, c, a ->
                                            scope.launch {
                                                repo.patch(
                                                    "branches/$id",
                                                    buildJsonObject {
                                                        put("name", n.trim())
                                                        if (c.isBlank()) put("code", JsonNull) else put("code", c.trim())
                                                        if (a.isBlank()) put("address", JsonNull) else put("address", a.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Updated $n."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Update failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        onMakeDefault = {
                                            scope.launch {
                                                repo.patch("branches/$id", buildJsonObject { put("isDefault", true) }).fold(
                                                    { banner = "$bName is now the default branch."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not set default."; bannerError = true },
                                                )
                                            }
                                        },
                                        onToggleActive = {
                                            scope.launch {
                                                repo.patch("branches/$id", buildJsonObject { put("active", !active) }).fold(
                                                    { banner = if (active) "$bName closed." else "$bName reopened."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not update branch."; bannerError = true },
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
private fun BranchInlineEditor(
    initialName: String,
    initialCode: String,
    initialAddress: String,
    isDefault: Boolean,
    active: Boolean,
    onSave: (String, String, String) -> Unit,
    onMakeDefault: () -> Unit,
    onToggleActive: () -> Unit,
) {
    var editName by remember(initialName) { mutableStateOf(initialName) }
    var editCode by remember(initialCode) { mutableStateOf(initialCode) }
    var editAddress by remember(initialAddress) { mutableStateOf(initialAddress) }

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
        MdField("Name", editName, { editName = it })
        MdField("Code", editCode, { editCode = it })
        MdField("Address", editAddress, { editAddress = it })
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
            MdPrimaryButton("Save", { onSave(editName, editCode, editAddress) }, Modifier.weight(1f), enabled = editName.trim().isNotEmpty())
            if (!isDefault && active) {
                MdGhostButton("Make default", onMakeDefault, Modifier.weight(1f))
            }
        }
        if (!isDefault) {
            MdConfirmButton(
                text = if (active) "Close branch" else "Reopen branch",
                confirmTitle = if (active) "Close $initialName?" else "Reopen $initialName?",
                confirmBody = if (active) "Closed branches cannot receive new assignments." else "Reopening makes this branch active again.",
                onConfirm = onToggleActive,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/* ── Chambers ──────────────────────────────────────────────────────────────── */

@Composable
fun ChambersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("admin-chambers") { repo.get("admin/chambers") }
    val doctorsRemote = rememberRemote("admin-chambers-docs") { repo.get("admin/doctors") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var schedule by remember { mutableStateOf("") }
    var doctorId by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val doctors = doctorsRemote.data.findRows().filterIsInstance<JsonObject>()

    val createChamber = rememberAction(onDone = remote.reload) {
        repo.post(
            "admin/chambers",
            buildJsonObject {
                put("name", name.trim())
                put("city", city.trim())
                put("address", address.trim())
                put("schedule", schedule.trim())
                if (doctorId.isNotBlank()) put("doctorId", doctorId)
            },
        ).map {
            name = ""; city = ""; address = ""; schedule = ""; doctorId = ""
            "Chamber created."
        }
    }

    MdScreen {
        createChamber.message?.let { MdBanner(it, if (createChamber.failed) MdTone.Danger else MdTone.Success, onDismiss = createChamber.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Add chamber")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Chamber name", name, { name = it }, placeholder = "Room 302 · Cardiology")
                MdField("City", city, { city = it }, placeholder = "Dhaka")
                MdField("Address", address, { address = it }, placeholder = "Floor 3, Main Building")
                MdField("Schedule", schedule, { schedule = it }, placeholder = "Sat–Thu 5:00 PM – 9:00 PM")
                if (doctors.isNotEmpty()) {
                    Text("Doctor (optional)", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(
                        options = listOf("") + doctors.mapNotNull { it.firstText("id") },
                        selected = doctorId,
                        onSelect = { doctorId = it },
                        labels = { did -> if (did.isEmpty()) "Unassigned" else doctors.firstOrNull { it.firstText("id") == did }?.firstText("name") ?: did },
                    )
                }
                MdPrimaryButton(
                    "Add chamber",
                    createChamber.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.isNotBlank() && city.isNotBlank() && address.isNotBlank() && schedule.isNotBlank(),
                    loading = createChamber.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Chambers", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No chambers configured")
                } else {
                    rows.forEach { c ->
                        val id = c.firstText("id")
                        val cName = c.firstText("name") ?: "Chamber"
                        val cCity = c.firstText("city") ?: ""
                        val cAddress = c.firstText("address") ?: ""
                        val cSchedule = c.firstText("schedule") ?: ""
                        val cDoctor = c.firstText("doctorName")
                        MdRow(
                            title = cName,
                            subtitle = listOfNotNull(cAddress.ifBlank { null }, cCity.ifBlank { null }).joinToString(", ").ifBlank { null },
                            meta = listOfNotNull(cSchedule.ifBlank { null }, cDoctor?.let { "Dr: $it" }).joinToString(" · ").ifBlank { null },
                            detail = {
                                if (id != null) {
                                    ChamberInlineEditor(
                                        initialName = cName,
                                        initialCity = cCity,
                                        initialAddress = cAddress,
                                        initialSchedule = cSchedule,
                                        onSave = { n, ci, ad, sc ->
                                            scope.launch {
                                                repo.patch(
                                                    "admin/chambers/$id",
                                                    buildJsonObject {
                                                        put("name", n.trim())
                                                        put("city", ci.trim())
                                                        put("address", ad.trim())
                                                        put("schedule", sc.trim())
                                                    },
                                                ).fold(
                                                    { banner = "Updated $n."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Update failed."; bannerError = true },
                                                )
                                            }
                                        },
                                        onDelete = {
                                            scope.launch {
                                                repo.delete("admin/chambers/$id").fold(
                                                    { banner = "Deleted $cName."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Delete failed."; bannerError = true },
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
private fun ChamberInlineEditor(
    initialName: String,
    initialCity: String,
    initialAddress: String,
    initialSchedule: String,
    onSave: (String, String, String, String) -> Unit,
    onDelete: () -> Unit,
) {
    var editName by remember(initialName) { mutableStateOf(initialName) }
    var editCity by remember(initialCity) { mutableStateOf(initialCity) }
    var editAddress by remember(initialAddress) { mutableStateOf(initialAddress) }
    var editSchedule by remember(initialSchedule) { mutableStateOf(initialSchedule) }

    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
        MdField("Name", editName, { editName = it })
        MdField("City", editCity, { editCity = it })
        MdField("Address", editAddress, { editAddress = it })
        MdField("Schedule", editSchedule, { editSchedule = it })
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
            MdPrimaryButton(
                "Save",
                { onSave(editName, editCity, editAddress, editSchedule) },
                Modifier.weight(1f),
                enabled = editName.isNotBlank() && editCity.isNotBlank() && editAddress.isNotBlank() && editSchedule.isNotBlank(),
            )
            MdConfirmButton(
                text = "Delete",
                confirmTitle = "Delete $initialName?",
                confirmBody = "This permanently removes the chamber.",
                onConfirm = onDelete,
                modifier = Modifier.weight(1f),
            )
        }
    }
}
