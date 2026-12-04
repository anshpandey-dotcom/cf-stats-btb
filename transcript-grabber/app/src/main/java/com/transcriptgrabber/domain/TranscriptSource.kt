package com.transcriptgrabber.domain

interface TranscriptSource {
    suspend fun fetchTranscript(
        videoId: String,
        preference: LanguagePreference,
        isShortHint: Boolean = false
    ): Transcript

    suspend fun resolveChannel(ref: ChannelRef, url: String): ChannelInfo

    suspend fun listVideos(
        channelId: String,
        shorts: Boolean,
        sort: SortOrder,
        continuation: String?
    ): VideoPage
}
