package health.connectedcare.nativeapp.doctor

import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.data.doctor.WeeklyVolume
import health.connectedcare.nativeapp.designsystem.CcAvatar
import health.connectedcare.nativeapp.designsystem.CcCard
import health.connectedcare.nativeapp.designsystem.CcColor
import health.connectedcare.nativeapp.designsystem.CcStatTile
import health.connectedcare.nativeapp.designsystem.CcStatusPill

@Composable
private fun State(loading: Boolean, error: String?, content: @Composable () -> Unit) {
    when {
        loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        error != null -> Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text(error, color = CcColor.ErrorRed) }
        else -> content()
    }
}

@Composable
private fun Title(text: String) {
    Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(vertical = 8.dp))
}

// ---------- Drug search ----------
@Composable
fun DrugSearchScreen(vm: DrugSearchViewModel) {
    val ui by vm.state.collectAsState()
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        OutlinedTextField(
            value = ui.query,
            onValueChange = vm::onQuery,
            label = { Text("Search medicine") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
        Spacer(Modifier.height(12.dp))
        when {
            ui.loading -> Box(Modifier.fillMaxWidth().padding(24.dp), Alignment.Center) { CircularProgressIndicator() }
            ui.error != null -> Text(ui.error!!, color = CcColor.ErrorRed)
            ui.query.length < 2 -> Text("Type at least 2 letters.", color = CcColor.TextSecondary)
            ui.drugs.isEmpty() -> Text("No matches.", color = CcColor.TextSecondary)
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.drugs) { d ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Column {
                            Text(d.name, fontWeight = FontWeight.SemiBold)
                            val sub = listOfNotNull(d.generic, d.strength, d.form).joinToString(" · ")
                            if (sub.isNotBlank()) Text(sub, color = CcColor.TextSecondary, fontSize = 13.sp)
                            d.manufacturer?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                        }
                    }
                }
            }
        }
    }
}

// ---------- Follow-ups ----------
@Composable
fun DoctorFollowUpsScreen(vm: FollowUpsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    State(ui.loading, ui.error) {
        if (ui.items.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text("No follow-ups due.", color = CcColor.TextSecondary) }
            return@State
        }
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.items) { f ->
                CcCard(Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(f.name)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(f.name, fontWeight = FontWeight.SemiBold)
                            Text("${f.daysOverdue}d overdue · ${f.lastDiagnosis ?: ""}", color = CcColor.TextSecondary, fontSize = 12.sp)
                        }
                        OutlinedButton(onClick = { vm.remind(f.id) }) { Text("Remind") }
                    }
                }
            }
        }
    }
    ui.toast?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(1500); vm.clearToast() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

// ---------- Analytics ----------
@Composable
fun DoctorAnalyticsScreen(vm: DoctorAnalyticsViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    State(ui.loading, ui.error) {
        val d = ui.data ?: return@State
        LazyColumn(Modifier.fillMaxSize().padding(16.dp)) {
            item { Title("Weekly volume") }
            item { WeeklyBars(d.weeklyVolume) }
            item { Title("Top diagnoses") }
            items(d.topDiagnoses) { t ->
                CcCard(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                        Text(t.label, fontWeight = FontWeight.Medium)
                        CcStatusPill(text = "${t.count}", color = CcColor.Blue)
                    }
                }
            }
        }
    }
}

@Composable
private fun WeeklyBars(weeks: List<WeeklyVolume>) {
    val max = (weeks.maxOfOrNull { it.patients } ?: 1).coerceAtLeast(1)
    CcCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().height(160.dp), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
            weeks.forEach { w ->
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                    Text("${w.patients}", fontSize = 11.sp, color = CcColor.TextSecondary)
                    Box(
                        Modifier
                            .width(22.dp)
                            .height((110 * w.patients / max).dp.coerceAtLeast(4.dp))
                            .padding(top = 2.dp),
                    ) {
                        Surface(color = CcColor.Blue, shape = RoundedCornerShape(4.dp), modifier = Modifier.fillMaxSize()) {}
                    }
                    Text(w.label, fontSize = 9.sp, color = CcColor.TextSecondary, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}

// ---------- Assistants ----------
@Composable
fun DoctorAssistantsScreen(vm: DoctorAssistantsViewModel) {
    val ui by vm.state.collectAsState()
    var iName by remember { mutableStateOf("") }
    var iPhone by remember { mutableStateOf("") }
    var iEmail by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Invite assistant", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(value = iName, onValueChange = { iName = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = iPhone, onValueChange = { iPhone = it }, label = { Text("Phone") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = iEmail, onValueChange = { iEmail = it }, label = { Text("Email") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Text("Provide phone or email (or both).", color = CcColor.TextSecondary, fontSize = 12.sp)
                Button(onClick = { vm.invite(iName, iPhone, iEmail); iName = ""; iPhone = ""; iEmail = "" }, modifier = Modifier.fillMaxWidth()) { Text("Send invite") }
            }
        }
        Spacer(Modifier.height(12.dp))
        State(ui.loading, ui.error) {
            if (ui.items.isEmpty()) Text("No assistants yet.", color = CcColor.TextSecondary)
            else LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.items) { a ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CcAvatar(a.name)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(a.name, fontWeight = FontWeight.SemiBold)
                                a.email?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                            CcStatusPill(text = a.status ?: "active", color = if (a.status == "revoked") CcColor.ErrorRed else CcColor.Mint)
                        }
                    }
                }
            }
        }
    }
}

// ---------- Profile ----------
@Composable
fun DoctorProfileScreen(vm: DoctorProfileViewModel) {
    val ui by vm.state.collectAsState()
    LaunchedEffect(Unit) { vm.load() }
    State(ui.loading, ui.error) {
        val p = ui.data ?: return@State
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                CcAvatar(p.name)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(p.name, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
                    p.spec?.let { Text(it, color = CcColor.TextSecondary) }
                }
            }
            CcCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Field("BMDC", p.bmdc)
                    Field("Qualification", p.grad)
                    Field("Chambers", p.chambers)
                    Field("Consultation fee", p.consultationFeeBdt?.let { "৳$it" })
                    Field("Hours", p.consultationHours)
                    Field("Email", p.email)
                    Field("District", p.district)
                    Field("Blood group", p.blood)
                }
            }
        }
    }
}

@Composable
private fun Field(label: String, value: String?) {
    if (value.isNullOrBlank()) return
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        Text(label, color = CcColor.TextSecondary, fontSize = 13.sp)
        Text(value, fontWeight = FontWeight.Medium, fontSize = 13.sp)
    }
}

// ---------- Subscription ----------
@Composable
fun DoctorSubscriptionScreen(vm: DoctorSubscriptionViewModel) {
    val ui by vm.state.collectAsState()
    val context = androidx.compose.ui.platform.LocalContext.current
    LaunchedEffect(Unit) { vm.load() }
    ui.checkoutUrl?.let { url ->
        LaunchedEffect(url) {
            runCatching {
                androidx.browser.customtabs.CustomTabsIntent.Builder().build()
                    .launchUrl(context, android.net.Uri.parse(url))
            }
            vm.consumeCheckout()
        }
    }
    State(ui.loading, ui.error) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val s = ui.subscription
            CcCard(Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Column {
                        Text("Subscription", fontWeight = FontWeight.SemiBold)
                        Text(s?.plan?.name ?: (s?.status ?: "—"), color = CcColor.TextSecondary, fontSize = 13.sp)
                    }
                    CcStatusPill(text = if (s?.active == true) "active" else (s?.status ?: "none"), color = if (s?.active == true) CcColor.Mint else CcColor.Orange)
                }
            }
            if (ui.plans.isNotEmpty()) {
                Title("Plans")
                ui.plans.forEach { pl ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(pl.name, fontWeight = FontWeight.Medium)
                                pl.priceBdt?.let { Text("৳$it / month", color = CcColor.TextSecondary, fontSize = 12.sp) }
                            }
                            pl.id?.let { id ->
                                Button(onClick = { vm.pay(id) }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp, vertical = 4.dp)) {
                                    Text("Pay", fontSize = 13.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    ui.toast?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2400); vm.clearToast() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) {
                Text(it, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.padding(12.dp))
            }
        }
    }
}

// ---------- AI chat ----------
@Composable
fun DoctorAiChatScreen(vm: AiChatViewModel) {
    val ui by vm.state.collectAsState()
    var input by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (ui.messages.isEmpty()) item { Text("Ask a clinical question. Answers are assistive — always confirm.", color = CcColor.TextSecondary) }
            items(ui.messages) { m ->
                val mine = m.role == "user"
                Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                    Surface(
                        color = if (mine) CcColor.Primary else CcColor.Surface,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(0.85f),
                    ) {
                        Text(
                            m.content,
                            modifier = Modifier.padding(12.dp),
                            color = if (mine) androidx.compose.ui.graphics.Color.White else CcColor.TextPrimary,
                        )
                    }
                }
            }
            if (ui.sending) item { Text("…", color = CcColor.TextSecondary) }
        }
        ui.error?.let { Text(it, color = CcColor.ErrorRed, fontSize = 12.sp) }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f), placeholder = { Text("Message") }, singleLine = true)
            IconButton(onClick = { vm.send(input); input = "" }) { Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = MaterialTheme.colorScheme.primary) }
        }
    }
}

// ---------- Messages ----------
@Composable
fun DoctorMessagesScreen(vm: DoctorMessagesViewModel) {
    val ui by vm.state.collectAsState()
    var input by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    if (ui.openPatientId != null) {
        Column(Modifier.fillMaxSize().padding(16.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(onClick = { vm.back() }) { Text("Back") }
                Spacer(Modifier.width(12.dp))
                Text(ui.openPatientName ?: "", fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(8.dp))
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.thread) { m ->
                    val mine = m.senderRole != "patient"
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                        Surface(color = if (mine) CcColor.Primary else CcColor.Surface, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth(0.85f)) {
                            Text(m.content, modifier = Modifier.padding(12.dp), color = if (mine) androidx.compose.ui.graphics.Color.White else CcColor.TextPrimary)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                OutlinedTextField(value = input, onValueChange = { input = it }, modifier = Modifier.weight(1f), placeholder = { Text("Reply") }, singleLine = true)
                IconButton(onClick = { vm.send(input); input = "" }) { Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = MaterialTheme.colorScheme.primary) }
            }
        }
        return
    }
    State(ui.loading, ui.error) {
        if (ui.inbox.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Text("No conversations.", color = CcColor.TextSecondary) }
            return@State
        }
        LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(ui.inbox) { t ->
                CcCard(Modifier.fillMaxWidth().clickable { vm.open(t.patientId, t.patientName) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CcAvatar(t.patientName)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(t.patientName, fontWeight = FontWeight.SemiBold)
                            t.lastMessage?.let { Text(it, color = CcColor.TextSecondary, fontSize = 12.sp, maxLines = 1) }
                        }
                    }
                }
            }
        }
    }
}

// ---------- My chambers ----------
@Composable
fun DoctorChambersScreen(vm: DoctorChambersViewModel) {
    val ui by vm.state.collectAsState()
    var name by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var schedule by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        CcCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Add chamber", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Chamber name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = city, onValueChange = { city = it }, label = { Text("City") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(value = schedule, onValueChange = { schedule = it }, label = { Text("Schedule") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                OutlinedTextField(value = address, onValueChange = { address = it }, label = { Text("Address") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                Button(onClick = { vm.add(name, city, address, schedule); name = ""; city = ""; address = ""; schedule = "" }, modifier = Modifier.fillMaxWidth()) { Text("Add chamber") }
                ui.error?.let { Text(it, color = CcColor.ErrorRed, fontSize = 12.sp) }
            }
        }
        Spacer(Modifier.height(12.dp))
        if (ui.loading) {
            Box(Modifier.fillMaxWidth().padding(24.dp), Alignment.Center) { CircularProgressIndicator() }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (ui.items.isEmpty()) item { Text("No chambers yet.", color = CcColor.TextSecondary) }
                items(ui.items) { c ->
                    CcCard(Modifier.fillMaxWidth()) {
                        Column {
                            Text(c.name, fontWeight = FontWeight.SemiBold)
                            listOfNotNull(c.city, c.address).joinToString(" · ").takeIf { it.isNotBlank() }?.let {
                                Text(it, color = CcColor.TextSecondary, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }
    ui.toast?.let {
        LaunchedEffect(it) { kotlinx.coroutines.delay(2000); vm.clearToast() }
        Box(Modifier.fillMaxSize().padding(24.dp), Alignment.BottomCenter) {
            Surface(color = CcColor.Primary, shape = RoundedCornerShape(8.dp)) { Text(it, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.padding(12.dp)) }
        }
    }
}
