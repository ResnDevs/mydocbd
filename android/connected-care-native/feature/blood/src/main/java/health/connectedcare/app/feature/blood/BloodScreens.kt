package health.connectedcare.app.feature.blood

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import health.connectedcare.app.designsystem.component.CcButton
import health.connectedcare.app.designsystem.component.CcButtonVariant
import health.connectedcare.app.designsystem.component.CcCard
import health.connectedcare.app.designsystem.component.CcTextField
import health.connectedcare.app.designsystem.theme.CcShape
import health.connectedcare.app.designsystem.theme.CcSpacing
import health.connectedcare.app.designsystem.theme.LocalCcColors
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
        "home" -> BloodHome(vm, { screen = "search" }, { screen = "register" }, { screen = "request" }, onExit)
        "search" -> BloodSearch(vm) { screen = "home" }
        "register" -> BloodRegister(vm) { screen = "home" }
        "request" -> BloodRequest(vm) { screen = "home" }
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
    onExit: () -> Unit,
) {
    val stats by vm.stats.collectAsStateWithLifecycle()
    val cc = LocalCcColors.current
    Column(
        Modifier.fillMaxSize().padding(CcSpacing.lg),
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
