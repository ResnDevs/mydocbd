package health.connectedcare.app.data.di

import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.network.ApiClient
import health.connectedcare.app.network.AuthInterceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {
    @Provides
    @Singleton
    fun okHttpClient(auth: AuthState): OkHttpClient =
        OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(auth, auth))
            .addInterceptor(
                HttpLoggingInterceptor().apply { level = HttpLoggingInterceptor.Level.BASIC },
            )
            .build()

    @Provides
    @Singleton
    fun retrofit(client: OkHttpClient): Retrofit = ApiClient.retrofit(client)
}
