package health.connectedcare.nativeapp.admin

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import health.connectedcare.nativeapp.data.admin.AdminChamber
import health.connectedcare.nativeapp.data.admin.AdminDrug
import health.connectedcare.nativeapp.data.admin.AdminOrg
import health.connectedcare.nativeapp.data.admin.AdminRepository
import health.connectedcare.nativeapp.data.admin.ChamberBody
import health.connectedcare.nativeapp.data.admin.DrugBody
import health.connectedcare.nativeapp.data.admin.PatchAdminOrgBody
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

private val Tiny = PaddingValues(horizontal = 10.dp, vertical = 2.dp)

@Composable
private fun XState(loading: Boolean, error: String?, empty: Boolean, emptyText: String, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        empty -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(emptyText, color = CcColor.TextSecondary) }
        else -> content()
    }
}

@Composable
private fun XToast(msg: String?, clear: () -> Unit) {
    msg?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2400); clear() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

// ---------- Chambers ----------

data class ChambersUi(val loading: Boolean = false, val items: List<AdminChamber> = emptyList(), val error: String? = null, val toast: String? = null)

class AdminChambersViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(ChambersUi()); val state: StateFlow<ChambersUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.chambers()) { is ApiResult.Success -> _s.value.copy(loading = false, items = r.data); is ApiResult.Error -> _s.value.copy(loading = false, error = r.message) } } }
    fun create(name: String, city: String, address: String, schedule: String) {
        if (name.isBlank()) { _s.value = _s.value.copy(toast = "Name required"); return }
        viewModelScope.launch {
            val r = repo.createChamber(ChamberBody(name, city, address, schedule))
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Chamber created" else (r as ApiResult.Error).message); load()
        }
    }
    fun delete(id: String) { viewModelScope.launch {
        val r = repo.deleteChamber(id)
        _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Chamber deleted" else (r as ApiResult.Error).message); load() } }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun AdminChambersScreen(vm: AdminChambersViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    var name by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var schedule by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Add chamber", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = city, onValueChange = { city = it }, label = { Text("City") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = schedule, onValueChange = { schedule = it }, label = { Text("Schedule") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                OutlinedTextField(value = address, onValueChange = { address = it }, label = { Text("Address") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Button(onClick = { vm.create(name, city, address, schedule); name = ""; city = ""; address = ""; schedule = "" }, modifier = Modifier.fillMaxWidth()) { Text("Create") }
            }
        }
        Spacer(Modifier.padding(6.dp))
        XState(ui.loading, ui.error, ui.items.isEmpty(), "No chambers.") {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { c ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(c.name, fontWeight = FontWeight.SemiBold)
                                listOfNotNull(c.city, c.address, c.schedule, c.doctorName).joinToString(" · ")
                                    .takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                            OutlinedButton(onClick = { vm.delete(c.id) }, contentPadding = Tiny) { Text("Delete", fontSize = 12.sp, color = CcColor.ErrorRed) }
                        }
                    }
                }
            }
        }
    }
    XToast(ui.toast) { vm.clearToast() }
}

// ---------- Drugs (medicine catalog) ----------

data class DrugsUi(val loading: Boolean = false, val q: String = "", val items: List<AdminDrug> = emptyList(), val error: String? = null, val toast: String? = null)

class AdminDrugsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(DrugsUi()); val state: StateFlow<DrugsUi> = _s.asStateFlow()
    fun search(q: String) {
        _s.value = _s.value.copy(q = q)
        if (q.length < 2) { _s.value = _s.value.copy(items = emptyList()); return }
        viewModelScope.launch {
            _s.value = when (val r = repo.drugs(q)) { is ApiResult.Success -> _s.value.copy(items = r.data); is ApiResult.Error -> _s.value.copy(error = r.message) }
        }
    }
    fun create(name: String, generic: String, strength: String, form: String, manufacturer: String) {
        if (name.isBlank() || generic.isBlank()) { _s.value = _s.value.copy(toast = "Name + generic required"); return }
        viewModelScope.launch {
            val r = repo.createDrug(DrugBody(name, generic, strength, form, manufacturer))
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Drug added" else (r as ApiResult.Error).message)
            if (_s.value.q.length >= 2) search(_s.value.q)
        }
    }
    fun delete(id: String) { viewModelScope.launch {
        val r = repo.deleteDrug(id)
        _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Drug removed" else (r as ApiResult.Error).message)
        if (_s.value.q.length >= 2) search(_s.value.q) } }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun AdminDrugsScreen(vm: AdminDrugsViewModel) {
    val ui by vm.state.collectAsState()
    var showAdd by remember { mutableStateOf(false) }
    var dName by remember { mutableStateOf("") }
    var dGeneric by remember { mutableStateOf("") }
    var dStrength by remember { mutableStateOf("") }
    var dForm by remember { mutableStateOf("") }
    var dMfr by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        OutlinedTextField(value = ui.q, onValueChange = vm::search, label = { Text("Search catalog") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        OutlinedButton(onClick = { showAdd = !showAdd }, modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
            Text(if (showAdd) "Hide add form" else "Add medicine")
        }
        if (showAdd) {
            CcCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = dName, onValueChange = { dName = it }, label = { Text("Brand") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = dGeneric, onValueChange = { dGeneric = it }, label = { Text("Generic") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = dStrength, onValueChange = { dStrength = it }, label = { Text("Strength") }, modifier = Modifier.weight(1f), singleLine = true)
                        OutlinedTextField(value = dForm, onValueChange = { dForm = it }, label = { Text("Form") }, modifier = Modifier.weight(1f), singleLine = true)
                    }
                    OutlinedTextField(value = dMfr, onValueChange = { dMfr = it }, label = { Text("Manufacturer") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Button(onClick = {
                        vm.create(dName, dGeneric, dStrength, dForm, dMfr)
                        dName = ""; dGeneric = ""; dStrength = ""; dForm = ""; dMfr = ""; showAdd = false
                    }, modifier = Modifier.fillMaxWidth()) { Text("Add") }
                }
            }
        }
        XState(false, ui.error, false, "") {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                if (ui.q.length < 2) item { Text("Type at least 2 letters to search.", color = CcColor.TextSecondary) }
                items(ui.items) { d ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(d.name, fontWeight = FontWeight.SemiBold)
                                listOfNotNull(d.generic, d.strength, d.form, d.manufacturer).joinToString(" · ")
                                    .takeIf { it.isNotBlank() }?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                            OutlinedButton(onClick = { vm.delete(d.id) }, contentPadding = Tiny) { Text("Delete", fontSize = 12.sp, color = CcColor.ErrorRed) }
                        }
                    }
                }
            }
        }
    }
    XToast(ui.toast) { vm.clearToast() }
}

// ---------- Organization settings ----------

data class OrgSettingsUi(val loading: Boolean = false, val org: AdminOrg? = null, val error: String? = null, val toast: String? = null)

class AdminOrgSettingsViewModel(private val repo: AdminRepository) : ViewModel() {
    private val _s = MutableStateFlow(OrgSettingsUi()); val state: StateFlow<OrgSettingsUi> = _s.asStateFlow()
    fun load() { _s.value = _s.value.copy(loading = true, error = null); viewModelScope.launch {
        _s.value = when (val r = repo.organization()) { is ApiResult.Success -> OrgSettingsUi(org = r.data); is ApiResult.Error -> OrgSettingsUi(error = r.message) } } }
    fun save(name: String, supportPhone: String) {
        viewModelScope.launch {
            val r = repo.patchOrganization(PatchAdminOrgBody(name = name.ifBlank { null }, supportPhone = supportPhone.ifBlank { null }))
            _s.value = _s.value.copy(toast = if (r is ApiResult.Success) "Organization saved" else (r as ApiResult.Error).message)
            load()
        }
    }
    fun clearToast() { _s.value = _s.value.copy(toast = null) }
}

@Composable
fun AdminOrgSettingsScreen(vm: AdminOrgSettingsViewModel) {
    val ui by vm.state.collectAsState(); LaunchedEffect(Unit) { vm.load() }
    var name by remember(ui.org?.id) { mutableStateOf(ui.org?.name ?: "") }
    var phone by remember(ui.org?.id) { mutableStateOf(ui.org?.supportPhone ?: "") }
    XState(ui.loading, ui.error, false, "") {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Organization settings", fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = CcColor.Primary)
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Clinic name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Support phone") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            ui.org?.slug?.let { Text("Slug: $it", color = CcColor.TextSecondary, fontSize = 12.sp) }
            Button(onClick = { vm.save(name, phone) }, modifier = Modifier.fillMaxWidth()) { Text("Save") }
        }
    }
    XToast(ui.toast) { vm.clearToast() }
}
