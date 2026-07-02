package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.auth.TokenStore
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

/**
 * Single JSON config shared by the converter and every error-body parse.
 * The backend is untyped JS: real production rows carry explicit nulls,
 * numbers-as-strings and extra keys that demo data never had — so parse
 * as leniently as possible and coerce nulls into field defaults.
 */
val ApiJson: Json = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    isLenient = true
    explicitNulls = false
}

object ApiClient {
    /**
     * Shared Retrofit instance (one OkHttp client, one auth interceptor, one
     * converter). Portal API interfaces are created off this so they all share
     * the same auth + config.
     */
    fun retrofit(tokenStore: TokenStore): Retrofit {
        val loggingInterceptor = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BODY
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStore))
            .addInterceptor(loggingInterceptor)
            .build()

        val contentType = "application/json".toMediaType()
        return Retrofit.Builder()
            .baseUrl(ApiConfig.BASE_URL)
            .client(client)
            .addConverterFactory(ApiJson.asConverterFactory(contentType))
            .build()
    }

    fun create(tokenStore: TokenStore): AuthApi = retrofit(tokenStore).create(AuthApi::class.java)
}
