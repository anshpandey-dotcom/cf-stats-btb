package com.transcriptgrabber.service

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.transcriptgrabber.R
import com.transcriptgrabber.container
import com.transcriptgrabber.domain.JobPhase
import com.transcriptgrabber.domain.JobProgress
import com.transcriptgrabber.ui.MainActivity
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class JobService : LifecycleService() {
    private var work: Job? = null
    private var observer: Job? = null

    override fun onCreate() {
        super.onCreate()
        createChannels(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        val controller = container.jobController
        when (intent?.action) {
            ACTION_START -> begin()
            ACTION_PAUSE -> controller.pause()
            ACTION_RESUME -> controller.resume()
            ACTION_STOP -> {
                controller.stop()
                if (work?.isActive != true) stopSelf()
            }
            else -> if (work?.isActive != true) stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun begin() {
        val controller = container.jobController
        val request = controller.takePending()
        promote(buildNotification(this, controller.progress.value))
        if (request == null || work?.isActive == true) {
            if (work?.isActive != true) stopSelf()
            return
        }
        observer?.cancel()
        observer = lifecycleScope.launch {
            controller.progress.collect { progress ->
                if (progress.phase.isActive) notify(this@JobService, ONGOING_ID, buildNotification(this@JobService, progress))
                delay(1000)
            }
        }
        work = lifecycleScope.launch {
            try {
                container.jobEngine.run(request)
            } finally {
                observer?.cancel()
                val final = controller.progress.value
                ServiceCompat.stopForeground(this@JobService, ServiceCompat.STOP_FOREGROUND_REMOVE)
                notify(this@JobService, DONE_ID, buildNotification(this@JobService, final))
                stopSelf()
            }
        }
    }

    private fun promote(notification: Notification) {
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        ServiceCompat.startForeground(this, ONGOING_ID, notification, type)
    }

    override fun onTimeout(startId: Int, fgsType: Int) {
        container.debugLog.note("Android foreground time limit reached, stopping and saving")
        container.jobController.stop()
    }

    companion object {
        const val ACTION_START = "com.transcriptgrabber.START"
        const val ACTION_PAUSE = "com.transcriptgrabber.PAUSE"
        const val ACTION_RESUME = "com.transcriptgrabber.RESUME"
        const val ACTION_STOP = "com.transcriptgrabber.STOP"
        private const val CHANNEL_PROGRESS = "progress"
        private const val CHANNEL_ALERTS = "alerts"
        private const val ONGOING_ID = 41
        private const val DONE_ID = 42

        fun intent(context: Context, action: String): Intent =
            Intent(context, JobService::class.java).setAction(action)

        private fun createChannels(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_PROGRESS, "Job progress", NotificationManager.IMPORTANCE_LOW)
            )
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ALERTS, "Job alerts", NotificationManager.IMPORTANCE_DEFAULT)
            )
        }

        private fun notify(context: Context, id: Int, notification: Notification) {
            val allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
            if (!allowed) return
            runCatching { NotificationManagerCompat.from(context).notify(id, notification) }
        }

        private fun action(context: Context, action: String, code: Int): PendingIntent =
            PendingIntent.getService(
                context,
                code,
                intent(context, action),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

        fun buildNotification(context: Context, progress: JobProgress): Notification {
            val open = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java)
                    .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    .putExtra(MainActivity.EXTRA_OPEN_PROGRESS, true),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val alert = progress.phase in setOf(JobPhase.BLOCKED, JobPhase.FINISHED, JobPhase.STOPPED, JobPhase.FAILED)
            val counts = "${progress.done} saved, ${progress.failed} failed" +
                (progress.total?.let { " of $it" } ?: "")
            val text = progress.message ?: progress.currentTitle ?: counts
            val builder = NotificationCompat.Builder(context, if (alert) CHANNEL_ALERTS else CHANNEL_PROGRESS)
                .setSmallIcon(R.drawable.ic_stat_transcript)
                .setContentTitle(
                    "${progress.phase.label}: ${progress.sourceTitle.ifBlank { "Transcript Grabber" }}"
                )
                .setContentText(text)
                .setSubText(counts)
                .setStyle(NotificationCompat.BigTextStyle().bigText("$counts\n$text"))
                .setContentIntent(open)
                .setOnlyAlertOnce(!alert)
                .setOngoing(progress.phase.isActive)
                .setSilent(!alert)
            if (progress.phase.isActive) {
                val fraction = progress.fraction
                if (fraction != null) {
                    builder.setProgress(1000, (fraction * 1000).toInt(), false)
                } else {
                    builder.setProgress(0, 0, true)
                }
                val paused = progress.phase == JobPhase.PAUSED || progress.phase == JobPhase.BLOCKED
                if (paused) {
                    builder.addAction(R.drawable.ic_stat_transcript, "Resume", action(context, ACTION_RESUME, 2))
                } else {
                    builder.addAction(R.drawable.ic_stat_transcript, "Pause", action(context, ACTION_PAUSE, 1))
                }
                builder.addAction(R.drawable.ic_stat_transcript, "Stop", action(context, ACTION_STOP, 3))
            } else {
                builder.setAutoCancel(true)
            }
            return builder.build()
        }
    }
}
