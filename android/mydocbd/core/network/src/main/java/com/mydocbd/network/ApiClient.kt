package com.mydocbd.network

import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit

object ApiClient {
    val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        isLenient = true
        coerceInputValues = true
    }

    /**
     * One client per token store. The auth header is added by an interceptor so
     * no call site can forget it, and a 401 clears the session in one place.
     */
    fun retrofit(tokenStore: TokenStore, onUnauthorized: () -> Unit = {}): Retrofit {
        val client = OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val req = chain.request().newBuilder().apply {
                    tokenStore.token?.let { header("Authorization", "Bearer $it") }
                    tokenStore.branchId?.takeIf { it.isNotBlank() }?.let { header("x-branch-id", it) }
                    header("Accept", "application/json")
                }.build()
                val res = chain.proceed(req)
                if (res.code == 401) {
                    tokenStore.clear()
                    onUnauthorized()
                }
                res
            }
            .build()

        return Retrofit.Builder()
            .baseUrl(ApiConfig.BASE_URL)
            .client(client)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
    }
}
