package com.transcriptgrabber.service

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import com.transcriptgrabber.domain.JobEngine
import com.transcriptgrabber.domain.JobProgress
import com.transcriptgrabber.domain.JobRequest
import kotlinx.coroutines.flow.StateFlow

class JobController(private val context: Context, private val engine: JobEngine) {
    val progress: StateFlow<JobProgress> = engine.progress

    @Volatile
    var pending: JobRequest? = null
        private set

    val isRunning: Boolean get() = progress.value.phase.isActive

    fun start(request: JobRequest): Boolean {
        if (isRunning) return false
        pending = request
        ContextCompat.startForegroundService(context, JobService.intent(context, JobService.ACTION_START))
        return true
    }

    fun takePending(): JobRequest? = pending.also { pending = null }

    fun pause() = engine.pause()

    fun resume() = engine.resume()

    fun stop() {
        engine.stop()
        if (!isRunning) context.stopService(Intent(context, JobService::class.java))
    }
}
