/* STX "Back up & move" bar. Shows only when it's useful:
 *  - Old address (railboss70.github.io): once the new address is live, a bar says the app moved.
 *  - New address (stx-org.github.io): a bar offers to restore a backup, until restored or dismissed.
 * The backup page sits next to this script (backup.html). */
(function () {
  "use strict";
  var OLD_HOST = "railboss70.github.io";
  var NEW_HOST = "stx-org.github.io";
  var script = document.currentScript;
  var base = script && script.src ? script.src : location.href;
  // data-new: where this app now lives, if not the same path on the new host (e.g. inside STX Field).
  var target = script && script.getAttribute("data-new");
  var backupUrl = new URL("backup.html", base);
  if (target && location.hostname === OLD_HOST) backupUrl.searchParams.set("to", target);
  backupUrl = backupUrl.href;
  var host = location.hostname;
  var flag = function (k) { try { return localStorage.getItem("stx-move-" + k); } catch (e) { return null; } };
  var setFlag = function (k) { try { localStorage.setItem("stx-move-" + k, new Date().toISOString()); } catch (e) {} };

  function hasData() {
    try { for (var i = 0; i < localStorage.length; i++) { if ((localStorage.key(i) || "").indexOf("stx-move-") !== 0) return true; } } catch (e) {}
    return false;
  }

  function bar(opts) {
    if (document.getElementById("stx-move-bar")) return;
    var css = document.createElement("style");
    css.textContent =
      "#stx-move-bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:" + opts.bg + ";color:#fff;" +
      "font:15px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:12px 14px calc(12px + env(safe-area-inset-bottom));" +
      "box-shadow:0 -4px 16px rgba(0,0,0,.25)}" +
      "#stx-move-bar .r{display:flex;gap:10px;align-items:center;max-width:640px;margin:0 auto}" +
      "#stx-move-bar .t{flex:1;min-width:0}#stx-move-bar b{display:block;font-size:16px}" +
      "#stx-move-bar a.go{flex:none;background:#fff;color:" + opts.bg + ";font-weight:700;text-decoration:none;padding:10px 14px;border-radius:9px;white-space:nowrap}" +
      "#stx-move-bar button.x{flex:none;background:transparent;border:0;color:#fff;font-size:22px;line-height:1;padding:6px 4px;cursor:pointer;opacity:.85}" +
      "#stx-move-pad{height:calc(84px + env(safe-area-inset-bottom))}";
    var el = document.createElement("div");
    el.id = "stx-move-bar";
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", "App move");
    el.innerHTML = '<div class="r"><div class="t"><b></b><span></span></div><a class="go"></a>' +
      (opts.dismiss ? '<button class="x" type="button" aria-label="Hide">×</button>' : "") + "</div>";
    el.querySelector("b").textContent = opts.title;
    el.querySelector("span").textContent = opts.text;
    var go = el.querySelector("a.go");
    go.textContent = opts.button;
    go.href = backupUrl;
    var pad = document.createElement("div");
    pad.id = "stx-move-pad";
    if (opts.dismiss) el.querySelector("button.x").onclick = function () { opts.dismiss(); el.remove(); pad.remove(); };
    document.head.appendChild(css);
    document.body.appendChild(pad);
    document.body.appendChild(el);
  }

  function start() {
    if (host === OLD_HOST) {
      // Only once the new address is really there (GitHub Pages allows this cross-site check).
      var probe = target ? new URL("stx-move.js", target) : new URL("stx-move.js", base);
      probe.hostname = NEW_HOST;
      fetch(probe.href, { mode: "cors", cache: "no-store" }).then(function (r) {
        if (!r.ok) return;
        bar({
          bg: "#b54708",
          title: target && /\/stx-field\//.test(target) ? "This app is now in STX Field" : "This app has moved",
          text: target && /\/stx-field\//.test(target) ? "Back up your data, then add STX Field and restore it there. Takes about a minute." : "Back up your data, then open the new app and restore it. Takes about a minute.",
          button: "Back up & move",
          dismiss: hasData() && !flag("backed-up") ? null : function () { /* hidden until next open */ }
        });
      }).catch(function () {});
    } else if (host === NEW_HOST) {
      if (flag("restored") || flag("dismissed")) return;
      bar({
        bg: "#0b2545",
        title: "Coming from the old app?",
        text: "Restore your backup to bring your reports and settings over.",
        button: "Restore your data",
        dismiss: function () { setFlag("dismissed"); }
      });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
