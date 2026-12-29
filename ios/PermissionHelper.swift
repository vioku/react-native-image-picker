import AVFoundation
import Foundation
import Photos
import UIKit

enum PermissionHelper {
  static func getStatus(for permission: PermissionType) -> PermissionStatus {
    switch permission {
    case .camera:
      return mapAVStatus(AVCaptureDevice.authorizationStatus(for: .video))
    case .microphone:
      return mapAVStatus(AVCaptureDevice.authorizationStatus(for: .audio))
    case .photolibrary:
      return mapPHStatus(PHPhotoLibrary.authorizationStatus(for: .readWrite))
    }
  }

  static func request(_ permission: PermissionType) async -> PermissionStatus {
    switch permission {
    case .camera:
      let current = AVCaptureDevice.authorizationStatus(for: .video)
      guard current == .notDetermined else { return mapAVStatus(current) }
      let granted = await AVCaptureDevice.requestAccess(for: .video)
      return granted ? .granted : .denied

    case .microphone:
      let current = AVCaptureDevice.authorizationStatus(for: .audio)
      guard current == .notDetermined else { return mapAVStatus(current) }
      let granted = await AVCaptureDevice.requestAccess(for: .audio)
      return granted ? .granted : .denied

    case .photolibrary:
      let current = PHPhotoLibrary.authorizationStatus(for: .readWrite)
      guard current == .notDetermined else { return mapPHStatus(current) }
      let status = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
      return mapPHStatus(status)
    }
  }

  @MainActor
  static func openSettings() async throws {
    guard let url = URL(string: UIApplication.openSettingsURLString),
      UIApplication.shared.canOpenURL(url)
    else {
      throw pickerError(ErrorCodes.UNKNOWN, "Unable to open iOS Settings URL.")
    }
    _ = await UIApplication.shared.open(url)
  }

  private static func mapAVStatus(_ status: AVAuthorizationStatus) -> PermissionStatus {
    switch status {
    case .authorized: return .granted
    case .denied: return .denied
    case .restricted: return .restricted
    case .notDetermined: return .undetermined
    @unknown default: return .denied
    }
  }

  private static func mapPHStatus(_ status: PHAuthorizationStatus) -> PermissionStatus {
    switch status {
    case .authorized: return .granted
    case .limited: return .limited
    case .denied: return .denied
    case .restricted: return .restricted
    case .notDetermined: return .undetermined
    @unknown default: return .denied
    }
  }
}
