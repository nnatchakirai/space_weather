<div align="center">

**日本語** | [한국어](README.ko.md)

<h1>ユージン・パーカーに敬意を込めて</h1>

**Eugene N. Parker, 1927–2022**

1958年、彼は太陽から風が吹いていると予測しました。<br>
このプロジェクトの名前は、彼から借りたものです。

</div>

---

# PARKER

**太陽から地球までを、スクロールと3Dで楽しめる宇宙天気Webアプリ**

[![CI](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml/badge.svg)](https://github.com/nnatchakirai/space_weather/actions/workflows/ci.yml)

**▶ [space-weather-delta.vercel.app](https://space-weather-delta.vercel.app)**

インストール不要で、ブラウザからすぐに見られます。しばらくアクセスがないとサーバーが休止するため、最初のデータ表示に1分ほどかかることがあります。3D表示はパソコンの画面でご覧ください。

| 項目 | 内容 |
| --- | --- |
| 種別 | 個人プロジェクト |
| 対象データ | 韓国宇宙航空庁（KASA）宇宙環境センター Open API・NOAA SWPC IMF API |
| 言語 | 日本語・韓国語の切り替え対応（画面右上で変更） |
| APIキー | 不要（すぐローカルで動かせます） |

<!-- デモスクリーンショットやGIFを追加したい場合は、docs/images/ に置いて下のコメントを外してください
![PARKER 画面例](docs/images/preview.png)
-->

詳しい使い方は [ユーザーマニュアル（韓国語）](docs/USER_MANUAL.md) を見てください。

---

## 1. 作った理由

私は前から「宇宙」が好きでした。KASAやNOAAが今の宇宙天気をデータで公開していることを知りましたが、数字と表だけではイメージしにくいと感じました。<br>
そこで、**むずかしい宇宙のデータを、見てすぐにわかる画面にしたい**と思って作りました。

このプロジェクトでは、むずかしい技術を見せることより、**「どうすれば見ている人が途中で飽きずに楽しめるか」**を一番大切にしています。<br>
また、大学生ひとりでも**AIを相談相手・パートナーとして使えば、自分の好きなテーマをちゃんと動くアプリにできる**ことを試した挑戦でもあります。

---

## 2. 楽しく見るための工夫

- **ストーリーのあるスクロール画面（ジャーニー）**<br>
  ただデータを並べるのではなく、太陽 → 太陽風 → 地球（済州・利川） → 私たちの生活への影響、と順番に旅をするように見られます。
- **自分で動かせる3Dモード（探索モード）**<br>
  `/explore` では3Dの地球や太陽をマウスで回したり、大きくしたりして自由に調べられます。
- **G4磁気嵐シミュレーション**<br>
  普段の宇宙天気は静かなことが多いので、ボタンひとつで「もし大きな磁気嵐が来たらどうなるか」を比べられるようにしました。
- **小さな発見：隠れたイースターエッグ（秘密のしかけ）**<br>
  ただのデータアプリで終わらないように、こっそり**隠れたイースターエッグ**を入れました。<br>
  ヒント：探索モードで地球をぐっと拡大してみてください。さらに、冬の間だけ現れる特別なものもあります。
- **日本語 / 韓国語をすぐに切り替え**<br>
  画面のボタンを押すだけで、すべての文字を日本語と韓国語で切り替えられます。
- **スマホや弱いPCでも見やすい工夫**<br>
  画面がせまい時（780px以下）や、アニメーションを減らす設定の時は、重い3Dのかわりに軽い2Dの地球を見せます。

---

## 3. 仕組みの図

```mermaid
flowchart LR
    KASA["KASA Open API (8種類)"] --> BE["Spring Boot Backend<br/>(並列でデータ取得・整理)"]
    NOAA["NOAA SWPC IMF API"] --> BE
    BE --> H2["H2 Database<br/>(記録を保存)"]
    BE -- "SSE / REST API" --> FE["React + Three.js Frontend"]
    FE --> J["ジャーニー画面 (/)"]
    FE --> E["探索モード (/explore)"]
```

---

## 4. 主なURL・API

- **ジャーニー（最初の画面）**: `http://localhost:5173/`（`/#sun`, `/#wind`, `/#earth`, `/#jeju`, `/#impact`）
- **探索モード（3D操作）**: `http://localhost:5173/explore`
  - 前のURL `/v1`・`/v2` は自動で移動します。
- **バックエンドAPI**: `http://localhost:8080/api/space-weather/live`
  - 磁気嵐シミュレーション: `GET /api/space-weather/live?mode=storm`
  - 保存した記録: `GET /api/space-weather/history`
  - 今すぐ更新: `POST /api/space-weather/refresh`
  - リアルタイム更新: `GET /api/space-weather/stream`

---

## 5. 使った技術（役割ごと）

| パート | 使った技術 | どんなことに使ったか |
| --- | --- | --- |
| Backend | Java 21 (Virtual Threads), Spring Boot 3.5.16, `CompletableFuture`, `HttpClient` | 9つのAPIから同時にデータを集めて、1つエラーが出ても画面全体が止まらないようにしました。異常な値（`-99999.0`）も取り除きます。 |
| DB / 配信 | H2 Database (`/h2-console`), Server-Sent Events (`SseEmitter`) | 集めたデータをデータベースに保存し、新しいデータが来たら画面へ自動で送ります。 |
| Frontend | React 19, TypeScript, Vite 6 | 画面づくりと日本語・韓国語の切り替え。 |
| 3D / 動き | Three.js (`OrbitControls`, `EffectComposer`, `UnrealBloomPass`), GLSL, `simplex-noise`, GSAP (`ScrollTrigger`), Lenis | 太陽・地球・オーロラ・太陽風を3Dで動かして、スクロールに合わせてカメラがなめらかに動きます。 |
| 2D / 地図 | `d3-geo`, `topojson-client`, `world-atlas`, `d3-shape` | グラフの表示と、3Dを使わない時の2D地球。 |

---

## 6. フォルダ構成（`frontend/src`）

| フォルダ | 役割 |
| --- | --- |
| `journey/` | スクロールで見るジャーニー画面（`chapters/` と `useChapterSync`） |
| `explore/` | 3Dシーンを自由に動かす探索画面 |
| `scene/` | 3Dシーン（サイズ `scale.ts`、カメラ `cameraRig.ts`、衛星、2D用 `JourneyCanvas.tsx`） |
| `graphics/` | シェーダー、星と天の川（`sky.ts`）、画像・モデル読み込み、地図データ |
| `components/` | 共通の上のバー、グラフ、予報、影響エリア、下のデータバー |
| `i18n/` | 日本語・韓国語のテキストと韓国時間（KST）の表示 |
| `tokens.css` | 色・文字サイズ・余白のルール |

※ 画面の時間はすべて韓国時間（KST）で表示します。（バックエンドはUTCで返します。）<br>
※ 画像と3Dモデルの出典・ライセンスは `frontend/public/space/CREDITS.md` に書いています。

---

## 7. 動かし方

APIキーの設定は不要です。そのまま動かせます。

### Backend（ポート `8080`）
```bash
cd backend
./gradlew bootRun
```
テスト:
```bash
cd backend
./gradlew test
```

### Frontend（ポート `5173`）
```bash
cd frontend
npm install
npm run dev
```

---

## 8. 開発の進め方（Git & CI）

- **ブランチ**: `main` はいつも動く状態にして、`feat/*`・`fix/*`・`chore/*` ブランチからPRでマージしています。
- **コミット**: `feat`, `fix`, `chore`, `refactor`, `test`, `docs` を使ってわかりやすく書いています。
- **自動テスト（CI）**: GitHub Actions で、`main` へのpushやPRのときにバックエンド（`./gradlew test`, Java 21）とフロントエンド（`npm ci && npm run build`, Node 22）を自動でチェックします。
- **PRテンプレート**: `.github/PULL_REQUEST_TEMPLATE.md` で変更内容や確認したことをまとめています。

---

## 9. データ・素材の出典

- 観測データ: KASA 宇宙環境センター（`spaceweather.kasa.go.kr`）、NOAA SWPC
- 地球・衛星・星・雲の素材: NASA Blue Marble / Black Marble、CC BY 4.0 素材ほか（詳しくは `frontend/public/space/CREDITS.md`）
- 3D Simplex Noise GLSL: Ashima Arts / Stefan Gustavson（MIT License）
