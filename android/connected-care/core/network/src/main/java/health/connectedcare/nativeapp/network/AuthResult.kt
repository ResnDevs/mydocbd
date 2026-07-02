package health.connectedcare.nativeapp.network

sealed interface AuthResult<out T> {
    data class Success<T>(val data: T) : AuthResult<T>
    data class MultipleAccounts(val accounts: List<health.connectedcare.nativeapp.model.AccountOption>) : AuthResult<Nothing>
    data class Requires2fa(val challengeToken: String) : AuthResult<Nothing>
    data class Error(val message: String) : AuthResult<Nothing>
}
