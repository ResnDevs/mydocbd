package com.mydocbd.feature.patient

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/* ── Patient Messages (view clinic thread + send message) ──────────────────── */

@Composable
fun PatientMessagesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-messages") { repo.get("me/messages") }
    var text by remember { mutableStateOf("") }

    val send = rememberAction(onDone = remote.reload) {
        repo.post("me/messages", buildJsonObject { put("body", text.trim()) }).map {
            text = ""
            "Message sent to your clinic."
        }
    }

    MdScreen {
        send.message?.let { MdBanner(it, if (send.failed) MdTone.Danger else MdTone.Success, onDismiss = send.clear) }

        MdCard {
            MdCardHeader("Message your doctor / clinic")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Your message", text, { text = it }, lines = 3, placeholder = "Ask a follow-up question or share an update")
                MdPrimaryButton(
                    "Send message",
                    send.run,
                    Modifier.fillMaxWidth(),
                    enabled = text.trim().isNotEmpty(),
                    loading = send.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val msgs = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Conversation", badge = { MdBadge("${msgs.size}") })
                if (msgs.isEmpty()) {
                    MdEmptyState("No messages yet", "Messages between you and your clinic appear here.")
                } else {
                    msgs.forEach { m ->
                        val mine = m.bool("mine") == true
                        MdRow(
                            title = m.firstText("body") ?: "",
                            subtitle = m.firstText("senderName") ?: "",
                            meta = m.firstText("at"),
                            badge = { MdBadge(if (mine) "You" else humanizeKey(m.firstText("senderRole") ?: "clinic"), if (mine) MdTone.Info else MdTone.Success) },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Medication Reminders (add + mark taken + toggle + delete) ─────────────── */

private val REMINDER_SLOTS = listOf("08:00", "13:00", "20:00", "22:00")

@Composable
fun PatientRemindersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-reminders") { repo.get("me/reminders") }
    val scope = rememberCoroutineScope()

    var medName by remember { mutableStateOf("") }
    var dosage by remember { mutableStateOf("") }
    var timeSlot by remember { mutableStateOf("08:00") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val addReminder = rememberAction(onDone = remote.reload) {
        repo.post(
            "me/reminders",
            buildJsonObject {
                put("medicineName", medName.trim())
                if (dosage.isNotBlank()) put("dosage", dosage.trim())
                put("times", buildJsonArray { add(timeSlot) })
            },
        ).map {
            medName = ""; dosage = ""
            "Reminder added."
        }
    }

    MdScreen {
        addReminder.message?.let { MdBanner(it, if (addReminder.failed) MdTone.Danger else MdTone.Success, onDismiss = addReminder.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Add medicine reminder")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Medicine name", medName, { medName = it }, placeholder = "e.g. Napa 500mg")
                MdField("Dosage (optional)", dosage, { dosage = it }, placeholder = "1 tablet after meal")
                Text("Reminder time", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(REMINDER_SLOTS, timeSlot, { timeSlot = it })
                MdPrimaryButton(
                    "Save reminder",
                    addReminder.run,
                    Modifier.fillMaxWidth(),
                    enabled = medName.trim().isNotEmpty(),
                    loading = addReminder.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("My reminders", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No reminders set")
                } else {
                    rows.forEach { r ->
                        val id = r.firstText("id")
                        val active = r.bool("active") != false
                        val times = r.at("times").list().mapNotNull { it.asText() }
                        val taken = r.at("takenTodaySlots").list().mapNotNull { it.asText() }
                        MdRow(
                            title = r.firstText("medicineName") ?: "Reminder",
                            subtitle = listOfNotNull(r.firstText("dosage"), times.joinToString(", ").ifBlank { null }).joinToString(" · "),
                            meta = if (taken.isNotEmpty()) "Taken today: ${taken.joinToString(", ")}" else null,
                            badge = { MdBadge(if (active) "Active" else "Paused", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = {
                                if (id != null) {
                                    Column(verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                                        MdPrimaryButton(
                                            "Mark taken today",
                                            onClick = {
                                                scope.launch {
                                                    val body = buildJsonObject { times.firstOrNull()?.let { put("scheduled", it) } }
                                                    repo.post("me/reminders/$id/taken", body).fold(
                                                        { banner = "Dose logged for today."; bannerError = false; remote.reload() },
                                                        { banner = it.message ?: "Could not log dose."; bannerError = true },
                                                    )
                                                }
                                            },
                                            modifier = Modifier.fillMaxWidth(),
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2), modifier = Modifier.fillMaxWidth()) {
                                            MdGhostButton(
                                                if (active) "Pause" else "Resume",
                                                onClick = {
                                                    scope.launch {
                                                        repo.patch("me/reminders/$id", buildJsonObject { put("active", !active) }).fold(
                                                            { banner = if (active) "Reminder paused." else "Reminder resumed."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Update failed."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                            MdConfirmButton(
                                                text = "Delete",
                                                confirmTitle = "Delete reminder?",
                                                confirmBody = "Removes this reminder permanently.",
                                                onConfirm = {
                                                    scope.launch {
                                                        repo.delete("me/reminders/$id").fold(
                                                            { banner = "Reminder deleted."; bannerError = false; remote.reload() },
                                                            { banner = it.message ?: "Delete failed."; bannerError = true },
                                                        )
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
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

/* ── Prescription Refill Requests (request refill + track status) ──────────── */

@Composable
fun PatientRefillsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-refills") { repo.get("me/refills") }
    var note by remember { mutableStateOf("") }

    val requestRefill = rememberAction(onDone = remote.reload) {
        repo.post(
            "me/refills",
            buildJsonObject {
                if (note.isNotBlank()) put("note", note.trim())
            },
        ).map {
            note = ""
            "Refill request sent to your doctor."
        }
    }

    MdScreen {
        requestRefill.message?.let { MdBanner(it, if (requestRefill.failed) MdTone.Danger else MdTone.Success, onDismiss = requestRefill.clear) }

        MdCard {
            MdCardHeader("Request prescription refill")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Medicines / note", note, { note = it }, lines = 2, placeholder = "e.g. Monthly BP & diabetes medicines running low")
                MdPrimaryButton(
                    "Request refill",
                    requestRefill.run,
                    Modifier.fillMaxWidth(),
                    enabled = note.trim().isNotEmpty(),
                    loading = requestRefill.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("My refill requests", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No refill requested")
                } else {
                    rows.forEach { r ->
                        val status = r.firstText("status") ?: "pending"
                        MdRow(
                            title = r.firstText("note") ?: "Prescription refill",
                            subtitle = r.firstText("createdAt"),
                            meta = r.firstText("resolvedAt")?.let { "Resolved $it" },
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Child EPI Vaccinations (generate 14-dose schedule + mark given) ───────── */

@Composable
fun PatientVaccinationsScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-vaccines") { repo.get("me/vaccinations") }
    val scope = rememberCoroutineScope()

    var childName by remember { mutableStateOf("") }
    var childDob by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val createSchedule = rememberAction(onDone = remote.reload) {
        repo.post(
            "me/vaccinations/schedule",
            buildJsonObject {
                put("childName", childName.trim())
                put("childDob", childDob.trim())
            },
        ).map {
            childName = ""; childDob = ""
            "14-dose Bangladesh EPI schedule generated."
        }
    }

    MdScreen {
        createSchedule.message?.let { MdBanner(it, if (createSchedule.failed) MdTone.Danger else MdTone.Success, onDismiss = createSchedule.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Add child EPI vaccine schedule")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Child's name", childName, { childName = it })
                MdField("Date of birth (YYYY-MM-DD)", childDob, { childDob = it }, placeholder = "2026-01-15")
                MdPrimaryButton(
                    "Generate EPI schedule",
                    createSchedule.run,
                    Modifier.fillMaxWidth(),
                    enabled = childName.trim().isNotEmpty() && childDob.trim().length == 10,
                    loading = createSchedule.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Vaccination schedule", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("Nothing recorded", "Add a child's date of birth above to generate the Bangladesh EPI schedule.")
                } else {
                    rows.forEach { v ->
                        val id = v.firstText("id")
                        val status = v.firstText("status") ?: "due"
                        val done = status == "done"
                        MdRow(
                            title = "${v.firstText("vaccine") ?: "Vaccine"} · ${v.firstText("childName") ?: ""}",
                            subtitle = if (done) "Given ${v.firstText("givenAt") ?: ""}" else "Due ${v.firstText("dueAt") ?: ""}",
                            badge = {
                                MdBadge(
                                    humanizeKey(status),
                                    when (status) {
                                        "done" -> MdTone.Success
                                        "overdue" -> MdTone.Danger
                                        else -> MdTone.Warning
                                    },
                                )
                            },
                            detail = {
                                if (!done && id != null) {
                                    MdConfirmButton(
                                        text = "Mark dose given",
                                        confirmTitle = "Mark ${v.firstText("vaccine") ?: "dose"} given?",
                                        confirmBody = "Records that this vaccine dose has been completed.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.patch("vaccinations/$id", buildJsonObject { put("given", true) }).fold(
                                                    { banner = "Vaccination marked given."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not update."; bannerError = true },
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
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

/* ── Patient Lab Orders (request lab tests + track status) ─────────────────── */

@Composable
fun PatientLabOrdersScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-lab-orders") { repo.get("me/lab-orders") }
    var testsInput by remember { mutableStateOf("") }
    var homeCollection by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }

    val orderLabs = rememberAction(onDone = remote.reload) {
        val list = testsInput.split(",", "\n").map { it.trim() }.filter { it.isNotEmpty() }
        if (list.isEmpty()) return@rememberAction Result.failure(IllegalArgumentException("Enter at least one test name."))
        repo.post(
            "me/lab-orders",
            buildJsonObject {
                put("tests", buildJsonArray { list.forEach { add(it) } })
                put("homeCollection", homeCollection)
                if (note.isNotBlank()) put("note", note.trim())
            },
        ).map {
            testsInput = ""; note = ""; homeCollection = false
            "Lab test request submitted."
        }
    }

    MdScreen {
        orderLabs.message?.let { MdBanner(it, if (orderLabs.failed) MdTone.Danger else MdTone.Success, onDismiss = orderLabs.clear) }

        MdCard {
            MdCardHeader("Request lab tests")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Tests (comma-separated)", testsInput, { testsInput = it }, placeholder = "CBC, RBS, Lipid Profile")
                MdField("Note / address for home collection", note, { note = it })
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Request home sample collection", fontSize = CcType.sm)
                    Switch(checked = homeCollection, onCheckedChange = { homeCollection = it })
                }
                MdPrimaryButton(
                    "Submit lab request",
                    orderLabs.run,
                    Modifier.fillMaxWidth(),
                    enabled = testsInput.trim().isNotEmpty(),
                    loading = orderLabs.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("My lab orders", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("No lab orders")
                } else {
                    rows.forEach { o ->
                        val status = o.firstText("status") ?: "requested"
                        val tests = o.at("tests").list().mapNotNull { it.asText() }.joinToString(", ")
                        MdRow(
                            title = tests.ifBlank { "Lab order" },
                            subtitle = listOfNotNull(if (o.bool("homeCollection") == true) "Home collection" else null, o.firstText("note")).joinToString(" · "),
                            meta = o.firstText("createdAt"),
                            badge = { MdBadge(humanizeKey(status), toneFor(status)) },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(CcSpace.s8))
    }
}

/* ── Family Members (add + remove) ─────────────────────────────────────────── */

private val FAMILY_RELATIONS = listOf("Spouse", "Child", "Parent", "Sibling", "Other")

@Composable
fun PatientFamilyScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-family") { repo.get("me/family") }
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var relation by remember { mutableStateOf("Spouse") }
    var ageStr by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var isEmergency by remember { mutableStateOf(false) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val addMember = rememberAction(onDone = remote.reload) {
        repo.post(
            "me/family",
            buildJsonObject {
                put("name", name.trim())
                put("relation", relation)
                ageStr.trim().toIntOrNull()?.let { put("age", it) }
                if (phone.trim().length >= 6) put("phone", phone.trim())
                put("isEmergency", isEmergency)
            },
        ).map {
            name = ""; ageStr = ""; phone = ""; isEmergency = false
            "Family member added."
        }
    }

    MdScreen {
        addMember.message?.let { MdBanner(it, if (addMember.failed) MdTone.Danger else MdTone.Success, onDismiss = addMember.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        MdCard {
            MdCardHeader("Link family member")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                MdField("Full name", name, { name = it })
                Text("Relation", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(FAMILY_RELATIONS, relation, { relation = it })
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    MdField("Age", ageStr, { ageStr = it }, Modifier.weight(1f), numeric = true)
                    MdField("Phone", phone, { phone = it }, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Emergency contact", fontSize = CcType.sm)
                    Switch(checked = isEmergency, onCheckedChange = { isEmergency = it })
                }
                MdPrimaryButton(
                    "Add family member",
                    addMember.run,
                    Modifier.fillMaxWidth(),
                    enabled = name.trim().length >= 2,
                    loading = addMember.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Family", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("Nobody linked", "Link a family member to manage their appointments too.")
                } else {
                    rows.forEach { m ->
                        val id = m.firstText("id")
                        MdRow(
                            title = m.firstText("name") ?: "Member",
                            subtitle = listOfNotNull(m.firstText("relation"), m.int("age")?.let { "$it yrs" }, m.firstText("phone")).joinToString(" · "),
                            badge = if (m.bool("isEmergency") == true) {
                                { MdBadge("Emergency", MdTone.Danger) }
                            } else null,
                            detail = {
                                if (id != null) {
                                    MdConfirmButton(
                                        text = "Remove member",
                                        confirmTitle = "Remove ${m.firstText("name") ?: "member"}?",
                                        confirmBody = "Unlinks this family member from your account.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.delete("me/family/$id").fold(
                                                    { banner = "Family member removed."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not remove."; bannerError = true },
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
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

/* ── Shared Medical Records (generate share code + revoke) ─────────────────── */

private val SHARE_DAYS = listOf("1", "3", "7", "14", "30")

@Composable
fun PatientRecordSharesScreen(repo: DynamicRepository) {
    val remote = rememberRemote("me-record-shares") { repo.get("me/record-shares") }
    val scope = rememberCoroutineScope()

    var daysStr by remember { mutableStateOf("7") }
    var lastCreatedCode by remember { mutableStateOf<String?>(null) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    val createShare = rememberAction(onDone = remote.reload) {
        val days = daysStr.toIntOrNull() ?: 7
        repo.post("me/record-shares", buildJsonObject { put("daysValid", days) }).map { el ->
            val code = (el as? JsonObject)?.firstText("shareCode")
            lastCreatedCode = code
            if (code != null) "Share code created: $code" else "Share code created."
        }
    }

    MdScreen {
        createShare.message?.let { MdBanner(it, if (createShare.failed) MdTone.Danger else MdTone.Success, onDismiss = createShare.clear) }
        banner?.let { MdBanner(it, if (bannerError) MdTone.Danger else MdTone.Success, onDismiss = { banner = null }) }

        lastCreatedCode?.let { code ->
            MdCard {
                MdCardHeader("Give this code to your doctor", badge = { MdBadge("Active", MdTone.Success) })
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    Text(code, style = MaterialTheme.typography.headlineSmall)
                    Text("They can look up or import your medical snapshot before it expires.", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }

        MdCard {
            MdCardHeader("Create time-limited share code")
            Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                Text("Valid for (days)", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                MdChips(SHARE_DAYS, daysStr, { daysStr = it }, labels = { "$it day(s)" })
                MdPrimaryButton(
                    "Generate share code",
                    createShare.run,
                    Modifier.fillMaxWidth(),
                    loading = createShare.running,
                )
            }
        }

        MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
            val rows = remote.data.findRows().filterIsInstance<JsonObject>()
            MdCard {
                MdCardHeader("Shared records", badge = { MdBadge("${rows.size}") })
                if (rows.isEmpty()) {
                    MdEmptyState("Nothing shared", "A share gives a doctor time-limited access to your records.")
                } else {
                    rows.forEach { s ->
                        val id = s.firstText("id")
                        val active = s.bool("active") == true
                        MdRow(
                            title = s.firstText("shareCode") ?: "Share",
                            subtitle = "Expires ${s.firstText("expiresAt") ?: ""}",
                            meta = s.firstText("revokedAt")?.let { "Revoked $it" },
                            badge = { MdBadge(if (active) "Active" else "Ended", if (active) MdTone.Success else MdTone.Neutral) },
                            detail = {
                                if (active && id != null) {
                                    MdConfirmButton(
                                        text = "Revoke share",
                                        confirmTitle = "Revoke this share code?",
                                        confirmBody = "No clinic will be able to use this code anymore.",
                                        onConfirm = {
                                            scope.launch {
                                                repo.delete("me/record-shares/$id").fold(
                                                    { banner = "Share revoked."; bannerError = false; remote.reload() },
                                                    { banner = it.message ?: "Could not revoke."; bannerError = true },
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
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
