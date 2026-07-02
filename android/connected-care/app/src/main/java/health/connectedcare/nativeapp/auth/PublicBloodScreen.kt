package health.connectedcare.nativeapp.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.patient.BloodDonor
import health.connectedcare.nativeapp.data.patient.BloodRequestBody
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.data.patient.createPatientRepository
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatusPill
import health.connectedcare.nativeapp.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Public emergency blood support — reachable from the landing screen with NO
 * login. Uses the public blood endpoints (stats, donor search, request).
 */
data class PublicBloodUiState(
    val loading: Boolean = false,
    val donors: List<BloodDonor> = emptyList(),
    val hotline: String? = null,
    val total: Int = 0,
    val available: Int = 0,
    val sent: Boolean = false,
    val error: String? = null,
)

class PublicBloodViewModel(private val repo: PatientRepository) : ViewModel() {
    private val _state = MutableStateFlow(PublicBloodUiState())
    val state: StateFlow<PublicBloodUiState> = _state.asStateFlow()

    fun loadStats() {
        viewModelScope.launch {
            when (val r = repo.bloodStats()) {
                is ApiResult.Success -> _state.value = _state.value.copy(
                    hotline = r.data.emergencyHotline, total = r.data.totalDonors, available = r.data.availableDonors,
                )
                is ApiResult.Error -> {}
            }
        }
    }

    fun search(group: String, district: String) {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.searchDonors(group, district)) {
                is ApiResult.Success -> _state.value.copy(loading = false, donors = r.data.items)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }

    fun request(name: String, group: String, phone: String, district: String) {
        if (name.isBlank() || group.isBlank() || phone.isBlank()) {
            _state.value = _state.value.copy(error = "Name, blood group and phone are required")
            return
        }
        _state.value = _state.value.copy(loading = true, error = null, sent = false)
        viewModelScope.launch {
            _state.value = when (val r = repo.requestBlood(BloodRequestBody(name, group, phone, district.ifBlank { null }))) {
                is ApiResult.Success -> _state.value.copy(loading = false, sent = true)
                is ApiResult.Error -> _state.value.copy(loading = false, error = r.message)
            }
        }
    }
}

@Composable
fun PublicBloodScreen(onBack: () -> Unit, startOnRequest: Boolean = false) {
    val context = LocalContext.current
    val vm: PublicBloodViewModel = viewModel(factory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            PublicBloodViewModel(createPatientRepository(TokenStore(context.applicationContext))) as T
    })
    val ui by vm.state.collectAsState()
    var tabRequest by remember { mutableStateOf(startOnRequest) }
    // search fields
    var group by remember { mutableStateOf("") }
    var district by remember { mutableStateOf("") }
    // request fields
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.loadStats() }

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onClick = onBack) { Text("Back") }
            Spacer(Modifier.width(12.dp))
            Text("Emergency blood support", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
        }
        Spacer(Modifier.height(12.dp))
        CcCard(Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceAround) {
                Stat("${ui.total}", "Donors")
                Stat("${ui.available}", "Available")
                ui.hotline?.let { Stat(it, "Hotline", danger = true) }
            }
        }
        Spacer(Modifier.height(12.dp))
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !tabRequest, onClick = { tabRequest = false }, label = { Text("Find donors") })
            FilterChip(selected = tabRequest, onClick = { tabRequest = true }, label = { Text("Request blood") })
        }
        Spacer(Modifier.height(12.dp))
        if (!tabRequest) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = group, onValueChange = { group = it }, label = { Text("Blood group") }, modifier = Modifier.weight(1f), singleLine = true)
                OutlinedTextField(value = district, onValueChange = { district = it }, label = { Text("District") }, modifier = Modifier.weight(1f), singleLine = true)
            }
            Button(onClick = { vm.search(group, district) }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("Search donors") }
            Spacer(Modifier.height(12.dp))
            when {
                ui.loading -> Box(Modifier.fillMaxWidth().padding(24.dp), Alignment.Center) { CircularProgressIndicator() }
                ui.error != null -> Text(ui.error!!, color = CcColor.ErrorRed)
                else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(ui.donors) { d ->
                        CcCard(Modifier.fillMaxWidth()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                CcAvatar(d.name); Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(d.name, fontWeight = FontWeight.SemiBold)
                                    listOfNotNull(d.district, d.area, d.phone).joinToString(" · ").takeIf { it.isNotBlank() }?.let {
                                        Text(it, color = CcColor.TextSecondary, fontSize = 12.sp)
                                    }
                                }
                                d.bloodGroup?.let { CcStatusPill(text = it, color = CcColor.ErrorRed) }
                            }
                        }
                    }
                }
            }
        } else {
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Patient name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = group, onValueChange = { group = it }, label = { Text("Blood group") }, modifier = Modifier.weight(1f), singleLine = true)
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Contact phone") }, modifier = Modifier.weight(1f), singleLine = true)
            }
            OutlinedTextField(value = district, onValueChange = { district = it }, label = { Text("District (optional)") }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true)
            Button(
                onClick = { vm.request(name, group, phone, district) },
                enabled = !ui.loading,
                colors = ButtonDefaults.buttonColors(containerColor = CcColor.ErrorRed),
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            ) { Text(if (ui.loading) "Sending…" else "Need blood? Knock us") }
            if (ui.sent) Text("Request sent — we'll reach out shortly.", color = CcColor.Mint, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 8.dp))
            ui.error?.let { Text(it, color = CcColor.ErrorRed, modifier = Modifier.padding(top = 8.dp)) }
        }
    }
}

@Composable
private fun Stat(value: String, label: String, danger: Boolean = false) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, fontWeight = FontWeight.Bold, fontSize = if (danger) 14.sp else 20.sp, color = if (danger) CcColor.ErrorRed else MaterialTheme.colorScheme.primary)
        Text(label, color = CcColor.TextSecondary, fontSize = 12.sp)
    }
}
