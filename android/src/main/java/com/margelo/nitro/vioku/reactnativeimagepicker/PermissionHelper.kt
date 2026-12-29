package com.margelo.nitro.vioku.reactnativeimagepicker

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import kotlinx.coroutines.suspendCancellableCoroutine
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.resume

internal object PermissionHelper {
  private const val PREFS_NAME = "vioku_imagepicker_permissions"
  private val nextRequestCode = AtomicInteger(42_100)

  fun getStatus(context: ReactApplicationContext, permission: PermissionType): PermissionStatus {
    val manifestPermission = resolveManifestPermission(context, permission)
      ?: return PermissionStatus.GRANTED

    val granted = ContextCompat.checkSelfPermission(context, manifestPermission) ==
      PackageManager.PERMISSION_GRANTED
    if (granted) {
      return PermissionStatus.GRANTED
    }

    val activity = context.currentActivity
    val shouldShowRationale = activity != null &&
      ActivityCompat.shouldShowRequestPermissionRationale(activity, manifestPermission)

    if (shouldShowRationale || wasRequestedBefore(context, manifestPermission)) {
      return PermissionStatus.DENIED
    }

    return PermissionStatus.UNDETERMINED
  }

  suspend fun request(
    context: ReactApplicationContext,
    permission: PermissionType,
  ): PermissionStatus {
    val manifestPermission = resolveManifestPermission(context, permission)
      ?: return PermissionStatus.GRANTED

    if (ContextCompat.checkSelfPermission(context, manifestPermission) ==
      PackageManager.PERMISSION_GRANTED
    ) {
      return PermissionStatus.GRANTED
    }

    val activity = context.currentActivity
      ?: throw pickerError(
        ErrorCodes.ACTIVITY_UNAVAILABLE,
        "Cannot request permission without an active Android Activity.",
      )

    val permissionActivity = activity as? PermissionAwareActivity
      ?: throw pickerError(
        ErrorCodes.ACTIVITY_UNAVAILABLE,
        "Current Activity does not implement PermissionAwareActivity.",
      )

    val requestCode = nextRequestCode.getAndIncrement()

    return suspendCancellableCoroutine { continuation ->
      val listener = PermissionListener { code, _, grantResults ->
        if (code != requestCode) {
          return@PermissionListener false
        }
        val granted = grantResults.isNotEmpty() &&
          grantResults[0] == PackageManager.PERMISSION_GRANTED
        if (continuation.isActive) {
          continuation.resume(
            if (granted) PermissionStatus.GRANTED else PermissionStatus.DENIED
          )
        }
        true
      }

      activity.runOnUiThread {
        try {
          markRequested(context, manifestPermission)
          permissionActivity.requestPermissions(
            arrayOf(manifestPermission),
            requestCode,
            listener,
          )
        } catch (e: Exception) {
          if (continuation.isActive) {
            continuation.resume(PermissionStatus.DENIED)
          }
        }
      }
    }
  }

  fun openAppSettings(context: Context) {
    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
      data = Uri.fromParts("package", context.packageName, null)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(intent)
  }

  fun isDeclaredInManifest(context: Context, manifestPermission: String): Boolean {
    return try {
      val packageInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.packageManager.getPackageInfo(
          context.packageName,
          PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()),
        )
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(
          context.packageName,
          PackageManager.GET_PERMISSIONS,
        )
      }
      packageInfo.requestedPermissions?.contains(manifestPermission) == true
    } catch (_: Exception) {
      false
    }
  }

  fun hasCameraPermissionIfDeclared(context: Context): Boolean {
    if (!isDeclaredInManifest(context, Manifest.permission.CAMERA)) {
      return true
    }
    return ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
      PackageManager.PERMISSION_GRANTED
  }

  fun hasLegacyWriteStoragePermission(activity: Activity): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      return true
    }
    return ContextCompat.checkSelfPermission(
      activity,
      Manifest.permission.WRITE_EXTERNAL_STORAGE,
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun wasRequestedBefore(context: Context, manifestPermission: String): Boolean {
    return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getBoolean(manifestPermission, false)
  }

  private fun markRequested(context: Context, manifestPermission: String) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(manifestPermission, true)
      .apply()
  }

  /**
   * Returns the Android manifest permission that must be checked/requested for the given
   * `PermissionType`, or `null` when no runtime permission is needed on this OS/manifest.
   */
  private fun resolveManifestPermission(context: Context, permission: PermissionType): String? {
    return when (permission) {
      PermissionType.CAMERA -> {
        if (isDeclaredInManifest(context, Manifest.permission.CAMERA)) {
          Manifest.permission.CAMERA
        } else {
          null
        }
      }
      PermissionType.MICROPHONE -> {
        if (isDeclaredInManifest(context, Manifest.permission.RECORD_AUDIO)) {
          Manifest.permission.RECORD_AUDIO
        } else {
          null
        }
      }
      PermissionType.PHOTOLIBRARY -> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q &&
          isDeclaredInManifest(context, Manifest.permission.WRITE_EXTERNAL_STORAGE)
        ) {
          Manifest.permission.WRITE_EXTERNAL_STORAGE
        } else {
          null
        }
      }
    }
  }
}
