package com.sausagesmash.game;

import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// ログイン（連携）。ゲーム（game.html）から SSAuth として呼ぶ。
// web＝ログイン用のページを安全な窓（Chrome のカスタムタブ）で開き、戻ってきた行き先（url）をゲームに渡す。
// 戻り先の合図（scheme）は AndroidManifest.xml の intent-filter に書いてあるものだけ受け取れる。
@CapacitorPlugin(name = "SSAuth")
public class SSAuthPlugin extends Plugin {

    private PluginCall pending;
    private String scheme;
    private boolean left;

    @PluginMethod
    public void web(PluginCall call) {
        String u = call.getString("url"), sc = call.getString("scheme");
        if (u == null || !u.startsWith("https://") || sc == null || sc.isEmpty()) { call.reject("url"); return; }
        if (pending != null) { call.reject("busy"); return; }
        pending = call; scheme = sc; left = false;
        try {
            new CustomTabsIntent.Builder().build().launchUrl(getActivity(), Uri.parse(u));
        } catch (Exception e) {
            pending = null;
            call.reject("start");
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Uri d = intent == null ? null : intent.getData();
        if (pending == null || d == null || scheme == null || !scheme.equalsIgnoreCase(d.getScheme())) return;
        PluginCall c = pending; pending = null;
        JSObject r = new JSObject();
        r.put("url", d.toString());
        c.resolve(r);
    }

    @Override
    protected void handleOnPause() { super.handleOnPause(); if (pending != null) left = true; }

    // 窓を閉じて戻ってきたのに合図が来ていない＝やめた
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (pending == null || !left) return;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (pending == null) return;
            PluginCall c = pending; pending = null;
            c.reject("cancel");
        }, 1200);
    }
}
