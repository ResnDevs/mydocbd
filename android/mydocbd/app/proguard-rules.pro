# MyDocBD release rules.
#
# The release build shrinks and obfuscates, which breaks two things by default:
# Retrofit's reflective reading of interface annotations and generic return
# types, and kotlinx.serialization's generated serializers. Retrofit, OkHttp and
# Coil ship their own consumer rules; the rest is here.

# ── Retrofit / OkHttp ────────────────────────────────────────────────────────
# Suspend functions return their type through a synthetic Continuation, and
# Retrofit reads that generic signature at runtime.
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations
-keepattributes AnnotationDefault

-keep,allowobfuscation,allowshrinking interface retrofit2.Call
-keep,allowobfuscation,allowshrinking class retrofit2.Response
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation

# Our own API interfaces are called only through Retrofit's proxy, so nothing
# references their methods and R8 would otherwise strip them.
-keep,allowobfuscation interface com.mydocbd.data.MyDocApi { *; }
-keep,allowobfuscation interface com.mydocbd.data.RawApi { *; }

# OkHttp pulls in optional platform APIs that are absent on Android.
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# ── kotlinx.serialization ────────────────────────────────────────────────────
# The compiler plugin writes a `Companion.serializer()` and a `$serializer`
# class for every @Serializable type; both are reached only reflectively.
-if @kotlinx.serialization.Serializable class **
-keepclassmembers class <1> {
    static <1>$Companion Companion;
}
-if @kotlinx.serialization.Serializable class ** {
    static **$* *;
}
-keepclassmembers class <2>$<3> {
    kotlinx.serialization.KSerializer serializer(...);
}
-if @kotlinx.serialization.Serializable class **
-keepclassmembers class <1> {
    *** Companion;
}
-keepclasseswithmembers class ** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.mydocbd.model.**$$serializer { *; }
-keepclassmembers class com.mydocbd.model.** {
    *** Companion;
}
-keep class com.mydocbd.data.ChamberBody { *; }
-keep class com.mydocbd.data.CheckInBody { *; }
-keep class com.mydocbd.data.CheckInResult { *; }
-keep class com.mydocbd.data.PatientPage { *; }
-dontwarn kotlinx.serialization.**

# ── AndroidX security-crypto ─────────────────────────────────────────────────
# Tink reads optional protobuf/JSS classes that are not on the Android boot path.
-dontwarn com.google.crypto.tink.**
-dontwarn javax.annotation.**

# Keep enough of a stack trace to act on a crash report.
-keepattributes SourceFile, LineNumberTable
-renamesourcefileattribute SourceFile

# Keep warning-level logging. The release build is what runs in clinics, and a
# network failure there is the one thing that most needs to be diagnosable from
# a bug report. Verbose/debug logs are still stripped by the default rules.
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}
