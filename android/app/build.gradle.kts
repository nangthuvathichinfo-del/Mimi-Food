plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
    id("com.google.devtools.ksp")
}

// google-services.json (Firebase console → project mimi-food-devpost → app Android "app.mimi.food").
// Không có file thì app vẫn build: Firebase khởi tạo bằng giá trị giữ chỗ, chỉ ONLY_ON_DEVICE chạy được,
// mọi lệnh gọi cloud hỏng. Nhờ vậy một kết quả thành công ở chế độ đó chắc chắn đến từ máy.
val hasFirebaseConfig = file("google-services.json").exists()
if (hasFirebaseConfig) apply(plugin = "com.google.gms.google-services")

android {
    namespace = "app.mimi.food"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.mimi.food"
        minSdk = 26 // firebase-ai-ondevice (ML Kit Prompt API) cần API 26+
        targetSdk = 36
        versionCode = 5
        versionName = "2.3-hybrid-0.5"
        buildConfigField("boolean", "HAS_FIREBASE_CONFIG", hasFirebaseConfig.toString())
        // Để trống: mở Mimi web đóng gói trong APK (dữ liệu mẫu). Đặt MIMI_WEB_URL khi build để mở bản deploy live.
        buildConfigField("String", "WEB_URL", "\"" + (System.getenv("MIMI_WEB_URL") ?: "") + "\"")
        buildConfigField("String", "CLOUD_MODEL", "\"" + (System.getenv("MIMI_CLOUD_MODEL") ?: "gemini-3.5-flash-lite") + "\"")
        // Gemini Cloud qua Vertex AI (mặc định, giống web): tính vào Google Cloud billing nên trừ credit dùng thử.
        // MIMI_AI_BACKEND=googleai để quay lại Gemini Developer API (ví trả trước AI Studio, từng lỗi 429 ngày 23/11).
        buildConfigField("String", "AI_BACKEND", "\"" + (System.getenv("MIMI_AI_BACKEND") ?: "vertex") + "\"")
        buildConfigField("String", "AI_LOCATION", "\"" + (System.getenv("MIMI_AI_LOCATION") ?: "global") + "\"")
    }

    signingConfigs {
        // Khóa debug cố định (không bí mật) để mỗi APK mới từ CI cài đè được lên bản cũ.
        getByName("debug") { storeFile = file("debug.keystore") }
    }

    buildTypes {
        debug { signingConfig = signingConfigs.getByName("debug") }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

kotlin {
    jvmToolchain(17)
}

dependencies {
    // Firebase AI Logic + hybrid on-device (Experimental). Bản on-device chưa có trong Firebase BoM.
    implementation("com.google.firebase:firebase-ai:18.2.0")
    implementation("com.google.firebase:firebase-ai-ondevice:16.0.0-beta08")
    ksp("com.google.firebase:firebase-ai-ksp-processor:17.0.0")
    implementation("com.google.firebase:firebase-appcheck-debug:20.1.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")

    implementation(platform("androidx.compose:compose-bom:2025.08.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.2")
    implementation("androidx.exifinterface:exifinterface:1.4.1")
    implementation("androidx.webkit:webkit:1.12.1")
    // Đăng nhập Google native cho Mimi web trong WebView (Google chặn OAuth trong WebView).
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    testImplementation("junit:junit:4.13.2")
}
