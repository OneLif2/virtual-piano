# 從私人 Google Drive 匯入原曲

先在鋼琴主頁選曲，再到「工具」匯入一次。曲名是綁定單位，難度不是：同一首歌的各難度會共用音檔。Fly Me to the Moon 的獨立五線譜會在同一個瀏覽器自動讀取它；按 Demo 或跟彈才會播放。網站不提供公開錄音下載，也不需要把雲端檔案設成「知道連結的任何人」。

## 不用網站登入的方式

- 在 Drive 以一首一個資料夾整理，例如 `Nocturne Piano / Songs / 7697 - Fly Me to the Moon / song.m4a`。這是資料夾範例，不會自動掃描整個雲端硬碟。
- **iPhone、iPad**：安裝並登入 Google Drive，在「檔案 → 瀏覽 → ⋯ → 編輯」啟用 Drive。到鋼琴主頁選曲，開啟匯入按鈕，從系統選檔器的「瀏覽 → Drive」選音檔。[Apple：把第三方雲端服務加入「檔案」](https://support.apple.com/en-us/102238)。
- **桌面瀏覽器**：若 Drive for desktop 已掛載，在選檔器開啟該磁碟即可；未掛載的電腦可先自行從私人 Drive 下載音檔，再匯入。系統選檔器不會自行登入 Google 或定位到特定私人資料夾。
- 檔案已成功快取後，普通瀏覽工作階段毋須每次重新選檔；換裝置、清除網站資料或瀏覽器回收空間後可能要再匯入。電腦可關機，但這不是整站離線安裝。

## 選用：在網頁中使用 Google 帳戶選檔

這需要**網站自己的** Google Cloud 設定，與 Drive 中私人歌曲資料夾的分享設定無關。沒有下列設定時，網頁只開啟系統選檔器，不會假裝已取得 Drive 帳戶權限。

1. 在同一 Google Cloud 專案啟用 **Google Picker API** 和 **Google Drive API**；設定 OAuth consent 的受眾。若處於測試模式，將測試帳戶加入清單。
2. 建立 **Web application** OAuth 用戶端。正式站的 Authorized JavaScript origin 是 `https://onelif2.github.io`（不含路徑）；若要測試本機，另加實際 localhost origin。
3. 建立 browser API key。網站來源限制加上 `https://onelif2.github.io/*`、`https://docs.google.com/*`（Picker iframe）；將 API 限定為 Picker API 與 Drive API。App ID 是同一專案的**數字專案編號**，不是可讀的 project ID。
4. 在主頁載入 `google-drive-import.js` **之前**設定公開的網站參數：

   ```html
   <script>
   window.NocturneDriveConfig = {
     clientId: "YOUR_WEB_CLIENT_ID.apps.googleusercontent.com",
     apiKey: "YOUR_RESTRICTED_BROWSER_API_KEY",
     appId: "YOUR_NUMERIC_PROJECT_NUMBER"
   };
   </script>
   ```

   不要放入 client secret、service-account JSON、access token、refresh token 或私人音檔連結。請只在自己信任、控制的網站 origin 啟用。
5. 使用一個有下載權限的測試帳戶，選曲並匯入自己有權使用的音檔；再到五線譜測試播放。取消、拒絕授權或網路失敗都不應替換先前匯入的錄音。網站要求 `drive.file` 以存取使用者選取的檔案；匯入程式只讀取檔案，不上傳或變更 Drive 分享權限。

技術參考：[Google Picker 網頁設定](https://developers.google.com/workspace/drive/picker/guides/web-picker-sample)、[下載 Drive 檔案](https://developers.google.com/workspace/drive/api/guides/manage-downloads)。
