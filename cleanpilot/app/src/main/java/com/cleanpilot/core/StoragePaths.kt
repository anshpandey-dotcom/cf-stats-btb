package com.cleanpilot.core

import android.os.Environment
import java.io.File

object StoragePaths {
    val root: File get() = Environment.getExternalStorageDirectory()

    val trashDir: File get() = File(root, ".CleanPilotTrash")

    val organizedDir: File get() = File(root, "Organized")

    val minecraftDir: File get() = File(root, "Minecraft Addons")

    data class ScanRoot(val label: String, val dir: File)

    fun scanRoots(): List<ScanRoot> = listOf(
        ScanRoot("Download", File(root, Environment.DIRECTORY_DOWNLOADS)),
        ScanRoot("DCIM", File(root, Environment.DIRECTORY_DCIM)),
        ScanRoot("Pictures", File(root, Environment.DIRECTORY_PICTURES)),
        ScanRoot("Documents", File(root, Environment.DIRECTORY_DOCUMENTS)),
        ScanRoot("Movies", File(root, Environment.DIRECTORY_MOVIES)),
        ScanRoot("Music", File(root, Environment.DIRECTORY_MUSIC)),
        ScanRoot("Bluetooth", File(root, "Bluetooth")),
        ScanRoot("WhatsApp", File(root, "Android/media/com.whatsapp/WhatsApp/Media")),
        ScanRoot("WhatsApp", File(root, "WhatsApp/Media")),
        ScanRoot("WhatsApp Business", File(root, "Android/media/com.whatsapp.w4b/WhatsApp Business/Media")),
        ScanRoot("Telegram", File(root, "Android/media/org.telegram.messenger/Telegram")),
        ScanRoot("Telegram", File(root, "Telegram")),
        ScanRoot("Organized", organizedDir),
        ScanRoot("Minecraft Addons", minecraftDir)
    ).filter { it.dir.isDirectory }

    fun isInside(file: File, dir: File): Boolean =
        file.absolutePath.startsWith(dir.absolutePath + File.separator)
}
