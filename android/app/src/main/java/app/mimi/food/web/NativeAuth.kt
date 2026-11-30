package app.mimi.food.web

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * Google sign-in for Mimi web running in a WebView. Google blocks OAuth inside WebViews, so the app gets a
 * Google ID token with Credential Manager (Android's account picker) and hands it to the web, which
 * signs in to Firebase Auth with signInWithCredential (frontend/src/lib/auth.tsx).
 *
 * The token is only given to Mimi's pages (NativeBridge checks the origin) and is never logged.
 * Requires: the APK signing key's SHA-1 added to the Android app in Firebase (to get an Android OAuth client),
 * and google-services.json (generates default_web_client_id = the project's web OAuth client).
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
