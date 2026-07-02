plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "health.connectedcare.nativeapp.network"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
        buildConfigField("String", "BASE_URL", "\"${project.findProperty("apiBaseUrl") ?: "https://drchamber-api.vercel.app/api/v1/"}\"")
    }
    buildFeatures {
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":core:model"))
    implementation(project(":core:auth"))

    implementation(libs.retrofit)
    implementation(libs.retrofit.converter.kotlinx.serialization)
    implementation(libs.okhttp)
    // Must be `implementation`, not `debugImplementation`: ApiClient (in src/main)
    // references HttpLoggingInterceptor unconditionally and only gates the log
    // LEVEL at runtime, so a release build needs the class on the classpath too.
    implementation(libs.okhttp.logging.interceptor)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
}
