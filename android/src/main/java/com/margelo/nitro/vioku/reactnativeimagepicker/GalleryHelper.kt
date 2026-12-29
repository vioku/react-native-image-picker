package com.margelo.nitro.vioku.reactnativeimagepicker

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia

internal object GalleryHelper {
  fun createPickerIntent(context: Context, options: NativePickOptions): Intent {
    val visualMediaType: PickVisualMedia.VisualMediaType = when (options.mediaType) {
      NativeMediaType.PHOTO -> PickVisualMedia.ImageOnly
      NativeMediaType.VIDEO -> PickVisualMedia.VideoOnly
      NativeMediaType.MIXED -> PickVisualMedia.ImageAndVideo
    }

    val request = PickVisualMediaRequest.Builder()
      .setMediaType(visualMediaType)
      .build()

    val systemMax = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      MediaStore.getPickImagesMaxLimit()
    } else {
      Int.MAX_VALUE
    }
    val limit = ImageMath.clampLimit(options.limit, systemMax)

    val intent = if (limit == 1) {
      PickVisualMedia().createIntent(context.applicationContext, request)
    } else {
      val contract = if (limit >= 2) {
        PickMultipleVisualMedia(limit)
      } else {
        PickMultipleVisualMedia()
      }
      contract.createIntent(context.applicationContext, request)
    }

    if (options.mimeTypes.isNotEmpty()) {
      intent.putExtra(Intent.EXTRA_MIME_TYPES, options.mimeTypes)
    }

    return intent
  }

  fun collectUris(data: Intent?): List<Uri> {
    if (data == null) return emptyList()

    val clipData = data.clipData
    if (clipData != null && clipData.itemCount > 0) {
      val uris = ArrayList<Uri>(clipData.itemCount)
      for (i in 0 until clipData.itemCount) {
        clipData.getItemAt(i)?.uri?.let { uris.add(it) }
      }
      return uris
    }

    return data.data?.let { listOf(it) } ?: emptyList()
  }
}
