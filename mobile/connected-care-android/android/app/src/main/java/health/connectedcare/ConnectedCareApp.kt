package health.connectedcare

import android.app.Application
import com.google.firebase.FirebaseApp

class ConnectedCareApp : Application() {
    override fun onCreate() {
        super.onCreate()
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(this)
        }
    }
}
