package health.connectedcare.nativeapp.navigation

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import health.connectedcare.nativeapp.designsystem.CcColor

@Composable
fun PortalDrawer(
    items: List<DrawerItem>,
    currentRoute: String?,
    onItemClick: (DrawerItem) -> Unit,
) {
    ModalDrawerSheet {
        Text(
            text = "Connected Care",
            modifier = Modifier
                .fillMaxWidth()
                .padding(24.dp),
        )
        Column {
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
    }
}
