package com.mydocbd.feature.patient

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val SEXES = listOf("M", "F")

/**
 * Self check-in: scan the code on the chamber door, take your own serial.
 *
 * The scanned value is a URL, and only its last path segment is used. Anything
 * else on the wall — a random QR on a poster — simply fails the lookup, because
 * the server treats an unknown or rotated token exactly like one that never
 * existed.
 */
@Composable
fun SelfCheckInScreen(repo: DynamicRepository) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var token by remember { mutableStateOf<String?>(null) }
    var scanError by remember { mutableStateOf<String?>(null) }
    var serial by remember { mutableStateOf<Pair<String, Int>?>(null) }

    val scanner = remember {
        GmsBarcodeScanning.getClient(
            context,
            GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build(),
        )
    }

    fun scan() {
        scanError = null
        scanner.startScan()
            .addOnSuccessListener { code ->
                val raw = code.rawValue?.trim().orEmpty()
                // The poster encodes a URL; the token is its last segment.
                val found = raw.substringAfterLast('/').substringBefore('?').takeIf { it.isNotBlank() }
                if (found == null) scanError = "That code is empty."
                else token = found
            }
            .addOnCanceledListener { scanError = null }
            .addOnFailureListener { scanError = it.message ?: "Could not open the scanner." }
    }

    val taken = serial
    if (taken != null) {
        MdScreen {
            MdCard {
                MdCardHeader("You are checked in", badge = { MdBadge("Serial", MdTone.Success) })
                Column(Modifier.padding(CcSpace.s5), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    Text(
                        taken.first,
                        fontSize = CcType.x3xl,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(
                        if (taken.second <= 0) "You are next." else "${taken.second} ahead of you.",
                        fontSize = CcType.md,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    MdGhostButton("Check in somewhere else", { serial = null; token = null }, Modifier.fillMaxWidth())
                }
            }
        }
        return
    }

    val active = token
    if (active == null) {
        MdScreen {
            MdCard {
                MdCardHeader("Take your own serial")
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    Text(
                        "Scan the code printed at the chamber door and you join the queue without " +
                            "waiting at the desk.",
                        fontSize = CcType.base,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    scanError?.let { MdBanner(it, MdTone.Danger, onDismiss = { scanError = null }) }
                    MdPrimaryButton("Scan the chamber code", ::scan, Modifier.fillMaxWidth())
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Icon(
                            Icons.Filled.QrCodeScanner,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(16.dp),
                        )
                        Spacer(Modifier.width(CcSpace.s2))
                        Text(
                            "Nothing is shared until you confirm your details.",
                            fontSize = CcType.xs,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
        return
    }

    CheckInForm(repo, active, onBack = { token = null }) { t, ahead -> serial = t to ahead }
}

@Composable
private fun CheckInForm(
    repo: DynamicRepository,
    token: String,
    onBack: () -> Unit,
    onDone: (String, Int) -> Unit,
) {
    val chamber = rememberRemote(token) { repo.get("public/checkin/$token") }
    val me = rememberRemote("me") { repo.get("me") }

    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("M") }
    var complaint by remember { mutableStateOf("") }
    var seeded by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    // Prefill from the signed-in patient so the form is a confirmation, not re-entry.
    if (!seeded && me.data != null) {
        name = me.data.firstText("name", "user.name", "patient.name").orEmpty()
        phone = me.data.firstText("phone", "user.phone", "patient.phone").orEmpty()
        age = me.data.firstText("age", "patient.age").orEmpty()
        me.data.firstText("sex", "patient.sex")?.let { if (it == "M" || it == "F") sex = it }
        seeded = true
    }

    MdPageState(chamber.loading, chamber.error, onRetry = chamber.reload) {
        MdScreen {
            MdCard {
                MdCardHeader(
                    chamber.data.firstText("chamberName") ?: "Chamber",
                    action = { TextButton(onClick = onBack) { Text("Scan again") } },
                )
                Column(Modifier.padding(CcSpace.s4)) {
                    Text(
                        listOfNotNull(
                            chamber.data.firstText("doctorName"),
                            chamber.data.firstText("organizationName"),
                            chamber.data.firstText("city"),
                        ).joinToString(" · "),
                        fontSize = CcType.base,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            MdCard {
                MdCardHeader("Your details")
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                    MdField("Full name", name, { name = it; error = null })
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
                        MdField("Mobile", phone, { phone = it; error = null }, Modifier.weight(1f), numeric = true)
                        MdField("Age", age, { age = it.filter(Char::isDigit).take(3) }, Modifier.weight(1f), numeric = true)
                    }
                    Text("Sex", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    MdChips(SEXES, sex, { sex = it }, labels = { if (it == "M") "Male" else "Female" })
                    MdVoiceField("What is the problem?", complaint, { complaint = it }, placeholder = "Fever for 3 days", lines = 2)
                    error?.let { MdBanner(it, MdTone.Danger, onDismiss = { error = null }) }
                    MdPrimaryButton(
                        "Take my serial",
                        {
                            val years = age.toIntOrNull()
                            when {
                                name.trim().length < 2 -> error = "Enter your full name."
                                phone.trim().length < 6 -> error = "Enter your mobile number."
                                years == null -> error = "Enter your age."
                                else -> {
                                    busy = true
                                    scope.launch {
                                        repo.post(
                                            "public/checkin/$token",
                                            buildJsonObject {
                                                put("name", name.trim())
                                                put("phone", phone.trim())
                                                put("age", years)
                                                put("sex", sex)
                                                if (complaint.isNotBlank()) put("complaint", complaint.trim())
                                            },
                                        ).fold(
                                            { res -> onDone(res.firstText("token") ?: "—", res.int("ahead") ?: 0) },
                                            { error = it.message },
                                        )
                                        busy = false
                                    }
                                }
                            }
                        },
                        Modifier.fillMaxWidth(),
                        loading = busy,
                    )
                }
            }
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
