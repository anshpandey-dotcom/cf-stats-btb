package com.cleanpilot.data.remote

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class NewFileRow(
    val path: String,
    val name: String,
    @SerialName("size_bytes") val sizeBytes: Long,
    @SerialName("modified_at") val modifiedAt: String,
    @SerialName("mime_type") val mimeType: String?,
    val hash: String?,
    val category: String,
    val root: String,
    @SerialName("updated_at") val updatedAt: String
)

@Serializable
data class ExistingFileRow(
    val id: String,
    val path: String,
    val name: String,
    @SerialName("size_bytes") val sizeBytes: Long,
    @SerialName("modified_at") val modifiedAt: String,
    @SerialName("mime_type") val mimeType: String?,
    val hash: String?,
    val category: String,
    val root: String,
    @SerialName("updated_at") val updatedAt: String
)

@Serializable
data class FileIdRow(
    val id: String,
    val path: String
)

@Serializable
data class SuggestionRow(
    val id: Long,
    @SerialName("file_id") val fileId: String,
    val action: String,
    @SerialName("target_folder") val targetFolder: String? = null,
    @SerialName("new_name") val newName: String? = null,
    val reason: String? = null,
    val status: String = "pending",
    @SerialName("created_at") val createdAt: String? = null,
    val source: String? = null
)

@Serializable
data class AppSuggestionRow(
    @SerialName("file_id") val fileId: String,
    val action: String,
    @SerialName("target_folder") val targetFolder: String?,
    val reason: String,
    val status: String,
    val source: String,
    val kind: String,
    @SerialName("group_key") val groupKey: String?,
    @SerialName("related_path") val relatedPath: String?,
    @SerialName("size_bytes") val sizeBytes: Long,
    @SerialName("dedupe_key") val dedupeKey: String
)

@Serializable
data class DedupeKeyRow(
    @SerialName("dedupe_key") val dedupeKey: String
)

@Serializable
data class SuggestionStatusPatch(
    val status: String,
    @SerialName("resolved_at") val resolvedAt: String
)
