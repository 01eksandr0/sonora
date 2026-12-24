# Tech Design — Task 7: Профіль та налаштування користувача

**Гілка:** `tech-design-7`  
**Статус:** Готовий технічний дизайн для реалізації  
**Проєкт:** Sonora  
**Автор:** Junior Developer

---

# 1. Огляд

## 1.1. Мета

Реалізувати повноцінні сторінки профілю та налаштувань користувача в Sonora.

Користувач повинен мати можливість керувати особистими даними, безпекою облікового запису, музичними вподобаннями, приватністю та налаштуваннями відтворення.

## 1.2. Основні принципи

- Використовувати наявну архітектуру проєкту.
- Розширювати наявні `ProfilePage` та `SettingsPage`, а не створювати дублікати.
- Повторно використовувати наявні API, компоненти, типи, composables та сервіси.
- Не дублювати логіку авторизації та онбордингу.
- Мінімізувати зміни в уже реалізованому функціоналі.
- Дотримуватися принципів Feature-Sliced Design.
- Не створювати нові моделі та сервіси без підтвердженої необхідності.
- Забезпечити зворотну сумісність із наявними функціями авторизації, плеєра, бібліотеки та рекомендацій.

## 1.3. Пріоритети функціоналу

Функціонал поділяється на дві частини.

**Обов'язковий функціонал:**

- Редагування профілю.
- Зміна пароля.
- Редагування музичних вподобань.
- Вихід із поточного пристрою.
- Вихід з усіх пристроїв.
- Видалення облікового запису.

**Додатковий функціонал:**

- Налаштування приватності нових плейлистів.
- Очищення історії прослуховувань.
- Автоматичне відтворення схожих треків.
- Фільтрація треків з explicit-контентом.

Додатковий функціонал реалізується після завершення основних функцій і перевірки їхньої стабільності.

---

# 2. Аналіз наявної архітектури (підтверджений стан)

## 2.1. Backend

У проєкті вже існують:

- `AuthModule` (`AuthController`, `AuthService`, `JwtStrategy` — access/refresh JWT у HttpOnly cookies, `argon2`, Redis-ключі `session:{userId}:{tokenId}`, `POST /auth/logout` уже реалізовано).
- `UsersModule` (містить лише `UsersService`, контролера ще немає).
- `OnboardingModule` (`GET /onboarding/options`, `POST /onboarding`; endpoint для отримання поточних вподобань відсутній).
- `HistoryModule` (`apps/api/src/modules/history/` містить лише `.gitkeep` і не підключений у `AppModule`).
- `PlaylistsModule` (`PlaylistsService.createPlaylist()` зараз за замовчуванням ставить `isPublic: data.isPublic ?? false`).
- `PlayerModule` (`PlayerService`, `PlayerQueueService`, стан сесії у Redis `player:session:{userId}`).
- `LibraryModule` (`FavoriteTrack`, `FavoriteArtist`, `FavoriteAlbum`).
- `RecommendationsModule` (`RecommendationsService` кешує колекцію в `RecommendationCollection` на 7 днів через `nextRefreshAt` і `refreshLockUntil`, враховує `TasteProfile`, `FavoriteTrack`, `ListeningHistory`).
- `CacheService` (`get`, `set`, `del`, `getOrSet`, `isHealthy`; методів для Redis Set або масового видалення за префіксом ще немає).

У схемі Prisma вже використовуються:

- `User` (усі користувацькі зв'язки мають `onDelete: Cascade`)
- `UserProfile` (`displayName`, `avatarUrl`)
- `TasteProfile` (`moods`, `languages`)
- `TasteGenrePreference` (`@@unique([profileId, genre])`, `source`)
- `TasteArtistPreference` (`@@unique([profileId, artistName])`, `source`)
- `Playlist` (`isPublic`), `PlaylistTrack`
- `FavoriteTrack`, `FavoriteArtist`, `FavoriteAlbum`
- `ListeningHistory`
- `RecommendationCollection`

> [!IMPORTANT]
> Критичні знахідки з коду, які необхідно врахувати:
>
> 1. `OnboardingService.complete()` зараз викликає `deleteMany({ where: { profileId: profile.id } })` без фільтра `source: 'ONBOARDING'`, що видаляє сигнали `LIKE`/`LISTEN`/`SKIP`/`MANUAL`.
> 2. `JwtStrategy.validate()` перевіряє лише `usersService.findById(payload.sub)` без перевірки активної сесії в Redis — відкликання refresh-сесії не блокує виданий access-токен до завершення його TTL.
> 3. `AuthModule` вже імпортує `UsersModule`: якщо `UsersModule` імпортує `AuthModule` (для `JwtAuthGuard` і `AuthService`), потрібно використати `forwardRef()` в обох модулях.

## 2.2. Frontend

У проєкті вже існують:

- `pages/app/profile/ui/ProfilePage.vue` (читає `useSessionStore`, редагування відсутнє)
- `pages/app/settings/ui/SettingsPage.vue` (посилання на `ProfilePage` та статичний рядок `Music preferences`)
- `pages/app/onboarding/ui/OnboardingPage.vue`
- `features/auth` (`useSessionStore`, `useLogoutMutation` вже існують)
- `features/player/model/player.store.ts` (`usePlayerStore`)
- `features/playlists/ui/CreatePlaylistDialog.vue` та `AddToPlaylistDialog.vue` (обидва зараз жорстко ініціалізують `isPublic = false` і завжди передають його в API)
- `entities/user` (реекспортує типи з `@music-app/shared-types`)
- `app/router/guards.ts` (правило #5 блокує перехід на `ROUTE_NAMES.onboarding`, якщо `onboardingCompleted === true`)
- `shared/api/query-keys.ts` (`currentUser`, `catalog`, `playlists`, `library`, `recommendations`; ключів для `settings` і `onboarding` ще немає)

Необхідно розширити наявні сторінки та slices відповідно до поточних FSD-патернів (`shared ← entities ← features ← widgets ← pages ← app`; сусідні `features/*` не імпортують один одного напряму).

---

# 3. Backend

## 3.1. Редагування профілю

Використати наявну модель `UserProfile` та створити `UsersController` у `UsersModule` (`@UseGuards(JwtAuthGuard)`, із `forwardRef(() => AuthModule)`).

Цільовий endpoint:

`PATCH /users/profile` (`UpdateProfileDto`)

Поля:

- `displayName` (опціонально)

Вимоги:

- Користувач може змінювати тільки власний профіль.
- `displayName` повинен проходити валідацію: `.trim()`, довжина `2..50` символів (узгоджено з `RegisterDto`), заборонити порожній рядок або рядок із пробілів.
- Повернути `UserWithProfile` через `usersService.toResponseDto()` без приватних полів (`passwordHash`).
- Оновлення профілю не повинно змінювати дані авторизації або музичні вподобання.
- Аватар керується окремими endpoint-ами `POST /users/profile/avatar` та `DELETE /users/profile/avatar` (див. розділ 3.1.1).

### 3.1.1. Завантаження аватара профілю

Користувач повинен мати можливість завантажити власне фото з галереї пристрою, замінити поточний аватар або видалити його.

**Frontend:**

- Вибір зображення через системний файловий діалог.
- Попередній перегляд вибраного зображення до збереження.
- Можливість скасувати вибір.
- Підтримувані формати: JPEG, PNG, WebP.
- Максимальний розмір файлу: 5 MB.
- Після успішного завантаження оновлювати TanStack Query та `useSessionStore`.
- Показувати стани завантаження, успіху та помилки.

**Backend API:**

- `POST /users/profile/avatar` — завантаження нового аватара (`multipart/form-data`, поле `file`).
- `DELETE /users/profile/avatar` — видалення поточного аватара.
- `GET /users/profile/avatar/:filename` — отримання зображення за іменем файлу.

**Вимоги до зберігання:**

- Зберігати файли на сервері в окремій директорії `avatars`.
- Використовувати випадкове UUID-ім'я файлу замість оригінального імені користувача.
- Перевіряти фактичний формат файлу за його вмістом, а не лише за MIME-типом із запиту.
- Дозволяти тільки JPEG, PNG та WebP.
- Обмежити розмір файлу до 5 MB.
- Зберігати в `UserProfile.avatarUrl` відносний URL зображення, а не його вміст.
- Під час заміни аватара видаляти попередній файл після успішного оновлення запису в БД.
- Під час видалення акаунта очищати пов'язаний файл аватара.
- Не видаляти зовнішні URL, які не належать файловому сховищу застосунку.

**Production:**

- Використовувати `UPLOADS_DIR` для визначення директорії завантажень.
- У production зберігати файли в `/app/uploads`.
- Підключити постійний Docker volume `uploads_data`, щоб файли не втрачалися після перезапуску або перевипуску контейнера API.
- Публічне отримання зображень не повинно вимагати авторизації, але завантаження та видалення доступні лише автентифікованому користувачу.

## 3.2. Зміна пароля

Використати наявний `AuthModule` та `argon2` (`AuthService.verifyPassword` / `hashPassword`).

Цільовий endpoint:

`PATCH /auth/password` (`@UseGuards(JwtAuthGuard)`)

DTO: `ChangePasswordDto`

Поля:

- `currentPassword` (обов'язково)
- `newPassword` (`8..100` символів, узгоджено з `RegisterDto`)

Вимоги:

- Перевіряти `currentPassword` через `AuthService.verifyPassword()`.
- Повертати `400` / `401` зі зрозумілим повідомленням, якщо поточний пароль неправильний.
- Не дозволяти порожній пароль або новий пароль, що збігається з поточним.
- Хешувати новий пароль на backend і не повертати пароль або його хеш у відповіді (повертати `{ success: true }`).
- Не розкривати пароль або інші секретні дані в логах.

Політика активних сесій після зміни пароля:

- Поточна сесія (ідентифікована через `sid` у поточному access JWT) залишається активною.
- Усі інші активні сесії користувача в Redis відкликаються (користувач має повторно авторизуватися на інших пристроях).

## 3.3. Вихід із системи та керування сесіями

Поточна авторизація використовує HttpOnly cookies (`access_token` з `path: '/'`, `refresh_token` з `path: '/api/auth'`).

Цільові операції:

- `POST /auth/logout` — **вже реалізовано**; вихід із поточного пристрою.
- `POST /auth/logout-all` (`@UseGuards(JwtAuthGuard)`) — завершення всіх активних сесій.

### Індекс сесій та негайне відкликання access-токенів

1. Розширити `CacheService` (єдину точку доступу до Redis) методами роботи з індексом сесій (`sadd`, `srem`, `smembers`, `delMany` або `delByPrefix`), не інжектуючи `REDIS_CLIENT` у доменні сервіси напряму.
2. У `AuthService.generateTokens()` додавати `tokenId` до Redis Set `user:sessions:{userId}` (з TTL не менше `refreshTtlSeconds`) та включати `sid: tokenId` у payload access-токена (`AccessTokenPayload`).
3. У `JwtStrategy.validate(payload)` перевіряти не лише `usersService.findById(payload.sub)`, а й наявність активного ключа `session:{payload.sub}:{payload.sid}` у Redis (`CacheService.get`).
4. Під час `refresh` та `logout` видаляти старий `tokenId` як із `session:{userId}:{tokenId}`, так і з `user:sessions:{userId}`.

### Logout (`POST /auth/logout`)

- Відкликати refresh-сесію поточного пристрою (`session:{userId}:{tokenId}` та `user:sessions:{userId}`).
- Очистити обидві cookies зі збереженням `path`, `sameSite: 'lax'`, `secure`, `httpOnly`.

### Logout-all (`POST /auth/logout-all`)

- Отримати всі `tokenId` із `user:sessions:{userId}`, видалити всі `session:{userId}:{tokenId}` та сам індекс `user:sessions:{userId}`.
- Очистити авторизаційні cookies поточного пристрою.
- Забезпечити ідемпотентну обробку повторних запитів.
- Завдяки перевірці `sid` у `JwtStrategy.validate()` усі вже видані access-токени інших пристроїв стають недійсними негайно.

## 3.4. Видалення облікового запису

Цільовий endpoint:

`DELETE /users/me` (`@UseGuards(JwtAuthGuard)`, body: `DeleteAccountDto` з обов'язковим полем `password`)

Вимоги:

- Видаляти тільки обліковий запис поточного користувача.
- Обов'язково підтверджувати операцію через `AuthService.verifyPassword(user.passwordHash, dto.password)` (у Sonora використовується парольна авторизація).
- У схемі Prisma модель `User` вже має `onDelete: Cascade` для `UserProfile`, `TasteProfile` (і далі `TasteGenrePreference`, `TasteArtistPreference`), `Playlist` (і `PlaylistTrack`), `FavoriteTrack`, `FavoriteArtist`, `FavoriteAlbum`, `ListeningHistory`, `RecommendationCollection` та нової `UserSettings`. Каталогові таблиці (`Artist`, `Album`, `Track`, `Genre`) є спільними й не видаляються.
- Видаляти запис `User` у транзакції (за потреби).
- Після видалення в БД очищати Redis: усі сесії `session:{userId}:*`, індекс `user:sessions:{userId}` та стан плеєра `player:session:{userId}`.
- Очищати авторизаційні cookies через `AuthService.clearAuthCookies(res)`.
- Повторний запит із видаленого акаунта відхиляється з `401 Unauthorized` (через перевірку сесії та користувача).
- Після успішного видалення frontend очищує кеш і перенаправляє користувача на сторінку входу.

## 3.5. Редагування музичних вподобань

Повторно використати `OnboardingModule` та наявний endpoint `POST /onboarding`, доповнивши контролер отриманням поточних вподобань:

- `GET /onboarding/preferences` (`@UseGuards(JwtAuthGuard)`) — повертає `{ genres, artists, moods }` користувача (жанри й артисти з `source: 'ONBOARDING'`, настрої з `TasteProfile.moods`; порожні масиви, якщо профілю ще немає).
- `POST /onboarding` — зберігає або оновлює onboarding-вподобання.

### Вимоги

- Завантажувати поточні музичні вподобання користувача та попередньо заповнювати форму.
- Дозволяти змінювати жанри, артистів і настрої.
- Не скидати `onboardingCompleted` (залишати `true`).
- Виправити `OnboardingService.complete()`:
  - Замінити `deleteMany({ where: { profileId: profile.id } })` на `deleteMany({ where: { profileId: profile.id, source: 'ONBOARDING' } })`, щоб не видаляти сигнали `LIKE`, `LISTEN`, `SKIP`, `MANUAL`.
  - Додавати записи через `createMany({ ..., skipDuplicates: true })` (оскільки існують `@@unique([profileId, genre])` і `@@unique([profileId, artistName])`, щоб уникнути помилки `P2002`, якщо жанр/артист уже є з іншого `source`).

### Взаємодія з RecommendationsService

Щоб не створювати циклічних залежностей між модулями (`Onboarding` не повинен залежати від `Recommendations`), у тій самій транзакції `OnboardingService.complete()` скинути кеш рекомендацій:

- `tx.recommendationCollection.updateMany({ where: { userId }, data: { nextRefreshAt: null, refreshToken: null, refreshLockUntil: null } })`.
- Наступний виклик `GET /recommendations/collection` перерахує колекцію з урахуванням оновленого `TasteProfile`, використовуючи наявний `pg_advisory_xact_lock` і `refreshLockUntil`.

## 3.6. Налаштування користувача

Окремої моделі налаштувань у схемі ще немає — додати `UserSettings` у `apps/api/prisma/schema.prisma` за конвенціями проєкту (`uuid()`, `@map`, `@@map`):

```prisma
model UserSettings {
  id                      String   @id @default(uuid())
  userId                  String   @unique @map("user_id")
  defaultPlaylistIsPublic Boolean  @default(false) @map("default_playlist_is_public")
  autoplaySimilarTracks   Boolean  @default(true) @map("autoplay_similar_tracks")
  hideExplicitTracks      Boolean  @default(false) @map("hide_explicit_tracks")
  createdAt               DateTime @default(now()) @map("created_at")
  updatedAt               DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("user_settings")
}
```

> [!NOTE]
> `autoplaySimilarTracks` за замовчуванням дорівнює `true`, щоб зберегти зворотну сумісність із поточною поведінкою `PlayerQueueService` (автоматичний підбір схожих треків уже працює для всіх користувачів).

У модель `User` додати:

```prisma
settings UserSettings?
```

Цільові endpoints у `UsersController` (`@UseGuards(JwtAuthGuard)`):

- `GET /users/settings` — повертає налаштування поточного користувача (`upsert` або безпечний fallback до дефолтних значень, якщо запису ще немає).
- `PATCH /users/settings` (`UpdateUserSettingsDto`) — частково оновлює налаштування через `upsert`, не допускаючи дублікатів і зміни чужих налаштувань.

## 3.7. Приватність нових плейлистів

Використати наявне поле `Playlist.isPublic` і налаштування `defaultPlaylistIsPublic`.

Вимоги:

- Backend (`PlaylistsService.createPlaylist()`): якщо `data.isPublic === undefined`, підставляти `userSettings.defaultPlaylistIsPublic ?? false`.
- Frontend (`CreatePlaylistDialog.vue` та `AddToPlaylistDialog.vue`): зараз обидва діалоги жорстко ставлять `isPublic = false` і завжди передають його в тілі запиту. Потрібно ініціалізувати чекбокс поточним значенням `defaultPlaylistIsPublic` із налаштувань користувача.
- Не змінювати приватність уже створених плейлистів після зміни налаштування і не ламати ручне редагування `isPublic`.

## 3.8. Очищення історії прослуховувань

Створити `HistoryModule` (`HistoryController`, `HistoryService`) у `apps/api/src/modules/history/` і підключити його в `AppModule`.

Цільовий endpoint:

`DELETE /history` (`@UseGuards(JwtAuthGuard)`)

Вимоги:

- Видаляти в транзакції тільки `prisma.listeningHistory.deleteMany({ where: { userId } })` поточного користувача.
- Скидати `recommendationCollection.nextRefreshAt = null` (щоб майбутні рекомендації не спиралися на очищену історію).
- Не видаляти `FavoriteTrack`, `FavoriteArtist`, `FavoriteAlbum`, `Playlist` і сигнали `TasteProfile`.
- Безпечно та ідемпотентно обробляти повторні запити (повертати `{ success: true }`).
- Поточна активна черга плеєра не ламається.
- На frontend після успішного очищення інвалідувати `queryKeys.recommendations.collection`.

## 3.9. Autoplay — автоматичне відтворення схожих треків

Налаштування: `autoplaySimilarTracks` (за замовчуванням `true`).

Поведінка в наявній архітектурі (`PlayerQueueService` + `PlayerService`):

- У `PlayerQueueService.getUpcomingCandidates()` зараз для всіх контекстів, окрім `playlist` і `favorites`, якщо кандидатів менше 5, спрацьовує fallback (`getArtistTopTracks` + `getCharts`).
- Завантажувати `UserSettings` користувача в `PlayerQueueService.getUpcomingCandidates()`:
  - Якщо `autoplaySimilarTracks === true`: зберігається поточна поведінка з fallback на схожі треки артиста та чарти (без дублікатів у черзі, без треків без `previewUrl` та з урахуванням `hideExplicitTracks`).
  - Якщо `autoplaySimilarTracks === false`: fallback (`getArtistTopTracks` і `getCharts`) вимикається. Для впорядкованих/контекстних джерел (`playlist`, `favorites`, `album`, `collection`, `artist`, `search`) відтворюються лише треки самого контексту, а для окремого треку без контексту черга залишається порожньою і відтворення зупиняється після завершення треку.
- Якщо користувач вимкнув `autoplaySimilarTracks`, `PlayerService.next()` не підвантажує нові fallback-треки — зміна застосовується без перезавантаження сторінки.
- Якщо запит схожих треків завершився помилкою, плеєр не повинен ламатися.

## 3.10. Explicit Filter — фільтрація explicit-контенту

Налаштування: `hideExplicitTracks` (за замовчуванням `false`).

> [!NOTE]
> Ендпоінти `CatalogController` (`/catalog/search`, `/catalog/charts`, `/catalog/albums/:id`, `/catalog/artists/:id/top-tracks`) є публічними й глобально кешуються в Redis, тому фільтрація explicit не повинна змінювати спільний Redis-кеш каталогу.

Конкретна поведінка по модулях:

- **Плеєр (`PlayerQueueService` / `PlayerService`):** якщо `hideExplicitTracks === true`, виключати треки з `track.explicit === true` із кандидатів черги (`getUpcomingCandidates`) та пропускати explicit-треки під час `PlayerService.next()` (щоб зміна налаштування одразу діяла для поточної черги без перезавантаження).
- **Рекомендації (`RecommendationsService.getCollection()`):** фільтрувати `tracks.filter((t) => !t.explicit)` під час видачі користувачу, якщо `hideExplicitTracks === true` (не зберігаючи відфільтрований список назад у кеш, щоб при вимкненні фільтра треки поверталися миттєво).
- **Пошук, Альбоми, Артисти, Плейлисти, Обране (Frontend):** використовуючи кешовані налаштування користувача (`useUserSettingsQuery`), приховувати/відфільтровувати треки з `track.explicit === true` у відображуваних списках (`SearchPage`, `AlbumPage`, `ArtistPage`, `RecommendationSection`, `LibraryPage`, `PlaylistPage`), не видаляючи збережені треки з БД у плейлистах чи обраному.

---

# 4. Shared Types та API Client

## 4.1. Shared Types

У `packages/shared-types` додати типи за існуючою конвенцією проєкту (`*Request` для запитів, інтерфейси відповідей без дублювання):

- `UpdateProfileRequest` (`displayName?: string`)
- `ChangePasswordRequest` (`currentPassword: string`, `newPassword: string`)
- `DeleteAccountRequest` (`password: string`)
- `UserSettings` (`defaultPlaylistIsPublic: boolean`, `autoplaySimilarTracks: boolean`, `hideExplicitTracks: boolean`, `createdAt`, `updatedAt`)
- `UpdateUserSettingsRequest` (`Partial<Pick<UserSettings, 'defaultPlaylistIsPublic' | 'autoplaySimilarTracks' | 'hideExplicitTracks'>>`)
- `OnboardingPreferencesResponse` (`genres: string[]`, `artists: string[]`, `moods: string[]`)

Після змін у `packages/shared-types` обов'язково зібрати його перед `packages/api-client`, `apps/api` та `apps/web`.

## 4.2. API Client

У `packages/api-client/src/client.ts` розширити наявні неймспейси (використовуючи наявний `HttpClient` із `credentials: 'include'`):

```ts
auth: {
  // ...наявні методи (logout() уже існує)
  changePassword: (body: ChangePasswordRequest) => http.patch<{ success: boolean }>('/auth/password', { body }),
  logoutAll: () => http.post<{ success: boolean }>('/auth/logout-all'),
}
users: {
  updateProfile: (body: UpdateProfileRequest) => http.patch<UserWithProfile>('/users/profile', { body }),
  uploadAvatar: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return http.post<UserWithProfile>('/users/profile/avatar', { body: formData })
  },
  deleteAvatar: () => http.delete<UserWithProfile>('/users/profile/avatar'),
  getSettings: () => http.get<UserSettings>('/users/settings'),
  updateSettings: (body: UpdateUserSettingsRequest) => http.patch<UserSettings>('/users/settings', { body }),
  deleteMe: (body: DeleteAccountRequest) => http.delete<{ success: boolean }>('/users/me', { body }),
}
onboarding: {
  // ...наявні методи
  getPreferences: () => http.get<OnboardingPreferencesResponse>('/onboarding/preferences'),
}
history: {
  clear: () => http.delete<{ success: boolean }>('/history'),
}
```

Не створювати окремий HTTP-клієнт для Task 7.

---

# 5. Frontend

## 5.1. ProfilePage

Розширити `apps/web/src/pages/app/profile/ui/ProfilePage.vue`:

- Відображення аватара (`avatarUrl` з fallback на ініціали) та оновлення його в `AppHeader.vue` / `AppSidebar.vue` за потреби.
- Відображення `displayName` та `email` (email лише для читання).
- Форма редагування `displayName`.
- Окреме керування аватаром: вибір фото з галереї, попередній перегляд, скасування вибору, завантаження та видалення аватара через відповідні API endpoint-и.
- Перехід до `SettingsPage`.
- Після успішного збереження оновлювати **обидва** місця: `queryClient.setQueryData(queryKeys.currentUser, updatedUser)` **і** `sessionStore.setSession(updatedUser)` (оскільки `ProfilePage`, `SettingsPage`, `AppHeader` і `AppSidebar` читають дані з `useSessionStore`).

## 5.2. SettingsPage

Розширити `apps/web/src/pages/app/settings/ui/SettingsPage.vue` такими секціями:

- **Account:** відображення email, перехід до `ProfilePage` (або спільний компонент форми редагування профілю без дублювання коду) та зміна пароля.
- **Music Preferences:** перегляд поточних вподобань, перехід до редагування онбордингу (`{ name: ROUTE_NAMES.onboarding, query: { mode: 'edit' } }`).
- **Privacy:** перемикач `defaultPlaylistIsPublic`, очищення історії прослуховувань (із діалогом підтвердження).
- **Playback:** перемикачі `autoplaySimilarTracks` і `hideExplicitTracks`.
- **Sessions:** `Logout` (наявний `useLogoutMutation`) та `Logout from all devices` (із діалогом підтвердження).
- **Danger Zone:** `Delete account` (окремий діалог підтвердження з попередженням про незворотність і введенням пароля).

## 5.3. Редагування онбордингу

Використати наявну сторінку `apps/web/src/pages/app/onboarding/ui/OnboardingPage.vue` та оновити router guard:

- **Router guard (`apps/web/src/app/router/guards.ts`):** у правилі #5 дозволити перехід на `ROUTE_NAMES.onboarding`, якщо `to.query.mode === 'edit'` (інакше авторизований користувач із `onboardingCompleted === true` перенаправляється на `home`).
- Під час `mode === 'edit'`:
  1. Паралельно завантажити `api.onboarding.getOptions()` та `api.onboarding.getPreferences()`.
  2. Попередньо заповнити `selectedGenres`, `selectedArtists`, `selectedMoods`.
  3. Дозволити змінювати жанри, артистів і настрої (кнопка збереження `"Save preferences"` замість `"Start listening"`).
  4. Після `api.onboarding.complete(...)` інвалідувати `queryKeys.recommendations.collection` та `queryKeys.onboarding.preferences`, показати loading/error/success стани і повернути користувача до `ROUTE_NAMES.settings`.
  5. Не скидати `onboardingCompleted`.

## 5.4. Frontend Features та FSD-межі

Орієнтовна структура:

```text
apps/web/src/
├── entities/
│   └── user/
│       └── api/ (або model/)
│           └── use-user-settings.query.ts   # спільний query налаштувань (використовується в settings, playlists, player, pages)
│
├── features/
│   ├── profile/
│   │   ├── model/
│   │   │   └── use-update-profile.mutation.ts
│   │   └── ui/
│   │
│   ├── account/
│   │   ├── model/
│   │   │   ├── use-change-password.mutation.ts
│   │   │   ├── use-delete-account.mutation.ts
│   │   │   └── use-clear-history.mutation.ts
│   │   └── ui/
│   │
│   ├── settings/
│   │   ├── model/
│   │   │   └── use-update-settings.mutation.ts
│   │   └── ui/
│   │
│   ├── playlists/
│   │   └── ui/ (CreatePlaylistDialog.vue, AddToPlaylistDialog.vue — ініціалізація isPublic з userSettings)
│   │
│   └── auth/
│       └── model/
│           ├── use-logout.mutation.ts       # вже існує
│           └── use-logout-all.mutation.ts
│
├── pages/
│   └── app/
│       ├── profile/
│       ├── settings/
│       └── onboarding/
```

> [!IMPORTANT]
> `useUserSettingsQuery` розміщується в `entities/user` (або `shared`), а не в `features/settings`, щоб `features/playlists`, `features/player` і сторінки (`SearchPage`, `AlbumPage`, `ArtistPage`, `LibraryPage`, `PlaylistPage`) могли читати налаштування без заборонених імпортів між сусідніми `features/*`.

---

# 6. Query Keys та кешування

Розширити `apps/web/src/shared/api/query-keys.ts` без дублікатів:

- `users: { settings: ['users', 'settings'] as const }`
- `onboarding: { preferences: ['onboarding', 'preferences'] as const }`

| Операція                 | Дія з кешем та станом                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| Зміна профілю            | `setQueryData(queryKeys.currentUser, user)` + `sessionStore.setSession(user)`                       |
| Зміна музичних вподобань | Інвалідувати `queryKeys.onboarding.preferences` та `queryKeys.recommendations.collection`           |
| Зміна налаштувань        | `setQueryData(queryKeys.users.settings, settings)`                                                  |
| Очищення історії         | Інвалідувати `queryKeys.recommendations.collection`                                                 |
| Logout / Logout-all      | `sessionStore.clear()`, `queryClient.clear()`, скинути стан аудіо/черги в `usePlayerStore`          |
| Видалення акаунта        | `sessionStore.clear()`, `queryClient.clear()`, скинути стан плеєра, редирект на `ROUTE_NAMES.login` |

Після зміни налаштувань `useUserSettingsQuery` оновлює кеш миттєво, тому `hideExplicitTracks`, `defaultPlaylistIsPublic` і `autoplaySimilarTracks` застосовуються без перезавантаження сторінки.

---

# 7. Валідація, безпека та UX

## 7.1. Валідація форм

Усі форми повинні:

- Мати frontend та backend валідацію.
- Показувати зрозумілі повідомлення про помилки.
- Блокувати повторне відправлення під час запиту.
- Показувати стан завантаження.
- Повідомляти про успішне збереження.
- Не очищати введені дані після звичайної помилки API.

## 7.2. Обробка помилок

Передбачити обробку таких ситуацій:

| Операція              | Можлива помилка                      |
| --------------------- | ------------------------------------ |
| Зміна профілю         | Некоректне ім'я                      |
| Керування аватаром    | Недозволений формат або розмір файлу |
| Зміна пароля          | Неправильний поточний пароль         |
| Logout                | Прострочена або відсутня сесія       |
| Logout-all            | Помилка відкликання сесій            |
| Видалення акаунта     | Неправильний пароль                  |
| Редагування вподобань | Помилка збереження                   |
| Отримання налаштувань | Відсутність запису або помилка API   |
| Очищення історії      | Помилка видалення даних              |

Повідомлення користувачу не повинні містити внутрішні технічні помилки сервера.

## 7.3. Підтвердження небезпечних операцій

Обов'язково використовувати діалоги підтвердження для:

- Logout from all devices.
- Clear listening history.
- Delete account.

Для видалення акаунта передбачити окремий діалог із:

- Чітким попередженням про видалення даних.
- Поясненням, що операція незворотна.
- Повторним введенням пароля, якщо це передбачено backend-контрактом.
- Окремою кнопкою підтвердження видалення.

## 7.4. Захист від повторних та конкурентних запитів

Потрібно врахувати:

- Подвійне натискання кнопки збереження.
- Повторне надсилання запиту через помилку мережі.
- Одночасне оновлення налаштувань.
- Паралельне оновлення refresh-токенів.
- Повторне видалення вже видаленого ресурсу.

Frontend повинен блокувати повторну відправку під час активної мутації.

Backend повинен забезпечувати коректність даних за допомогою транзакцій, атомарних операцій та перевірок відповідно до конкретного сценарію.

---

# 8. Тестування

## 8.1. Backend

Додати або розширити unit та integration tests для:

### Profile

- Оновлення `displayName`.
- Валідація порожнього та занадто довгого імені.
- Заборона зміни чужого профілю.
- Завантаження валідного аватара (JPEG, PNG, WebP).
- Відхилення файлів недозволеного формату та розміром понад 5 MB.
- Видалення аватара.
- Видалення попереднього файлу після заміни аватара.
- Очищення аватара під час видалення акаунта.

### Password

- Успішна зміна пароля.
- Неправильний поточний пароль.
- Валідація нового пароля.
- Перевірка політики завершення інших сесій.

### Sessions

- Logout поточного пристрою.
- Logout-all.
- Відкликання refresh-сесій.
- Неможливість повторного використання відкликаного токена.
- Коректне очищення cookies.
- Перевірка поведінки access-токенів.

### Account

- Успішне видалення акаунта.
- Заборона видалення чужого акаунта.
- Перевірка видалення пов'язаних даних.
- Перевірка відкликання всіх сесій.
- Повторне виконання запиту видалення.

### Music Preferences

- Отримання поточних вподобань.
- Оновлення жанрів.
- Оновлення артистів.
- Оновлення настроїв.
- Збереження `onboardingCompleted`.
- Збереження сигналів LIKE та LISTEN.
- Оновлення рекомендацій після зміни вподобань.

### User Settings

- Отримання налаштувань.
- Ініціалізація дефолтних значень.
- Оновлення налаштувань.
- Заборона зміни чужих налаштувань.
- Коректна робота повторних запитів.

### Extended Settings

- Приватність нових плейлистів.
- Незмінність приватності старих плейлистів.
- Очищення історії.
- Збереження бібліотеки та лайків після очищення історії.
- Autoplay.
- Explicit Filter.

## 8.2. Frontend

Перевірити:

- Завантаження профілю.
- Редагування та збереження профілю.
- Валідацію форми зміни пароля.
- Перехід до онбордингу в режимі редагування.
- Попереднє заповнення музичних вподобань.
- Збереження музичних вподобань.
- Роботу перемикачів налаштувань.
- Підтвердження небезпечних операцій.
- Обробку помилок API.
- Очищення приватного кешу після виходу.
- Коректне оновлення стану плеєра після зміни налаштувань.

## 8.3. Перевірка регресій

Окремо перевірити, що Task 7 не порушує:

- Auth.
- Onboarding.
- Recommendations.
- Player.
- Library.
- Favorites.
- Playlists.

## 8.4. Команди перевірки

```bash
# 1. Після змін у Prisma-схемі
pnpm --filter @music-app/api prisma:migrate
pnpm --filter @music-app/api prisma:generate

# 2. Спочатку зібрати спільні пакети (від них залежать api та web)
pnpm --filter @music-app/shared-types build
pnpm --filter @music-app/api-client build

# 3. Перевірки api та web (або кореневі pnpm lint / typecheck / build / test)
pnpm --filter @music-app/api lint
pnpm --filter @music-app/api typecheck
pnpm --filter @music-app/api test
pnpm --filter @music-app/api build

pnpm --filter @music-app/web lint
pnpm --filter @music-app/web typecheck
pnpm --filter @music-app/web test
pnpm --filter @music-app/web build
```

---

# 9. Етапи реалізації

Реалізацію виконувати поступово, з перевіркою результату після кожного етапу.

## Phase 1 — Shared Types, Prisma & CacheService

- Додати модель `UserSettings` у `schema.prisma`, виконати `prisma:migrate` та `prisma:generate`.
- Додати методи роботи з індексом сесій у `CacheService` (`sadd`, `srem`, `smembers`, `delMany`).
- Додати типи в `packages/shared-types` і зібрати пакет.

## Phase 2 — Backend: Profile, Password, Sessions & Account

- Додати `UsersController` у `UsersModule` (`PATCH /users/profile`, `POST/DELETE /users/profile/avatar`, `GET/PATCH /users/settings`, `DELETE /users/me`) із `forwardRef(() => AuthModule)` (та `forwardRef(() => UsersModule)` в `AuthModule`).
- Додати публічний `GET /users/profile/avatar/:filename` для отримання збережених аватарів.
- Розширити `AuthModule`: `PATCH /auth/password`, `POST /auth/logout-all`, індекс сесій у Redis і перевірку `sid` у `JwtStrategy.validate()`.
- Реалізувати очищення Redis (`session:{userId}:*`, `user:sessions:{userId}`, `player:session:{userId}`) та cookies при видаленні акаунта.
- Додати unit-тести.

## Phase 3 — Backend: Music Preferences & History

- Додати `GET /onboarding/preferences` в `OnboardingController`.
- Виправити `OnboardingService.complete()` (фільтр `source: 'ONBOARDING'`, `skipDuplicates: true`, інвалідація `RecommendationCollection`).
- Створити `HistoryModule` (`DELETE /history`) і зареєструвати в `AppModule`.
- Додати unit-тести.

## Phase 4 — Backend: Extended Settings (Playlists, Autoplay, Explicit)

- Інтегрувати `defaultPlaylistIsPublic` у `PlaylistsService.createPlaylist()`.
- Інтегрувати `autoplaySimilarTracks` і `hideExplicitTracks` у `PlayerQueueService`, `PlayerService` та `RecommendationsService`.
- Додати unit-тести.

## Phase 5 — API Client & Frontend

- Додати нові методи у `packages/api-client` і зібрати пакет.
- Додати `useUserSettingsQuery` в `entities/user` і нові `queryKeys`.
- Розширити `ProfilePage.vue` (оновлення кешу + `sessionStore`), `SettingsPage.vue`, діалоги підтвердження та `features/{profile,account,settings,auth}`.
- Оновити `guards.ts` (`mode=edit`) і `OnboardingPage.vue`.
- Підключити `defaultPlaylistIsPublic` у `CreatePlaylistDialog.vue` та `AddToPlaylistDialog.vue`, а `hideExplicitTracks` у списках треків.

## Phase 6 — Final Testing

- Запустити `lint`, `typecheck`, `test`, `build` для всіх пакетів і перевірити відсутність регресій.

---

# 10. Definition of Done

## 10.1. Обов'язковий функціонал

- [ ] Користувач може змінити `displayName`.
- [ ] Користувач може завантажити фото аватара з галереї пристрою.
- [ ] Користувач може замінити або видалити аватар.
- [ ] Завантаження аватара підтримує JPEG, PNG і WebP до 5 MB.
- [ ] Користувач може змінити пароль.
- [ ] Під час зміни пароля перевіряється поточний пароль.
- [ ] Користувач може редагувати музичні вподобання.
- [ ] Форма онбордингу попередньо заповнюється поточними значеннями.
- [ ] Редагування вподобань не скидає `onboardingCompleted`.
- [ ] Сигнали LIKE та LISTEN зберігаються.
- [ ] Після зміни вподобань оновлюються рекомендації.
- [ ] Працює вихід із поточного пристрою.
- [ ] Працює вихід з усіх пристроїв.
- [ ] Відкликані refresh-токени не можна використовувати повторно.
- [ ] Користувач може видалити власний акаунт.
- [ ] Після видалення не залишаються пов'язані дані.
- [ ] Після виходу та видалення очищуються авторизаційні cookies.
- [ ] Приватний frontend-кеш очищується після завершення сесії.

## 10.2. Додатковий функціонал

- [ ] Налаштування приватності нових плейлистів працює.
- [ ] Зміна налаштування не впливає на вже створені плейлисти.
- [ ] Історію прослуховувань можна очистити.
- [ ] Очищення історії не видаляє лайки, бібліотеку та плейлисти.
- [ ] Autoplay працює відповідно до налаштування.
- [ ] Explicit Filter працює відповідно до визначеної продуктової поведінки.
- [ ] Зміни налаштувань застосовуються без перезавантаження сторінки.

## 10.3. Загальні вимоги

- [ ] UI має loading, success та error states.
- [ ] Небезпечні операції мають підтвердження.
- [ ] Backend проходить typecheck, tests та build.
- [ ] Frontend проходить typecheck та build.
- [ ] API Client успішно збирається.
- [ ] Немає регресій у наявному функціоналі Sonora.

---

# 11. Поза межами Task 7

До поточного завдання не входять:

- OAuth та соціальна авторизація.
- Двофакторна автентифікація.
- Керування підписками та оплатою.
- Адміністративна панель.
- Повна система керування пристроями з історією входів.
- Зміна email.
- Повноцінна статистика прослуховувань.
- Налаштування зовнішнього вигляду, якщо підтримка кількох тем ще не реалізована.

---

# 12. Архітектурні обмеження

Під час реалізації обов'язково дотримуватися таких правил:

1. Не створювати дублікати AuthService, UsersService та OnboardingService.
2. Не створювати другу систему збереження музичних вподобань.
3. Не дублювати механізм генерації рекомендацій.
4. Не створювати нову систему авторизації або зберігання токенів.
5. Не змінювати структуру PlayerStore без необхідності.
6. Не ламати наявну роботу плейлистів та бібліотеки.
7. Не створювати дублікати query keys.
8. Використовувати наявний HttpClient з `credentials: include`.
9. Не зберігати access та refresh-токени у frontend storage.
10. Не повертати приватні поля Prisma-моделей безпосередньо через API.
11. Не змінювати вже реалізовану поведінку функцій, які не входять до Task 7.
12. Вносити мінімальні зміни в наявний код.
13. Переважно розширювати наявні компоненти, composables та сервіси.
14. Не створювати додаткові абстракції без реальної необхідності.

Кожну зміну перевіряти перед переходом до наступного етапу.

---

# 13. Ключові інваріанти перед реалізацією

1. Усі нові операції з Redis інкапсулювати в `CacheService` (не інжектувати `REDIS_CLIENT` у доменні сервіси).
2. При зв'язці `UsersModule` ↔ `AuthModule` використати `forwardRef()` в обох модулях, щоб уникнути циклічної залежності NestJS.
3. У `OnboardingService.complete()` не втратити `LIKE`/`LISTEN`/`SKIP`/`MANUAL` та не порушити унікальні індекси `TasteGenrePreference`/`TasteArtistPreference`.
4. На frontend після оновлення профілю синхронізувати і TanStack Query, і `useSessionStore`.
5. Не фільтрувати explicit-треки у глобально кешованих відповідях `CatalogService` у Redis.
6. Розмістити `useUserSettingsQuery` в `entities/user`, щоб уникнути крос-імпортів між `features/*`.
7. Збирати `packages/shared-types` і `packages/api-client` перед `apps/api` і `apps/web`.

---

# 14. Очікуваний результат

Після завершення Task 7 Sonora повинна мати повноцінний центр керування обліковим записом.

Користувач зможе:

- Керувати особистими даними.
- Змінювати пароль.
- Редагувати музичні вподобання.
- Керувати активними сесіями.
- Видаляти обліковий запис.
- Керувати приватністю плейлистів.
- Очищати історію прослуховувань.
- Налаштовувати автоматичне відтворення.
- Керувати фільтрацією explicit-контенту.

Усі функції повинні працювати в межах наявної архітектури Sonora, без дублювання логіки та без регресій уже реалізованого функціоналу.
