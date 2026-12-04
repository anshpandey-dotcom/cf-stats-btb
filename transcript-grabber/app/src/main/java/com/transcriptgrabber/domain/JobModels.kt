package com.transcriptgrabber.domain

sealed interface JobSource {
    data class Channel(val target: LinkTarget.Channel) : JobSource
    data class Videos(val videos: List<LinkTarget.Video>) : JobSource
}

data class JobRequest(val sources: List<JobSource>, val options: ChannelJobOptions)

enum class JobPhase(val label: String) {
    IDLE("Idle"),
    STARTING("Starting"),
    LISTING("Finding videos"),
    RUNNING("Running"),
    PAUSED("Paused"),
    COOLING_DOWN("Cooling down"),
    BLOCKED("Paused, YouTube is blocking"),
    RETRYING("Retrying failed videos"),
    FINISHED("Finished"),
    STOPPED("Stopped"),
    FAILED("Failed");

    val isActive: Boolean
        get() = this in setOf(STARTING, LISTING, RUNNING, PAUSED, COOLING_DOWN, BLOCKED, RETRYING)
}

data class SavedFile(val name: String, val uri: String, val mimeType: String)

data class JobResultItem(
    val position: Int,
    val sourceTitle: String,
    val transcript: Transcript? = null,
    val failure: FailedVideo? = null
) {
    val title: String get() = transcript?.video?.title ?: failure?.title.orEmpty()
    val videoId: String get() = transcript?.video?.id ?: failure?.id.orEmpty()
}

data class JobProgress(
    val phase: JobPhase = JobPhase.IDLE,
    val sourceTitle: String = "",
    val sourceIndex: Int = 0,
    val sourceCount: Int = 0,
    val done: Int = 0,
    val failed: Int = 0,
    val total: Int? = null,
    val currentTitle: String? = null,
    val etaSeconds: Long? = null,
    val message: String? = null,
    val cooldownUntil: Long? = null,
    val results: List<JobResultItem> = emptyList(),
    val files: List<SavedFile> = emptyList()
) {
    val processed: Int get() = done + failed

    val fraction: Float?
        get() = total?.takeIf { it > 0 }?.let { (processed.toFloat() / it).coerceIn(0f, 1f) }
}

interface JobOutput {
    val name: String
    val uri: String
    val mimeType: String
    suspend fun append(text: String)
    suspend fun rewrite(text: String)
}

interface JobOutputFactory {
    suspend fun create(name: String, mimeType: String): JobOutput
}

interface JobHistory {
    suspend fun started(title: String, summary: String, output: JobOutput): Long
    suspend fun updated(id: Long, saved: Int, failed: Int, status: String)
}
