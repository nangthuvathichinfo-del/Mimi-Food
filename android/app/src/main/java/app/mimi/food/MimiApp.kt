package app.mimi.food

import android.app.Application
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

/**
 * Initializes Firebase + App Check (AI Logic requires App Check for the cloud since 02/11/2026).
 *
 * The contest build uses the App Check debug provider (contest rules allow debug tokens). The debug token is shown in the
 * Developer Panel so it can be pasted into Firebase console → App Check → Manage debug tokens.
 */
class MimiApp : Application() {
    override fun onCreate() {
        super.onCreate()
        if (BuildConfig.HAS_FIREBASE_CONFIG) {
            FirebaseApp.initializeApp(this)
            Firebase.appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
        } else {
            // No google-services.json: placeholder values, the cloud will surely fail, only on-device can run.
            FirebaseApp.initializeApp(
                this,
                FirebaseOptions.Builder()
                    .setApiKey("on-device-only")
                    .setApplicationId("1:000000000000:android:0000000000000000")
                    .setProjectId("on-device-only")
                    .build(),
            )
        }
    }
}
