package app.mimi.food.web

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * Đăng nhập Google cho Mimi web chạy trong WebView. Google chặn OAuth trong WebView, nên app lấy
 * Google ID token bằng Credential Manager (hộp chọn tài khoản của Android) rồi trả cho web, web tự
 * đăng nhập Firebase Auth bằng signInWithCredential (frontend/src/lib/auth.tsx).
 *
 * Token chỉ trả cho trang của Mimi (NativeBridge kiểm origin), không ghi log.
 * Cần: SHA-1 của khóa ký APK đã thêm vào app Android trong Firebase (để có OAuth client Android),
 * và google-services.json (sinh chuỗi default_web_client_id = OAuth client web của project).
 */
object NativeAuth {
    const val CANCELLED = "cancelled"

    class Cancelled : Exception(CANCELLED)

    suspend fun googleIdToken(activity: Activity): String {
        val resId = activity.resources.getIdentifier("default_web_client_id", "string", activity.packageName)
        if (resId == 0) error("Google sign-in is not configured in this build (no google-services.json).")
        val option = GetSignInWithGoogleOption.Builder(activity.getString(resId)).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        val response = try {
            CredentialManager.create(activity).getCredential(activity, request)
        } catch (e: GetCredentialCancellationException) {
            throw Cancelled()
        }
        val cred = response.credential
        if (cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            return GoogleIdTokenCredential.createFrom(cred.data).idToken
        }
        error("Unexpected credential type: ${cred.type}")
    }
}
