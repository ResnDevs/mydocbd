package com.mydocbd.feature.doctor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.mydocbd.data.ClinicRepository
import com.mydocbd.model.DoctorDashboard
import com.mydocbd.model.Patient
import com.mydocbd.network.ApiResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** loading / error / data, the shape every screen renders through MdPageState. */
data class Async<T>(val loading: Boolean = true, val error: String? = null, val data: T? = null)

class DashboardViewModel(private val repo: ClinicRepository) : ViewModel() {
    private val _state = MutableStateFlow(Async<DoctorDashboard>())
    val state: StateFlow<Async<DoctorDashboard>> = _state.asStateFlow()

    init { load() }

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            _state.value = when (val r = repo.doctorDashboard()) {
                is ApiResult.Ok -> Async(false, null, r.data)
                is ApiResult.Failure -> Async(false, r.message, null)
            }
        }
    }
}

class PatientsViewModel(private val repo: ClinicRepository) : ViewModel() {
    private val _state = MutableStateFlow(Async<List<Patient>>())
    val state: StateFlow<Async<List<Patient>>> = _state.asStateFlow()

    private val _query = MutableStateFlow("")
    val query: StateFlow<String> = _query.asStateFlow()

    init { load() }

    fun setQuery(q: String) {
        _query.value = q
        // The API only searches from three characters; below that show the list.
        if (q.isBlank() || q.length > 2) load()
    }

    fun load() {
        _state.value = _state.value.copy(loading = true, error = null)
        viewModelScope.launch {
            val q = _query.value
            val r = if (q.length > 2) repo.searchPatients(q) else repo.patients().let { p ->
                when (p) {
                    is ApiResult.Ok -> ApiResult.Ok(p.data.items)
                    is ApiResult.Failure -> p
                }
            }
            _state.value = when (r) {
                is ApiResult.Ok -> Async(false, null, r.data)
                is ApiResult.Failure -> Async(false, r.message, null)
            }
        }
    }
}
