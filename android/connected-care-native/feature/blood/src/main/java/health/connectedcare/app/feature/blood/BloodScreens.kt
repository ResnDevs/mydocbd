package health.connectedcare.app.feature.blood

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
import health.connectedcare.app.model.BloodContactRequest
import health.connectedcare.app.model.BloodDonor
import health.connectedcare.app.model.BloodDonorRegisterRequest
import health.connectedcare.app.model.BloodRequestRequest
import health.connectedcare.app.ui.AsyncContent

private val bloodGroups = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")

@Composable
fun BloodShell(onExit: () -> Unit) {
    val vm: BloodViewModel = hiltViewModel()
    var screen by rememberSaveable { mutableStateOf("home") }
    when (screen) {
        "home" -> BloodHome(
            vm,
            onSearch = { screen = "search" },
            onRegister = { screen = "register" },
            onRequest = { screen = "request" },
            onGuidelines = { screen = "guidelines" },
            onContact = { screen = "contact" },
            onExit = onExit,
        )
        "search" -> BloodSearch(vm) { screen = "home" }
        "register" -> BloodRegister(vm) { screen = "home" }
        "request" -> BloodRequest(vm) { screen = "home" }
        "guidelines" -> BloodGuidelines { screen = "home" }
        "contact" -> BloodContact(vm) { screen = "home" }
    }
}

@Composable
private fun BackRow(title: String, onBack: () -> Unit) {
    val cc = LocalCcColors.current
    Column {
        TextButton(onClick = onBack) { Text("← Back") }
        Text(title, style = MaterialTheme.typography.headlineLarge, color = cc.heading)
    }
}

@Composable
private fun BloodHome(
    vm: BloodViewModel,
    onSearch: () -> Unit,
    onRegister: () -> Unit,
    onRequest: () -> Unit,
    onGuidelines: () -> Unit,
    onContact: () -> Unit,
    onExit: () -> Unit,
) {
    val stats by vm.stats.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.md),
    ) {
        TextButton(onClick = onExit) { Text("← Back") }
        Text("Blood support", style = MaterialTheme.typography.headlineLarge, color = cc.heading)
        AsyncContent(stats, onRetry = vm::loadStats) { s ->
            CcCard(Modifier.fillMaxWidth()) {
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.xl)) {
                    Stat("Donors", s.donorCount.toString())
                    Stat("Available", s.availableCount.toString())
                }
                s.emergencyHotline?.let {
                    Text("Emergency hotline: $it", style = MaterialTheme.typography.bodyMedium, color = cc.danger)
                }
            }
        }
        CcButton("Find blood donors", onSearch, Modifier.fillMaxWidth())
        CcButton("Register as a donor", onRegister, Modifier.fillMaxWidth(), variant = CcButtonVariant.SOFT)
        CcButton("Emergency blood request", onRequest, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
        CcButton("Donation guidelines", onGuidelines, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
        CcButton("Contact us", onContact, Modifier.fillMaxWidth(), variant = CcButtonVariant.GHOST)
    }
}

@Composable
private fun Stat(label: String, value: String) {
    val cc = LocalCcColors.current
    Column {
        Text(value, style = MaterialTheme.typography.displaySmall, color = cc.primary)
        Text(label, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@Composable
private fun BloodSearch(vm: BloodViewModel, onBack: () -> Unit) {
    val result by vm.search.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    var group by rememberSaveable { mutableStateOf("") }
    var district by rememberSaveable { mutableStateOf("") }

    Column(Modifier.fillMaxSize().padding(CcSpacing.lg), verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
        BackRow("Find donors", onBack)
        BloodGroupField(group.ifBlank { "Any" }) { group = if (it == "Any") "" else it }
        CcTextField(district, { district = it }, "District (optional)")
        CcButton("Search", { vm.doSearch(group, district) }, Modifier.fillMaxWidth())
        when (val r = result) {
            null -> Text("Choose a blood group and search.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
            else -> AsyncContent(r) { list ->
                if (list.isEmpty()) Text("No donors found.", color = cc.muted, style = MaterialTheme.typography.bodyMedium)
                else LazyColumn(verticalArrangement = Arrangement.spacedBy(CcSpacing.sm)) {
                    items(list, key = { it.id }) { DonorCard(it) }
                }
            }
        }
    }
}

@Composable
private fun DonorCard(d: BloodDonor) {
    val cc = LocalCcColors.current
    CcCard(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpacing.md)) {
            Text(d.bloodGroup, style = MaterialTheme.typography.titleMedium, color = cc.danger)
            Column {
                Text(d.name, style = MaterialTheme.typography.bodyMedium, color = cc.heading)
                Text(
                    listOfNotNull(d.area, d.district).joinToString(", ").ifBlank { d.availability ?: "" },
                    style = MaterialTheme.typography.bodySmall,
                    color = cc.muted,
                )
            }
        }
    }
}

@Composable
private fun BloodRegister(vm: BloodViewModel, onBack: () -> Unit) {
    val cc = LocalCcColors.current
    var name by rememberSaveable { mutableStateOf("") }
    var mobile by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf("O+") }
    var district by rememberSaveable { mutableStateOf("") }
    var area by rememberSaveable { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        BackRow("Register as donor", onBack)
        CcTextField(name, { name = it }, "Full name")
        CcTextField(mobile, { mobile = it }, "Mobile", keyboardType = KeyboardType.Phone)
        BloodGroupField(group) { group = it }
        CcTextField(district, { district = it }, "District")
        CcTextField(area, { area = it }, "Area")
        CcButton("Register", {
            busy = true; message = null
            vm.registerDonor(BloodDonorRegisterRequest(name.trim(), mobile.trim(), group, district.trim(), area.trim())) {
                busy = false
                message = it ?: "Registered! Thank you for being a donor."
            }
        }, Modifier.fillMaxWidth(), enabled = !busy)
        message?.let { Text(it, color = if (it.startsWith("Registered")) cc.success else cc.danger, style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
private fun BloodRequest(vm: BloodViewModel, onBack: () -> Unit) {
    val cc = LocalCcColors.current
    var patient by rememberSaveable { mutableStateOf("") }
    var contact by rememberSaveable { mutableStateOf("") }
    var mobile by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf("O+") }
    var bags by rememberSaveable { mutableStateOf("1") }
    var hospital by rememberSaveable { mutableStateOf("") }
    var reason by rememberSaveable { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        BackRow("Emergency request", onBack)
        CcTextField(patient, { patient = it }, "Patient name")
        CcTextField(contact, { contact = it }, "Contact person")
        CcTextField(mobile, { mobile = it }, "Mobile", keyboardType = KeyboardType.Phone)
        BloodGroupField(group) { group = it }
        CcTextField(bags, { bags = it.filter { c -> c.isDigit() }.take(2) }, "Bags needed", keyboardType = KeyboardType.Number)
        CcTextField(hospital, { hospital = it }, "Hospital name")
        CcTextField(reason, { reason = it }, "Reason", singleLine = false)
        CcButton("Submit request", {
            busy = true; message = null
            vm.submitRequest(
                BloodRequestRequest(
                    patientName = patient.trim(),
                    contactPerson = contact.trim(),
                    mobile = mobile.trim(),
                    bloodGroup = group,
                    bagsNeeded = bags.toIntOrNull() ?: 1,
                    hospitalName = hospital.trim(),
                    reason = reason.trim(),
                ),
            ) { busy = false; message = it ?: "Request sent. Our team will contact you." }
        }, Modifier.fillMaxWidth(), enabled = !busy)
        message?.let { Text(it, color = if (it.startsWith("Request sent")) cc.success else cc.danger, style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
private fun BloodContact(vm: BloodViewModel, onBack: () -> Unit) {
    val cc = LocalCcColors.current
    var name by rememberSaveable { mutableStateOf("") }
    var mobile by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var subject by rememberSaveable { mutableStateOf("") }
    var message by rememberSaveable { mutableStateOf("") }
    var status by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.sm),
    ) {
        BackRow("Contact us", onBack)
        Text(
            "Questions about blood donation or our program? Send us a message.",
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
        )
        CcTextField(name, { name = it }, "Full name")
        CcTextField(mobile, { mobile = it }, "Mobile", keyboardType = KeyboardType.Phone)
        CcTextField(email, { email = it }, "Email (optional)", keyboardType = KeyboardType.Email)
        CcTextField(subject, { subject = it }, "Subject")
        CcTextField(message, { message = it }, "Message", singleLine = false)
        CcButton("Send message", {
            if (name.trim().length < 2 || mobile.trim().length < 6 || subject.trim().isEmpty() || message.trim().length < 5) {
                status = "Fill in name, mobile, subject and message."
                return@CcButton
            }
            busy = true; status = null
            vm.submitContact(
                BloodContactRequest(
                    name = name.trim(),
                    mobile = mobile.trim(),
                    subject = subject.trim(),
                    message = message.trim(),
                    email = email.trim().ifBlank { null },
                ),
            ) {
                busy = false
                status = it ?: "Message sent. We'll get back to you soon."
                if (it == null) { name = ""; mobile = ""; email = ""; subject = ""; message = "" }
            }
        }, Modifier.fillMaxWidth(), enabled = !busy)
        status?.let {
            Text(it, color = if (it.startsWith("Message sent")) cc.success else cc.danger, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun BloodGuidelines(onBack: () -> Unit) {
    val cc = LocalCcColors.current
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(CcSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(CcSpacing.lg),
    ) {
        BackRow("Donation guidelines", onBack)
        Text(
            "Eligibility, intervals, precautions, and emergency contacts for donors and families in Bangladesh.",
            style = MaterialTheme.typography.bodyMedium,
            color = cc.muted,
        )

        GuidelineSection("Eligibility") {
            BulletList(
                "Age 18–60 (extendable with medical clearance)",
                "Minimum weight 50 kg; haemoglobin within normal range",
                "No fever, infection, or antibiotic course in the last 7–14 days",
                "Not pregnant or breastfeeding",
                "72 hours since last dental extraction; 6 months since major surgery (varies)",
            )
        }

        GuidelineSection("Donation intervals") {
            Text(
                "Respect minimum gaps between donations to protect donor health and blood quality.",
                style = MaterialTheme.typography.bodyMedium, color = cc.text,
            )
            Text("Whole blood: 90 days (male) / 120 days (female)", style = MaterialTheme.typography.bodyMedium, color = cc.text)
            Text("Platelets: as advised by transfusion medicine specialist", style = MaterialTheme.typography.bodyMedium, color = cc.text)
        }

        GuidelineSection("Precautions & safety") {
            BulletList(
                "Single-use sterile needles — zero reuse policy at licensed centres",
                "Rest 10–15 minutes after donation; light snacks provided",
                "Avoid heavy lifting for 24 hours",
                "Report dizziness, prolonged bleeding, or illness to the centre or our hotline",
            )
        }

        GuidelineSection("Emergency contacts") {
            Text("National emergency: Dial 999 for life-threatening situations", style = MaterialTheme.typography.bodyMedium, color = cc.danger)
            Text(
                "For non-urgent queries use the Contact us form. For urgent blood needs use Emergency blood request.",
                style = MaterialTheme.typography.bodyMedium, color = cc.text,
            )
        }

        GuidelineSection("FAQs") {
            FaqRow("Who can donate blood?", "Healthy adults aged 18–60, weighing at least 50 kg, with no recent illness, surgery, or high-risk behaviour. Final eligibility is confirmed at donation centre screening.")
            FaqRow("How often can I donate?", "Whole blood: every 3 months (men) or 4 months (women). Platelets may have shorter intervals per medical advice.")
            FaqRow("What should I do before donating?", "Eat a light meal, drink water, sleep well, and bring a valid ID. Avoid alcohol 24 hours before donation.")
            FaqRow("Is paid blood safe?", "Voluntary unpaid donation is safest. We coordinate verified donors and licensed blood banks — never unregulated sources.")
            FaqRow("How does an emergency request work?", "Submit patient and hospital details on the Emergency blood request form. Coordinators are notified immediately and will call to arrange donors or licensed blood bank support.")
        }
    }
}

@Composable
private fun GuidelineSection(title: String, content: @Composable ColumnScope.() -> Unit) {
    val cc = LocalCcColors.current
    Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        HorizontalDivider()
        content()
    }
}

@Composable
private fun BulletList(vararg items: String) {
    val cc = LocalCcColors.current
    Column(verticalArrangement = Arrangement.spacedBy(CcSpacing.xs)) {
        items.forEach { Text("•  $it", style = MaterialTheme.typography.bodyMedium, color = cc.text) }
    }
}

@Composable
private fun FaqRow(q: String, a: String) {
    val cc = LocalCcColors.current
    Column(Modifier.padding(top = CcSpacing.xs), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(q, style = MaterialTheme.typography.bodyMedium, color = cc.heading, fontWeight = FontWeight.SemiBold)
        Text(a, style = MaterialTheme.typography.bodySmall, color = cc.muted)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BloodGroupField(value: String, onPick: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val options = listOf("Any") + bloodGroups
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = value,
            onValueChange = {},
            readOnly = true,
            label = { Text("Blood group") },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            shape = CcShape.input,
            modifier = Modifier.fillMaxWidth().menuAnchor(),
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { g ->
                DropdownMenuItem(text = { Text(g) }, onClick = { onPick(g); expanded = false })
            }
        }
    }
}
