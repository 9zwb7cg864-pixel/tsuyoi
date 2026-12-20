package com.sausagesmash.game;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONException;

// Google Play のアプリ内課金。ゲーム（game.html）から SSIAP として呼ぶ（iPhone 版の SSIAP と同じ呼び方）。
// 買った証明（購入トークン gp）をゲームに渡し、サーバーが Google に確かめてジェムを付けた後で finish を呼んで購入を終わらせる（消費する）。
// 付く前にアプリが閉じても、次に開いた時に pending で同じ証明をもう一度渡せる。
@CapacitorPlugin(name = "SSIAP")
public class SSIAPPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient bc;
    private PluginCall buying;

    private interface Ready { void run(boolean ok); }

    private synchronized BillingClient client() {
        if (bc == null) {
            bc = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        }
        return bc;
    }

    private void ready(final Ready r) {
        BillingClient c = client();
        if (c.isReady()) { r.run(true); return; }
        c.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult br) { r.run(br.getResponseCode() == BillingClient.BillingResponseCode.OK); }
            @Override public void onBillingServiceDisconnected() {}
        });
    }

    private void details(List<String> ids, final com.android.billingclient.api.ProductDetailsResponseListener l) {
        List<QueryProductDetailsParams.Product> ps = new ArrayList<>();
        for (String id : ids) ps.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        client().queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(ps).build(), l);
    }

    private JSObject row(Purchase p) {
        JSObject o = new JSObject();
        o.put("gp", p.getPurchaseToken());
        o.put("tid", p.getPurchaseToken());
        o.put("pid", p.getProducts().isEmpty() ? "" : p.getProducts().get(0));
        return o;
    }

    // 商品の一覧と、その国の値段の表示
    @PluginMethod
    public void products(final PluginCall call) {
        final List<String> ids = new ArrayList<>();
        try { JSArray a = call.getArray("ids"); if (a != null) for (Object o : a.toList()) ids.add(String.valueOf(o)); } catch (JSONException e) {}
        if (ids.isEmpty()) { JSObject r = new JSObject(); r.put("products", new JSArray()); call.resolve(r); return; }
        ready(ok -> {
            if (!ok) { call.reject("billing"); return; }
            details(ids, (br, res) -> {
                if (br.getResponseCode() != BillingClient.BillingResponseCode.OK) { call.reject("billing " + br.getResponseCode()); return; }
                JSArray list = new JSArray();
                for (ProductDetails d : res.getProductDetailsList()) {
                    ProductDetails.OneTimePurchaseOfferDetails o = d.getOneTimePurchaseOfferDetails();
                    if (o == null) continue;
                    JSObject x = new JSObject();
                    x.put("id", d.getProductId()); x.put("price", o.getFormattedPrice()); x.put("title", d.getName());
                    list.put(x);
                }
                JSObject r = new JSObject(); r.put("products", list); call.resolve(r);
            });
        });
    }

    // 買う。Google Play が「買えた」と知らせた購入だけ証明を返す（本当に払われたかはサーバーが Google に確かめる）
    @PluginMethod
    public void purchase(final PluginCall call) {
        final String id = call.getString("id");
        if (id == null) { call.reject("id"); return; }
        // サーバーが渡したこの人の番号（iPhone 版の appAccountToken と同じもの）。購入に付けておき、サーバーが Google に聞いて同じ人か確かめる
        final String token = call.getString("appAccountToken");
        if (token == null || !token.matches("[0-9a-fA-F-]{36}")) { call.reject("appAccountToken"); return; }
        if (buying != null) { call.reject("busy"); return; }
        ready(ok -> {
            if (!ok) { call.reject("billing"); return; }
            details(Collections.singletonList(id), (br, res) -> {
                List<ProductDetails> L = res.getProductDetailsList();
                if (br.getResponseCode() != BillingClient.BillingResponseCode.OK || L.isEmpty()) { call.reject("noproduct"); return; }
                BillingFlowParams fp = BillingFlowParams.newBuilder()
                    .setObfuscatedAccountId(token)
                    .setProductDetailsParamsList(Collections.singletonList(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(L.get(0)).build()))
                    .build();
                getActivity().runOnUiThread(() -> {
                    buying = call;
                    BillingResult r = client().launchBillingFlow(getActivity(), fp);
                    if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { buying = null; call.reject("launch " + r.getResponseCode()); }
                });
            });
        });
    }

    @Override
    public void onPurchasesUpdated(BillingResult br, List<Purchase> list) {
        PluginCall call = buying; buying = null;
        if (call == null) return;   // 窓を出していない時に届いた購入（承認待ちが通った等）は、次の pending でゲームが拾う
        JSObject r = new JSObject();
        int code = br.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) { r.put("state", "cancel"); call.resolve(r); return; }
        if (code != BillingClient.BillingResponseCode.OK || list == null || list.isEmpty()) { call.reject("buy " + code); return; }
        Purchase p = list.get(0);
        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) { r = row(p); r.put("state", "ok"); }
        else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) r.put("state", "pending");
        else r.put("state", "unknown");
        call.resolve(r);
    }

    // まだ終わらせていない購入（ジェムが付く前に閉じた、承認待ちが通った、など）
    @PluginMethod
    public void pending(final PluginCall call) {
        ready(ok -> {
            if (!ok) { call.reject("billing"); return; }
            client().queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (br, list) -> {
                JSArray out = new JSArray();
                if (br.getResponseCode() == BillingClient.BillingResponseCode.OK)
                    for (Purchase p : list) if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) out.put(row(p));
                JSObject r = new JSObject(); r.put("list", out); call.resolve(r);
            });
        });
    }

    // サーバーが付け終わった購入を終わらせる（消費する。同じ商品をまた買えるようになる）
    @PluginMethod
    public void finish(final PluginCall call) {
        final String tid = call.getString("tid");
        if (tid == null) { call.reject("tid"); return; }
        ready(ok -> {
            if (!ok) { call.reject("billing"); return; }
            client().consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(tid).build(), (br, t) -> {
                if (br.getResponseCode() == BillingClient.BillingResponseCode.OK) call.resolve(); else call.reject("consume " + br.getResponseCode());
            });
        });
    }
}
