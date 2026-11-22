package app.mimi.food

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import app.mimi.food.ui.MimiRoot
import app.mimi.food.ui.MimiViewModel

class MainActivity : ComponentActivity() {
    private val vm: MimiViewModel by viewModels()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MimiRoot(vm) }
    }
}
