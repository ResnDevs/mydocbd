package health.connectedcare.app.data.di

import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import health.connectedcare.app.data.admin.AdminApi
import health.connectedcare.app.data.assistant.AssistantApi
import health.connectedcare.app.data.auth.AuthApi
import health.connectedcare.app.data.backend.BackendApi
import health.connectedcare.app.data.blood.BloodApi
import health.connectedcare.app.data.doctor.DoctorApi
import health.connectedcare.app.data.org.OrgApi
import health.connectedcare.app.data.patient.MeApi
import health.connectedcare.app.data.push.PushApi
import retrofit2.Retrofit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object ApiModule {
    @Provides
    @Singleton
    fun authApi(retrofit: Retrofit): AuthApi = retrofit.create(AuthApi::class.java)

    @Provides
    @Singleton
    fun meApi(retrofit: Retrofit): MeApi = retrofit.create(MeApi::class.java)

    @Provides
    @Singleton
    fun bloodApi(retrofit: Retrofit): BloodApi = retrofit.create(BloodApi::class.java)

    @Provides
    @Singleton
    fun doctorApi(retrofit: Retrofit): DoctorApi = retrofit.create(DoctorApi::class.java)

    @Provides
    @Singleton
    fun assistantApi(retrofit: Retrofit): AssistantApi = retrofit.create(AssistantApi::class.java)

    @Provides
    @Singleton
    fun adminApi(retrofit: Retrofit): AdminApi = retrofit.create(AdminApi::class.java)

    @Provides
    @Singleton
    fun orgApi(retrofit: Retrofit): OrgApi = retrofit.create(OrgApi::class.java)

    @Provides
    @Singleton
    fun backendApi(retrofit: Retrofit): BackendApi = retrofit.create(BackendApi::class.java)

    @Provides
    @Singleton
    fun pushApi(retrofit: Retrofit): PushApi = retrofit.create(PushApi::class.java)
}
