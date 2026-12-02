"""Offline main-to-staff Drive import test; no Google account, credentials, or network.

Requires Python Playwright + Chromium. Run: python tests/drive-import.py
Optional --live-system checks the published native-chooser path using generated audio;
add --require-configured to require the real Cloud Picker button, without signing in.
CHROMIUM_PATH can select an installed Chrome. --index tests a different main HTML.
"""
import argparse
import hashlib
import io
import json
import mimetypes
import os
import wave
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://piano-pages.example/virtual-piano/"
FILE_ID = "qa-selected-file"
TOKEN = "qa-ephemeral-not-a-google-token"
SCOPE = "https://www.googleapis.com/auth/drive.file"
GSI = "https://accounts.google.com/gsi/client"
GAPI = "https://apis.google.com/js/api.js"

GIS = """
window.google ??= {};
google.accounts = {oauth2:{initTokenClient(options) {
  return {requestAccessToken(params) {
    qa.auth.push({scope:options.scope, clientId:options.client_id,
                  gesture:navigator.userActivation.isActive});
    setTimeout(() => options.callback(qa.scenario === 'denied' ? {error:'access_denied'} :
      {access_token:qa.token, token_type:'Bearer', scope:options.scope, expires_in:3600}), 0);
  }};
}}};
"""
PICKER = """
window.google ??= {};
class View {
  constructor(id){this.id=id} setMimeTypes(){return this}
  setIncludeFolders(){return this} setSelectFolderEnabled(){return this}
}
class Builder {
  addView(){return this} setDeveloperKey(){return this} setAppId(){return this}
  setOAuthToken(t){qa.pickerToken=(t===qa.token);return this}
  setTitle(){return this} setOrigin(){return this} setCallback(cb){this.callback=cb;return this}
  build(){return {setVisible:v=>{if(!v)return;qa.picker++;
    setTimeout(()=>this.callback(qa.scenario==='cancel' ? {action:'cancel'} :
      {action:'picked',docs:[{id:qa.id,name:qa.name,mimeType:qa.mime}]}),0);
  },dispose(){}}}
}
window.gapi={load:(name,options)=>{
  google.picker={DocsView:View,PickerBuilder:Builder,ViewId:{DOCS:'docs'},
    Response:{ACTION:'action',DOCUMENTS:'docs'},Action:{PICKED:'picked',CANCEL:'cancel'},
    Document:{ID:'id',NAME:'name',MIME_TYPE:'mimeType'}};
  setTimeout(typeof options==='function'?options:options.callback,0);
}};
"""

def wav():
    with io.BytesIO() as f:
        with wave.open(f, "wb") as w:
            w.setparams((1, 1, 8000, 0, "NONE", ""))
            w.writeframes(bytes([127, 129]) * (45 * 4000))
        return f.getvalue()


def check(browser, args, case, file):
    name, mime, media = file
    with browser.new_context(service_workers="block") as ctx:
        log = {"case": case, "mediaRequests": 0, "sdkRequests": [], "unsafe": [], "errors": []}
        failed = []
        def serve(route):
            req = route.request
            u = urlsplit(req.url)
            auth = req.headers.get("authorization")
            if TOKEN in req.url or TOKEN in (req.post_data or ""):
                log["unsafe"].append("token in URL/body")
            if args.live_system:
                if req.url.startswith(BASE) and req.method in ("GET","HEAD") and not auth:
                    return route.continue_()
                failed.append(u.netloc+u.path);return route.abort()
            if u.netloc == "www.googleapis.com" and u.path == "/drive/v3/files/" + FILE_ID:
                if req.method == "OPTIONS":
                    return route.fulfill(status=204, headers={"Access-Control-Allow-Origin":"*",
                        "Access-Control-Allow-Headers":"authorization", "Access-Control-Allow-Methods":"GET"})
                log["mediaRequests"] += 1
                if req.method != "GET" or auth != "Bearer " + TOKEN or parse_qs(u.query).get("alt") != ["media"]:
                    log["unsafe"].append("unexpected media request")
                CORS = {"Access-Control-Allow-Origin": "*"}
                if case == "forbidden":
                    return route.fulfill(status=403, body="Forbidden", headers=CORS)
                return route.fulfill(body=b"not an audio file" if case=="bad-audio" else media,
                                     headers=CORS, content_type=mime)
            if auth:
                log["unsafe"].append("authorization outside the selected media request")
            if req.url.split("?")[0] in (GSI, GAPI):
                log["sdkRequests"].append(u.netloc)
                return route.fulfill(body=GIS if u.netloc=="accounts.google.com" else PICKER,
                                     content_type="application/javascript")
            if not req.url.startswith(BASE):
                failed.append(u.netloc+u.path);return route.abort()
            rel = unquote(urlsplit(req.url[len(BASE):]).path)
            dest = (ROOT / (rel+"index.html" if not rel or rel.endswith("/") else rel)).resolve()
            if not dest.is_relative_to(ROOT):
                return route.abort()
            if rel in ("", "index.html") and args.index: dest = args.index
            if not dest.is_file():
                failed.append(rel);return route.fulfill(status=404,body="Not found")
            ct = "application/javascript" if dest.suffix==".js" else mimetypes.guess_type(dest.name)[0]
            return route.fulfill(path=dest, content_type=ct or "application/octet-stream")
        ctx.route("**/*", serve)
        config={} if case=="system" else {"clientId":"12345-qa.apps.googleusercontent.com",
                                          "apiKey":"public-fixture-key", "appId":"12345"}
        payload=dict(token=TOKEN,id=FILE_ID,name=name,mime=mime,scenario=case,
                     auth=[],picker=0,pickerToken=False,writes=[],starts=[])
        set_config=("window.NocturneDriveConfig="+json.dumps(config)+";") if config else ""
        ctx.add_init_script("window.qa="+json.dumps(payload)+";"+set_config+"""
          const store=Storage.prototype.setItem,put=IDBObjectStore.prototype.put,start=AudioBufferSourceNode.prototype.start;
          Storage.prototype.setItem=function(k,v){if(String(v).includes(qa.token))qa.writes.push(k);return store.apply(this,arguments)};
          IDBObjectStore.prototype.put=function(row){
            if(JSON.stringify(row,(k,v)=>ArrayBuffer.isView(v)||v instanceof ArrayBuffer?'bytes':v).includes(qa.token))qa.writes.push(this.name);
            return put.apply(this,arguments);
          };
          AudioBufferSourceNode.prototype.start=function(when,offset){qa.starts.push([this.buffer?.duration,offset]);return start.apply(this,arguments)};
        """)
        p = ctx.new_page()
        p.set_default_timeout(60000 if args.live_system else 10000)
        p.on("pageerror", lambda e: log["errors"].append(str(e)))
        p.goto(BASE+"?song=flyMoon&grade=normal")
        p.wait_for_function("window.NocturnePublishedLayers?.snapshot().song === 'flyMoon'")
        p.locator("summary.panel-switch").click()
        btn=p.locator("#customBackingDrive")
        log["driveButton"]=btn.count()
        log["systemInput"]=p.locator("#customBackingInput").count()
        if not log["driveButton"]:
            print(json.dumps(log,sort_keys=True),flush=True)
            assert args.expect_absent, "Drive entry is missing"
            return
        assert not args.expect_absent
        assert p.locator("#customBackingPick").is_visible() and not log["sdkRequests"]
        assert btn.is_visible()
        rowjs="""async () => {
          const req=indexedDB.open('nocturne.customBacking.v1',1);
          const db=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=no});
          try {
            if(!db.objectStoreNames.contains('tracks'))return null;
            const get=db.transaction('tracks').objectStore('tracks').get('flyMoon');
            const row=await new Promise((ok,no)=>{get.onsuccess=()=>ok(get.result);get.onerror=no});
            if(!row)return null;
            const hash=await crypto.subtle.digest('SHA-256',row.bytes);
            return {name:row.name,hash:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
          }finally{db.close()}
        }"""
        native = case in ("system","native-configured")
        if native:
            # Inspect presence only: never read out or print the deployed identifiers.
            configured=p.evaluate("""() => {const c=window.NocturneDriveConfig;
                return !!(c?.clientId && c?.apiKey && c?.appId)}""")
            log["cloudConfigured"]=configured
            assert not args.require_configured or configured, "Published Drive configuration is missing"
            if configured:
                assert btn.inner_text()=="從 Google Drive 選取" and "Google" in p.locator("#customBackingDriveHelp").inner_text()
                picker=p.locator("#customBackingPick")  # do not authorize or load any Google SDK
            else:
                assert "系統選檔" in btn.inner_text() and "Drive" in p.locator("#customBackingDriveHelp").inner_text()
                picker=btn
            with p.expect_file_chooser() as event: picker.click()
            event.value.set_files({"name":name,"mimeType":mime,"buffer":media})
        else:
            if case != "ok":
                p.locator("#customBackingInput").set_input_files({"name":"keep.wav","mimeType":"audio/wav","buffer":wav()})
                p.wait_for_function("document.querySelector('#customBackingInfo').textContent.includes('keep.wav')")
            btn.click()
            p.wait_for_function("window.google?.picker && window.google?.accounts && !document.querySelector('#customBackingDrive').disabled")
            assert p.evaluate("qa.auth.length===0")
            btn.click()
            p.wait_for_function("qa.auth.length===1")
            p.wait_for_function("!document.querySelector('#customBackingDrive').disabled")
            expected=0 if case in ("denied","cancel") else 1
            if expected:
                p.wait_for_function("qa.picker===1")
            log["auth"]=p.evaluate("qa.auth")
            log["picker"]=p.evaluate("qa.picker")
            assert log["auth"]==[{"scope":SCOPE, "clientId":config["clientId"],"gesture":True}],log
            assert log["picker"]==(0 if case=="denied" else 1),log
            if log["picker"]: assert p.evaluate("qa.pickerToken")
            assert log["mediaRequests"]==expected, log
            if case!="ok":
                help_text=p.locator("#customBackingDriveHelp").inner_text()
                expected_hint={"denied":"授權","cancel":"取消","forbidden":"403","bad-audio":"載入本機原曲"}
                assert expected_hint[case] in help_text, help_text
        rowname=name if native or case=="ok" else "keep.wav"
        p.wait_for_function("s=>document.querySelector('#customBackingInfo').textContent.includes(s)",arg=rowname)
        assert p.evaluate(rowjs)=={"name":rowname,"hash":hashlib.sha256(media if rowname==name else wav()).hexdigest()}
        assert p.evaluate("qa.writes.length===0 && ![JSON.stringify(localStorage),JSON.stringify(sessionStorage),document.cookie].some(x=>x.includes(qa.token))")
        if native: assert not log["sdkRequests"] and not log["mediaRequests"]
        else: assert sorted(log["sdkRequests"])==["accounts.google.com","apis.google.com"]
        if native or case=="ok":
            p.reload()
            p.wait_for_function("s=>document.querySelector('#customBackingInfo').textContent.includes(s)",arg=rowname)
            log["mainRestored"]=True
            p.goto(BASE+"staff/?source=moon&level=normal")
            p.wait_for_function("window.NocturneStaff?.snapshot().noteCount>0")
            p.locator("#scrub").evaluate("e=>{e.value='5.2';e.dispatchEvent(new Event('input'))}")
            p.locator("#demo").click()
            p.wait_for_function("qa.starts.some(([length,at])=>length>40 && Math.abs(at-5.2)<.01)")
            log["staffPlayed"]=True
        assert not (failed or log["unsafe"] or log["errors"]), (failed, log)
        print(json.dumps(log,sort_keys=True),flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index",type=Path)
    parser.add_argument("--live-system",action="store_true",help="only allow static GET/HEAD to the production site and use an in-memory generated WAV")
    parser.add_argument("--require-configured",action="store_true",help="also require that the published Cloud Picker button is configured (no Google requests or sign-in)")
    parser.add_argument("--expect-absent",action="store_true",help="verify a pre-feature page")
    parser.add_argument("--synthetic-m4a",type=Path,help="optional 45-second generated AAC test tone in place of generated WAV")
    args=parser.parse_args()
    if args.require_configured and not args.live_system: parser.error("--require-configured requires --live-system")
    if args.live_system:
        if args.index or args.expect_absent or args.synthetic_m4a: parser.error("--live-system only tests production with generated WAV")
        BASE="https://onelif2.github.io/virtual-piano/"
    file=("fixture.m4a","audio/mp4",args.synthetic_m4a.read_bytes()) if args.synthetic_m4a else ("fixture.wav","audio/wav",wav())
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--mute-audio"])
        try:
            for case in (("system",) if args.live_system else ("system","native-configured","ok","denied","cancel","forbidden","bad-audio")):
                check(browser,args,case,file)
        finally:
            browser.close()
