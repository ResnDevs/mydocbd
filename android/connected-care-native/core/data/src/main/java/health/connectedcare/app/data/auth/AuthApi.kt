package health.connectedcare.app.data.auth

import health.connectedcare.app.model.AuthResponse
import health.connectedcare.app.model.ChangePasswordRequest
import health.connectedcare.app.model.ForgotPasswordRequest
import health.connectedcare.app.model.LoginRequest
import health.connectedcare.app.model.MessageResponse
import health.connectedcare.app.model.OtpSendRequest
import health.connectedcare.app.model.OtpVerifyRequest
import health.connectedcare.app.model.PnvLoginRequest
import health.connectedcare.app.model.PnvStatus
import health.connectedcare.app.model.RegisterDoctorRequest
import health.connectedcare.app.model.RegisterPatientRequest
import health.connectedcare.app.model.RegisterSendOtpRequest
import health.connectedcare.app.model.RegisterVerifyOtpRequest
import health.connectedcare.app.model.RegisterVerifyResponse
import health.connectedcare.app.model.ResetPasswordRequest
import health.connectedcare.app.model.TwoFaCompleteRequest
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface AuthApi {
    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): Response<AuthResponse>

    @POST("auth/otp/send")
    suspend fun otpSend(@Body body: OtpSendRequest): Response<MessageResponse>

    @POST("auth/otp/verify")
    suspend fun otpVerify(@Body body: OtpVerifyRequest): Response<AuthResponse>

    @POST("auth/2fa/complete")
    suspend fun twoFaComplete(@Body body: TwoFaCompleteRequest): Response<AuthResponse>

    @GET("auth/pnv/status")
    suspend fun pnvStatus(): Response<PnvStatus>

    @POST("auth/pnv/login")
    suspend fun pnvLogin(@Body body: PnvLoginRequest): Response<AuthResponse>

    @POST("auth/forgot-password")
    suspend fun forgotPassword(@Body body: ForgotPasswordRequest): Response<MessageResponse>

    @POST("auth/reset-password")
    suspend fun resetPassword(@Body body: ResetPasswordRequest): Response<MessageResponse>

    @POST("auth/register/send-otp")
    suspend fun registerSendOtp(@Body body: RegisterSendOtpRequest): Response<MessageResponse>

    @POST("auth/register/verify-otp")
    suspend fun registerVerifyOtp(@Body body: RegisterVerifyOtpRequest): Response<RegisterVerifyResponse>

    @POST("auth/register/patient")
    suspend fun registerPatient(@Body body: RegisterPatientRequest): Response<AuthResponse>

    @POST("auth/register/doctor")
    suspend fun registerDoctor(@Body body: RegisterDoctorRequest): Response<AuthResponse>

    @POST("auth/change-password")
    suspend fun changePassword(@Body body: ChangePasswordRequest): Response<MessageResponse>
}
