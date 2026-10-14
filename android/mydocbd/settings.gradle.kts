pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}

rootProject.name = "MyDocBD"

include(":app")

// Shared layers, lowest first. Nothing in :core may depend on a :feature.
include(":core:designsystem", ":core:model", ":core:network", ":core:data", ":core:ui", ":core:navigation")

// One module per portal, mirroring the web's portal split so a screen has an
// obvious home and the six portals can be built out independently.
include(
    ":feature:auth",
    ":feature:doctor",
    ":feature:assistant",
    ":feature:patient",
    ":feature:org",
    ":feature:admin",
    ":feature:backend",
    ":feature:lab",
)
