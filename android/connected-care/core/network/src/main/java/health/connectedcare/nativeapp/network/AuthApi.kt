package health.connectedcare.nativeapp.network

import health.connectedcare.nativeapp.model.AuthResponse
import health.connectedcare.nativeapp.model.ForgotPasswordRequest
import health.connectedcare.nativeapp.model.LoginRequest
import health.connectedcare.nativeapp.model.OtpSendRequest
import health.connectedcare.nativeapp.model.OtpSendResponse
import health.connectedcare.nativeapp.model.OtpVerifyRequest
import health.connectedcare.nativeapp.model.RegisterDoctorRequest
import health.connectedcare.nativeapp.model.RegisterPatientRequest
import health.connectedcare.nativeapp.model.RegisterSendOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpRequest
import health.connectedcare.nativeapp.model.RegisterVerifyOtpResponse
import health.connectedcare.nativeapp.model.ResetPasswordRequest
import health.connectedcare.nativeapp.model.SessionUser
import health.connectedcare.nativeapp.model.SimpleOkResponse
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface AuthApi {
    @POST("auth/otp/send")
    suspend fun sendOtp(@Body body: OtpSendRequest): OtpSendResponse

    @POST("auth/otp/verify")
    suspend fun verifyOtp(@Body body: OtpVerifyRequest): AuthResponse

    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponse

    @GET("auth/me")
    suspend fun me(): MeResponse

    @POST("auth/logout")
    suspend fun logout(): SimpleOkResponse

    @POST("auth/register/send-otp")
    suspend fun registerSendOtp(@Body body: RegisterSendOtpRequest): OtpSendResponse

    @POST("auth/register/verify-otp")
    suspend fun registerVerifyOtp(@Body body: RegisterVerifyOtpRequest): RegisterVerifyOtpResponse

    @POST("auth/register/doctor")
    suspend fun registerDoctor(@Body body: RegisterDoctorRequest): AuthResponse

    @POST("auth/register/patient")
    suspend fun registerPatient(@Body body: RegisterPatientRequest): AuthResponse

    @POST("auth/forgot-password")
    suspend fun forgotPassword(@Body body: ForgotPasswordRequest): SimpleOkResponse

    @POST("auth/reset-password")
    suspend fun resetPassword(@Body body: ResetPasswordRequest): SimpleOkResponse
}

@kotlinx.serialization.Serializable
data class MeResponse(val user: SessionUser)
