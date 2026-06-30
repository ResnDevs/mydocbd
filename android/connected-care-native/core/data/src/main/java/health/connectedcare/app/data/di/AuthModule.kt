package health.connectedcare.app.data.di

import android.content.Context
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.auth.SessionStore
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AuthModule {
    @Provides
    @Singleton
    fun sessionStore(@ApplicationContext context: Context): SessionStore =
        SessionStore.encrypted(context)

    @Provides
    @Singleton
    fun authState(store: SessionStore): AuthState = AuthState(store)
}
