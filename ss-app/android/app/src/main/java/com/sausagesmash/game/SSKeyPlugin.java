package com.sausagesmash.game;

import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// アカウントの鍵（ゲームの ss-acct）を、アプリの設定の置き場（ss_key）にも置く。ゲーム（game.html）から SSKey として呼ぶ。
// この置き場だけを Android の自動バックアップ（その人の Google アカウント）に入れてある（res/xml の ss_backup*.xml）。
// アプリを消して入れ直した時・機種を変えた時に、前のデータに戻れるようにするため。ゲームの中の保存はバックアップに入れない
// （古い保存が戻って新しいデータを上書きしないように。データはサーバーにあり、鍵があれば戻る）。
@CapacitorPlugin(name = "SSKey")
public class SSKeyPlugin extends Plugin {

    private SharedPreferences sp() { return getContext().getSharedPreferences("ss_key", 0); }

    @PluginMethod
    public void get(PluginCall call) {
        JSObject r = new JSObject();
        r.put("d", sp().getString("d", ""));
        r.put("s", sp().getString("s", ""));
        call.resolve(r);
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean sync = Boolean.TRUE.equals(call.getBoolean("sync", false));
        String v = call.getString("v");
        if (v == null || v.isEmpty() || v.length() >= 2048) { call.reject("v"); return; }
        boolean ok = sp().edit().putString(sync ? "s" : "d", v).commit();
        if (!ok) { call.reject("store"); return; }
        JSObject r = new JSObject();
        r.put("ok", true);
        call.resolve(r);
    }

    @PluginMethod
    public void del(PluginCall call) {
        boolean sync = Boolean.TRUE.equals(call.getBoolean("sync", false));
        sp().edit().remove(sync ? "s" : "d").commit();
        call.resolve();
    }
}
