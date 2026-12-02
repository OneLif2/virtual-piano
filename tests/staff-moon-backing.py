"""Offline Pages-origin staff audio regression. Requires Python Playwright + Chromium.

Run: python tests/staff-moon-backing.py
Optionally set CHROMIUM_PATH to use an installed Chrome. No private media needed.
"""
import io
import mimetypes
import os
import wave
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://piano-pages.example/virtual-piano/"


def recording():
    # A recognizable duration distinguishes this track from the short piano samples.
    with io.BytesIO() as data:
        with wave.open(data, "wb") as wav:
            wav.setparams((1, 1, 8000, 0, "NONE", ""))
            wav.writeframes(bytes([127, 129]) * (45 * 4000))
        return data.getvalue()


def serve(route):
    url = route.request.url
    if not url.startswith(BASE):
        return route.abort()  # no outbound network
    rel = unquote(urlsplit(url[len(BASE):]).path)
    dest = (ROOT / (rel + "index.html" if not rel or rel.endswith("/") else rel)).resolve()
    if not dest.is_relative_to(ROOT) or not dest.is_file():
        return route.fulfill(status=404, body="Not found")
    mime = "application/javascript" if dest.suffix == ".js" else mimetypes.guess_type(dest.name)[0]
    route.fulfill(path=dest, content_type=mime or "application/octet-stream")


WATCH = """if (location.pathname.includes('/staff/')) {
  const edges = new WeakMap(), connect = AudioNode.prototype.connect;
  window.starts = [];
  AudioNode.prototype.connect = function(dst, ...args) {
    edges.set(this, dst); return connect.call(this, dst, ...args);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(when, offset, ...rest) {
    const lane = edges.get(edges.get(this)); // sample -> envelope -> symbolic lane
    starts.push({duration:this.buffer?.duration, offset, gain:lane?.gain?.value});
    return start.apply(this, arguments);
  };
  if (location.search.includes('holdRead')) {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function(name, ...args) {
      const req = open.call(this, name, ...args);
      if (name === 'nocturne.customBacking.v1') {
        req.addEventListener('success', event => {
          event.stopImmediatePropagation();
          window.releaseRead = () => req.dispatchEvent(new Event('success'));
        }, {once:true});
      }
      return req;
    };
  }
}"""


def check(browser, case):
    with browser.new_context(service_workers="block") as ctx:
        ctx.route("**/*", serve)
        ctx.add_init_script(WATCH)
        page = ctx.new_page()
        errors, requests = [], []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("request", lambda req: requests.append(urlsplit(req.url).path))
        if case in ("cached", "corrupt"):
            page.goto(BASE + "?song=flyMoon&grade=normal")
            page.wait_for_function("window.NocturnePublishedLayers?.snapshot().song === 'flyMoon'")
            # Model a real first import, not a new staff-only database.
            page.locator("#customBackingInput").set_input_files(
                {"name": "fixture.wav", "mimeType": "audio/wav", "buffer": recording()}
            )
            page.wait_for_function("""!document.querySelector('#customBackingClear').hidden &&
                document.querySelector('#customBackingInfo').textContent.includes('fixture.wav')""")
            if case == "corrupt":
                page.evaluate("""() => new Promise((ok, fail) => {
                  const req = indexedDB.open('nocturne.customBacking.v1', 1);
                  req.onerror = () => fail(req.error);
                  req.onsuccess = () => {
                    const db = req.result, tx = db.transaction('tracks', 'readwrite');
                    tx.objectStore('tracks').put({songKey:'flyMoon',bytes:new Uint8Array([1])});
                    tx.oncomplete = () => {db.close();ok()}; tx.onerror = () => fail(tx.error);
                  };
                })""")
        page.goto(BASE + "staff/?source=moon&level=normal" + ("&holdRead" if case == "cached" else ""))
        page.wait_for_function("window.NocturneStaff?.snapshot().noteCount > 0")
        assert page.locator("#moonAudioPick,#moonAudioFile,#moonAudioToggle").count() == 0
        page.locator("#scrub").evaluate("e=>{e.value='5.2';e.dispatchEvent(new Event('input'))}")
        if case == "cached":
            page.wait_for_function("typeof window.releaseRead === 'function'")
            page.locator("#demo").click()
            # Hold the database read until piano samples are decoded, isolating the race.
            page.wait_for_function("document.querySelector('#engine').textContent.includes('取樣鋼琴')")
            assert not page.evaluate("NocturneStaff.snapshot().playing")
            page.evaluate("releaseRead()")
            page.wait_for_function("NocturneStaff.snapshot().playing")
            assert page.evaluate("starts.filter(x=>x.duration>40 && Math.abs(x.offset-5.2)<.025).length === 1")
            page.locator("#demo").click()
            page.locator("#scrub").evaluate("e=>{e.value='12.34';e.dispatchEvent(new Event('input'))}")
            page.locator("#along").click()
            page.wait_for_function("starts.some(x=>x.duration>40 && Math.abs(x.offset-12.34)<.025)")
        else:
            page.locator("#along").click()
            page.wait_for_function("starts.some(x=>x.duration<40 && x.gain>0)")
            assert page.evaluate("NocturneStaff.snapshot().issuedByPart.player === 0")
        assert not any(s.lower().endswith(".m4a") for s in requests), requests
        assert not errors, errors
        print("PASS:", case)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--mute-audio"])
        try:
            for scenario in ("cached", "missing", "corrupt"):
                check(browser, scenario)
        finally:
            browser.close()
