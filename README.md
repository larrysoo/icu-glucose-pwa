# ICU 血糖管理 PWA

床邊 ICU 血糖管理計算 + 指引，依《花蓮慈濟醫院 成人加護病房血糖異常處理指引 2024/02/20 第四版》製作。
純前端（vanilla JS），離線可用（service worker），可安裝到手機主畫面。

## 模組
- **矯正胰島素 Sliding scale** — 低/中/高強度，輸入 BG 自動標出對應劑量
- **TDD / Basal-Bolus** — 體重 × 0.5 U/kg/day（含加減）→ 基礎/餐前/矯正係數（重現指引 p.7 範例）
- **重症 Insulin Infusion** — 起始 bolus + rate、維持調整規則
- **Infusion → 皮下** — 依速率與營養狀態換算
- **Na 校正、低血糖、DKA、HHS、胰島素藥動學**
- **原始流程圖** — p.1–19 掃描原圖（流程圖/密集表格保留為圖片）

## 本機執行
```bash
cd ~/icu-glucose-pwa
python3 -m http.server 8765
# 開 http://localhost:8765/
```
> Service worker 需 http(s) 才會註冊；`file://` 開不會離線。手機同網段可用電腦 IP 連入後「加入主畫面」安裝。

## 部署（建議 GitHub Pages / 任意靜態主機）
整個資料夾即可部署，無需 build。根目錄需含 `index.html`、`manifest.webmanifest`、`sw.js`、`figures/`、`icons/`。

## 重新產生圖片/圖示
```bash
python3 build_assets.py   # 由 INBOX 掃描頁重新壓縮 figures/ 與 icons/
```

## ⚠️ 臨床聲明
本工具為單一機構指引之數位化參考，供受訓臨床人員使用。所有劑量請對照原始流程圖核對，
低強度 sliding scale 351–390 區段、營養換算 ×10/×20 等原件標示歧義已於介面標註。不可取代臨床判斷。
