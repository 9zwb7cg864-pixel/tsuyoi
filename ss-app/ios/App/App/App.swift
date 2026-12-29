// 2026-12-22：アプリの入り口は AppDelegate（@main）と SceneDelegate（UIKit）に移した。
// 前は SwiftUI の App で CapacitorView（UIViewControllerRepresentable）を出していたが、Xcode 26 で組み立てると
// iOS 18 からの部品 SwiftUICore を必須でつなぐ（`Never: View` の記号）ため、iOS 16・17 の iPhone では開いた瞬間に落ちていた
// （iPhone X・iOS 16.7 の報告 12/22、App Store の「開けない」レビュー）。このファイルはプロジェクトの一覧に残すためだけに置いてある。
