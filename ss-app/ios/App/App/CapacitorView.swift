import SwiftUI
import Capacitor
import StoreKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        SSViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// アプリの中だけで使う部品（アプリ内課金）をゲームの画面につなぐ
class SSViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(SSIAPPlugin())
    }
}

// Apple のアプリ内課金（StoreKit 2）。ゲーム（game.html）から SSIAP として呼ぶ。
// 買った証明（JWS）をゲームに渡し、サーバーがジェムを付けた後で finish を呼んで購入を終わらせる。
// 付く前にアプリが閉じても、次に開いた時に pending で同じ証明をもう一度渡せる。
@objc(SSIAPPlugin)
public class SSIAPPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SSIAPPlugin"
    public let jsName = "SSIAP"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ]

    // 商品の一覧と、その国の値段の表示
    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let ps = try await Product.products(for: ids)
                let list: [[String: Any]] = ps.map { ["id": $0.id, "price": $0.displayPrice, "title": $0.displayName] }
                call.resolve(["products": list])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // 買う。Apple が確かめた購入だけ証明を返す
    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("id"); return }
        Task {
            do {
                guard let p = try await Product.products(for: [id]).first else { call.reject("noproduct"); return }
                let r = try await p.purchase()
                switch r {
                case .success(let v):
                    switch v {
                    case .verified(let t):
                        call.resolve(["state": "ok", "jws": v.jwsRepresentation, "tid": String(t.id), "pid": t.productID])
                    case .unverified:
                        call.resolve(["state": "unverified"])
                    }
                case .userCancelled:
                    call.resolve(["state": "cancel"])
                case .pending:
                    call.resolve(["state": "pending"])
                @unknown default:
                    call.resolve(["state": "unknown"])
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // まだ終わらせていない購入（ジェムが付く前に閉じた、承認待ちが通った、など）
    @objc func pending(_ call: CAPPluginCall) {
        Task {
            var out: [[String: Any]] = []
            for await v in Transaction.unfinished {
                if case .verified(let t) = v {
                    out.append(["jws": v.jwsRepresentation, "tid": String(t.id), "pid": t.productID])
                }
            }
            call.resolve(["list": out])
        }
    }

    // サーバーが付け終わった購入を終わらせる
    @objc func finish(_ call: CAPPluginCall) {
        guard let tid = call.getString("tid") else { call.reject("tid"); return }
        Task {
            for await v in Transaction.unfinished {
                if case .verified(let t) = v, String(t.id) == tid {
                    await t.finish()
                }
            }
            call.resolve()
        }
    }
}
