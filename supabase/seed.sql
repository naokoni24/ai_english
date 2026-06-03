insert into public.lesson_topics (
  title_ja,
  title_en,
  level,
  words,
  phrases,
  order_index
) values
(
  '動物',
  'Animals',
  'elementary',
  '[
    {"en": "cat", "ja": "ねこ", "emoji": "🐱"},
    {"en": "dog", "ja": "いぬ", "emoji": "🐶"},
    {"en": "rabbit", "ja": "うさぎ", "emoji": "🐰"},
    {"en": "fish", "ja": "さかな", "emoji": "🐟"},
    {"en": "bird", "ja": "とり", "emoji": "🐦"}
  ]'::jsonb,
  '[
    {"en": "I like cats.", "ja": "ねこが好きです。"},
    {"en": "I see a dog.", "ja": "いぬが見えます。"}
  ]'::jsonb,
  1
),
(
  '食べ物',
  'Food',
  'elementary',
  '[
    {"en": "pizza", "ja": "ピザ", "emoji": "🍕"},
    {"en": "sushi", "ja": "すし", "emoji": "🍣"},
    {"en": "apple", "ja": "りんご", "emoji": "🍎"},
    {"en": "cake", "ja": "ケーキ", "emoji": "🍰"},
    {"en": "rice", "ja": "ごはん", "emoji": "🍚"}
  ]'::jsonb,
  '[
    {"en": "I like pizza.", "ja": "ピザが好きです。"},
    {"en": "I eat rice.", "ja": "ごはんを食べます。"}
  ]'::jsonb,
  2
),
(
  '色',
  'Colors',
  'elementary',
  '[
    {"en": "red", "ja": "赤", "emoji": "🔴"},
    {"en": "blue", "ja": "青", "emoji": "🔵"},
    {"en": "green", "ja": "緑", "emoji": "🟢"},
    {"en": "yellow", "ja": "黄色", "emoji": "🟡"},
    {"en": "pink", "ja": "ピンク", "emoji": "🩷"}
  ]'::jsonb,
  '[
    {"en": "It is red.", "ja": "それは赤です。"},
    {"en": "I like blue.", "ja": "青が好きです。"}
  ]'::jsonb,
  3
),
(
  '数字',
  'Numbers',
  'elementary',
  '[
    {"en": "one", "ja": "1", "emoji": "1️⃣"},
    {"en": "two", "ja": "2", "emoji": "2️⃣"},
    {"en": "three", "ja": "3", "emoji": "3️⃣"},
    {"en": "four", "ja": "4", "emoji": "4️⃣"},
    {"en": "five", "ja": "5", "emoji": "5️⃣"},
    {"en": "six", "ja": "6", "emoji": "6️⃣"},
    {"en": "seven", "ja": "7", "emoji": "7️⃣"},
    {"en": "eight", "ja": "8", "emoji": "8️⃣"},
    {"en": "nine", "ja": "9", "emoji": "9️⃣"},
    {"en": "ten", "ja": "10", "emoji": "🔟"}
  ]'::jsonb,
  '[
    {"en": "I have one apple.", "ja": "りんごを1つ持っています。"},
    {"en": "I am ten.", "ja": "私は10歳です。"}
  ]'::jsonb,
  4
),
(
  '家族',
  'Family',
  'elementary',
  '[
    {"en": "mother", "ja": "お母さん", "emoji": "👩"},
    {"en": "father", "ja": "お父さん", "emoji": "👨"},
    {"en": "sister", "ja": "姉妹", "emoji": "👧"},
    {"en": "brother", "ja": "兄弟", "emoji": "👦"},
    {"en": "friend", "ja": "友だち", "emoji": "🧑"}
  ]'::jsonb,
  '[
    {"en": "This is my mother.", "ja": "こちらは私のお母さんです。"},
    {"en": "My friend is kind.", "ja": "私の友だちは親切です。"}
  ]'::jsonb,
  5
),
(
  '学校',
  'School',
  'junior',
  '[
    {"en": "classroom", "ja": "教室", "emoji": "🏫"},
    {"en": "teacher", "ja": "先生", "emoji": "👩‍🏫"},
    {"en": "homework", "ja": "宿題", "emoji": "📚"},
    {"en": "test", "ja": "テスト", "emoji": "📝"},
    {"en": "club", "ja": "部活", "emoji": "🎒"}
  ]'::jsonb,
  '[
    {"en": "I have homework today.", "ja": "今日は宿題があります。"},
    {"en": "Our classroom is clean.", "ja": "私たちの教室はきれいです。"}
  ]'::jsonb,
  1
),
(
  '趣味',
  'Hobbies',
  'junior',
  '[
    {"en": "reading", "ja": "読書", "emoji": "📖"},
    {"en": "cooking", "ja": "料理", "emoji": "🍳"},
    {"en": "drawing", "ja": "絵を描くこと", "emoji": "🎨"},
    {"en": "gaming", "ja": "ゲーム", "emoji": "🎮"},
    {"en": "sports", "ja": "スポーツ", "emoji": "⚽"}
  ]'::jsonb,
  '[
    {"en": "My hobby is reading.", "ja": "私の趣味は読書です。"},
    {"en": "I enjoy playing sports.", "ja": "スポーツをするのが楽しいです。"}
  ]'::jsonb,
  2
),
(
  '天気',
  'Weather',
  'junior',
  '[
    {"en": "sunny", "ja": "晴れ", "emoji": "☀️"},
    {"en": "cloudy", "ja": "くもり", "emoji": "☁️"},
    {"en": "rainy", "ja": "雨", "emoji": "🌧️"},
    {"en": "snowy", "ja": "雪", "emoji": "❄️"},
    {"en": "windy", "ja": "風が強い", "emoji": "💨"}
  ]'::jsonb,
  '[
    {"en": "It is sunny today.", "ja": "今日は晴れです。"},
    {"en": "It will be rainy tomorrow.", "ja": "明日は雨でしょう。"}
  ]'::jsonb,
  3
),
(
  '感情',
  'Feelings',
  'junior',
  '[
    {"en": "happy", "ja": "うれしい", "emoji": "😊"},
    {"en": "sad", "ja": "悲しい", "emoji": "😢"},
    {"en": "excited", "ja": "わくわくした", "emoji": "🤩"},
    {"en": "tired", "ja": "疲れた", "emoji": "😴"},
    {"en": "nervous", "ja": "緊張した", "emoji": "😳"}
  ]'::jsonb,
  '[
    {"en": "I am excited.", "ja": "わくわくしています。"},
    {"en": "I feel tired today.", "ja": "今日は疲れています。"}
  ]'::jsonb,
  4
),
(
  '将来の夢',
  'Dreams',
  'junior',
  '[
    {"en": "doctor", "ja": "医者", "emoji": "🧑‍⚕️"},
    {"en": "artist", "ja": "芸術家", "emoji": "🎨"},
    {"en": "teacher", "ja": "先生", "emoji": "👩‍🏫"},
    {"en": "chef", "ja": "料理人", "emoji": "🧑‍🍳"},
    {"en": "engineer", "ja": "エンジニア", "emoji": "💻"}
  ]'::jsonb,
  '[
    {"en": "I want to be a doctor.", "ja": "医者になりたいです。"},
    {"en": "My dream is to be an engineer.", "ja": "私の夢はエンジニアになることです。"}
  ]'::jsonb,
  5
);
