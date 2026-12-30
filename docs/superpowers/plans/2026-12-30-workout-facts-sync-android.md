# WorkoutApp — выгрузка сводки в Яндекс.Диск и deep link (план доработки Android)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Научить существующее Android-приложение «Тренировки» (`com.claudebest.workout`) автоматически выгружать сводку напоминаний и фактов завершённых тренировок в `app:/workout-facts.json` на Яндекс.Диске (папка приложения планировщика), дать в настройках раздел «Планировщик дня» и открывать приложение по ссылке `workoutapp://open` из планировщика без ошибки импорта.

**Architecture:** Все новые классы живут в одном новом пакете `com.claudebest.workout.planner` (4 файла) плюс отдельный composable-раздел `PlannerSyncSection` в `ui/screens/PlannerSyncSection.kt`. Расчёт длительности, тоннажа и рекордов делает сам `Repo.summary(workoutId)` (не дублируется). Сеть — стандартный `HttpURLConnection` на `Dispatchers.IO` (без новых библиотек). Автовыгрузка срабатывает по Room `InvalidationTracker` на таблицах `workouts`, `set_entries`, `reminders` (паттерн уже есть в `WorkoutApp.kt`), с флагом `dirtyExport`, повтором при появлении сети через `ConnectivityManager.NetworkCallback` и сериализацией через `Mutex` в `appScope`. OAuth-токен хранится в отдельном файле `SharedPreferences` `planner_disk_auth.xml`, исключённом из Android Auto Backup и переноса устройства. Файл `planner-data.json` приложение «Тренировки» **никогда** не читает и не пишет.

**Tech Stack:** Kotlin 2.1, Jetpack Compose (BOM 2024.12.01), Room 2.6.1, `org.json` (из Android SDK), `HttpURLConnection` (JDK/Android), coroutines (`appScope` приложения), Gradle AGP 8.7.3.

**Связанный план:** PWA планировщика и её чтение `workout-facts.json` — `C:\Users\feoni\ClaudeBest\DayPlanner\docs\superpowers\plans\2026-12-30-day-planner-pwa.md`. Формат файла `workout-facts.json` — дизайн-документ `2026-12-30-day-planner-design.md`, раздел 6.5.

## Global Constraints

- **Проект доработки:** `C:\Users\feoni\ClaudeBest\WorkoutApp` (НЕ переименовывать пакеты и существующие классы). Это не git-репозиторий (проверено — каталога `.git` нет), а `git commit` в любом случае запрещён без явной просьбы пользователя (глобальный `AGENTS.md`). Поэтому первый шаг Task 1 делает **резервную файловую копию** всех изменяемых существующих файлов вне каталога сборки (`C:\Users\feoni\ClaudeBest\workout-backup-before-planner\`).
- **Тестовые файлы и тестовые фреймворки в `WorkoutApp` НЕ добавляются**: каталоги `app/src/test` и `app/src/androidTest` отсутствуют, JUnit не подключён, а глобальный `AGENTS.md` прямо запрещает добавлять тесты в проекты без тестов без явной просьбы пользователя. Вместо TDD-шагов каждая задача заканчивается **компиляцией/сборкой Gradle с точным ожидаемым выводом `BUILD SUCCESSFUL`** (и, где применимо, проверкой манифеста в APK и проверкой на телефоне).
- **Java 17 для Gradle:** отдельный JDK в PATH не установлен, но есть JBR от Android Studio: `C:\Program Files\Android\Android Studio\jbr`. Запуск Gradle всегда через `cmd`:
  `cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:compileDebugKotlin --console=plain'`
  (или `:app:assembleDebug` вместо `:app:compileDebugKotlin` для сборки APK). Android SDK уже прописан в `local.properties` (`sdk.dir=C:\Users\feoni\AppData\Local\Android\Sdk`).
- **Стиль и кнопки UI «Железо»:** в Composables проекта импортировать кнопки ТОЛЬКО из `com.claudebest.workout.ui.theme` (`Button`, `OutlinedButton`, `TextButton` — прямые углы), НЕ из `androidx.compose.material3` (у них скругление-«таблетка»). Заголовки разделов — `SectionTitle` из `com.claudebest.workout.ui.components`. Цвета — `MaterialTheme.colorScheme` и `LocalIronColors.current`. Формы — прямые углы (`RoundedCornerShape(0.dp)`).
- **Права и безопасность Яндекса:** OAuth scope только `cloud_api:disk.app_folder`. Путь только `app:/workout-facts.json` (никаких `disk:/Приложения/...`). Заголовок `Authorization: OAuth <token>` отправлять только на `https://cloud-api.yandex.net`, никогда на URL загрузки/скачивания `href`. Токен не логировать (в `android.util.Log` выводить только HTTP-коды и обезличенные сообщения, без токена и без тела сводки).
- **Совместимость данных:** схема Room не меняется, миграций нет. Существующие напоминания, сервис тренировки, голосовые подсказки, виджет и импорт/экспорт работают как раньше.
- **Установка на телефон — только с сохранением данных тренировок:** перед любой установкой проверять совпадение сертификата подписи установленного на телефоне APK с новым APK. При разной подписи **никогда не выполнять `adb uninstall` самостоятельно** — сначала пользователь делает штатный «Экспорт в JSON» и даёт явное согласие на переустановку.

## Проверенные факты о текущем коде `WorkoutApp` (на которые ссылается план)

- `WorkoutApp.kt` (`com.claudebest.workout`): класс `WorkoutApp : Application()` имеет `val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)`, `lateinit var database: AppDatabase` (`private set`), `companion object { lateinit var instance: WorkoutApp; val dao: WorkoutDao get() = instance.database.dao() }`. В `onCreate` последовательно вызываются `CatalogSettings.init(this)`, `Appearance.init(this)`, `VoiceSettings.init(this)`, `createNotificationChannels()`, `appScope.launch { ReminderScheduler.rescheduleAll(this@WorkoutApp) }`, `watchForWidget()`. Метод `watchForWidget()` показывает образец `InvalidationTracker.Observer(arrayOf("workouts", "set_entries", "reminders"))` + `MutableSharedFlow` + `debounce`.
- `Repo.summary(workoutId: Long): WorkoutSummary?` (`com.claudebest.workout.Repo`) — suspend-функция, возвращающая `WorkoutSummary` (`durationMs: Long?`, `doneSets: Int`, `tonnageKg: Double`, `records: List<RecordSummary>` и др.). Это та же функция, которую использует экран итога.
- `Workout` (`data/Entities.kt`): поля `id: Long`, `title: String`, `createdAt: Long`, `startedAt: Long?`, `finishedAt: Long?`, `templateId: Long?`, `note: String`. Завершённая тренировка — `finishedAt != null`.
- `Reminder`: поля `dayOfWeek: Int` (1 = Пн … 7 = Вс — проверено по `ReminderScheduler` `DayOfWeek.of(reminder.dayOfWeek)`), `hour: Int`, `minute: Int`, `enabled: Boolean`. Названия шаблонов — `dao.getAllTemplates()` (`Template.id`, `Template.name`).
- DAO методы (`dao` = `WorkoutApp.dao`): `suspend fun getAllReminders(): List<Reminder>`, `suspend fun getAllWorkouts(): List<Workout>`, `suspend fun getAllTemplates(): List<Template>`, `suspend fun getWorkoutExercises(workoutId: Long): List<WorkoutExerciseFull>`.
- `MainActivity` (`app/src/main/java/com/claudebest/workout/ui/MainActivity.kt`, пакет `com.claudebest.workout.ui`): `android:launchMode="singleTop"`. В `MainActivity` есть `private fun handleIntent(intent: Intent?)`, которую вызывают `onCreate` (только при `savedInstanceState == null`) и `onNewIntent`. Тело `handleIntent` сейчас заканчивается блоком:
  ```kotlin
        val uri: Uri? = when (intent?.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
            else -> null
        }
        if (uri != null) importRequest = ImportRequest(uri, mode = null)
  ```
  Следовательно, если не перехватить `scheme == "workoutapp"` ДО этого блока, ссылка уйдёт в импорт файла и покажет ошибку импорта. `import android.content.Intent` в `MainActivity.kt` уже импортирован.
- `AndroidManifest.xml` сейчас не содержит `android.permission.INTERNET` и не содержит `fullBackupContent` / `dataExtractionRules` (`allowBackup="true"`). Все существующие `SharedPreferences` лежат в файле `"settings"` (не трогаем этот файл для токена!).
- `SettingsScreen.kt` (`com.claudebest.workout.ui.screens`): внутренний `Column(Modifier.padding(horizontal = 16.dp))` внутри внешнего скроллящегося `Column`; блоки отделяются `SectionTitle("...")`. В списке разделов есть точная строка `SectionTitle("Работа в фоне и разрешения")` — отличный якорь для вставки вызова нового раздела.

## Карта изменений (сводка файлов)

| Файл | Статус | Ответственность |
|---|---|---|
| `app/src/main/AndroidManifest.xml` | Modify | Разрешение `INTERNET`, ссылки на правила бэкапа, intent-filter схемы `workoutapp` |
| `app/src/main/res/xml/backup_rules.xml` | Create | Исключение `planner_disk_auth.xml` из `full-backup-content` |
| `app/src/main/res/xml/data_extraction_rules.xml` | Create | Исключение `planner_disk_auth.xml` из cloud-backup и device-transfer |
| `app/src/main/java/com/claudebest/workout/planner/PlannerDiskAuth.kt` | Create | Хранение `clientId`, токена, флага выгрузки, `dirtyExport` и статусов в отдельном `SharedPreferences` + `StateFlow` для Compose |
| `app/src/main/java/com/claudebest/workout/planner/DiskFactsExporter.kt` | Create | Сбор данных из Room + `Repo.summary` и построение `workout-facts.json` (`org.json`) |
| `app/src/main/java/com/claudebest/workout/planner/DiskSync.kt` | Create | HTTP-клиент Яндекс.Диска на `HttpURLConnection` (`verifyAppFolder`, `uploadAndConfirm`) |
| `app/src/main/java/com/claudebest/workout/planner/PlannerFactsSync.kt` | Create | Координатор фоновой выгрузки: `InvalidationTracker`, `dirtyExport`, `NetworkCallback`, `Mutex`, `appScope` |
| `app/src/main/java/com/claudebest/workout/WorkoutApp.kt` | Modify (`onCreate`) | Вызовы `PlannerDiskAuth.init` и `PlannerFactsSync.start` |
| `app/src/main/java/com/claudebest/workout/ui/MainActivity.kt` | Modify (`handleIntent`) | Перехват `scheme == "workoutapp"` до блока импорта URI |
| `app/src/main/java/com/claudebest/workout/ui/screens/PlannerSyncSection.kt` | Create | Composable раздел «Планировщик дня» в стиле «Железо» |
| `app/src/main/java/com/claudebest/workout/ui/screens/SettingsScreen.kt` | Modify (1 строка вызова) | Вставка `PlannerSyncSection()` перед «Работа в фоне и разрешения» |
| `app/build.gradle.kts` | Modify | `versionCode = 8`, `versionName = "5.3"` (без новых зависимостей) |

---

### Task 1: Резервная копия файлов, разрешение INTERNET, правила бэкапа и `PlannerDiskAuth`

**Files:**
- Backup (create outside project): `C:\Users\feoni\ClaudeBest\workout-backup-before-planner\` (копии изменяемых существующих файлов)
- Modify: `app/src/main/AndroidManifest.xml`
- Create: `app/src/main/res/xml/backup_rules.xml`, `app/src/main/res/xml/data_extraction_rules.xml`
- Create: `app/src/main/java/com/claudebest/workout/planner/PlannerDiskAuth.kt`

**Interfaces:**
- Consumes: стандартный Android `SharedPreferences`, coroutines Flow.
- Produces:
  - объект `com.claudebest.workout.planner.PlannerDiskAuth`:
    - `data class UiState(clientId: String, token: String, enabled: Boolean, dirtyExport: Boolean, lastSuccessAt: Long?, lastError: String?, lastCount: Int, uploading: Boolean)` — все булевы по умолчанию `false`, кроме `dirtyExport = true`; строки `clientId = ""`, `token = ""`, `lastError: String? = null`, `lastSuccessAt: Long? = null`, `lastCount = 0`, `uploading = false`.
    - `val uiState: StateFlow<UiState>`
    - `fun init(context: Context)` — загружает сохранённые поля из `SharedPreferences` файла `"planner_disk_auth"` в `_state` (безопасно вызывать повторно — перечитывает сохранённые значения, не сбрасывая `uploading` текущего процесса).
    - `fun setAuth(context: Context, clientId: String, token: String)` — сохраняет оба поля (`trim()` у clientId, токен очищает пробелы по краям и при вставке URL вытаскивает параметр `access_token=`: реализовать приватную функцию `normalizeToken(raw: String): String` — если в строке есть подстрока `"access_token="`, взять хвост после неё до первого `&`, вернуть `URLDecoder.decode(..., "UTF-8")` в `runCatching`, иначе `raw.trim()`), ставит `dirtyExport = true`, сохраняет в префы и обновляет `_state` (сохраняя `enabled`).
    - `fun setEnabled(context: Context, enabled: Boolean)` — сохраняет `enabled`; при `enabled == true` дополнительно ставит `dirtyExport = true`.
    - `fun markDirty(context: Context)` — ставит `dirtyExport = true` в память и в префы.
    - `fun setUploading(value: Boolean)` — обновляет только `uploading` в `_state` (не пишется в префы — служебный флаг живого процесса).
    - `fun recordSuccess(context: Context, count: Int)` — `lastSuccessAt = System.currentTimeMillis()`, `lastError = null`, `dirtyExport = false`, `lastCount = count` (сохраняются в префы; `uploading` в памяти сбрасывается в `false`).
    - `fun recordError(context: Context, message: String)` — `lastError = message`, `dirtyExport = true` (сохраняются в префы; `uploading` в памяти ставится `false`).
  - `PlannerDiskAuth.TOKEN_PREFS_FILE` (`"planner_disk_auth"`) — реальный файл на диске Android называется `planner_disk_auth.xml` (Android добавляет `.xml` к имени `getSharedPreferences`). Правила бэкапа исключают ровно `planner_disk_auth.xml`.

- [ ] **Step 1: Сделать резервную копию изменяемых существующих файлов (т.к. git в WorkoutApp нет)**

Run:
```bash
BK="/c/Users/feoni/ClaudeBest/workout-backup-before-planner"
mkdir -p "$BK/res" "$BK/java/com/claudebest/workout/ui/screens"
cp "/c/Users/feoni/ClaudeBest/WorkoutApp/app/src/main/AndroidManifest.xml" "$BK/AndroidManifest.xml"
cp "/c/Users/feoni/ClaudeBest/WorkoutApp/app/src/main/java/com/claudebest/workout/WorkoutApp.kt" "$BK/java/com/claudebest/workout/WorkoutApp.kt"
cp "/c/Users/feoni/ClaudeBest/WorkoutApp/app/src/main/java/com/claudebest/workout/ui/MainActivity.kt" "$BK/java/com/claudebest/workout/ui/MainActivity.kt"
cp "/c/Users/feoni/ClaudeBest/WorkoutApp/app/src/main/java/com/claudebest/workout/ui/screens/SettingsScreen.kt" "$BK/java/com/claudebest/workout/ui/screens/SettingsScreen.kt"
cp "/c/Users/feoni/ClaudeBest/WorkoutApp/app/build.gradle.kts" "$BK/app-build.gradle.kts"
ls -la "$BK"
```
Expected: перечислены 4 скопированных файла и каталоги.

- [ ] **Step 2: Обновить `AndroidManifest.xml` и создать файлы правил бэкапа**

В `app/src/main/AndroidManifest.xml`:
1. Сразу после строки `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />` (или в начале блока разрешений) добавить:
   ```xml
       <!-- Синхронизация сводки тренировок с планировщиком через Яндекс.Диск -->
       <uses-permission android:name="android.permission.INTERNET" />
   ```
2. В тег `<application ...>` после строки `android:allowBackup="true"` добавить два атрибута (сохранив `android:icon`, `android:label` и остальные атрибуты):
   ```xml
           android:fullBackupContent="@xml/backup_rules"
           android:dataExtractionRules="@xml/data_extraction_rules"
   ```
3. Внутри `<activity android:name=".ui.MainActivity" ...>` сразу после существующего `</intent-filter>` фильтра `SEND` (`application/json`) и перед закрывающим `</activity>` добавить отдельный фильтр:
   ```xml
               <!-- Ссылка «Открыть в приложении» из планировщика дня (не импорт файла!) -->
               <intent-filter>
                   <action android:name="android.intent.action.VIEW" />
                   <category android:name="android.intent.category.DEFAULT" />
                   <category android:name="android.intent.category.BROWSABLE" />
                   <data android:scheme="workoutapp" android:host="open" />
               </intent-filter>
   ```

Создать `app/src/main/res/xml/backup_rules.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    <!-- Токен и авторизация Яндекс.Диска не должны попадать в системную копию или на другое устройство -->
    <exclude domain="sharedpref" path="planner_disk_auth.xml" />
</full-backup-content>
```

Создать `app/src/main/res/xml/data_extraction_rules.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup>
        <exclude domain="sharedpref" path="planner_disk_auth.xml" />
    </cloud-backup>
    <device-transfer>
        <exclude domain="sharedpref" path="planner_disk_auth.xml" />
    </device-transfer>
</data-extraction-rules>
```

- [ ] **Step 3: Создать `PlannerDiskAuth.kt`**

`app/src/main/java/com/claudebest/workout/planner/PlannerDiskAuth.kt`:
```kotlin
package com.claudebest.workout.planner

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.net.URLDecoder

/** Настройки и статус выгрузки сводки в планировщик. Хранится в ОТДЕЛЬНОМ файле префов, исключённом из бэкапа. */
object PlannerDiskAuth {
    const val PREFS_FILE = "planner_disk_auth"

    private const val KEY_CLIENT_ID = "client_id"
    private const val KEY_TOKEN = "token"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_DIRTY = "dirty_export"
    private const val KEY_LAST_SUCCESS = "last_success_at"
    private const val KEY_LAST_ERROR = "last_error"
    private const val KEY_LAST_COUNT = "last_count"

    data class UiState(
        val clientId: String = "",
        val token: String = "",
        val enabled: Boolean = false,
        val dirtyExport: Boolean = true,
        val lastSuccessAt: Long? = null,
        val lastError: String? = null,
        val lastCount: Int = 0,
        val uploading: Boolean = false,
    )

    private val _uiState = MutableStateFlow(UiState())
    val uiState: StateFlow<UiState> = _uiState.asStateFlow()

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS_FILE, Context.MODE_PRIVATE)

    @Synchronized
    fun init(context: Context) {
        val p = prefs(context)
        val uploadingNow = _uiState.value.uploading
        _uiState.value = UiState(
            clientId = p.getString(KEY_CLIENT_ID, "") ?: "",
            token = p.getString(KEY_TOKEN, "") ?: "",
            enabled = p.getBoolean(KEY_ENABLED, false),
            dirtyExport = p.getBoolean(KEY_DIRTY, true),
            lastSuccessAt = if (p.contains(KEY_LAST_SUCCESS)) p.getLong(KEY_LAST_SUCCESS, 0L) else null,
            lastError = p.getString(KEY_LAST_ERROR, null),
            lastCount = p.getInt(KEY_LAST_COUNT, 0),
            uploading = uploadingNow,
        )
    }

    fun normalizeToken(raw: String): String {
        val trimmed = raw.trim()
        val idx = trimmed.indexOf("access_token=")
        if (idx < 0) return trimmed
        val rawVal = trimmed.substring(idx + "access_token=".length).substringBefore('&')
        return runCatching { URLDecoder.decode(rawVal, "UTF-8") }.getOrDefault(rawVal).trim()
    }

    @Synchronized
    fun setAuth(context: Context, clientId: String, token: String) {
        val cleanId = clientId.trim()
        val cleanToken = normalizeToken(token)
        prefs(context).edit()
            .putString(KEY_CLIENT_ID, cleanId)
            .putString(KEY_TOKEN, cleanToken)
            .putBoolean(KEY_DIRTY, true)
            .apply()
        _uiState.value = _uiState.value.copy(clientId = cleanId, token = cleanToken, dirtyExport = true)
    }

    @Synchronized
    fun setEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit()
            .putBoolean(KEY_ENABLED, enabled)
            .putBoolean(KEY_DIRTY, true)
            .apply()
        _uiState.value = _uiState.value.copy(enabled = enabled, dirtyExport = true)
    }

    @Synchronized
    fun markDirty(context: Context) {
        prefs(context).edit().putBoolean(KEY_DIRTY, true).apply()
        _uiState.value = _uiState.value.copy(dirtyExport = true)
    }

    @Synchronized
    fun setUploading(value: Boolean) {
        _uiState.value = _uiState.value.copy(uploading = value)
    }

    @Synchronized
    fun recordSuccess(context: Context, count: Int) {
        val now = System.currentTimeMillis()
        prefs(context).edit()
            .putLong(KEY_LAST_SUCCESS, now)
            .remove(KEY_LAST_ERROR)
            .putBoolean(KEY_DIRTY, false)
            .putInt(KEY_LAST_COUNT, count)
            .apply()
        _uiState.value = _uiState.value.copy(
            lastSuccessAt = now, lastError = null, dirtyExport = false, lastCount = count, uploading = false,
        )
    }

    @Synchronized
    fun recordError(context: Context, message: String) {
        val safeMsg = message.take(300)
        prefs(context).edit()
            .putString(KEY_LAST_ERROR, safeMsg)
            .putBoolean(KEY_DIRTY, true)
            .apply()
        _uiState.value = _uiState.value.copy(lastError = safeMsg, dirtyExport = true, uploading = false)
    }
}
```

- [ ] **Step 4: Скомпилировать код и проверить упаковку манифеста и ресурсов в debug APK**

Run:
```bash
cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:assembleDebug --console=plain'
```
Expected: `BUILD SUCCESSFUL` (ресурсы XML валидны, манифест собран, Kotlin-код `PlannerDiskAuth` компилируется). Если `aapt` ругается на `data_extraction_rules` — проверить корневой тег `<data-extraction-rules>` и атрибуты `android:dataExtractionRules` в манифесте (должны совпадать с кодом шага выше).

---

### Task 2: Сборка сводки `DiskFactsExporter` и сетевой клиент `DiskSync`

**Files:**
- Create: `app/src/main/java/com/claudebest/workout/planner/DiskFactsExporter.kt`
- Create: `app/src/main/java/com/claudebest/workout/planner/DiskSync.kt`

**Interfaces:**
- Consumes: `WorkoutApp.dao` (`getAllReminders`, `getAllWorkouts`, `getAllTemplates`, `getWorkoutExercises`), `Repo.summary(workoutId: Long)` (`com.claudebest.workout.Repo`), `Reminder` и `Workout` (`com.claudebest.workout.data`), `org.json.JSONObject`/`JSONArray`/`JSONException`, `java.net.HttpURLConnection`/`URL`.
- Produces:
  - `DiskFactsExporter`:
    - `const val FILE_PATH = "app:/workout-facts.json"` (путь в папке приложения Яндекс.Диска).
    - `data class WorkoutFact(val id: Long, val title: String, val templateName: String?, val date: String, val startedAt: String?, val finishedAt: String?, val durationSec: Long, val tonnageKg: Double, val recordsCount: Int, val doneSets: Int, val exerciseCount: Int)` — поля в точности со схемой 6.5 дизайна.
    - `suspend fun buildExport(): Pair<String, Int>` — выполняется в корутине вызывающего (`withContext(Dispatchers.Default)` внутри функции); возвращает пару `(jsonString, количествоТренировокВФайле)`. Собирает:
      - `reminders` — все из `dao.getAllReminders()` (сортировка `dayOfWeek`, затем `hour`, `minute` для стабильного порядка в JSON);
      - `recentWorkouts` — `dao.getAllWorkouts().filter { it.finishedAt != null }` за последние 90 дней: дата тренировки = локальная дата момента `it.startedAt ?: it.finishedAt!!` (`LocalDate` через `Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).toLocalDate()`) в `YYYY-MM-DD`; включаются тренировки с `date >= today.minusDays(90)` (где `today` — `LocalDate.now()` в системной зоне телефона), сортировка по дате `startedAt ?: finishedAt` по возрастанию. Для каждой вызывает `val summary = Repo.summary(w.id)` (даёт `durationMs`, `tonnageKg`, `records.size`, `doneSets` по правилам приложения!) и `val exerciseCount = dao.getWorkoutExercises(w.id).size`; если `summary == null` — пропускает тренировку (защита); `durationSec`: `summary.durationMs?.div(1000)` (округление — просто целочисленное деление `durationMs / 1000`), а если `summary.durationMs == null` — `((w.finishedAt ?: w.startedAt ?: w.createdAt) - (w.startedAt ?: w.createdAt)).coerceAtLeast(0) / 1000`.
      - JSON корня: `format = "WorkoutFacts"`, `version = 1`, `exportedAt` — строка ISO с offset (`DateTimeFormatter.ISO_OFFSET_DATE_TIME` по системной зоне, как в `Exporter.kt`), `reminders` массив объектов `{ dayOfWeek, hour, minute, enabled }`, `recentWorkouts` массив объектов со всеми 11 полями `WorkoutFact` (nullable строки `templateName`, `startedAt`, `finishedAt` пишутся через `?: JSONObject.NULL`, чтобы ключи присутствовали и были JSON `null`, а не отсутствовали). Сформированный `exportedAt` возвращается третьим элементом — сделаем `data class ExportResult(val json: String, val exportedAtIso: String, val workoutCount: Int)` как тип возвращаемого значения `suspend fun buildExport(): ExportResult` (удобнее для проверки `DiskSync`, чем пара). Зафиксировать: **возвращаемый тип `buildExport(): ExportResult`** с полями `json: String`, `exportedAtIso: String`, `workoutCount: Int`.
    - Чистая функция `fun toJson(reminders: List<Reminder>, facts: List<WorkoutFact>, exportedAtIso: String): JSONObject` отделена от загрузки из БД, чтобы `buildExport` вызывал её.
  - `DiskSync` (`object DiskSync` в том же пакете):
    - класс `class DiskSyncException(val httpCode: Int, message: String) : Exception(message)` (верхнеуровневый или внутри объекта — объявить верхнеуровневым в `DiskSync.kt` в том же пакете).
    - `suspend fun verifyAppFolder(token: String): Result<Unit>` — `withContext(Dispatchers.IO)` выполняет `GET https://cloud-api.yandex.net/v1/disk/resources?path=app%3A%2F&fields=path,type` с `Authorization: OAuth <token>`; при 200 — `Result.success(Unit)`, иначе `Result.failure(DiskSyncException(code, humanMessage(code, errBody)))`.
    - `suspend fun uploadFactsAndConfirm(token: String, payloadJson: String, expectedExportedAtIso: String): Unit` — `withContext(Dispatchers.IO)`:
      1. `GET https://cloud-api.yandex.net/v1/disk/resources/upload?path=app%3A%2Fworkout-facts.json&overwrite=true` (с Authorization) → `JSONObject` ответа, взять `href` (`optString("href")`, проверить, что не пустой) и `operation_id` (`optString("operation_id", "")`).
      2. `PUT` на `href` (HttpURLConnection, `requestMethod = "PUT"`, `doOutput = true`, `Content-Type: text/plain; charset=UTF-8`, `setFixedLengthStreamingMode(bytes.size)`, запись байтов в `outputStream` в блоке `use`), ожидаем код `200`, `201` или `202` (иначе бросок `DiskSyncException` с текстом ошибки). Заголовок `Authorization` на `PUT` **не** ставить.
      3. Если `operation_id` непустой — опрос `GET https://cloud-api.yandex.net/v1/disk/operations/<urlencoded id>` с Authorization до 20 раз: `Thread.sleep(1500)` между попытками; при `status == "success"` выход из цикла; при `"failed"` — бросок `DiskSyncException(200, "Яндекс.Диск сообщил о сбое операции сохранения файла")`; временные ошибки соединения при одной итерации опроса перехватываются и не прерывают цикл. После цикла в любом случае переход к шагу 4 (даже если успех не пришёл явно — проверим фактический файл).
      4. Подтверждение содержимого: до 5 попыток с паузой `Thread.sleep(if (attempt == 0) 1500 else 2000)`:
         - `GET .../resources/download?path=app%3A%2Fworkout-facts.json` с Authorization (при 404 — `continue` к следующей попытке), взять `href`;
         - `GET <href>` **без Authorization** → строка текста ответа → `JSONObject(text).optString("exportedAt")` — если равно `expectedExportedAtIso` — функция завершается успешно (`return`).
         После 5 попыток без совпадения — бросить `DiskSyncException(202, "Диск принял файл, но пока отдаёт прежнюю версию. Повторите через минуту.")` (координатор запомнит `dirtyExport = true` и повторит автоматически).
    - Все `HttpURLConnection` открываются с `connectTimeout = 20_000` и `readTimeout = 30_000` и закрываются `disconnect()` в `finally`. Тело ошибки читается через `runCatching { errorStream?.bufferedReader()?.use { it.readText() } }` и обрезается до 300 символов для сообщения. `humanMessage` на русском: 401 — «Токен Яндекса недействителен или истёк (401). Вставьте новый токен.», 403 — «Нет доступа к папке приложения или переполнен Яндекс.Диск (403). Проверьте право «Доступ к папке приложения» и Client ID.», прочие — «Ошибка Яндекс.Диска HTTP $code» + короткое описание `description`/`message` из JSON тела ошибки, если оно есть.

- [ ] **Step 1: Создать `DiskFactsExporter.kt`**

`app/src/main/java/com/claudebest/workout/planner/DiskFactsExporter.kt`:
```kotlin
package com.claudebest.workout.planner

import com.claudebest.workout.Repo
import com.claudebest.workout.WorkoutApp
import com.claudebest.workout.data.Reminder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

object DiskFactsExporter {
    const val FILE_PATH = "app:/workout-facts.json"

    private val zone: ZoneId get() = ZoneId.systemDefault()
    private val isoFormatter: DateTimeFormatter = DateTimeFormatter.ISO_OFFSET_DATE_TIME

    data class WorkoutFact(
        val id: Long,
        val title: String,
        val templateName: String?,
        val date: String,
        val startedAt: String?,
        val finishedAt: String?,
        val durationSec: Long,
        val tonnageKg: Double,
        val recordsCount: Int,
        val doneSets: Int,
        val exerciseCount: Int,
    )

    data class ExportResult(val json: String, val exportedAtIso: String, val workoutCount: Int)

    private fun iso(ms: Long?): Any? =
        if (ms == null) JSONObject.NULL else isoFormatter.format(Instant.ofEpochMilli(ms).atZone(zone))

    suspend fun buildExport(): ExportResult = withContext(Dispatchers.Default) {
        val dao = WorkoutApp.dao
        val reminders = dao.getAllReminders().sortedWith(compareBy({ it.dayOfWeek }, { it.hour }, { it.minute }))
        val today = LocalDate.now(zone)
        val minDate = today.minusDays(90)
        val templateNames = dao.getAllTemplates().associate { it.id to it.name }

        val workouts = dao.getAllWorkouts()
            .filter { it.finishedAt != null }
            .filter { w ->
                val ms = w.startedAt ?: w.finishedAt ?: w.createdAt
                val d = Instant.ofEpochMilli(ms).atZone(zone).toLocalDate()
                !d.isBefore(minDate)
            }
            .sortedBy { it.startedAt ?: it.finishedAt ?: it.createdAt }

        val facts = mutableListOf<WorkoutFact>()
        for (w in workouts) {
            val summary = Repo.summary(w.id) ?: continue
            val startMs = w.startedAt ?: w.createdAt
            val endMs = w.finishedAt ?: w.startedAt ?: w.createdAt
            val durMs = summary.durationMs
            val durationSec = if (durMs != null) durMs / 1000 else (endMs - startMs).coerceAtLeast(0) / 1000
            val localDate = Instant.ofEpochMilli(w.startedAt ?: endMs).atZone(zone).toLocalDate().toString()
            facts.add(
                WorkoutFact(
                    id = w.id,
                    title = w.title,
                    templateName = w.templateId?.let { templateNames[it] },
                    date = localDate,
                    startedAt = w.startedAt?.let { iso(it) as String },
                    finishedAt = w.finishedAt?.let { iso(it) as String },
                    durationSec = durationSec,
                    tonnageKg = summary.tonnageKg,
                    recordsCount = summary.records.size,
                    doneSets = summary.doneSets,
                    exerciseCount = dao.getWorkoutExercises(w.id).size,
                )
            )
        }

        val exportedAt = iso(System.currentTimeMillis()) as String
        val jsonObj = toJson(reminders, facts, exportedAt)
        ExportResult(json = jsonObj.toString(), exportedAtIso = exportedAt, workoutCount = facts.size)
    }

    fun toJson(reminders: List<Reminder>, facts: List<WorkoutFact>, exportedAtIso: String): JSONObject {
        val root = JSONObject()
        root.put("format", "WorkoutFacts")
        root.put("version", 1)
        root.put("exportedAt", exportedAtIso)

        val rArr = JSONArray()
        reminders.forEach { r ->
            rArr.put(
                JSONObject()
                    .put("dayOfWeek", r.dayOfWeek)
                    .put("hour", r.hour)
                    .put("minute", r.minute)
                    .put("enabled", r.enabled)
            )
        }
        root.put("reminders", rArr)

        val wArr = JSONArray()
        facts.forEach { w ->
            wArr.put(
                JSONObject()
                    .put("id", w.id)
                    .put("title", w.title)
                    .put("templateName", w.templateName ?: JSONObject.NULL)
                    .put("date", w.date)
                    .put("startedAt", w.startedAt ?: JSONObject.NULL)
                    .put("finishedAt", w.finishedAt ?: JSONObject.NULL)
                    .put("durationSec", w.durationSec)
                    .put("tonnageKg", w.tonnageKg)
                    .put("recordsCount", w.recordsCount)
                    .put("doneSets", w.doneSets)
                    .put("exerciseCount", w.exerciseCount)
            )
        }
        root.put("recentWorkouts", wArr)
        return root
    }
}
```

- [ ] **Step 2: Создать `DiskSync.kt`**

`app/src/main/java/com/claudebest/workout/planner/DiskSync.kt`:
```kotlin
package com.claudebest.workout.planner

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class DiskSyncException(val httpCode: Int, message: String) : Exception(message)

object DiskSync {
    private const val API = "https://cloud-api.yandex.net"
    private const val ENCODED_FACTS_PATH = "app%3A%2Fworkout-facts.json"
    private const val ENCODED_APP_ROOT = "app%3A%2F"

    private class HttpResp(val code: Int, val text: String)

    private fun open(urlStr: String, token: String?, method: String): HttpURLConnection {
        val conn = URL(urlStr).openConnection() as HttpURLConnection
        conn.requestMethod = method
        conn.connectTimeout = 20_000
        conn.readTimeout = 30_000
        conn.useCaches = false
        if (token != null) conn.setRequestProperty("Authorization", "OAuth $token")
        return conn
    }

    private fun execute(conn: HttpURLConnection, bodyUtf8: String? = null): HttpResp {
        try {
            if (bodyUtf8 != null) {
                val bytes = bodyUtf8.toByteArray(Charsets.UTF_8)
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "text/plain; charset=UTF-8")
                conn.setFixedLengthStreamingMode(bytes.size)
                conn.outputStream.use { it.write(bytes) }
            }
            val code = conn.responseCode
            val text = if (code in 200..299) {
                runCatching { conn.inputStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty() }.getOrDefault("")
            } else {
                runCatching { conn.errorStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty() }.getOrDefault("")
            }
            return HttpResp(code, text)
        } catch (e: IOException) {
            throw DiskSyncException(0, "Нет связи с Яндекс.Диском. Проверьте интернет на телефоне.")
        } finally {
            conn.disconnect()
        }
    }

    private fun humanMessage(code: Int, errText: String): String {
        if (code == 401) return "Токен Яндекса недействителен или истёк (401). Получите новый токен и вставьте его в поле."
        if (code == 403) {
            val lower = errText.lowercase()
            if (lower.contains("quota") || lower.contains("мест")) {
                return "На Яндекс.Диске закончилось свободное место (квота 403)."
            }
            return "Нет доступа к папке приложения (403). Проверьте у OAuth-приложения право «Доступ к папке приложения» (app_folder) и тот же Client ID."
        }
        if (code == 404) return "Файл или ресурс не найден на Диске (404)."
        val shortDesc = runCatching {
            val j = JSONObject(errText)
            (j.optString("description", "").ifBlank { j.optString("message", "") }).take(150)
        }.getOrDefault("")
        return "Ошибка Яндекс.Диска HTTP $code" + if (shortDesc.isNotBlank()) ": $shortDesc" else ""
    }

    private fun requireOk(resp: HttpResp) {
        if (resp.code !in 200..299) throw DiskSyncException(resp.code, humanMessage(resp.code, resp.text))
    }

    suspend fun verifyAppFolder(token: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val conn = open("$API/v1/disk/resources?path=$ENCODED_APP_ROOT&fields=path,type", token, "GET")
            requireOk(execute(conn))
            Unit
        }
    }

    suspend fun uploadFactsAndConfirm(token: String, payloadJson: String, expectedExportedAtIso: String) {
        withContext(Dispatchers.IO) {
            // 1. Получить ссылку на загрузку
            val uploadUrl = "$API/v1/disk/resources/upload?path=$ENCODED_FACTS_PATH&overwrite=true"
            val uploadJson = execute(open(uploadUrl, token, "GET")).let { r ->
                requireOk(r)
                runCatching { JSONObject(r.text) }.getOrElse { throw DiskSyncException(200, "Диск не вернул адрес загрузки файла.") }
            }
            val href = uploadJson.optString("href", "")
            if (href.isBlank()) throw DiskSyncException(200, "Пустой адрес загрузки в ответе Диска.")
            val opIdFromUpload = uploadJson.optString("operation_id", "")

            // 2. Загрузить содержимое (PUT без заголовка Authorization)
            val putConn = open(href, null, "PUT")
            val putResp = execute(putConn, payloadJson)
            requireOk(putResp)

            // 3. Дождаться завершения серверной операции, если операция асинхронная
            var opId = opIdFromUpload
            if (opId.isBlank() && (putResp.code == 202 || opId.isBlank())) {
                runCatching {
                    val p = JSONObject(putResp.text)
                    val fromBody = p.optString("operation_id", "")
                    if (fromBody.isNotBlank()) opId = fromBody
                    else {
                        val link = p.optString("href", "")
                        if (link.contains("/operations/")) opId = link.substringAfterLast('/').substringBefore('?')
                    }
                }
            }
            if (opId.isNotBlank()) {
                val encodedOp = URLEncoder.encode(opId, "UTF-8")
                for (i in 0 until 20) {
                    if (i > 0) Thread.sleep(1500)
                    val res = runCatching {
                        execute(open("$API/v1/disk/operations/$encodedOp?fields=status", token, "GET"))
                    }.getOrNull() ?: continue
                    if (res.code !in 200..299) continue
                    val status = runCatching { JSONObject(res.text).optString("status", "") }.getOrDefault("")
                    if (status == "success") break
                    if (status == "failed") throw DiskSyncException(200, "Яндекс.Диск сообщил о сбое операции записи файла.")
                }
            }

            // 4. Перечитать файл с Диска и убедиться, что там лежит именно наш exportedAt
            var lastError: Exception? = null
            for (attempt in 0 until 5) {
                Thread.sleep(if (attempt == 0) 1500 else 2000)
                try {
                    val dlResp = execute(open("$API/v1/disk/resources/download?path=$ENCODED_FACTS_PATH", token, "GET"))
                    if (dlResp.code == 404) continue
                    requireOk(dlResp)
                    val fileHref = JSONObject(dlResp.text).optString("href", "")
                    if (fileHref.isBlank()) continue
                    val bodyResp = execute(open(fileHref, null, "GET"))
                    if (bodyResp.code != 200) continue
                    val remoteExportedAt = runCatching { JSONObject(bodyResp.text).optString("exportedAt", "") }.getOrDefault("")
                    if (remoteExportedAt == expectedExportedAtIso) return@withContext
                } catch (e: DiskSyncException) {
                    if (e.httpCode == 401 || e.httpCode == 403) throw e
                    lastError = e
                } catch (e: Exception) {
                    lastError = e
                }
            }
            throw lastError ?: DiskSyncException(202, "Диск принял файл, но пока отдаёт прежнюю версию. Повторите через минуту.")
        }
    }
}
```
- [ ] **Step 3: Скомпилировать модуль**

Run:
```bash
cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:compileDebugKotlin --console=plain'
```
Expected: `BUILD SUCCESSFUL`.

---

### Task 3: Координатор автовыгрузки `PlannerFactsSync` и подключение в `WorkoutApp.onCreate`

**Files:**
- Create: `app/src/main/java/com/claudebest/workout/planner/PlannerFactsSync.kt`
- Modify: `app/src/main/java/com/claudebest/workout/WorkoutApp.kt` (метод `onCreate` и импорты)

**Interfaces:**
- Consumes: `PlannerDiskAuth`, `DiskFactsExporter.buildExport()`, `DiskSync.uploadFactsAndConfirm(...)`, `WorkoutApp.appScope`, `WorkoutApp.instance.database.invalidationTracker` (`InvalidationTracker.Observer(arrayOf("workouts", "set_entries", "reminders"))` — тот же список таблиц, что в `watchForWidget`), `ConnectivityManager.NetworkCallback` (`registerDefaultNetworkCallback` — API 24+, minSdk 26 ок).
- Produces: `object PlannerFactsSync`:
  - `fun start(context: Context)` — безопасно вызывать один раз из `WorkoutApp.onCreate` (внутренняя защита `private var started = false` через `@Synchronized`). Сохраняет `appContext = context.applicationContext`.
  - `fun requestNow(context: Context)` — для ручной кнопки «Выгрузить сейчас»: запускает `appScope.launch { performUpload(context.applicationContext, manual = true) }`.
  - `fun verifyConnectionNow(context: Context)` — для кнопки «Проверить подключение»: запускает `appScope.launch` с вызовом `DiskSync.verifyAppFolder(token)` и записывает результат в `PlannerDiskAuth.recordError(...)` при ошибке или при успехе обновляет статус через отдельный `MutableStateFlow<String?> lastCheckMessage` в `PlannerFactsSync` (`val checkMessage: StateFlow<String?>`) — чтобы проверка подключения НЕ ставила ложный `lastSuccessAt` выгрузки файла (проверка доступа к папке ≠ факт выгрузки файла!). Лучше отдельный `private val _statusNote = MutableStateFlow<String?>(null); val statusNote: StateFlow<String?> = _statusNote.asStateFlow()` и `fun clearStatusNote()` в `PlannerFactsSync`: кнопка «Проверить подключение» ставит `statusNote` («Папка приложения доступна. Можно включать выгрузку.» или текст ошибки), кнопка «Выгрузить сейчас» очищает `statusNote` и запускает реальную выгрузку.
  - Внутренняя логика:
    - `private val mutex = Mutex()` (`kotlinx.coroutines.sync.Mutex` и `withLock` из `kotlinx.coroutines.sync.withLock` — coroutines core уже в проекте).
    - `private var lastAttemptAtMs = 0L` и `private var lastNetworkKickMs = 0L` (`@Volatile` — доступ из фоновых колбэков).
    - В `start(context)` (все операции подписки в `appScope.launch`):
      1. Подписка на `InvalidationTracker` по таблицам `arrayOf("workouts", "set_entries", "reminders")` — по образцу `watchForWidget()`: события `onInvalidated` отправляются в `MutableSharedFlow<Unit>(replay = 0, extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)`. При инициализации коллектора НЕ делать искусственный `tryEmit` — вместо этого сразу после подписки явно вызвать проверку: если `auth.enabled && auth.dirtyExport` → `performUpload(appContext, manual = false, ignoreThrottle = true)`.
      2. Коллектор потока: `changes.debounce(4000).collect { ... }` (`@OptIn(FlowPreview::class)` — так же, как в `WorkoutApp.watchForWidget`): при срабатывании проверяет `val st = PlannerDiskAuth.uiState.value`; если `st.enabled && st.token.isNotBlank()` → ставит `PlannerDiskAuth.markDirty(appContext)` и запускает `performUpload(appContext, manual = false)`. (Если `!st.enabled` — не ставит `dirtyExport` и ничего не отправляет: выключенная выгрузка полностью молчит.)
      3. Сетевой callback: `val cm = appContext.getSystemService(ConnectivityManager::class.java)` — если `cm != null`, зарегистрировать `cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() { override fun onAvailable(network: Network) { ... } })` (импорты `android.net.ConnectivityManager`, `android.net.Network`, `android.os.Handler` не нужны — колбэк вызывается системой на потоке Handler системы). В `onAvailable`: проверить `System.currentTimeMillis() - lastNetworkKickMs >= 5000`, если прошло — обновить `lastNetworkKickMs` и прочитать `st = PlannerDiskAuth.uiState.value`: если `st.enabled && st.dirtyExport` → `appScope.launch { delay(2500); performUpload(appContext, manual = false, ignoreThrottle = true) }`.
    - `performUpload(context: Context, manual: Boolean, ignoreThrottle: Boolean = false)` — всегда вызывается **только внутри `mutex.withLock`**:
      - проверки: `val st = PlannerDiskAuth.uiState.value`; если `!manual && !st.enabled` → return; если `st.token.isBlank()` → при `manual` выставить `PlannerDiskAuth.recordError(context, "Сначала введите и сохраните токен Яндекса (Client ID и токен).")`, return; если `!manual && !ignoreThrottle && !st.dirtyExport && lastAttemptAtMs > 0L && System.currentTimeMillis() - lastAttemptAtMs < 5 * 60_000L` → return (троттл 5 минут применяется только к «чистым» фоновым запускам, не к `dirtyExport` и не к ручным кнопкам!).
      - обновить `lastAttemptAtMs = System.currentTimeMillis()`, `PlannerDiskAuth.setUploading(true)`, лог `Log.i(TAG, "Начало выгрузки сводки в планировщик (manual=$manual)")` (тег `TAG = "PlannerFactsSync"`).
      - `try`:
        - `val export = DiskFactsExporter.buildExport()`
        - `DiskSync.uploadFactsAndConfirm(st.token, export.json, export.exportedAtIso)`
        - `PlannerDiskAuth.recordSuccess(context, export.workoutCount)` — `recordSuccess` сам ставит `uploading = false`
        - `Log.i(TAG, "Сводка успешно выгружена: тренировок ${export.workoutCount}")`
      - `catch (ce: kotlinx.coroutines.CancellationException) { throw ce }` — пробрасывать отмену корутины!
      - `catch (e: Exception)`:
        - сообщение `msg = (e as? DiskSyncException)?.message ?: ("Ошибка сети или диска: ${e.javaClass.simpleName}")`
        - `PlannerDiskAuth.recordError(context, msg)` (`recordError` ставит `dirtyExport = true` и `uploading = false`)
        - `Log.w(TAG, "Выгрузка сводки не удалась (будет повтор): $msg")` — без токена и без тела JSON.

- [ ] **Step 1: Создать `PlannerFactsSync.kt`**

`app/src/main/java/com/claudebest/workout/planner/PlannerFactsSync.kt`:
```kotlin
package com.claudebest.workout.planner

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.util.Log
import androidx.room.InvalidationTracker
import com.claudebest.workout.WorkoutApp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

@OptIn(FlowPreview::class)
object PlannerFactsSync {
    private const val TAG = "PlannerFactsSync"
    private const val THROTTLE_MS = 5 * 60_000L

    private var started = false
    private val mutex = Mutex()
    @Volatile private var lastAttemptAtMs = 0L
    @Volatile private var lastNetworkKickMs = 0L

    private val _statusNote = MutableStateFlow<String?>(null)
    val statusNote: StateFlow<String?> = _statusNote.asStateFlow()

    @Synchronized
    fun start(context: Context) {
        if (started) return
        started = true
        val app = context.applicationContext
        val appScope = WorkoutApp.instance.appScope

        // 1. Изменения тренировок, подходов и напоминаний в Room -> отложенная выгрузка (debounce 4 с).
        appScope.launch {
            val changes = MutableSharedFlow<Unit>(replay = 0, extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)
            app.database.invalidationTracker.addObserver(
                object : InvalidationTracker.Observer(arrayOf("workouts", "set_entries", "reminders")) {
                    override fun onInvalidated(tables: Set<String>) {
                        changes.tryEmit(Unit)
                    }
                }
            )
            changes.debounce(4000).collect {
                val st = PlannerDiskAuth.uiState.value
                if (st.enabled && st.token.isNotBlank()) {
                    PlannerDiskAuth.markDirty(app)
                    performUpload(app, manual = false)
                }
            }
        }

        // 2. Первичная выгрузка при старте процесса: сразу, если есть невыгруженные изменения (dirtyExport) или выгрузка включена и ещё не было успешной.
        appScope.launch {
            val st = PlannerDiskAuth.uiState.value
            if (st.enabled && st.token.isNotBlank() && st.dirtyExport) {
                performUpload(app, manual = false, ignoreThrottle = true)
            }
        }

        // 3. Повтор при появлении сети, пока жив процесс и есть долг (dirtyExport).
        appScope.launch {
            val cm = app.getSystemService(ConnectivityManager::class.java)
            if (cm != null) {
                runCatching {
                    cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                        override fun onAvailable(network: Network) {
                            val now = System.currentTimeMillis()
                            if (now - lastNetworkKickMs < 5000) return
                            lastNetworkKickMs = now
                            val st = PlannerDiskAuth.uiState.value
                            if (st.enabled && st.token.isNotBlank() && st.dirtyExport) {
                                appScope.launch {
                                    delay(2500)
                                    performUpload(app, manual = false, ignoreThrottle = true)
                                }
                            }
                        }
                    })
                }
            }
        }
    }

    fun requestNow(context: Context) {
        val app = context.applicationContext
        _statusNote.value = null
        WorkoutApp.instance.appScope.launch {
            performUpload(app, manual = true)
        }
    }

    fun verifyConnectionNow(context: Context) {
        val app = context.applicationContext
        WorkoutApp.instance.appScope.launch {
            mutex.withLock {
                PlannerDiskAuth.setUploading(true)
                val st = PlannerDiskAuth.uiState.value
                if (st.token.isBlank()) {
                    PlannerDiskAuth.setUploading(false)
                    _statusNote.value = "Сначала введите и сохраните токен Яндекса."
                    return@launch
                }
                val res = DiskSync.verifyAppFolder(st.token)
                PlannerDiskAuth.setUploading(false)
                _statusNote.value = res.fold(
                    onSuccess = { "Подключение работает: папка приложения на Яндекс.Диске доступна. Можно включать выгрузку." },
                    onFailure = { e -> e.message ?: "Не удалось подключиться к Яндекс.Диску" }
                )
            }
        }
    }

    fun clearStatusNote() {
        _statusNote.value = null
    }

    private suspend fun performUpload(context: Context, manual: Boolean, ignoreThrottle: Boolean = false) {
        mutex.withLock {
            val st = PlannerDiskAuth.uiState.value
            if (!manual && !st.enabled) return
            if (st.token.isBlank()) {
                if (manual) {
                    PlannerDiskAuth.recordError(context, "Сначала введите и сохраните токен Яндекса (и Client ID).")
                }
                return
            }
            if (!manual && !ignoreThrottle && !st.dirtyExport && lastAttemptAtMs > 0L
                && System.currentTimeMillis() - lastAttemptAtMs < THROTTLE_MS
            ) {
                return
            }

            lastAttemptAtMs = System.currentTimeMillis()
            PlannerDiskAuth.setUploading(true)
            Log.i(TAG, "Начало выгрузки сводки в планировщик (manual=$manual)")
            try {
                val export = DiskFactsExporter.buildExport()
                DiskSync.uploadFactsAndConfirm(st.token, export.json, export.exportedAtIso)
                PlannerDiskAuth.recordSuccess(context, export.workoutCount)
                Log.i(TAG, "Сводка успешно выгружена: тренировок ${export.workoutCount}")
            } catch (ce: CancellationException) {
                PlannerDiskAuth.setUploading(false)
                throw ce
            } catch (e: Exception) {
                val msg = (e as? DiskSyncException)?.message ?: "Ошибка при выгрузке (${e.javaClass.simpleName}). Повторим при появлении сети."
                PlannerDiskAuth.recordError(context, msg)
                Log.w(TAG, "Выгрузка сводки не удалась (будет повтор): $msg")
            }
        }
    }
}
```

- [ ] **Step 2: Подключить `PlannerDiskAuth` и `PlannerFactsSync` в `WorkoutApp.kt`**

В `app/src/main/java/com/claudebest/workout/WorkoutApp.kt` в `onCreate` после строки `com.claudebest.workout.ui.theme.Appearance.init(this)` и до `createNotificationChannels()` добавить две строки (с полными именами классов — тогда новых импортов в файл не надо):
```kotlin
        com.claudebest.workout.planner.PlannerDiskAuth.init(this)
        com.claudebest.workout.planner.PlannerFactsSync.start(this)
```
Итоговый фрагмент `onCreate`:
```kotlin
        com.claudebest.workout.catalog.CatalogSettings.init(this)
        com.claudebest.workout.ui.theme.Appearance.init(this)
        com.claudebest.workout.session.VoiceSettings.init(this)
        com.claudebest.workout.planner.PlannerDiskAuth.init(this)
        com.claudebest.workout.planner.PlannerFactsSync.start(this)
        createNotificationChannels()
```
Проверить: `PlannerFactsSync.start(this)` использует `WorkoutApp.instance.appScope` — `instance` уже установлен первой строкой `onCreate` (`instance = this`), значит не будет `UninitializedPropertyAccessException`.

- [ ] **Step 3: Скомпилировать модуль**

Run:
```bash
cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:compileDebugKotlin --console=plain'
```
Expected: `BUILD SUCCESSFUL`. Проверить типичные ошибки импорта: `BufferOverflow` должен быть `kotlinx.coroutines.channels.BufferOverflow` (импортирован верно), `FlowPreview` — `kotlinx.coroutines.FlowPreview` (верно), `Room` dependency `room-runtime` даёт `InvalidationTracker` (уже используется в этом модуле).

---

### Task 4: Deep link `workoutapp://open` без ложного импорта

**Files:**
- Modify: `app/src/main/java/com/claudebest/workout/ui/MainActivity.kt` (функция `handleIntent`)

**Interfaces:**
- Consumes: фильтр intent в `AndroidManifest.xml`, добавленный в Task 1 (`action VIEW`, `BROWSABLE`, `scheme workoutapp`, `host open`), `android:launchMode="singleTop"` уже стоит в манифесте.
- Produces: при клике на ссылку `workoutapp://open` с телефона PWA открывается WorkoutApp; при этом `importRequest` и `widgetCommand` **не** изменяются, диалог «Импорт не выполнен» не появляется ни при холодном, ни при тёплом запуске. Холодный старт показывает начальный экран (`Screen.Home` — он и так начальный в `AppRoot`). Тёплый старт (`onNewIntent` → `handleIntent` → `return`) просто выводит приложение на передний план в текущем состоянии (без сброса стека экранов — решение дизайна 15.4).

- [ ] **Step 1: Изменить `handleIntent` в `MainActivity.kt`**

В файле `app/src/main/java/com/claudebest/workout/ui/MainActivity.kt` найти метод `handleIntent(intent: Intent?)` (около строк 131–149). Сейчас его начало такое:
```kotlin
    private fun handleIntent(intent: Intent?) {
        when (intent?.action) {
            WorkoutWidget.ACTION_NEW_WORKOUT -> {
```
Заменить начало метода на следующий фрагмент (добавлена проверка `workoutapp` схемы **до** `when` виджета и до блока `val uri: Uri?`):
```kotlin
    private fun handleIntent(intent: Intent?) {
        // Deep link из планировщика дня: просто открыть приложение, НЕ запускать импорт JSON-файла.
        if (intent?.action == Intent.ACTION_VIEW && intent.data?.scheme == "workoutapp") {
            setIntent(intent)
            return
        }
        when (intent?.action) {
            WorkoutWidget.ACTION_NEW_WORKOUT -> {
```
Остальная часть `handleIntent` (блоки `WorkoutWidget.ACTION_NEW_WORKOUT`, `ACTION_CONTINUE` и `val uri: Uri? ... if (uri != null) importRequest = ...`) остаётся неизменной.

- [ ] **Step 2: Скомпилировать и собрать APK для проверки манифеста**

Run:
```bash
cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:assembleDebug --console=plain'
```
Expected: `BUILD SUCCESSFUL`. Путь к собранному файлу: `app/build/outputs/apk/debug/app-debug.apk`.

Дополнительно проверить схему `workoutapp` внутри скомпилированного `AndroidManifest.xml` в APK через `aapt2`:
```bash
AAPT2=$(ls /c/Users/feoni/AppData/Local/Android/Sdk/build-tools/*/aapt2.exe | sort | tail -1)
"$AAPT2" dump xmltree "/c/Users/feoni/ClaudeBest/WorkoutApp/app/build/outputs/apk/debug/app-debug.apk" --file AndroidManifest.xml | grep -E "workoutapp|android.permission.INTERNET|fullBackupContent|dataExtractionRules"
```
Expected: в выводе видны строка `"workoutapp"`, разрешение `android.permission.INTERNET` и оба атрибута `fullBackupContent`/`dataExtractionRules` (ссылающиеся на resource-идентификаторы). Фильтр с `android:mimeType="application/json"` не должен содержать `workoutapp` (мы добавляли отдельным intent-filter).

---

### Task 5: Раздел «Планировщик дня» в настройках WorkoutApp (`PlannerSyncSection`)

**Files:**
- Create: `app/src/main/java/com/claudebest/workout/ui/screens/PlannerSyncSection.kt`
- Modify: `app/src/main/java/com/claudebest/workout/ui/screens/SettingsScreen.kt` (вставка одной строки вызова)

**Interfaces:**
- Consumes: `PlannerDiskAuth` (`uiState`, `init`, `setAuth`, `setEnabled`), `PlannerFactsSync` (`requestNow`, `verifyConnectionNow`, `statusNote`, `clearStatusNote`, `uiState` из `PlannerDiskAuth`), существующие в проекте компоненты:
  - `SectionTitle` (`com.claudebest.workout.ui.components.SectionTitle`, сигнатура `@Composable fun SectionTitle(text: String, modifier: Modifier = Modifier)`);
  - `IronCard` (`com.claudebest.workout.ui.components.IronCard`, `@Composable fun IronCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit)`);
  - кнопки стиля «Железо» `Button` и `OutlinedButton` из `com.claudebest.workout.ui.theme` (`onClick`, `modifier`, `enabled`, `colors`, `contentPadding`, `content`);
  - `LocalIronColors.current` (`com.claudebest.workout.ui.theme.LocalIronColors`, поля `card`, `cardSecondary`, `border`, `borderStrong`, `muted`, `track`);
  - `androidx.compose.material3.OutlinedTextField`, `Switch`, `Text`, `MaterialTheme`;
  - `collectAsStateWithLifecycle()` (`androidx.lifecycle.compose.collectAsStateWithLifecycle`).
- Produces: `@Composable fun PlannerSyncSection()` (публичная, в пакете `com.claudebest.workout.ui.screens`), которую `SettingsScreen` вызывает как `PlannerSyncSection()`.

**Поведение экрана «Планировщик дня» (точный UX для реализации):**
- Вызывает `PlannerDiskAuth.init(context)` один раз через `LaunchedEffect(Unit) { PlannerDiskAuth.init(context) }` (подстраховка на случай прямого открытия настроек до Application — init идемпотентен).
- Читает `val st by PlannerDiskAuth.uiState.collectAsStateWithLifecycle()` и `val note by PlannerFactsSync.statusNote.collectAsStateWithLifecycle()`.
- Локальные редактируемые поля `clientDraft` и `tokenDraft` инициализируются значениями `st.clientId` и `st.token` **один раз** через `remember` (не перезатирать ввод пользователя при фоновом обновлении `st`!): `var clientDraft by remember { mutableStateOf(st.clientId) }`, `var tokenDraft by remember { mutableStateOf(st.token) }`. Поле `tokenVisible` (`remember { mutableStateOf(false) }`).
- Структура компонента:
  - `SectionTitle("Планировщик дня")` (как остальные `SectionTitle` в SettingsScreen);
  - небольшой поясняющий `Text` с `fontSize = 13.sp` и цветом `LocalIronColors.current.muted`: «Отправляет сводку тренировок и расписание напоминаний в файл на Яндекс.Диске, откуда их забирает приложение «ДЕНЬ». Доступ — только к папке приложения.»
  - `IronCard` с внутренним `Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp))`:
    - `OutlinedTextField` для `clientDraft`: `modifier = Modifier.fillMaxWidth()`, `label = { Text("Client ID (как в планировщике)") }`, `singleLine = true`, `shape = RoundedCornerShape(0.dp)`;
    - `OutlinedTextField` для `tokenDraft`: `label = { Text("Токен Яндекс.Диска") }`, `singleLine = true`, `shape = RoundedCornerShape(0.dp)`, `visualTransformation = if (tokenVisible) VisualTransformation.None else PasswordVisualTransformation()`;
    - `Row` с `OutlinedButton` «Показать»/«Скрыть» (`tokenVisible = !tokenVisible`), `OutlinedButton` «Вставить» (читает `ClipboardManager` — `ClipboardManager` получать через `context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager`; текст из `primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString()` — если непусто, `tokenDraft = it`) и `TextButton` «Очистить» (`tokenDraft = ""`);
    - кнопки действий (столбцом или в адаптивных строках — проще столбцом `Column` с `Spacer(Modifier.height(4.dp))`, на узком экране телефона горизонтальные ряды кнопок обрежутся; используем `Column` вертикального списка кнопок, как принято в остальных секциях `SettingsScreen`):
      - `Button` «Сохранить Client ID и токен» (`enabled = clientDraft.trim().isNotEmpty() && tokenDraft.trim().isNotEmpty()`) — `PlannerDiskAuth.setAuth(context, clientDraft, tokenDraft)` и показать `android.widget.Toast` `Toast.makeText(context, "Данные Диска сохранены", Toast.LENGTH_SHORT).show()` (если токен вставлен в виде ссылки — сразу обновить `tokenDraft` значением нормализованного `PlannerDiskAuth.normalizeToken(tokenDraft)`);
      - `OutlinedButton` «Получить токен в браузере» (`enabled = clientDraft.trim().isNotEmpty()`) — открывает `Intent(Intent.ACTION_VIEW, Uri.parse(url))` с URL `https://oauth.yandex.ru/authorize?response_type=token&client_id=${Uri.encode(clientDraft.trim())}&redirect_uri=${Uri.encode("https://oauth.yandex.ru/verification_code")}` (параметр `Uri.encode` — стандартный Android `android.net.Uri.encode`, аналог `encodeURIComponent`); при `ActivityNotFoundException` показать Toast «На телефоне не найден браузер». Перед открытием если `clientDraft` изменился, сохранить его тоже через `setAuth` (если `tokenDraft` тоже заполнен) или только передать в ссылку;
      - `OutlinedButton` «Проверить подключение» (`enabled = !st.uploading`) — сначала если `tokenDraft`/`clientDraft` отличаются от сохранённых и оба непусты — вызывает `PlannerDiskAuth.setAuth(context, clientDraft, tokenDraft)` (чтобы проверялся введённый токен), затем `PlannerFactsSync.verifyConnectionNow(context)`;
      - строка с переключателем авто-выгрузки `Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically)`: слева `Column(Modifier.weight(1f))` с `Text("Отправлять сводку автоматически")` и маленьким серым `Text("После тренировки, изменении напоминаний и при открытии приложения", fontSize = 11.sp, color = LocalIronColors.current.muted)`, справа `Switch(checked = st.enabled, onCheckedChange = { enabled -> PlannerDiskAuth.setEnabled(context, enabled); if (enabled) PlannerFactsSync.requestNow(context) })` (при включении переключателя сразу пробуем выгрузить — `requestNow` идёт даже если переключатель только что включён; если выключают — просто `setEnabled(context, false)` без выгрузки). Переключатель `enabled` (доступен для нажатия) даже при пустом токене? Лучше `Switch(enabled = st.token.isNotBlank() && st.clientId.isNotBlank(), ...)` — не даст включить пустой конфиг, а текст подсказки объясняет, почему недоступен.
      - кнопка «Выгрузить сейчас» (`Button`, `enabled = !st.uploading && st.token.isNotBlank()`) — вызывает `PlannerFactsSync.requestNow(context)` (ручная кнопка отправляет сводку сразу, даже если автовыгрузка временно выключена — это удобно для проверки; при пустом токене `enabled = false`).
    - Блок статуса (внизу карточки, мелким текстом, цвет `MaterialTheme.colorScheme.primary` при успехе и `MaterialTheme.colorScheme.error` при ошибке):
      - если `st.uploading` — `Text("Отправка сводки…")`;
      - если `note != null` — `Text(note!!, fontSize = 12.sp, color = LocalIronColors.current.muted)` (сообщение проверки подключения);
      - `st.lastSuccessAt != null` → строка с форматированным временем последней успешной выгрузки: `java.text.SimpleDateFormat("dd.MM, HH:mm", java.util.Locale.getDefault()).format(java.util.Date(st.lastSuccessAt!!))` + « · тренировок в сводке: ${st.lastCount}» (указать подпись «Последняя выгрузка: …»);
      - `st.lastError != null` → `Text(st.lastError!!, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)` с пометкой «Повторим автоматически при сети / следующем открытии.»;
      - если выгрузка выключена — мелкая строка «Автовыгрузка выключена» (`LocalIronColors.current.muted`).

- [ ] **Step 1: Создать `PlannerSyncSection.kt`**

`app/src/main/java/com/claudebest/workout/ui/screens/PlannerSyncSection.kt`:
```kotlin
package com.claudebest.workout.ui.screens

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.claudebest.workout.planner.PlannerDiskAuth
import com.claudebest.workout.planner.PlannerFactsSync
import com.claudebest.workout.ui.components.IronCard
import com.claudebest.workout.ui.components.SectionTitle
import com.claudebest.workout.ui.theme.Button
import com.claudebest.workout.ui.theme.LocalIronColors
import com.claudebest.workout.ui.theme.OutlinedButton
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun PlannerSyncSection() {
    val context = LocalContext.current
    LaunchedEffect(Unit) { PlannerDiskAuth.init(context) }
    val st by PlannerDiskAuth.uiState.collectAsStateWithLifecycle()
    val note by PlannerFactsSync.statusNote.collectAsStateWithLifecycle()
    val muted = LocalIronColors.current.muted

    var clientDraft by remember { mutableStateOf(st.clientId) }
    var tokenDraft by remember { mutableStateOf(st.token) }
    var tokenVisible by remember { mutableStateOf(false) }

    SectionTitle("Планировщик дня")
    Text(
        "Сводка тренировок и напоминаний отправляется в закрытую папку приложения на вашем Яндекс.Диске — её читает планировщик «ДЕНЬ». Укажите тот же Client ID, что и в планировщике.",
        fontSize = 13.sp,
        color = muted,
        modifier = Modifier.padding(bottom = 8.dp),
    )

    IronCard {
        Column(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedTextField(
                value = clientDraft,
                onValueChange = { clientDraft = it },
                label = { Text("Client ID") },
                singleLine = true,
                shape = RoundedCornerShape(0.dp),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = tokenDraft,
                onValueChange = { tokenDraft = it },
                label = { Text("Токен Яндекс.Диска") },
                singleLine = true,
                visualTransformation = if (tokenVisible) VisualTransformation.None else PasswordVisualTransformation(),
                shape = RoundedCornerShape(0.dp),
                modifier = Modifier.fillMaxWidth(),
            )

            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(onClick = { tokenVisible = !tokenVisible }) {
                    Text(if (tokenVisible) "Скрыть токен" else "Показать")
                }
                Spacer(Modifier.width(8.dp))
                OutlinedButton(onClick = {
                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                    val pasted = cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
                    if (pasted.isNotBlank()) tokenDraft = pasted
                }) {
                    Text("Вставить из буфера")
                }
            }

            Button(
                onClick = {
                    PlannerDiskAuth.setAuth(context, clientDraft, tokenDraft)
                    tokenDraft = PlannerDiskAuth.normalizeToken(tokenDraft)
                    Toast.makeText(context, "Client ID и токен сохранены", Toast.LENGTH_SHORT).show()
                },
                enabled = clientDraft.trim().isNotEmpty() && tokenDraft.trim().isNotEmpty(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Сохранить Client ID и токен")
            }

            OutlinedButton(
                onClick = {
                    if (tokenDraft.isNotBlank()) {
                        PlannerDiskAuth.setAuth(context, clientDraft, tokenDraft)
                    }
                    val url = "https://oauth.yandex.ru/authorize?response_type=token&client_id=" +
                        Uri.encode(clientDraft.trim()) +
                        "&redirect_uri=" + Uri.encode("https://oauth.yandex.ru/verification_code")
                    try {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    } catch (e: ActivityNotFoundException) {
                        Toast.makeText(context, "Не найден браузер на телефоне", Toast.LENGTH_LONG).show()
                    }
                },
                enabled = clientDraft.trim().isNotEmpty(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Получить токен в браузере")
            }

            OutlinedButton(
                onClick = {
                    if (tokenDraft.isNotBlank() && (tokenDraft.trim() != st.token || clientDraft.trim() != st.clientId)) {
                        PlannerDiskAuth.setAuth(context, clientDraft, tokenDraft)
                    }
                    PlannerFactsSync.verifyConnectionNow(context)
                },
                enabled = !st.uploading,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Проверить подключение")
            }

            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Отправлять сводку автоматически", fontSize = 14.sp)
                    Text(
                        "После тренировки, при смене напоминаний и открытии приложения",
                        fontSize = 11.sp,
                        color = muted,
                    )
                }
                Spacer(Modifier.width(8.dp))
                Switch(
                    checked = st.enabled,
                    enabled = st.token.isNotBlank() && st.clientId.isNotBlank(),
                    onCheckedChange = { enabled ->
                        PlannerDiskAuth.setEnabled(context, enabled)
                        if (enabled) PlannerFactsSync.requestNow(context)
                    },
                )
            }

            Button(
                onClick = { PlannerFactsSync.requestNow(context) },
                enabled = !st.uploading && st.token.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Выгрузить сейчас")
            }

            when {
                st.uploading -> Text("Отправка сводки…", fontSize = 13.sp, color = MaterialTheme.colorScheme.primary)
                else -> {
                    val successAt = st.lastSuccessAt
                    if (successAt != null) {
                        val stamp = SimpleDateFormat("dd.MM, HH:mm", Locale.getDefault()).format(Date(successAt))
                        Text("Последняя выгрузка: $stamp · тренировок в сводке: ${st.lastCount}", fontSize = 12.sp, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
            note?.let { Text(it, fontSize = 12.sp, color = muted) }
            st.lastError?.let {
                Text("$it (повторим при появлении сети или следующем открытии)", fontSize = 12.sp, color = MaterialTheme.colorScheme.error)
            }
            if (!st.enabled) {
                Text("Автоматическая выгрузка выключена.", fontSize = 11.sp, color = muted)
            }
        }
    }
}
```

- [ ] **Step 2: Вставить вызов `PlannerSyncSection()` в `SettingsScreen.kt`**

В файле `app/src/main/java/com/claudebest/workout/ui/screens/SettingsScreen.kt` найти строку `SectionTitle("Работа в фоне и разрешения")` (строка `SectionTitle` внутри общего скроллящегося `Column` — проверено, что эта строка есть ровно в одном месте). Вставить **непосредственно перед ней** строку вызова с отступом 12 пробелов (как у соседних `SectionTitle`):
```kotlin
            PlannerSyncSection()
```
Поскольку `PlannerSyncSection` объявлена в том же пакете `com.claudebest.workout.ui.screens`, новый `import` в `SettingsScreen.kt` не требуется. Остальной код `SettingsScreen.kt` (около 450 строк) не меняется.

- [ ] **Step 3: Собрать полный APK**

Run:
```bash
cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:assembleDebug --console=plain'
```
Expected: `BUILD SUCCESSFUL`, файл `app/build/outputs/apk/debug/app-debug.apk` собран.

---

### Task 6: Версия 5.3, сборка APK, безопасная установка на телефон и сквозная проверка с PWA

**Files:**
- Modify: `app/build.gradle.kts` (`versionCode = 8`, `versionName = "5.3"`)
- Create (копия готового APK с понятным именем вне папки build): `C:\Users\feoni\ClaudeBest\workout-5.3-dayplanner.apk`

**Interfaces:**
- Consumes: собранный APK из Task 5, `adb.exe` из SDK `platform-tools` (`C:\Users\feoni\AppData\Local\Android\Sdk\platform-tools\adb.exe`), `apksigner.bat` из `build-tools`, телефон пользователя (Huawei).
- Produces: подтверждение установки с сохранением данных тренировок (или передача APK пользователю при отсутствии USB-подключения), работающая выгрузка `workout-facts.json` в общую папку приложения на Яндекс.Диске и отображение карточки тренировки в PWA «ДЕНЬ» + проверенный deep link `workoutapp://open`.

- [ ] **Step 1: Поднять `versionCode`/`versionName` и собрать итоговый APK**

В `app/build.gradle.kts` заменить строки:
```kotlin
        versionCode = 7
        versionName = "5.2"
```
на:
```kotlin
        versionCode = 8
        versionName = "5.3"
```
Никакие `dependencies` и `signingConfig` не меняем.

Run сборки:
```bash
cd "/c/Users/feoni/ClaudeBest/WorkoutApp" && cmd //c 'set JAVA_HOME=C:\Users\feoni\.jdks\jbr-21.0.11 && gradlew.bat :app:assembleDebug --console=plain' && cp app/build/outputs/apk/debug/app-debug.apk /c/Users/feoni/ClaudeBest/workout-5.3-dayplanner.apk && ls -lh /c/Users/feoni/ClaudeBest/workout-5.3-dayplanner.apk
```
Expected: `BUILD SUCCESSFUL` и существующий файл `/c/Users/feoni/ClaudeBest/workout-5.3-dayplanner.apk`.

- [ ] **Step 2: Проверить подключение телефона по USB (adb)**

Run:
```bash
ADB="/c/Users/feoni/AppData/Local/Android/Sdk/platform-tools/adb.exe"
"$ADB" devices -l
```
- Если в списке виден телефон в статусе `device` (не `unauthorized`, не пусто) — продолжить Step 3.
- Если список пуст или `unauthorized` — **сообщить пользователю** и ждать: попросить подключить Huawei кабелем USB к этому ПК, на телефоне включить «Для разработчиков → Отладка по USB» (Настройки → О телефоне → 7 раз тапнуть «Номер сборки», затем в «Система и обновления → Для разработчиков» включить «Отладка по USB») и подтвердить диалог «Разрешить отладку USB?» на телефоне. Либо предложить альтернативу без USB: пользователь сам перенесёт файл `C:\Users\feoni\ClaudeBest\workout-5.3-dayplanner.apk` на телефон и установит (в этом случае обязательно предварительно прочитать раздел «Предупреждение о подписи APK» ниже в Step 3 п.3 и предупредить пользователя заранее сделать экспорт JSON). Не считать задачу выполненной без факта установки и проверки (или явного решения пользователя установить самому позже — тогда записать, что этап проверки на телефоне ожидает его установки).

- [ ] **Step 3: Проверить совпадение подписи установленного приложения с новым APK и поставить без потери данных**

Проверка выполняется **до** любых операций установки/удаления:

1. Узнать путь установленного пакета, снять копию APK во временную папку и напечатать SHA-256 отпечаток её сертификата:
   ```bash
   ADB="/c/Users/feoni/AppData/Local/Android/Sdk/platform-tools/adb.exe"
   PKG_PATH=$("$ADB" shell pm path com.claudebest.workout | tr -d '\r' | head -1 | sed 's/^package://')
   echo "Installed APK on device: $PKG_PATH"
   APKSIGNER=$(ls /c/Users/feoni/AppData/Local/Android/Sdk/build-tools/*/apksigner.bat | sort | tail -1)
   SIGN_TMP_W="C:/Users/feoni/AppData/Local/Temp/workout-sign-check"
   mkdir -p "/c/Users/feoni/AppData/Local/Temp/workout-sign-check"
   if [ -n "$PKG_PATH" ]; then
       "$ADB" pull "$PKG_PATH" "$SIGN_TMP_W/installed.apk"
       "$APKSIGNER" verify --print-certs "$SIGN_TMP_W/installed.apk" | grep -i "SHA-256"
   fi
   ```
2. Получить отпечаток SHA-256 сертификата нашего нового APK:
   ```bash
   APKSIGNER=$(ls /c/Users/feoni/AppData/Local/Android/Sdk/build-tools/*/apksigner.bat | sort | tail -1)
   "$APKSIGNER" verify --print-certs "C:/Users/feoni/ClaudeBest/workout-5.3-dayplanner.apk" | grep -i "SHA-256"
   ```
   (Пути указаны с прямыми слэшами и диском `C:/...` — и `adb.exe`, и Java внутри `apksigner.bat` принимают такой формат в Windows.)
3. Сравнить значения SHA-256 (например `awk -F': ' '/SHA-256 digest/{print $2}'`):
   - **Совпадают** (например, на телефоне уже стоит debug-версия, установленная с этого ПК через Android Studio) → ставим обновлением поверх с сохранением базы:
     ```bash
     "$ADB" install -r "/c/Users/feoni/ClaudeBest/workout-5.3-dayplanner.apk"
     ```
     Expected: вывод заканчивается `Success`. Проверить версию на устройстве: `"$ADB" shell dumpsys package com.claudebest.workout | grep -E "versionCode|versionName"` → `versionCode=8`, `versionName=5.3`. Сообщить пользователю, что обновление поставлено поверх, все тренировки и настройки сохранены.
   - **Различаются** → **СТОП, НЕ удалять приложение!** Сообщить пользователю в чате:
     - на телефоне установлена версия с другой подписью (например release-ключом из другой среды), и прямая установка поверх невозможна без смены ключа;
     - удаление приложения сотрёт локальную базу тренировок (Room), если не сделать резервную копию;
     - предложить безопасный порядок и получить **явное согласие** пользователя на удаление старого приложения:
       1. Пользователь на телефоне в WorkoutApp открывает «Настройки → Экспортировать в JSON и отправить» и отправляет файл себе (например на почту) или сохраняет его и подтверждает нам в чате «резервная копия сделана» (ещё лучше — попросить переслать этот JSON-файл на ПК в папку `WorkoutApp`, чтобы проверить его наличие и размер `ls -la` перед удалением! Это стопроцентная гарантия, что бэкап реально существует);
       2. Только после подтверждённой существующей резервной копии и явного согласия пользователя выполнить `"$ADB" uninstall com.claudebest.workout` и `"$ADB" install "/c/Users/feoni/ClaudeBest/workout-5.3-dayplanner.apk"`;
       3. Пользователь на телефоне в новом приложении делает «Настройки → Импорт → Восстановить из резервной копии» и выбирает ранее сохранённый JSON-файл (или открывает JSON через «Открыть с помощью → Тренировки»); проверить вместе с пользователем, что история и шаблоны на месте;
       4. Если пользователь не согласен на переустановку — предложить собрать APK с его оригинальным keystore (если он знает, где этот `.jks`/`.keystore` лежит и есть пароль) — только после предоставления keystore путём добавления `signingConfigs` в `app/build.gradle.kts` (пароли в код/файлы проекта не записывать в открытом виде без просьбы — можно передать через параметры командной строки Gradle `-P...` в момент сборки).

- [ ] **Step 4: Настройка и проверка выгрузки на реальном телефоне пользователя**

Для этого шага приложение PWA «ДЕНЬ» уже должно быть доступно (локально `vite preview` на ПК или постоянный HTTPS-адрес из Task 13 плана PWA) и настроен общий Яндекс.Диск с `client_id` планировщика. Предварительно при необходимости попросить пользователя зайти в свой Яндекс.Диск в браузере и убедиться, что папка приложения существует (после первой записи из PWA папка приложения точно есть).

Шаги (выполняет пользователь на телефоне по нашей чёткой инструкции, а мы в это время при желании читаем `adb logcat` по фильтру `PlannerFactsSync` без чтения личных данных и без токена):
1. Пользователь открывает обновлённое приложение «Тренировки» → вкладка «Настройки» → прокручивает до раздела **«Планировщик дня»** (между «Импорт» и «Работа в фоне и разрешения»). Убедиться, что раздел отображается в стиле «Железо» (прямые углы кнопок, шрифты приложения).
2. Вводит тот же **`Client ID`**, который указан в Настройках планировщика на ПК, и тот же способ получения **токена Яндекса** (кнопка «Получить токен в браузере» → скопировать токен со страницы Яндекса → вернуться и нажать «Вставить из буфера»). Нажимает **«Сохранить Client ID и токен»**.
3. Нажимает **«Проверить подключение»** — ждём появления текста «Подключение работает: папка приложения на Яндекс.Диске доступна…».
4. Включает переключатель **«Отправлять сводку автоматически»** (или нажимает «Выгрузить сейчас») и ждёт появления строки «Последняя выгрузка: … · тренировок в сводке: N».
5. Проверяем на ПК: в открытой PWA «ДЕНЬ» нажать «Настройки → Обновить данные тренировок» (или дождаться авто-синхронизации до 60 с).
   - В Настройках PWA блок «Тренировки (интеграция с приложением)» показывает «Сводка получена · включённых напоминаний: … · тренировок в сводке: N».
   - Если в `reminders` в WorkoutApp есть включённые напоминания: переключиться на день недели, где есть такое напоминание — карточка «Тренировка дня» с плашкой «План HH:MM» видна на экране «День» и участвует в проценте дня.
   - Если на сегодня уже была завершённая тренировка (или если пользователь готов сделать короткую тестовую тренировку в WorkoutApp из 1 подхода и завершить её) — карточка меняется на «✓ Засчитана автоматически» с длительностью в минутах, тоннажем в кг и числом рекордов. Сверить эти цифры с экраном итога этой тренировки в WorkoutApp (длительность округляется до минут `Math.round(durationSec/60)`, тоннаж в кг без дробной части) — значения должны согласовываться. Записать в отчёт точные совпадающие цифры (либо явно указать, что проверено на исторической тренировке / плановой карточке, если тестовую тренировку проводить не стали — пользователь решает, делать ли пробную тренировку).

- [ ] **Step 5: Проверка кнопки «Открыть в приложении» (deep link) на телефоне — холодный и тёплый запуск**

Тестировать нужно на настоящем телефоне, где открыт PWA-планировщик (по постоянному HTTPS-URL), потому что кнопка показывается только при `Android` в User-Agent:
1. Убедиться, что на телефоне в браузере открыта PWA «ДЕНЬ» с подключённым Яндекс.Диском и на дате с тренировкой видна карточка «Тренировка дня» с кнопкой **«Открыть в приложении ↗»** (`href="workoutapp://open"`).
2. **Тёплый старт:** сначала открыть WorkoutApp вручную и перейти на вкладку «История» (приложение теперь в фоне, не закрыто), затем вернуться в браузер и нажать «Открыть в приложении» в карточке тренировки. Expected:
   - открывается приложение WorkoutApp (поверх/вместо браузера);
   - **не** появляется диалог «Импорт не выполнен» или любое окно импорта JSON (главный регрессионный риск, который мы исключили в Task 4);
   - приложение остаётся на том экране, где было (вкладка «История») — соответствует принятому в дизайне решению не сбрасывать стек при тёплом старте (в отчёте пользователю прямо сказать, что приложение открывается на текущем экране, холодный старт — на «Главной»).
3. **Холодный старт:** попросить пользователя закрыть WorkoutApp полностью через «Недавние приложения» (свайпом закрыть карточку «Тренировки») и снова нажать «Открыть в приложении» в планировщике на телефоне. Expected: WorkoutApp запускается с нуля на главном экране («Главная»), без диалога импорта.
4. Дополнительно проверить, что импорт JSON файла (штатная функция WorkoutApp — открыть ранее отправленный бэкап JSON или проверить код манифеста из Task 4) не сломан: наши изменения в `handleIntent` ограничены ранним `return` только для `scheme == "workoutapp"`, фильтр `application/json` в манифесте не менялся.

---

## Финальная приёмка (Definition of Done для Android-плана)

1. Все команды Gradle сборки завершаются `BUILD SUCCESSFUL` без правок схемы Room и без добавленных новых библиотек зависимостей.
2. В собранном APK через `aapt2 dump xmltree` подтверждены: `android.permission.INTERNET`, `scheme workoutapp`, ссылки на `backup_rules` / `data_extraction_rules`.
3. Резервная копия исходных файлов существует в `C:\Users\feoni\ClaudeBest\workout-backup-before-planner\`.
4. APK установлен на телефон с проверенной совместимостью подписи (без удаления пользовательских данных тренировок; при несовпадении подписи — только после штатного JSON-экспорта и явного согласия пользователя).
5. На реальном телефоне: выгрузка `workout-facts.json` в `app:/workout-facts.json` успешна, токен хранится только в `planner_disk_auth.xml` (проверить, что общий файл `settings.xml` не содержит токена — можно проверить только на rooted устройстве, поэтому основная проверка — код `PlannerDiskAuth` использует исключительно `PREFS_FILE = "planner_disk_auth"`), `lastError` пуст при нормальной сети.
6. PWA «ДЕНЬ» читает сводку с Диска: плановая карточка по напоминанию и факт выполненной тренировки отображаются с правильными цифрами (совпадают с итогом WorkoutApp).
7. Кнопка «Открыть в приложении» на телефоне открывает WorkoutApp и при холодном, и при тёплом старте без диалога импорта.
8. В отчёте пользователю честно указать: что проверено фактически на устройстве, а какие проверки требуют его ручного участия/подтверждения. Файлы с токенами или данными Яндекса на ПК в проект не записывать, ничего не коммитить в git без явной просьбы.
