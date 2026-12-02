package com.cleanpilot

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.cleanpilot.ui.CleanPilotRoot
import com.cleanpilot.ui.theme.CleanPilotTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as CleanPilotApp).container
        setContent {
            CleanPilotTheme {
                CleanPilotRoot(container)
            }
        }
    }
}
