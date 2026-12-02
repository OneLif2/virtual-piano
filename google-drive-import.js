/* Optional public Google Cloud web client ID, restricted Picker API key, and project number:
 * window.NocturneDriveConfig = {clientId, apiKey, appId}; never use client secrets here.
 * No Google SDK, login or network request is needed for the system file picker. */
(() => {
  'use strict';
  const MAX_BYTES = 32 * 1024 * 1024;
  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const SYSTEM_HELP = 'iPhone／iPad：在「檔案」的「瀏覽」選 Google Drive；Android：在系統檔案選擇器的側邊選單選 Drive。若未顯示，請先登入 Drive 並啟用其檔案位置，或下載後按「載入本機原曲」。';
  const validAudio = (name, mime) => /^audio\//i.test(mime || '') || /\.(m4a|aac|mp3|wav|ogg|flac|opus)$/i.test(name || '');
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(fail, 15000);
      function fail() { clearTimeout(timer); script.remove(); reject(new Error('Google 服務未能載入')); }
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = fail;
      script.src = src;
      document.head.append(script);
    });
  }
  async function prepareGoogle() {
    await Promise.all([
      window.google?.accounts?.oauth2 ? null : loadScript('https://accounts.google.com/gsi/client'),
      window.gapi?.load ? null : loadScript('https://apis.google.com/js/api.js')
    ]);
    if (!window.google?.picker?.PickerBuilder) {
      await new Promise((resolve, reject) => {
        const fail = () => reject(new Error('Google 選檔服務未能載入'));
        window.gapi.load('picker', {callback: resolve, onerror: fail, timeout: 15000, ontimeout: fail});
      });
    }
    if (!window.google?.accounts?.oauth2 || !window.google?.picker?.PickerBuilder) throw new Error('Google 服務未就緒');
  }
  function authorize(clientId) {
    return new Promise((resolve, reject) => {
      window.google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: DRIVE_SCOPE, include_granted_scopes: false,
        callback: result => result.access_token && !result.error
          ? resolve(result.access_token) : reject(new Error('沒有取得此檔案的讀取授權')),
        error_callback: () => reject(new Error('Google 登入已取消或彈出視窗被封鎖'))
      }).requestAccessToken({prompt: ''});
    });
  }
  function pickFile(config, token) {
    const api = window.google.picker;
    return new Promise((resolve, reject) => {
      let picker;
      const callback = event => {
        if (event.action !== api.Action.PICKED && event.action !== api.Action.CANCEL) return;
        const doc = event.action === api.Action.PICKED ? event.docs?.[0] : null;
        picker?.dispose?.();
        if (event.action === api.Action.CANCEL) return resolve(null);
        if (!doc || !/^[a-zA-Z0-9_-]+$/.test(doc.id || '') || !validAudio(doc.name, doc.mimeType)) {
          return reject(new Error('請選擇音訊檔案，例如 song.m4a'));
        }
        resolve(doc);
      };
      picker = new api.PickerBuilder()
        .setAppId(String(config.appId)).setDeveloperKey(config.apiKey)
        .setOAuthToken(token).setOrigin(location.origin)
        .addView(new api.DocsView(api.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false))
        .setCallback(callback).build();
      picker.setVisible(true);
    });
  }
  async function downloadFile(doc, token) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(doc.id) + '?alt=media&supportsAllDrives=true', {
        headers: {Authorization: 'Bearer ' + token}, credentials: 'omit', cache: 'no-store',
        redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok) throw new Error('Google Drive 無法讀取此檔案（HTTP ' + response.status + '）');
      const tooLarge = () => new Error('原曲檔案不可超過 32 MiB');
      if (Number(response.headers.get('Content-Length')) > MAX_BYTES) throw tooLarge();
      const reader = response.body?.getReader();
      if (!reader) throw new Error('此瀏覽器不支援直接下載，請使用系統選檔');
      const parts = [];
      let size = 0;
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) throw tooLarge();
        parts.push(value);
      }
      return new File(parts, doc.name || 'song.m4a', {type: doc.mimeType || 'application/octet-stream'});
    } finally { clearTimeout(timeout); controller.abort(); }
  }
  function bind({button, help, openSystem, begin, importFile}) {
    const config = window.NocturneDriveConfig;
    if (!config?.clientId || !config?.apiKey || !config?.appId) {
      button.textContent = '從 Google Drive 選取（系統選檔）';
      help.textContent = SYSTEM_HELP;
      button.onclick = openSystem;
      return;
    }
    let ready = false;
    button.textContent = '從 Google Drive 選取';
    help.textContent = '使用 Google 選檔器授權所選檔案，或按「載入本機原曲」使用系統選檔。';
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        if (!ready) {
          help.textContent = '正在載入 Google 選檔服務…';
          await prepareGoogle(); ready = true;
          button.textContent = '登入 Google 並選取錄音';
          help.textContent = '再按一下以開啟 Google 登入視窗。';
          return; // A fresh user gesture is needed for the OAuth popup (especially Safari).
        }
        const selection = begin();
        const token = await authorize(config.clientId);
        const doc = await pickFile(config, token);
        if (!doc) { help.textContent = '已取消選檔，原有伴奏不變。'; return; }
        help.textContent = '正在從 Google Drive 讀取錄音…';
        await importFile(selection, await downloadFile(doc, token));
        help.textContent = '可再次選取 Google Drive 檔案，或使用系統選檔。';
      } catch (err) {
        help.textContent = (err?.message || '匯入失敗') + '。可改按「載入本機原曲」。';
      } finally { button.disabled = false; }
    };
  }
  window.NocturneDriveImport = Object.freeze({bind});
})();
