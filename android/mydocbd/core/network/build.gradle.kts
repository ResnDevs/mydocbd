plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.mydocbd.network"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
        consumerProguardFiles("consumer-rules.pro")
        // Production API. Override for a local backend with
        //   -PapiBaseUrl=http://10.0.2.2:3000/api/v1/
        // The trailing slash matters to Retrofit's URL resolution.
        buildConfigField(
            "String",
            "BASE_URL",
            "\"${project.findProperty("apiBaseUrl") ?: "https://mydocbd-api.resndevs.com/api/v1/"}\"",
        )
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
    buildFeatures { compose = false; buildConfig = true }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    api(project(":core:model"))
    implementation(libs.retrofit)
    implementation(libs.retrofit.converter.kotlinx.serialization)
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging.interceptor)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.androidx.security.crypto)
}
