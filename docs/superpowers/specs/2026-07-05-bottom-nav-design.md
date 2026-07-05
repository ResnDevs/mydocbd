# Bottom Navigation Bar Design

**Goal:** Add a Material3 bottom navigation bar to every portal (Doctor, Assistant, Patient, Org, Admin, Backend) as a fast-path shortcut to each role's 4 most-used destinations, without removing or hiding anything from the existing hamburger drawer. The existing top app bar (hamburger + screen title) is unchanged — it already serves as the "top nav bar."

## Problem

Every portal's `RootNavHost` currently exposes navigation only through a `ModalNavigationDrawer` (hamburger). Portals carry 4-18 destinations each, so reaching a frequently-used screen (Queue, Patients, Messages) requires opening the drawer every time. A bottom nav bar surfaces the top few destinations per role directly, matching standard Android/Google-app navigation patterns.

## Data model change

`core/navigation/.../PortalDestination.kt` gains one additive field:

```kotlin
data class PortalDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val showInBottomNav: Boolean = false,
    val content: @Composable () -> Unit,
)
```

Default `false` — no existing call site breaks. Each portal's `xPortalDestinations()` function sets `showInBottomNav = true` on exactly 4 entries (chosen below). The drawer (`PortalDrawer`) is unchanged and keeps listing every destination, including the 4 promoted ones — bottom nav is a shortcut, not a replacement.

## Chrome change — `RootNavHost.kt` only

- Compute `bottomItems = destinations.filter { it.showInBottomNav }`.
- Add a Material3 `NavigationBar` as the outer `Scaffold`'s `bottomBar`, built from `bottomItems`. Each `NavigationBarItem` reuses the destination's existing `icon`/`label` — no new assets.
- Selection state follows `currentRoute`, same source of truth the drawer already uses.
- Extract the existing "navigate + `popUpTo(start)` + `launchSingleTop` + `restoreState`" block (currently only in the drawer's `onItemClick`) into one private `navigateTo(route)` helper inside `RootNavHost`. Both drawer-item clicks and bottom-nav-item clicks call it, so behavior (including per-tab back-stack preservation via `restoreState`/`saveState`) stays identical between the two entry points.
- No changes to `PortalTopBar.kt` or any individual screen. `Scaffold`'s `padding` param already accounts for both top and bottom bars.

## Per-portal bottom-nav picks

Chosen from each portal's existing destination order (already importance-ranked in source), with one deliberate substitution noted below.

| Portal | Bottom nav (4) |
|---|---|
| Doctor | Dashboard, Queue, Patients, Appointments |
| Assistant | Dashboard, Queue, Patients, Appointments *(substituted for "Register Patient" — redundant with the Dashboard "+" FAB already shipped in v1.3.2)* |
| Patient | Home, Medicines, Prescriptions, Appointments |
| Org | Dashboard, Doctors, Billing, Help & FAQ *(Org only has 4 total destinations, so all 4 land here)* |
| Admin | Dashboard, Patients, Staff, Doctors |
| Backend | Overview, Organizations, Users, Payments |

## Out of scope (YAGNI)

- No unread-count badges on bottom nav items.
- No explicit "More" catch-all tab — the hamburger/drawer already covers the long tail (this mirrors how Google Drive/Photos combine a 4-5-item bottom bar with a full drawer/menu for everything else).
- No hide-on-scroll or hide-when-drilled-in behavior for the bottom bar — it stays visible at every depth within a tab, matching Instagram/most Android apps.

## Testing

Manual verification per portal on the emulator: launch each of the 6 roles, confirm bottom nav renders with the right 4 items highlighted correctly for `currentRoute`, confirm drawer still lists all destinations including the 4 promoted ones, confirm switching tabs and back preserves each tab's inner scroll/back-stack state (e.g. Doctor Patients tab mid-Prescribe flow, switch to Queue and back — still on Prescribe).
