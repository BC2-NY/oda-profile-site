# 自己紹介サイト

好きな作品・写真・おすすめスイーツをまとめた自己紹介サイトと、その内容を編集する管理画面です。
ビルド不要の静的サイト（HTML / CSS / JavaScript）なので、GitHub Pages でも AWS（S3 + CloudFront / Amplify）でもそのまま公開できます。

## ページ構成

| URL | 内容 |
| --- | --- |
| `/` | トップ（自己紹介・好きな作品・私の写真・おすすめスイーツ・Q&A・SNS） |
| `/works.html?c=novel` | 好きな作品の一覧（小説）。`c=movie` 映画 / `c=manga` 漫画 / `c=paper` 論文 |
| `/works.html?c=novel#作品ID` | 指定した作品の感想を開いた状態で表示 |
| `/admin/` | 管理画面 |

内容はすべて `data/content.json` に入っています。画像は `assets/uploads/` に保存されます。

## 管理画面の使い方

1. GitHub でトークンを作ります（最初の1回だけ）
   - GitHub の Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
   - Repository access：**Only select repositories** でこのリポジトリだけを選ぶ
   - Permissions → Repository permissions → **Contents: Read and write**
   - 有効期限は必要な長さに設定してください。期限が切れたら作り直して接続し直します。
2. `https://<ユーザー名>.github.io/<リポジトリ名>/admin/` を開きます
3. リポジトリ名（例：`BC2-NY/oda-profile-site`）・ブランチ（`main`）・トークンを入れて「接続する」
4. 編集して「保存して公開」（⌘S / Ctrl+S でも保存できます）。1〜2分でサイトに反映されます

- トークンはそのブラウザの localStorage にだけ保存されます。共用のパソコンでは使い終わったら「接続を解除」してください。
- 画像は長辺 1600px の JPEG に縮小してからアップロードされます。
- `admin/?local` で開くと、トークンなしで画面を試せます（保存はできず、「JSONを書き出す」で取り出せます）。

## 手元で確認する

```bash
python3 -m http.server 8000
```

ブラウザで http://localhost:8000 を開きます（`file://` で直接開くと content.json を読み込めません）。

## GitHub Pages へのデプロイ

`main` ブランチに push すると `.github/workflows/pages.yml` が動き、GitHub Pages に公開されます。
初回だけ、リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にしてください。
無料プランで GitHub Pages を使うには、リポジトリを公開（Public）にする必要があります。

## AWS へ移すとき

静的ファイルだけなので、次のどちらでもそのまま動きます。

- **AWS Amplify Hosting**：このリポジトリを接続するだけ。ビルドコマンドなし、公開ディレクトリはリポジトリのルート。push すると自動で再デプロイされるので、管理画面（GitHub に保存する方式）もそのまま使えます。
- **S3 + CloudFront**：ファイル一式を S3 に置き、CloudFront で配信。GitHub Actions から `aws s3 sync` するワークフローに差し替えます。

管理画面をトークン入力ではなくログイン方式にしたくなったら、Amazon Cognito でログインし、API Gateway + Lambda から `content.json`（S3 か DynamoDB）を書き換える構成に置き換えられます。`admin/admin.js` の `api()` / `loadFromGitHub()` / `save()` / `uploadImage()` を差し替えればよいように分けてあります。

## ファイル

```
index.html            トップページ
works.html            作品一覧ページ（ジャンルごと）
assets/css/style.css  デザイン
assets/js/common.js   共通処理（読み込み・スクロール連動アニメーション）
assets/js/home.js     トップページの組み立て
assets/js/works.js    作品一覧と感想の開閉
data/content.json     サイトの内容
admin/                管理画面
.github/workflows/    GitHub Pages への自動デプロイ
```

### スクロール連動アニメーション

HTML の要素に属性をつけるだけで動きます（`prefers-reduced-motion` が有効な環境では止まります）。

| 属性 | 動き |
| --- | --- |
| `data-speed="0.2"` | 画面中央からの距離に応じて上下にずれる（マイナスで逆向き） |
| `data-speed-x="0.1"` | 左右にずれる |
| `data-rotate="0.05"` | スクロール量に応じて回転 |
| `data-marquee="0.5"` | スクロールで横に流れる帯（正の値は右→左、負の値は左→右） |
| `data-traverse` | 画面に入ってから出るまでの間に、画面の右端から左端へ1回だけ横切る |
| `data-reveal` | 画面に入るとふわっと表示 |
