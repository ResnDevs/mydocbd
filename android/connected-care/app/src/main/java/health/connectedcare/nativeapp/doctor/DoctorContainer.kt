package health.connectedcare.nativeapp.doctor

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.doctor.DoctorRepository
import health.connectedcare.nativeapp.data.doctor.createDoctorRepository

class DoctorContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: DoctorRepository = createDoctorRepository(tokenStore)
}
