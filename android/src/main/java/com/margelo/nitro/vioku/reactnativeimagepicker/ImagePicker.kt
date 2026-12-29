package com.margelo.nitro.vioku.reactnativeimagepicker

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import com.facebook.proguard.annotations.DoNotStrip
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Promise
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Collections
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

@DoNotStrip
class ImagePicker : HybridImagePickerSpec() {
  @OptIn(ExperimentalCoroutinesApi::class)
  private val processingDispatcher = Dispatchers.IO.limitedParallelism(2)
  private val workerScope = CoroutineScope(SupervisorJob() + processingDispatcher)

  override fun pickMedia(options: NativePickOptions): Promise<NativePickResult> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      val activity = requireCurrentActivity(context)

      acquirePickerLock()
      try {
        val intent = GalleryHelper.createPickerIntent(context, options)
        val activityResult = launchActivityForResult(
          context,
          activity,
          intent,
          ErrorCodes.UNSUPPORTED_MEDIA,
        )

        if (activityResult.resultCode != Activity.RESULT_OK) {
          return@async NativePickResult(cancelled = true, assets = emptyArray())
        }

        val uris = GalleryHelper.collectUris(activityResult.data)
        if (uris.isEmpty()) {
          return@async NativePickResult(cancelled = true, assets = emptyArray())
        }

        val assets = processPickedUris(context, uris, options)
        NativePickResult(cancelled = false, assets = assets.toTypedArray())
      } finally {
        releasePickerLock()
      }
    }
  }

  override fun captureMedia(options: NativeCaptureOptions): Promise<NativePickResult> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      val activity = requireCurrentActivity(context)

      acquirePickerLock()
      var launchPlan: CameraLaunchPlan? = null
      var processedOutputFile: File? = null
      try {
        val plan = CameraHelper.prepareCapture(context, activity, options)
        launchPlan = plan
        val activityResult = launchActivityForResult(
          context,
          activity,
          plan.intent,
          ErrorCodes.CAMERA_UNAVAILABLE,
        )

        if (activityResult.resultCode != Activity.RESULT_OK) {
          plan.outputFile.delete()
          return@async NativePickResult(cancelled = true, assets = emptyArray())
        }

        if (!plan.outputFile.exists() || plan.outputFile.length() == 0L) {
          plan.outputFile.delete()
          throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Captured media file is missing or empty.")
        }

        val asset = if (plan.isVideo) {
          val videoAsset = VideoHelper.extractVideoAsset(
            file = plan.outputFile,
            originalPath = plan.outputFile.absolutePath,
            extra = options.extra,
            displayName = plan.outputFile.name,
          )
          processedOutputFile = Uri.parse(videoAsset.uri).path?.let { File(it) }
          if (options.saveToPhotos) {
            MediaStorageHelper.saveToPublicPhotos(
              context = context,
              file = plan.outputFile,
              mimeType = videoAsset.mimeType,
              isVideo = true,
            )
          }
          videoAsset
        } else {
          val processed = ImageProcessor.processFile(
            context = context,
            sourceFile = plan.outputFile,
            options = options.process,
            extra = options.extra,
            originalPath = plan.outputFile.absolutePath,
            displayName = plan.outputFile.name,
            deleteSourceIfReplaced = true,
          )
          processedOutputFile = Uri.parse(processed.uri).path?.let { File(it) }
          if (options.saveToPhotos) {
            val finalPath = Uri.parse(processed.uri).path
            if (finalPath != null) {
              MediaStorageHelper.saveToPublicPhotos(
                context = context,
                file = File(finalPath),
                mimeType = processed.mimeType,
                isVideo = false,
              )
            }
          }
          processed
        }

        NativePickResult(cancelled = false, assets = arrayOf(asset))
      } catch (e: Throwable) {
        launchPlan?.outputFile?.delete()
        processedOutputFile?.delete()
        throw e
      } finally {
        releasePickerLock()
      }
    }
  }

  override fun processImage(
    sourcePath: String,
    options: NativeImageProcessOptions,
  ): Promise<NativeAsset> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      ImageProcessor.processFile(
        context = context,
        sourceFile = File(sourcePath),
        options = options,
        extra = false,
        originalPath = sourcePath,
        displayName = File(sourcePath).name,
        deleteSourceIfReplaced = false,
      )
    }
  }

  override fun inspectImage(sourcePath: String): Promise<NativeImageInfo> {
    return Promise.async(workerScope) {
      ImageProcessor.inspectFile(File(sourcePath))
    }
  }

  override fun getPermissionStatus(permission: PermissionType): Promise<PermissionStatus> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      PermissionHelper.getStatus(context, permission)
    }
  }

  override fun requestPermission(permission: PermissionType): Promise<PermissionStatus> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      PermissionHelper.request(context, permission)
    }
  }

  override fun openSettings(): Promise<Unit> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      withContext(Dispatchers.Main) {
        PermissionHelper.openAppSettings(context)
      }
    }
  }

  override fun clearCache(): Promise<Double> {
    return Promise.async(workerScope) {
      val context = requireReactContext()
      MediaStorageHelper.clearCache(context).toDouble()
    }
  }

  private suspend fun processPickedUris(
    context: ReactApplicationContext,
    uris: List<Uri>,
    options: NativePickOptions,
  ): List<NativeAsset> {
    val createdFiles = Collections.synchronizedList(mutableListOf<File>())
    return try {
      coroutineScope {
        uris.map { uri ->
          async(processingDispatcher) {
            processSinglePickedUri(context, uri, options, createdFiles)
          }
        }.awaitAll()
      }
    } catch (e: Throwable) {
      synchronized(createdFiles) {
        for (file in createdFiles) {
          file.delete()
        }
      }
      throw e
    }
  }

  private fun processSinglePickedUri(
    context: ReactApplicationContext,
    uri: Uri,
    options: NativePickOptions,
    createdFiles: MutableList<File>,
  ): NativeAsset {
    val mimeType = context.contentResolver.getType(uri).orEmpty()
    val displayName = MediaStorageHelper.resolveDisplayName(context, uri)
    val originalPath = MediaStorageHelper.resolveOriginalPath(context, uri)

    val isVideo = mimeType.startsWith("video/") ||
      (mimeType.isEmpty() && options.mediaType == NativeMediaType.VIDEO)

    if (isVideo) {
      val tempVideo = MediaStorageHelper.copyUriToTempFile(context, uri, fallbackExtension = "mp4")
      createdFiles.add(tempVideo)
      return VideoHelper.extractVideoAsset(
        file = tempVideo,
        originalPath = originalPath,
        extra = options.extra,
        displayName = displayName,
      )
    }

    val tempImage = MediaStorageHelper.copyUriToTempFile(context, uri, fallbackExtension = "jpg")
    createdFiles.add(tempImage)
    val detected = ImageMath.detectFormatFromHeader(MediaStorageHelper.readLeadingBytes(tempImage))
    if (detected == DetectedImageFormat.UNKNOWN && !mimeType.startsWith("image/")) {
      tempImage.delete()
      throw pickerError(
        ErrorCodes.UNSUPPORTED_MEDIA,
        "Selected file is neither a supported image nor a supported video ($mimeType).",
      )
    }

    val asset = ImageProcessor.processFile(
      context = context,
      sourceFile = tempImage,
      options = options.process,
      extra = options.extra,
      originalPath = originalPath,
      displayName = displayName,
      deleteSourceIfReplaced = true,
    )
    Uri.parse(asset.uri).path?.let { createdFiles.add(File(it)) }
    return asset
  }

  companion object {
    private val isPickerBusy = AtomicBoolean(false)
    private val nextRequestCode = AtomicInteger(13_100)
  }

  private fun acquirePickerLock() {
    if (!isPickerBusy.compareAndSet(false, true)) {
      throw pickerError(
        ErrorCodes.PICKER_BUSY,
        "Another image picker or camera session is already in progress.",
      )
    }
  }

  private fun releasePickerLock() {
    isPickerBusy.set(false)
  }

  private fun requireReactContext(): ReactApplicationContext {
    return NitroModules.applicationContext
      ?: throw pickerError(
        ErrorCodes.ACTIVITY_UNAVAILABLE,
        "ReactApplicationContext is not available yet.",
      )
  }

  private fun requireCurrentActivity(context: ReactApplicationContext): Activity {
    return context.currentActivity
      ?: throw pickerError(
        ErrorCodes.ACTIVITY_UNAVAILABLE,
        "No active Android Activity is attached to present the picker.",
      )
  }

  private data class ActivityResultPayload(
    val resultCode: Int,
    val data: Intent?,
  )

  private suspend fun launchActivityForResult(
    context: ReactApplicationContext,
    hostActivity: Activity,
    intent: Intent,
    notFoundErrorCode: String,
  ): ActivityResultPayload {
    val expectedRequestCode = nextRequestCode.getAndIncrement()

    return suspendCancellableCoroutine { continuation ->
      var listener: ActivityEventListener? = null

      val cleanup = {
        listener?.let { context.removeActivityEventListener(it) }
        listener = null
      }

      val eventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
          activity: Activity,
          requestCode: Int,
          resultCode: Int,
          data: Intent?,
        ) {
          if (requestCode != expectedRequestCode) return
          cleanup()
          if (continuation.isActive) {
            continuation.resume(ActivityResultPayload(resultCode, data))
          }
        }
      }

      listener = eventListener
      context.addActivityEventListener(eventListener)

      continuation.invokeOnCancellation {
        cleanup()
      }

      hostActivity.runOnUiThread {
        try {
          @Suppress("DEPRECATION")
          hostActivity.startActivityForResult(intent, expectedRequestCode)
        } catch (e: ActivityNotFoundException) {
          cleanup()
          if (continuation.isActive) {
            continuation.resumeWithException(
              pickerError(
                notFoundErrorCode,
                "No application was found to handle this media action: ${e.message}",
                e,
              )
            )
          }
        } catch (e: Exception) {
          cleanup()
          if (continuation.isActive) {
            continuation.resumeWithException(
              pickerError(
                ErrorCodes.UNKNOWN,
                "Failed to launch system media UI: ${e.message}",
                e,
              )
            )
          }
        }
      }
    }
  }
}
