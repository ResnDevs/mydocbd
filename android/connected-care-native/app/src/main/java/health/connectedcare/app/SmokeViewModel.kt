package health.connectedcare.app

import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.network.ApiClient
import kotlinx.coroutines.flow.StateFlow
import retrofit2.Retrofit
import javax.inject.Inject

/**
 * P0 smoke ViewModel. Injecting both [AuthState] and [Retrofit] forces the full Hilt graph
 * (network + auth + session) to instantiate, proving DI is wired end to end.
 */
@HiltViewModel
class SmokeViewModel @Inject constructor(
    authState: AuthState,
    retrofit: Retrofit,
) : ViewModel() {
    val sessionState: StateFlow<health.connectedcare.app.model.Session?> = authState.session
    val apiBaseUrl: String = retrofit.baseUrl().toString()
    val expectedBaseUrl: String = ApiClient.BASE_URL
}
