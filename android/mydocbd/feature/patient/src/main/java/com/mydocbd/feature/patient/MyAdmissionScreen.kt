package com.mydocbd.feature.patient

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Hotel
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.mydocbd.data.DynamicRepository
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.ui.*

/**
 * The patient's own stay — ward, bed, and how long they have been in.
 *
 * Reads /me/admission, which resolves the caller's own record server-side and
 * returns at most one admission. There is no id to change in a URL, so this
 * screen cannot be pointed at anyone else's bed; the ward and bed lists the
 * staff portals use are refused outright for this role.
 */
@Composable
fun MyAdmissionScreen(repo: DynamicRepository) {
    val remote = rememberRemote("my-admission") { repo.get("me/admission") }

    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val admitted = remote.data.bool("admitted") == true
        val stay = remote.data.at("admission").jobj()

        MdScreen {
            if (!admitted || stay == null) {
                MdCard {
                    MdEmptyState(
                        "You are not admitted",
                        "If you are staying in hospital, your ward and bed will show here.",
                        Icons.Filled.Hotel,
                    )
                }
                return@MdScreen
            }

            MdCard {
                MdCardHeader("Your bed", badge = { MdBadge("Admitted", MdTone.Info) })
                Column(Modifier.padding(CcSpace.s5), verticalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    Text(
                        "${stay.firstText("ward") ?: "Ward"} · ${stay.firstText("bed") ?: ""}",
                        fontSize = CcType.x2xl,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    stay.firstText("wardKind")?.let {
                        Text(it.uppercase(), fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    val days = stay.int("days") ?: 1
                    Text(
                        "Day $days of your stay",
                        fontSize = CcType.md,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }

            MdCard {
                MdCardHeader("Details")
                Column(Modifier.padding(CcSpace.s4), verticalArrangement = Arrangement.spacedBy(CcSpace.s1)) {
                    stay.firstText("doctor")?.let { MdKeyValue("Under the care of", it) }
                    stay.firstText("reason")?.let { MdKeyValue("Reason for admission", it) }
                    stay.firstText("admittedAt")?.let { MdKeyValue("Admitted", it) }
                    stay.firstText("attendantName")?.let { MdKeyValue("Attendant", it) }
                    stay.firstText("attendantPhone")?.let { MdKeyValue("Attendant mobile", it) }
                }
            }

            MdBanner(
                "Ask the nurse or the desk if anything here looks wrong — this is what the " +
                    "hospital's own records say.",
                MdTone.Info,
            )
            Spacer(Modifier.height(CcSpace.s8))
        }
    }
}
