require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))
ios_min_version = defined?(min_ios_version_supported) ? min_ios_version_supported : "15.1"

Pod::Spec.new do |s|
  s.name          = "ViokuReactNativeImagePicker"
  s.version       = package["version"]
  s.summary       = package["description"]
  s.homepage      = package["homepage"]
  s.license       = package["license"]
  s.authors       = package["author"]
  s.swift_version = "5.9"

  s.platforms     = { :ios => ios_min_version }
  s.source        = { :git => "https://github.com/vioku/react-native-image-picker.git", :tag => "v#{s.version}" }

  # Non-recursive so ios/Tests stays isolated inside test_spec
  s.source_files = [
    "ios/*.{h,m,mm,swift}",
  ]

  s.resource_bundles = {
    "ViokuReactNativeImagePicker" => ["ios/PrivacyInfo.xcprivacy"],
  }

  s.frameworks = "UIKit", "Photos", "PhotosUI", "AVFoundation", "ImageIO", "UniformTypeIdentifiers", "CryptoKit"

  s.dependency "React-jsi"
  s.dependency "React-callinvoker"

  autolinking_rb = File.join(__dir__, "nitrogen/generated/ios/ViokuReactNativeImagePicker+autolinking.rb")
  if File.exist?(autolinking_rb)
    load autolinking_rb
    add_nitrogen_files(s)
  else
    raise Pod::Informative,
      "[ViokuReactNativeImagePicker] Missing generated Nitrogen bindings at #{autolinking_rb}. " \
      "Run `yarn nitrogen` (or `yarn prepare`) first."
  end

  if defined?(install_modules_dependencies)
    install_modules_dependencies(s)
  end

  s.test_spec "Tests" do |test_spec|
    test_spec.requires_app_host = true
    test_spec.source_files = "ios/Tests/*.swift"
    test_spec.pod_target_xcconfig = {
      "CLANG_CXX_LANGUAGE_STANDARD" => "c++20",
      "SWIFT_OBJC_INTEROP_MODE" => "objcxx",
    }
  end
end
