plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    // Applied conditionally in :app only when google-services.json is present,
    // so a fresh clone without the Firebase config still builds.
    id("com.google.gms.google-services") version "4.4.2" apply false
}
