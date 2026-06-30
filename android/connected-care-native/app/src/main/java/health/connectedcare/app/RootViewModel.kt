package health.connectedcare.app

import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import health.connectedcare.app.auth.AuthState
import health.connectedcare.app.model.Session
import kotlinx.coroutines.flow.StateFlow
import javax.inject.Inject

@HiltViewModel
class RootViewModel @Inject constructor(
    private val authState: AuthState,
) : ViewModel() {
    val session: StateFlow<Session?> = authState.session
    fun logout() = authState.clear()
}
