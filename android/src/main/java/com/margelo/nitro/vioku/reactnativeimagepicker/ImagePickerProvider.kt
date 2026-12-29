package com.margelo.nitro.vioku.reactnativeimagepicker

import androidx.core.content.FileProvider

/**
 * Isolated FileProvider subclass to prevent manifest merger conflicts
 * with the host app or other third-party libraries.
 */
class ImagePickerProvider : FileProvider()
