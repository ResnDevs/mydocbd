# Connected Care — R8 keep rules for the release build.
# The app uses reflection-based JSON (kotlinx-serialization) + Retrofit; without
# these rules R8 strips generated serializers / interface metadata and the
# release build crashes at runtime on the first network call.

# ---- kotlinx.serialization ----
# Keep the runtime + generated serializers.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
# Keep the Companion + generated $serializer of every @Serializable class.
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
# Keep the app's serializable DTO/model classes and their members outright
# (belt-and-suspenders — these are the exact classes deserialized from the API).
-keep @kotlinx.serialization.Serializable class health.connectedcare.nativeapp.** { *; }
-keepclassmembers class health.connectedcare.nativeapp.** {
    *** Companion;
}
-keep,includedescriptorclasses class health.connectedcare.nativeapp.**$$serializer { *; }

# ---- Retrofit / OkHttp / Okio ----
-keepattributes Signature, Exceptions
# Retrofit interface methods use generic return types resolved via reflection.
-keep,allowobfuscation,allowshrinking interface retrofit2.Call
-keep,allowobfuscation,allowshrinking class retrofit2.Response
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation
# Keep our Retrofit API interfaces (annotations + method signatures).
-keep interface health.connectedcare.nativeapp.**Api { *; }
-keep,allowobfuscation,allowshrinking @interface retrofit2.http.**
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn retrofit2.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# ---- Tink / EncryptedSharedPreferences (androidx.security) ----
# Tink references compile-only errorprone annotations that aren't on the runtime
# classpath; R8 fails on missing classes by default, so silence these.
-dontwarn com.google.errorprone.annotations.**
-dontwarn com.google.crypto.tink.**
-keep class com.google.crypto.tink.** { *; }
-keep class androidx.security.crypto.** { *; }

# ---- Compose / Kotlin metadata ----
-keep class kotlin.Metadata { *; }
-dontwarn kotlinx.serialization.**
