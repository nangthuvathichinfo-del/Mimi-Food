package app.mimi.food

import android.app.Application
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

/**
 * Khởi tạo Firebase + App Check (AI Logic bắt buộc App Check cho cloud từ 02/11/2026).
 *
 * Bản thi dùng App Check debug provider (luật cuộc thi cho phép debug token). Token debug hiện trong
 * Developer Panel để bạn dán vào Firebase console → App Check → Manage debug tokens.
 */
class MimiApp : Application() {
    override fun onCreate() {
        super.onCreate()
        if (BuildConfig.HAS_FIREBASE_CONFIG) {
            FirebaseApp.initializeApp(this)
            Firebase.appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
        } else {
            // Không có google-services.json: giá trị giữ chỗ, cloud chắc chắn hỏng, chỉ on-device chạy được.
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
