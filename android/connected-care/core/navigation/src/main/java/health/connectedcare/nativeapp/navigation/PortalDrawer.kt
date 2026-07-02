package health.connectedcare.nativeapp.navigation

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import health.connectedcare.nativeapp.designsystem.CcColor

@Composable
fun PortalDrawer(
    items: List<DrawerItem>,
    currentRoute: String?,
    onItemClick: (DrawerItem) -> Unit,
    headerTitle: String = "Connected Care",
    onLogout: (() -> Unit)? = null,
) {
    ModalDrawerSheet {
        Text(
            text = headerTitle,
            color = CcColor.Primary,
            fontWeight = FontWeight.SemiBold,
            fontSize = 18.sp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(24.dp),
        )
        Column(Modifier.weight(1f)) {
            items.forEach { item ->
                NavigationDrawerItem(
                    label = { Text(item.label) },
                    icon = { Icon(item.icon, contentDescription = null) },
                    selected = item.route == currentRoute,
                    onClick = { onItemClick(item) },
                    colors = NavigationDrawerItemDefaults.colors(
                        selectedContainerColor = CcColor.Primary.copy(alpha = 0.12f),
                        selectedTextColor = CcColor.Primary,
                        selectedIconColor = CcColor.Primary,
                    ),
                    modifier = Modifier.padding(horizontal = 12.dp),
                )
            }
        }
        if (onLogout != null) {
            HorizontalDivider()
            NavigationDrawerItem(
                label = { Text("Log out") },
                icon = { Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null) },
                selected = false,
                onClick = onLogout,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            )
        }
    }
}
