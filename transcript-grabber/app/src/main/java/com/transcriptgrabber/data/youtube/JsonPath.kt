package com.transcriptgrabber.data.youtube

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull

internal fun JsonElement?.at(vararg path: Any): JsonElement? {
    var current: JsonElement? = this
    for (key in path) {
        current = when (key) {
            is String -> (current as? JsonObject)?.get(key)
            is Int -> (current as? JsonArray)?.getOrNull(key)
            else -> null
        } ?: return null
    }
    return current
}

internal fun JsonElement?.obj(vararg path: Any): JsonObject? = at(*path) as? JsonObject

internal fun JsonElement?.arr(vararg path: Any): JsonArray = (at(*path) as? JsonArray) ?: JsonArray(emptyList())

internal fun JsonElement?.str(vararg path: Any): String? = (at(*path) as? JsonPrimitive)?.contentOrNull

internal fun JsonElement?.long(vararg path: Any): Long? {
    val primitive = at(*path) as? JsonPrimitive ?: return null
    return primitive.longOrNull ?: primitive.contentOrNull?.toLongOrNull()
}

internal fun JsonElement?.bool(vararg path: Any): Boolean =
    (at(*path) as? JsonPrimitive)?.contentOrNull == "true"

internal fun JsonElement?.text(vararg path: Any): String? {
    val node = at(*path) ?: return null
    node.str("simpleText")?.let { return it }
    node.str("content")?.let { return it }
    val runs = node.arr("runs")
    if (runs.isNotEmpty()) return runs.joinToString("") { it.str("text").orEmpty() }
    return (node as? JsonPrimitive)?.contentOrNull
}

internal fun JsonElement.walk(visit: (key: String, value: JsonElement) -> Unit) {
    when (this) {
        is JsonObject -> forEach { (key, value) ->
            visit(key, value)
            value.walk(visit)
        }
        is JsonArray -> forEach { it.walk(visit) }
        else -> Unit
    }
}

internal fun JsonElement.findFirst(key: String): JsonElement? {
    when (this) {
        is JsonObject -> {
            this[key]?.let { return it }
            for (value in values) value.findFirst(key)?.let { return it }
        }
        is JsonArray -> for (value in this) value.findFirst(key)?.let { return it }
        else -> Unit
    }
    return null
}
