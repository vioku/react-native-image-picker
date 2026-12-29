package com.margelo.nitro.vioku.reactnativeimagepicker

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import java.io.File

internal data class CameraLaunchPlan(
  val intent: Intent,
  val outputFile: File,
  val contentUri: Uri,
  val isVideo: Boolean,
)

internal object CameraHelper {
  fun isCameraAvailable(context: Context): Boolean {
    val pm = context.packageManager
    return pm.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) ||
      pm.hasSystemFeature(PackageManager.FEATURE_CAMERA)
  }

  fun prepareCapture(
    context: Context,
    activity: Activity,
    options: NativeCaptureOptions,
  ): CameraLaunchPlan {
    if (!isCameraAvailable(context)) {
      throw pickerError(ErrorCodes.CAMERA_UNAVAILABLE, "No camera is available on this device.")
    }

    if (!PermissionHelper.hasCameraPermissionIfDeclared(context)) {
      throw pickerError(
        ErrorCodes.PERMISSION_DENIED,
        "Manifest.permission.CAMERA is declared in AndroidManifest.xml and has not been granted.",
      )
    }

    if (options.saveToPhotos && !PermissionHelper.hasLegacyWriteStoragePermission(activity)) {
      throw pickerError(
        ErrorCodes.PERMISSION_DENIED,
        "WRITE_EXTERNAL_STORAGE permission is required for saveToPhotos on Android 9 and below.",
      )
    }

    val isVideo = options.mediaType == NativeCaptureMediaType.VIDEO
    val outputFile = MediaStorageHelper.createTempFile(context, if (isVideo) "mp4" else "jpg")
    val contentUri = MediaStorageHelper.createProviderUri(context, outputFile)

    val intent = if (isVideo) {
      Intent(MediaStore.ACTION_VIDEO_CAPTURE).apply {
        val qualityInt = if (options.videoQuality == VideoQuality.LOW) 0 else 1
        putExtra(MediaStore.EXTRA_VIDEO_QUALITY, qualityInt)
        val maxDurationSec = options.maxDuration.toInt()
        if (maxDurationSec > 0) {
          putExtra(MediaStore.EXTRA_DURATION_LIMIT, maxDurationSec)
        }
      }
    } else {
      Intent(MediaStore.ACTION_IMAGE_CAPTURE)
    }

    if (!options.androidCameraPackage.isNullOrBlank()) {
      intent.setPackage(options.androidCameraPackage)
    }

    if (options.camera == CameraFacing.FRONT) {
      applyFrontCameraHints(intent)
    }

    intent.putExtra(MediaStore.EXTRA_OUTPUT, contentUri)
    intent.addFlags(
      Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
    )

    return CameraLaunchPlan(
      intent = intent,
      outputFile = outputFile,
      contentUri = contentUri,
      isVideo = isVideo,
    )
  }

  private fun applyFrontCameraHints(intent: Intent) {
    intent.putExtra("android.intent.extras.CAMERA_FACING", CameraCharacteristics.LENS_FACING_FRONT)
    intent.putExtra("android.intent.extras.LENS_FACING_FRONT", 1)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      intent.putExtra("android.intent.extra.USE_FRONT_CAMERA", true)
    }
  }
}
