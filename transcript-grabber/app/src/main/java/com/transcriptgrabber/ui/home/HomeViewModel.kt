package com.transcriptgrabber.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.transcriptgrabber.AppContainer
import com.transcriptgrabber.domain.AppSettings
import com.transcriptgrabber.domain.ChannelJobOptions
import com.transcriptgrabber.domain.FileNames
import com.transcriptgrabber.domain.JobRequest
import com.transcriptgrabber.domain.JobSource
import com.transcriptgrabber.domain.LanguagePreference
import com.transcriptgrabber.domain.LinkParser
import com.transcriptgrabber.domain.LinkTarget
import com.transcriptgrabber.domain.OutputFormat
import com.transcriptgrabber.domain.ParsedInput
import com.transcriptgrabber.domain.Transcript
import com.transcriptgrabber.domain.TranscriptException
import com.transcriptgrabber.domain.TranscriptFormatter
import com.transcriptgrabber.domain.VideoKind
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface VideoState {
    data object Idle : VideoState
    data class Loading(val videoId: String) : VideoState
    data class Loaded(val transcript: Transcript) : VideoState
    data class Error(val videoId: String, val message: String) : VideoState
}

data class HomeState(
    val input: String = "",
    val parsed: ParsedInput = ParsedInput(emptyList(), emptyList()),
    val options: ChannelJobOptions = ChannelJobOptions()
)

class HomeViewModel(private val container: AppContainer) : ViewModel() {
    private val state = MutableStateFlow(HomeState())
    val home: StateFlow<HomeState> = state.asStateFlow()

    private val video = MutableStateFlow<VideoState>(VideoState.Idle)
    val videoState: StateFlow<VideoState> = video.asStateFlow()

    val settings: StateFlow<AppSettings> = container.settings.settings
        .stateIn(viewModelScope, SharingStarted.Eagerly, AppSettings())

    val jobProgress = container.jobController.progress

    private var lastOfferedClip: String? = null
    private var videoJob: Job? = null
    private var optionsTouched = false

    init {
        viewModelScope.launch {
            val saved = container.settings.settings.first()
            if (!optionsTouched) {
                state.update {
                    it.copy(
                        options = it.options.copy(
                            format = saved.format,
                            language = saved.language,
                            delaySeconds = saved.delaySeconds
                        )
                    )
                }
            }
        }
    }

    fun setInput(text: String) {
        state.update { it.copy(input = text, parsed = LinkParser.parse(text)) }
    }

    fun appendInput(text: String) {
        val current = state.value.input.trim()
        setInput(if (current.isEmpty()) text.trim() else current + "\n" + text.trim())
    }

    fun updateOptions(transform: (ChannelJobOptions) -> ChannelJobOptions) {
        optionsTouched = true
        state.update { it.copy(options = transform(it.options)) }
    }

    private var lastClipStamp: Long? = null

    fun isNewClip(stamp: Long?): Boolean {
        if (stamp == null || stamp == lastClipStamp) return false
        lastClipStamp = stamp
        return true
    }

    fun shouldOfferClip(text: String?): Boolean {
        if (text.isNullOrBlank()) return false
        val link = LinkParser.firstLink(text) ?: return false
        if (text == lastOfferedClip) return false
        if (state.value.parsed.targets.any { it.url == link.url }) return false
        lastOfferedClip = text
        return true
    }

    fun loadVideo(target: LinkTarget.Video) {
        videoJob?.cancel()
        video.value = VideoState.Loading(target.id)
        val language: LanguagePreference = state.value.options.language
        videoJob = viewModelScope.launch {
            video.value = try {
                VideoState.Loaded(
                    container.transcripts.fetchTranscript(target.id, language, target.kind == VideoKind.SHORT)
                )
            } catch (error: TranscriptException) {
                VideoState.Error(target.id, "${error.reason.label}: ${error.message}")
            } catch (error: kotlinx.coroutines.CancellationException) {
                throw error
            } catch (error: Exception) {
                container.debugLog.note("Unexpected error: $error")
                VideoState.Error(target.id, error.message ?: "Unexpected error")
            }
        }
    }

    fun buildRequest(): JobRequest? {
        val parsed = state.value.parsed
        if (parsed.isEmpty) return null
        val sources = buildList {
            parsed.channels.forEach { add(JobSource.Channel(it)) }
            if (parsed.videos.isNotEmpty()) add(JobSource.Videos(parsed.videos))
        }
        return JobRequest(sources, state.value.options)
    }

    fun startJob(): Boolean {
        val request = buildRequest() ?: return false
        return container.jobController.start(request)
    }

    suspend fun saveSingle(transcript: Transcript, format: OutputFormat, timestamps: Boolean): String {
        val name = FileNames.forVideo(transcript.video, format)
        val file = container.outputFiles.create(name, format.mimeType)
        file.rewrite(TranscriptFormatter.single(transcript, format, timestamps))
        container.database.jobs().insert(
            com.transcriptgrabber.data.storage.JobRecord(
                createdAt = System.currentTimeMillis(),
                title = transcript.video.title,
                summary = "Single video, ${transcript.choice.label}",
                fileName = file.displayName,
                fileUri = file.uri.toString(),
                mimeType = format.mimeType,
                saved = 1,
                failed = 0,
                status = "done"
            )
        )
        return "${container.outputFiles.locationLabel}/${file.displayName}"
    }
}
