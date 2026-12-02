package com.cleanpilot.trash

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.cleanpilot.CleanPilotApp
import java.util.concurrent.TimeUnit

class TrashPurgeWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as CleanPilotApp).container
        if (!container.settings.autoPurgeTrash) return Result.success()
        if (!container.permissions.hasAllFilesAccess()) return Result.success()
        container.trash.purgeExpired()
        return Result.success()
    }

    companion object {
        private const val NAME = "trash-purge"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<TrashPurgeWorker>(1, TimeUnit.DAYS).build()
            WorkManager.getInstance(context)
                .enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}
