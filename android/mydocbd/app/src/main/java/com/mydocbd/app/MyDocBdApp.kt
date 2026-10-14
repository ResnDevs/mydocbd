package com.mydocbd.app

import android.app.Application
import com.mydocbd.data.AppContainer

class MyDocBdApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
