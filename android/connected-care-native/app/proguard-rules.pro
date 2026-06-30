# kotlinx.serialization — keep @Serializable metadata
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class **$$serializer { *; }
-keepclasseswithmembers class health.connectedcare.app.**.model.** {
    *** Companion;
}
-keep,includedescriptorclasses class health.connectedcare.app.**$$serializer { *; }

# Retrofit / OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn retrofit2.**
-keepattributes Signature, Exceptions

# Tink / EncryptedSharedPreferences pull in errorprone annotations not on the runtime classpath
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
-dontwarn com.google.crypto.tink.**
