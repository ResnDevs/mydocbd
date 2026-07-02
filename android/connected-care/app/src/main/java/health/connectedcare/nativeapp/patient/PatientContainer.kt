package health.connectedcare.nativeapp.patient

import android.content.Context
import health.connectedcare.nativeapp.auth.TokenStore
import health.connectedcare.nativeapp.data.patient.PatientRepository
import health.connectedcare.nativeapp.data.patient.createPatientRepository

class PatientContainer(context: Context) {
    private val tokenStore = TokenStore(context.applicationContext)
    val repository: PatientRepository = createPatientRepository(tokenStore)
}
