plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.mydocbd.data"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
        consumerProguardFiles("consumer-rules.pro")
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
    buildFeatures { compose = false }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    api(project(":core:network"))
    api(project(":core:model"))
    // This module declares the Retrofit interface, so it needs retrofit on its
    // own classpath — :core:network keeps it as implementation deliberately.
    api(libs.retrofit)
    // Multipart report upload builds its own request bodies.
    api(libs.okhttp)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
}
