title: Node.js 26 は 26.15.1 以上に上げる
lead: 12月1日〜31日のまとめ。Node.js 26 と Next.js に、すぐに更新が必要な脆弱性が見つかった。
cover: nodejs
===
## 先に対応するもの

```todo
Node.js 26 | 26.15.0 以前は JSON.parse() でメモリーが壊れる。リモートコード実行も再現された | 26.15.1 以上に上げ、全プロセスを再起動する
Next.js 16.5・15.5 | 深刻度 High が5件 | 16.5.2・15.5.31 以上に上げる
Hono 5 | 5.0.5 でセキュリティ修正 | 5.0.5 以上に上げる
Claude Desktop | 非公開の端末検査のコードが残る | 20.3155.2 以上に上げる（安定版）
Next.js 15 | 1月31日にサポートが終わる | 16 への移行を計画する
npm のトークン | 2要素認証を省く直接の公開が、2月28日に終わる予定 | CI の公開の方法を確認する
```

Node.js 22 と 24 は影響を受けない。`try`/`catch` では防げない。

出典：[Node.js](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability)、[Next.js](https://nextjs.org/blog/december-2026-security-release)、[Hono 5.0.5](https://github.com/honojs/hono/releases/tag/v5.0.5)、[Claude Desktop](https://support.claude.com/en/articles/19289096)、[Next.js のサポート期間](https://nextjs.org/support-policy)、[npm](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)

## AI ワークフロー

### Claude Code と Codex が、権限の扱いを厳しくした | 12月9日〜21日 | 使える | claude | agent-permissions

Claude Code のサンドボックスは、SSH とクラウドの認証情報を既定で読めなくなった。Codex は、サンドボックスの外での再実行に別の承認が必要になった。

| 日付 | 変わったこと |
|---|---|
| 12月9日 | Claude Code 2.1.341 のサンドボックスで、認証情報の読み取りを既定で禁止 |
| 12月9日 | Codex 0.175.0 が `codex cloud` と `codex apply` を削除。CI では `codex exec --cloud` に替える |
| 12月15日 | Codex 0.178.0 で、対象のアカウントの既定が GPT-6.3 Astra になった |
| 12月17日 | Codex 0.179.0 で、サンドボックスの外での再実行に別の承認が必要になった |
| 12月18日 | Claude Code で、MCP サーバーからスキルを配る機能が正式版になった |
| 12月21日 | Claude Code の多くのプランで、既定が Opus 5.6 と Sonnet 5.6 になった |

Cursor のサイトは「Cursor is now Grok Build」という表示に変わった。Google の Jules は12月31日に終了する。

出典：[Codex の変更履歴](https://developers.openai.com/codex/changelog)、[Claude Code の変更履歴](https://www.gradually.ai/en/changelogs/claude-code/)、[Cursor](https://cursor.com/)、[Jules](https://jules.google/docs/changelog/)

## 主要ライブラリ

### Bun 1.5 が TypeScript を機械語に変換する | 12月18日 | 使える | bun typescript | bun-1-5

`bun compile` が、npm のパッケージも含めて実行前に機械語へ変換する。型検査・リンター・整形も本体に入り、Vitest のテストも動く。

Bun の測定では、変換した Express のサーバーは起動が3.5倍速く、メモリーが39%少ない。`Bun.serve()` と `bun build` の既定は production に変わった。Bun は Anthropic の傘下にある。

出典：[Bun](https://bun.com/blog/bun-v1.5)

### Hono 5.0 は ESM だけになった | 12月8日 | 破壊的変更 | hono | hono-5

Node.js は 22.12 以上が必要になり、実行環境ごとのアダプターは `@hono/*` の別パッケージに分かれた。

署名付き Cookie は、4で発行したものが5では検証に失敗する。ログインに使っていれば、再発行が必要。アプリの外で処理を定義する `defineHandler()` は実験的。

出典：[Hono 5.0.0](https://github.com/honojs/hono/releases/tag/v5.0.0)

### Next.js 17 は webpack を外す | 12月16日 | 予告 | nextjs | nextjs-17

2027年の初めに出る17は、Turbopack だけになる。16.5 では、Turbopack の初回のコンパイルが約4.2倍速くなった（Next.js の測定）。

Proxy（旧 middleware）の迂回は、脆弱性ではなくバグとして扱われる。認可はデータを読む場所で確かめる。

出典：[webpack の廃止](https://nextjs.org/blog/deprecating-webpack-support-as-nextjs-moves-to-turbopack)、[セキュリティ更新](https://nextjs.org/blog/december-2026-security-release)、[Next.js 16.5](https://nextjs.org/blog/next-16-5)

## 言語

### TypeScript 7.1 に、外部のツール向けの API が入った | 12月17日 | 使える | typescript | typescript-7-1

Go で書き直した7.0には、外部のツールから呼ぶ API がなかった。7.1は `typescript/sync`・`typescript/async`・`typescript/ast` などの入口を加えた。型検査も速くなった。

```bars
秒 | 7.0 | 7.1
VS Code | 19.4秒 | 14.9秒
MUI の文書 | 19.1秒 | 8.77秒
Sentry | 17.5秒 | 12.8秒
```

条件型の制約の検査が厳しくなり、これまで通った型がエラーになることがある。

出典：[TypeScript](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)

### 新しい言語が2つ公開された | 12月17日・22日 | 試作

Anthropic の Rattle は機械語まで証明し、OpenCode の開発元の Blood は検査の速さを優先する。詳しくは[12月31日号](#2026-12-31-lang)に書いた。

出典：[Rattle](https://github.com/anthropics/rattle)、[Blood](https://github.com/anomalyco/blood)

## インフラ

### Aurora PostgreSQL をブランチできる | 12月2日 | プレビュー | aws postgresql | aurora-branch

本番から切り離した DB を約1分で作れる（報道の値）。元のクラスターのマスキングの設定を引き継ぐ。テナントごとにクラスターの間を移せるデータグループも、プレビューになった。

出典：[AWS](https://aws.amazon.com/about-aws/whats-new/2026/12/aurora-postgresql-branching-preview/)、[AWS の解説](https://aws.amazon.com/blogs/aws/aws-helps-agents-do-more-with-your-data/)、[iTWire](https://itwire.com/business-it-news/data/aws-re-invent-2026-wrap-ai-agents-get-a-home-a-budget-a-rulebook-and-a-security-guard)

### Athena で DuckDB のエンジンを使える | 12月1日 | プレビュー | aws duckdb | athena-duckdb

AWS によると、大きなデータでは従来の版より最大2倍速く、費用は最大50%少ない。同じ週に、公開の重みを持つコード用のモデル Amazon Ergo も出た。

出典：[AWS](https://aws.amazon.com/about-aws/whats-new/2026/12/amazon-athena-now-powered-by-duckdb/)、[re:Invent の発表](https://aws.amazon.com/blogs/aws/category/events/reinvent/)

### Workers が Temporal・UDP・gRPC に対応した | 12月1日〜23日 | 使える | cloudflare | workers-protocols

受けられる通信と、手元での調査の手段が増えた。

| 日付 | 変わったこと |
|---|---|
| 12月1日 | Temporal が使える。互換日が 2026-12-01 以降なら設定は不要 |
| 12月16日 | UDP の受信が公開ベータになった |
| 12月17日 | 公開中の Worker を、CLI で手元に取り込める。静的ファイルや Python の Worker は対象外 |
| 12月22日 | Durable Objects の SQLite を書き出せる |
| 12月23日 | 双方向を含む4種類の gRPC を扱える |

出典：[Cloudflare の変更履歴](https://developers.cloudflare.com/changelog/product/workers/)

## LLM の仕組み

### 公開モデルの注意機構は、大きさで主流が分かれた | 12月28日 | 集計 | llm | attention-2026

小さいモデルは GQA、大きいモデルは MLA が多い。Sebastian Raschka が、2026年に公開された110のモデルを数えた。

| 方式 | 仕組み | 採用した割合 |
|---|---|---|
| GQA | キーと値を、複数の問い合わせで共有する | 全体の65.5%。1000億未満では88% |
| MLA | キーと値を、小さく圧縮して持つ | 全体の30.9%。5000億以上では68% |
| 再帰との混合 | 注意機構と、線形・再帰の層を混ぜる | 全体の30.9% |

2つを組み合わせるモデルがあるため、合計は100%を超える。

出典：[Sebastian Raschka](https://sebastianraschka.com/blog/2026/attention-in-open-weight-llms.html)

## OS・低レイヤー

### Linux 7.4 が出た。長期サポートは 7.3 | 12月20日 | 使える | linux | linux-7-4

7.4 は変更の数が過去最大級で、AMD の GPU で HDMI 2.1 が既定で有効になった。長く使うサーバーは、長期サポートの 7.3 を選ぶ。7.3 の指定は12月22日に決まり、期限は2028年10月の予定。

出典：[Phoronix](https://www.phoronix.com/news/Linux-7.4-Released)、[7.3 の長期サポート](https://linuxiac.com/linux-7-3-officially-confirmed-as-the-2026-lts-kernel/)、[kernel.org](https://www.kernel.org/category/releases.html)

## 発言

### Niko Matsakis | 12月21日、ブログ | Rust の言語チーム | rust | niko-matsakis

2027年が Rust の分かれ目になる。課題に挙げたのは、ビルドの時間、`unsafe` のコードの安全性の証明、合意を重んじすぎる意思決定など。

出典：[本人のブログ](https://smallcultfollowing.com/babysteps/blog/2026/12/21/reflecting-on-2026/)

### Linus Torvalds | 12月20日、7.4 の公開時 | Linux の作者 | linux | linus-torvalds

変更が増えた理由の一部は、AI のツールがきっかけの修正にある。

出典：[Network World](https://networkworld.com/article/4262743/linux-7-4-boosts-tcp-performance-and-advances-network-hardware-offload.html)

### Next.js チーム | 12月15日、公式ブログ | Vercel | nextjs | nextjs-team

Proxy は認可の境界ではない。Server Components や Route Handlers など、データの近くで確かめる。

出典：[Next.js](https://nextjs.org/blog/december-2026-security-release)
