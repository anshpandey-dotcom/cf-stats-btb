package com.transcriptgrabber.data.youtube

object YouTubeConfig {
    const val BASE = "https://www.youtube.com"
    const val API = "$BASE/youtubei/v1"
    const val HL = "en"
    const val GL = "US"

    val android = ClientProfile(
        name = "ANDROID",
        id = 3,
        version = "21.26.364",
        userAgent = "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip",
        extra = mapOf(
            "androidSdkVersion" to 30,
            "osName" to "Android",
            "osVersion" to "11"
        )
    )

    val web = ClientProfile(
        name = "WEB",
        id = 1,
        version = "2.20260805.01.00",
        userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
        extra = emptyMap()
    )

    const val TAB_VIDEOS = "EgZ2aWRlb3PyBgQKAjoA"
    const val TAB_SHORTS = "EgZzaG9ydHPyBgUKA5oBAA%3D%3D"

    val popularChipLabels = setOf("popular", "most popular")
    val latestChipLabels = setOf("latest", "newest", "recently uploaded")

    const val TRANSCRIPT_FORMAT = "json3"
}

data class ClientProfile(
    val name: String,
    val id: Int,
    val version: String,
    val userAgent: String,
    val extra: Map<String, Any>
)
