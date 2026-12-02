package com.cleanpilot.data.remote

import com.cleanpilot.BuildConfig
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.realtime.Realtime
import io.github.jan.supabase.serializer.KotlinXSerializer
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json

class SupabaseProvider {

    val configured: Boolean = BuildConfig.SUPABASE_URL.isNotBlank() && BuildConfig.SUPABASE_ANON_KEY.isNotBlank()

    val client: SupabaseClient by lazy {
        createSupabaseClient(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_ANON_KEY) {
            defaultSerializer = KotlinXSerializer(Json {
                ignoreUnknownKeys = true
                encodeDefaults = true
            })
            install(Auth)
            install(Postgrest)
            install(Realtime)
        }
    }

    private val signInLock = Mutex()

    suspend fun ensureSignedIn(): String = signInLock.withLock {
        val auth = client.auth
        auth.awaitInitialization()
        auth.currentUserOrNull()?.id?.let { return it }
        auth.signInAnonymously()
        auth.currentUserOrNull()?.id ?: error("Anonymous sign-in returned no user")
    }
}
