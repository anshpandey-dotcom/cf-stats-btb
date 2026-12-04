package com.transcriptgrabber

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

object Fixtures {
    fun text(name: String): String {
        val stream = javaClass.classLoader!!.getResourceAsStream("fixtures/$name")
            ?: error("Missing fixture $name")
        return stream.bufferedReader().use { it.readText() }
    }

    fun json(name: String): JsonObject = Json.parseToJsonElement(text(name)).jsonObject
}
