import UIKit
import Capacitor
import StoreKit
import Security
import AuthenticationServices

// アプリの中だけで使う部品（アプリ内課金）をゲームの画面につなぐ
class SSViewController: CAPBridgeViewController {
    // 画面の端でフリックしても、ホームに戻る操作がすぐ効かないようにする（2回スワイプで効く）。ホームのバーも隠す
    // （前は SwiftUI の .defersSystemGestures(on: .all) と .persistentSystemOverlays(.hidden) でしていた）
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(SSIAPPlugin())
        bridge?.registerPluginInstance(SSKeyPlugin())
        bridge?.registerPluginInstance(SSEnvPlugin())
        bridge?.registerPluginInstance(SSAuthPlugin())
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

    // 承認待ちの完了などを画面に知らせる。付与と finish は購入時と同じ順番で JS が行う。
    private var updates: Task<Void, Never>?

    public override func load() {
        super.load()
        updates?.cancel()
        updates = Task { @MainActor [weak self] in
            for await result in StoreKit.Transaction.updates {
                guard !Task.isCancelled, let self = self else { return }
                if case .verified = result {
                    self.bridge?.triggerWindowJSEvent(eventName: "ssIapUpdate")
                }
            }
        }
    }

    deinit { updates?.cancel() }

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
        guard let raw = call.getString("appAccountToken"), let token = UUID(uuidString: raw) else {
            call.reject("appAccountToken")
            return
        }
        Task {
            do {
                guard let p = try await Product.products(for: [id]).first else { call.reject("noproduct"); return }
                let r = try await p.purchase(options: [.appAccountToken(token)])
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

// アカウントの鍵（ゲームの ss-acct）をキーチェーンにも置く。ゲーム（game.html）から SSKey として呼ぶ。
// アプリを消して入れ直した時・機種を変えた時に、前のデータに戻れるようにするため（アプリの中の保存は、アプリを消すと消える）。
// d＝この端末だけの鍵（入れ直し用）、s＝iCloud キーチェーンで同じ Apple ID の端末に配られる鍵（機種変更用）。
@objc(SSKeyPlugin)
public class SSKeyPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SSKeyPlugin"
    public let jsName = "SSKey"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "del", returnType: CAPPluginReturnPromise)
    ]
    private let service = "com.sausagesmash.game.acct"

    private func query(_ sync: Bool) -> [String: Any] {
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sync ? "ss-acct-sync" : "ss-acct",
            kSecAttrSynchronizable as String: sync ? kCFBooleanTrue as Any : kCFBooleanFalse as Any
        ]
    }

    private func read(_ sync: Bool) -> String {
        var q = query(sync)
        q[kSecReturnData as String] = kCFBooleanTrue as Any
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        let st = SecItemCopyMatching(q as CFDictionary, &out)
        if st == errSecSuccess, let d = out as? Data, let s = String(data: d, encoding: .utf8) { return s }
        return ""
    }

    // 両方の鍵を返す（無ければ空の文字）
    @objc func get(_ call: CAPPluginCall) {
        call.resolve(["d": read(false), "s": read(true)])
    }

    // 鍵を置く（前のものは置きかえる）。sync=true なら iCloud キーチェーンで配る方
    @objc func set(_ call: CAPPluginCall) {
        let sync = call.getBool("sync") ?? false
        guard let v = call.getString("v"), let d = v.data(using: .utf8), d.count > 0, d.count < 2048 else { call.reject("v"); return }
        SecItemDelete(query(sync) as CFDictionary)
        var q = query(sync)
        q[kSecValueData as String] = d
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        let st = SecItemAdd(q as CFDictionary, nil)
        if st == errSecSuccess { call.resolve(["ok": true]) } else { call.reject("keychain \(st)") }
    }

    // 鍵を消す（アカウントを削除した時・もう使えない鍵だった時）
    @objc func del(_ call: CAPPluginCall) {
        let sync = call.getBool("sync") ?? false
        SecItemDelete(query(sync) as CFDictionary)
        call.resolve()
    }
}

// どこから入れたアプリかをゲームに教える。ゲーム（game.html）から SSEnv として呼ぶ。
// TestFlight で入れたアプリ（とシミュレーター・開発用）の時だけ tf=true。App Store から入れたアプリは必ず false。
// 広告を「TestFlight ではテスト用、App Store では本物」に分けるのに使う（手で切り替えない＝取り違えが起きない）。
@objc(SSEnvPlugin)
public class SSEnvPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SSEnvPlugin"
    public let jsName = "SSEnv"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise)
    ]

    @objc func get(_ call: CAPPluginCall) {
        #if targetEnvironment(simulator)
        call.resolve(["tf": true])
        #else
        // TestFlight・開発用のアプリは、購入の控えの置き場の名前が sandboxReceipt になる（App Store のアプリは receipt）
        let tf = Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
        call.resolve(["tf": tf])
        #endif
    }
}

// ログイン（連携）。ゲーム（game.html）から SSAuth として呼ぶ。
// apple＝「Appleでサインイン」の窓を出し、Apple が出した証明（identityToken）をゲームに渡す。サーバーがその証明を確かめてデータをつなぐ。
// web＝ログイン用のページを安全な窓（ASWebAuthenticationSession）で開き、戻ってきた行き先（url）をゲームに渡す（Googleでログイン用）。
@objc(SSAuthPlugin)
public class SSAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "SSAuthPlugin"
    public let jsName = "SSAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "web", returnType: CAPPluginReturnPromise)
    ]
    private var pending: CAPPluginCall?
    private var session: ASWebAuthenticationSession?

    private func anchor() -> ASPresentationAnchor {
        if let w = bridge?.viewController?.view.window { return w }
        return ASPresentationAnchor()
    }
    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { return anchor() }
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { return anchor() }

    @objc func apple(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.pending != nil { call.reject("busy"); return }
            self.pending = call
            let req = ASAuthorizationAppleIDProvider().createRequest()
            req.requestedScopes = []   // 名前もメールももらわない（その人の番号だけ使う）
            let c = ASAuthorizationController(authorizationRequests: [req])
            c.delegate = self
            c.presentationContextProvider = self
            c.performRequests()
        }
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let call = pending; pending = nil
        if let cred = authorization.credential as? ASAuthorizationAppleIDCredential, let d = cred.identityToken, let t = String(data: d, encoding: .utf8) {
            call?.resolve(["token": t])
        } else {
            call?.reject("notoken")
        }
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let call = pending; pending = nil
        let code = (error as NSError).code
        if code == ASAuthorizationError.canceled.rawValue { call?.reject("cancel") } else { call?.reject("apple \(code)") }
    }

    @objc func web(_ call: CAPPluginCall) {
        guard let u = call.getString("url"), let url = URL(string: u), url.scheme == "https", let scheme = call.getString("scheme"), !scheme.isEmpty else { call.reject("url"); return }
        DispatchQueue.main.async {
            let s = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { back, error in
                self.session = nil
                if let back = back { call.resolve(["url": back.absoluteString]); return }
                let code = (error as NSError?)?.code ?? -1
                if code == ASWebAuthenticationSessionError.canceledLogin.rawValue { call.reject("cancel") } else { call.reject("web \(code)") }
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = false
            self.session = s
            if !s.start() { self.session = nil; call.reject("start") }
        }
    }
}
