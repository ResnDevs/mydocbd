plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.compose.compiler) apply false
}

/*
 * One lint check is switched off for every module, and only one.
 *
 * `NullSafeMutableLiveData` ships with androidx.lifecycle and crashes outright
 * under this AGP/Kotlin pair — "Found class KaCallableMemberCall, but interface
 * was expected", a binary incompatibility between the bundled lint and the
 * Kotlin 2.2 analysis API. It takes the whole release build down with it. The
 * app uses no LiveData at all, so the check has nothing to say here; the
 * alternative fixes (turning off lintVital, or abortOnError=false) would hide
 * every other check's findings as well, which is a far worse trade.
 */
subprojects {
    plugins.withId("com.android.base") {
        extensions.configure<com.android.build.api.dsl.CommonExtension<*, *, *, *, *, *>>("android") {
            lint { disable += "NullSafeMutableLiveData" }
        }
    }
}
