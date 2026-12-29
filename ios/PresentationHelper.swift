import UIKit

enum PresentationHelper {
  @MainActor
  static func topViewController() throws -> UIViewController {
    let windowScenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }

    let activeScene = windowScenes.first(where: { $0.activationState == .foregroundActive })
      ?? windowScenes.first

    let root = activeScene?.windows.first(where: { $0.isKeyWindow })?.rootViewController
      ?? activeScene?.windows.first?.rootViewController

    guard var top = root else {
      throw pickerError(
        ErrorCodes.ACTIVITY_UNAVAILABLE,
        "No active root UIViewController is available to present the picker."
      )
    }

    while let presented = top.presentedViewController, !presented.isBeingDismissed {
      top = presented
    }
    return top
  }

  static func modalPresentationStyle(from style: PresentationStyle) -> UIModalPresentationStyle {
    switch style {
    case .currentcontext: return .currentContext
    case .fullscreen: return .fullScreen
    case .pagesheet: return .pageSheet
    case .formsheet: return .formSheet
    case .popover: return .popover
    case .overfullscreen: return .overFullScreen
    case .overcurrentcontext: return .overCurrentContext
    }
  }
}
