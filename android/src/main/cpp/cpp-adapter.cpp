#include <jni.h>
#include "vioku_reactnativeimagepickerOnLoad.hpp"

#include <fbjni/fbjni.h>


JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
  return facebook::jni::initialize(vm, []() {
    margelo::nitro::vioku_reactnativeimagepicker::registerAllNatives();
  });
}