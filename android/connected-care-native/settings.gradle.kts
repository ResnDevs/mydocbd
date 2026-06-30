pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "connected-care-native"
include(":app")
include(
    ":core:designsystem",
    ":core:model",
    ":core:network",
    ":core:auth",
    ":core:common",
    ":core:ui",
    ":core:data",
)
include(
    ":feature:auth",
    ":feature:site",
    ":feature:patient",
    ":feature:blood",
    ":feature:doctor",
    ":feature:assistant",
    ":feature:admin",
    ":feature:org",
    ":feature:backend",
)
