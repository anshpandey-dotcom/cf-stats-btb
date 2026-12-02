package com.cleanpilot

import android.app.Application
import com.cleanpilot.trash.TrashPurgeWorker

class CleanPilotApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        TrashPurgeWorker.schedule(this)
    }
}
