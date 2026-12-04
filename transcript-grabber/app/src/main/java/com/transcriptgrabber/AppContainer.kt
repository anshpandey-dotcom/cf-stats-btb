package com.transcriptgrabber

import android.content.Context
import com.transcriptgrabber.data.storage.HistoryDatabase
import com.transcriptgrabber.data.storage.JobRecord
import com.transcriptgrabber.data.storage.OutputFiles
import com.transcriptgrabber.data.storage.SettingsStore
import com.transcriptgrabber.data.youtube.InnerTubeHttp
import com.transcriptgrabber.data.youtube.InnerTubeRepository
import com.transcriptgrabber.domain.DebugLog
import com.transcriptgrabber.domain.JobEngine
import com.transcriptgrabber.domain.JobHistory
import com.transcriptgrabber.domain.JobOutput
import com.transcriptgrabber.domain.JobOutputFactory
import com.transcriptgrabber.domain.TranscriptSource
import com.transcriptgrabber.service.JobController
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

class AppContainer(context: Context) {
    private val appContext = context.applicationContext

    val debugLog = DebugLog()

    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .callTimeout(60, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    val transcripts: TranscriptSource = InnerTubeRepository(InnerTubeHttp(httpClient, debugLog), debugLog)

    val settings = SettingsStore(appContext)

    val database: HistoryDatabase by lazy { HistoryDatabase.create(appContext) }

    val outputFiles = OutputFiles(appContext)

    private val outputFactory = object : JobOutputFactory {
        override suspend fun create(name: String, mimeType: String): JobOutput {
            val file = outputFiles.create(name, mimeType)
            return object : JobOutput {
                override val name: String = file.displayName
                override val uri: String = file.uri.toString()
                override val mimeType: String = mimeType
                override suspend fun append(text: String) = file.append(text)
                override suspend fun rewrite(text: String) = file.rewrite(text)
            }
        }
    }

    private val history = object : JobHistory {
        override suspend fun started(title: String, summary: String, output: JobOutput): Long =
            database.jobs().insert(
                JobRecord(
                    createdAt = System.currentTimeMillis(),
                    title = title,
                    summary = summary,
                    fileName = output.name,
                    fileUri = output.uri,
                    mimeType = output.mimeType,
                    saved = 0,
                    failed = 0,
                    status = "running"
                )
            )

        override suspend fun updated(id: Long, saved: Int, failed: Int, status: String) {
            val record = database.jobs().get(id) ?: return
            database.jobs().update(record.copy(saved = saved, failed = failed, status = status))
        }
    }

    val jobEngine = JobEngine(transcripts, outputFactory, history, debugLog)

    val jobController = JobController(appContext, jobEngine)
}
