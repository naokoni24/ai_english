# Eikaiwa Kids

小中学生向けのAI英会話アプリです。Hana先生との25分セッションで、挨拶、雑談、レッスン、締めの流れを進めます。

## セットアップ

### 1. Supabase プロジェクト作成

1. Supabaseで新規プロジェクトを作成します。
2. AuthenticationのAnonymous Sign-insを有効化します。
3. Project Settings > API から以下を控えます。
   - Project URL
   - anon public key
   - service_role key

### 2. Gemini API キー取得

Google AI StudioでAPIキーを作成し、`GEMINI_API_KEY` に設定します。

### 3. Azure Speech キー取得

Azure PortalでSpeech Serviceを作成します。無料で試す場合はF0プランを選び、キーとリージョンを控えます。

### 4. 環境変数

`.env.local.example` を参考に `.env.local` を作成します。

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
GEMINI_API_KEY=your_gemini_api_key
AZURE_SPEECH_KEY=your_azure_speech_key
AZURE_SPEECH_REGION=japaneast
NEXT_PUBLIC_APP_LEVEL=elementary
DAILY_GEMINI_LIMIT=500
DAILY_AZURE_TTS_LIMIT=50
```

## マイグレーション

Supabase CLIを使う場合:

```bash
supabase link --project-ref your-project-ref
supabase db push
supabase db seed
```

SQL Editorで実行する場合:

1. `supabase/migrations/001_initial_schema.sql` を実行します。
2. `supabase/seed.sql` を実行します。

確認用SQL:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('profiles', 'lesson_topics', 'sessions', 'daily_usage')
order by table_name;

select level, count(*)
from public.lesson_topics
group by level
order by level;
```

## ローカル起動

```bash
npm install
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開きます。

型チェックとビルド:

```bash
npm run type-check
npm run build
```

## 無料枠の目安

- Gemini: 15 req/min、1500 req/day
- Azure Speech F0: 5時間/月
- Supabase Free: 500MB DB、2GB転送/月

実際の上限は変更される場合があります。運用前に各サービスの最新の料金ページを確認してください。

## Vercel デプロイ

1. VercelでこのリポジトリをImportします。
2. Project Settings > Environment Variablesに `.env.local` と同じ値を設定します。
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `AZURE_SPEECH_KEY`
   - `AZURE_SPEECH_REGION`
   - `NEXT_PUBLIC_APP_LEVEL`
   - `DAILY_GEMINI_LIMIT`
   - `DAILY_AZURE_TTS_LIMIT`
3. Deployを実行します。
4. デプロイ後のVercelドメインを控えます。
5. Supabase Dashboard > Authentication > URL Configurationで以下を設定します。
   - Site URL: `https://your-app.vercel.app`
   - Redirect URLs: `https://your-app.vercel.app/**`

プレビュー環境も使う場合は、VercelのPreview URLもSupabaseのRedirect URLsに追加してください。
