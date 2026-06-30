-keepclassmembers class health.connectedcare.AppWebViewActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}

-keepattributes JavascriptInterface

-keep class health.connectedcare.BuildConfig { *; }

-keep class com.google.firebase.pnv.** { *; }
-dontwarn com.google.firebase.pnv.**

-keep class androidx.credentials.** { *; }
-keep class com.google.android.gms.auth.api.identity.** { *; }
-dontwarn androidx.credentials.**
