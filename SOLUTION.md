# SOLUTION.md

## Обзор

Доработка рабочего места оператора поддержки: recent tickets (последние открытые заявки)
и ticket-aware команды в command palette. Документ ведётся по мере выполнения этапов и
фиксирует не только финальные решения, но и рассмотренные альтернативы — чтобы было видно
ход рассуждений, а не только результат.

## Где лежит state и почему

Три независимых вида state в этой фиче, и они сознательно не смешиваются:

- **Route state** — `currentTicketId`. Всегда выводится из URL через `matchPath("/tickets/:ticketId", pathname)` /
  `useParams()` в месте использования. Отдельного глобального `currentTicketId` в Redux/контексте
  нет и не будет — это прямое требование ТЗ (не дублировать route state).

- **Browser state (persisted preference)** — список id последних открытых заявок. Живёт в
  `localStorage`, за обёрткой `modules/workspace/state/recentTicketStorage.ts` поверх
  `shared/browser/safeStorage.ts` (`KeyValueStorage`). Redux-slice для этого не заводили —
  это персистентная локальная преференция браузера, а не серверные/кэш-данные, поднимать под
  неё store с reducer/selector/middleware ради 3 id избыточно.

- **API/cache state** — сами заявки. Уже реализовано в проекте через RTK Query (`ticketsApi`),
  инвалидация по тегам `Ticket:id` / `Ticket:LIST`. Ничего в рамках этой фичи здесь не меняли.

## Граница command palette / ticket feature

- `src/app/command-palette` остаётся generic runtime: работает только с `CommandDefinition[]`,
  ничего не знает о `Ticket`, `ticketsApi` или ticket-бизнес-логике.

- ticket-aware команды (`Open ticket list`, `Mark current ticket as reviewed`) собираются в
  `src/modules/workspace/commands/workspaceCommands.ts` — это feature/workspace слой.
  Видимость команд, зависящих от текущей заявки, вычисляется по `currentTicket` (выведенному из URL),
  а не хранится как отдельный флаг.

## Лог архитектурных решений

Каждое решение ниже принято через сравнение вариантов по двум независимым топам —
"общемировые best practices" и "стандарты/ограничения текущего проекта" — потому что эти два
критерия иногда расходятся (например, буквальный текст ТЗ может быть проще, чем оптимальное
инженерное решение), и явное разделение позволяет видеть, где именно сделан осознанный trade-off.

### Решение 1 — где хранить recent tickets state

Вопрос: Redux slice / localStorage-модуль / локальный `useState`.

A. `localStorage` через `safeStorage`-абстракцию, логика в `workspace/state/recentTicketStorage.ts`, без Redux
B. Redux slice + middleware, синхронизирующий с `localStorage`
C. Локальный `useState` в `TicketListPage` без переиспользуемого модуля

**Выбрано:** A. **Статус:** реализовано (Этап 1) и покрыто unit-тестами
(`recentTicketStorage.test.ts`, 13 сценариев).

**Детали реализации, зафиксированные отдельно как осознанные решения:**

- `rememberRecentTicketId` игнорирует пустой/невалидный `ticketId` (no-op, ничего не пишет) —
  защита на входе, а не только на этапе чтения/парсинга.

- Обёртки `safeGetItem`/`safeSetItem` с `try/catch` размещены в `recentTicketStorage.ts`, вокруг
  каждого конкретного вызова к переданному `storage`, а **не** внутри `shared/browser/safeStorage.ts`.
  Причина: `safeStorage.ts` отвечает только за безопасное *получение* объекта storage (может не
  быть `window` вовсе); а исключение из-за приватного режима Safari / quota exceeded / sandboxed
  iframe бросается позже, в момент вызова `getItem`/`setItem` на уже успешно полученном объекте.
  Так как `storage` — инжектируемый параметр (переопределяется в тестах и потенциально другими
  вызывающими), логичнее защищать его использование там, где он используется, а не расширять
  ответственность `safeStorage.ts` ради этого частного случая.

### Решение 2 — граница command palette / ticket feature

A. `CommandPalette` — generic-рендерер; ticket-aware команды собираются в `buildWorkspaceCommands`
B. `CommandPalette` сама импортирует `ticketsApi`/`Ticket`
C. Полноценный plugin-registry с DI-контейнером

**Выбрано:** A. **Статус:** каркас (`workspaceCommands.ts`) существует, сами команды
`Open ticket list` / `Mark current ticket as reviewed` — задача следующего этапа.

### Решение 3 — откуда берём current ticket

A. `useParams`/`matchPath` в месте использования, без отдельного state
B. Глобальный `currentTicketId` в Redux/контексте
C. React Context, устанавливаемый императивно из `TicketDetailPage`

**Выбрано:** A. **Статус:** реализовано (`WorkspaceShell.tsx`, `getTicketIdFromPathname`).

### Решение 4 — точка фиксации "открытия" заявки (Этап 2)

Вопрос: эффект пишем прямо на странице заявки (feature-слой) или выносим в отдельный
тестируемый хук `useTrackRecentTicket()`?

Обнаружено при разведке: в скаффолде уже был рабочий `useEffect` в `WorkspaceShell.tsx`,
вызывающий `rememberRecentTicketId(currentTicket.id)`, триггерящийся на `currentTicket`,
вычисленный из полного списка заявок (`useGetTicketsQuery` + `ticketsById.get`). Это стало
отправной точкой сравнения, а не игнорировалось.

| 1 | Хук `useTrackRecentTicket()` в `modules/tickets`, вызывается из `TicketDetailPage`, источник — её собственный `useGetTicketQuery`
| 2 | Хук извлечён, но вызывается из `WorkspaceShell` на `currentTicket`
| 3 | Инлайн `useEffect` прямо в `TicketDetailPage`
| 4 | Статус-кво: инлайн `useEffect` в `WorkspaceShell`

**Выбрано:** хук `useTrackRecentTicket()`, лежит в `modules/tickets` (call site фичи, владеющей
событием "заявка открыта"), вызывается из `TicketDetailPage`.

**Обоснование:** колокация с фичей, которой принадлежит событие; независимая тестируемость
(`renderHook`) без подъёма всего `WorkspaceShell` с роутером и MUI; использует уже имеющийся
у страницы `useGetTicketQuery`, не тянет отдельный полный список тикетов ради своей задачи.
Совпадает с принципом, зафиксированным в Этапе 1: `recentTicketStorage.ts` ничего не знает про
тикеты, вся ticket-специфичная логика — на call site; таким call site логично сделать саму
страницу заявки, а не layout-шелл.

**Побочный эффект решения:** вызов `rememberRecentTicketId` теперь идёт из модуля `tickets`,
то есть `tickets` уже сегодня напрямую зависит от `workspace/state` (для записи). Это создаёт
прецедент для решения открытого вопроса из Этапа 1 (как `TicketListPage` будет читать recent ids
для рендера) — по аналогии стоит сохранить то же направление зависимости (`tickets → workspace/state`)
и для чтения, а не городить проброс `recentTickets: Ticket[]` через пропсы в обратную сторону.
Решение по чтению — предмет одного из следующих этапов.

**Статус:** реализовано. `modules/tickets/hooks/useTrackRecentTicket.ts`, вызывается из
`TicketDetailPage.tsx`. Дублирующий `useEffect` удалён из `WorkspaceShell.tsx` вместе с
неиспользуемым импортом `rememberRecentTicketId`; вычисление `currentTicket` там осталось —
оно по-прежнему нужно для command palette (Решение 2).

### Решение 5 — что считается "открытием" (условие записи)

Вопрос: писать в storage сразу по сырому `ticketId` из URL, или только когда тикет реально
подтверждён (найден через API)?

| 1 | Резолв-триггер: пишем только когда `ticket` из `useGetTicketQuery` найден
| 2 | URL-триггер: пишем сразу по `ticketId`, не дожидаясь ответа API
| 3 | "Запрос завершился" независимо от найден/не найден (пишем и 404)
| 4 | Dwell-time debounce (запись только после N секунд на странице)

**Выбрано:** резолв-триггер — запись происходит только когда `ticket` подтверждён существующим.

**Обоснование:** recent-tickets — bounded MRU-кэш на 3 слота с обрезкой на запись (Решение из
Этапа 1). Если писать по сырому `ticketId` без проверки, один заход по битой/несуществующей
ссылке вытесняет из кэша реальную недавнюю заявку ещё до того, как её успеют отфильтровать при
рендере — фильтрация "мёртвых" id (отдельный, более поздний этап) не отменяет уже случившееся
вытеснение, она лишь скрывает то, что осталось в кэше на момент рендера.

**Осознанное отклонение от буквального текста ТЗ:** бизнес-сценарий формулирует "заявка
считается открытой, когда пользователь попал на `/tickets/:ticketId`" без условия о
существовании тикета. Решение сознательно уточняет эту формулировку ради защиты от конкретного
edge case (порча кэша мусорными id), а не потому что буквальный текст был проигнорирован —
это и есть причина, по которой разрыв между вариантами в "топе по стандартам проекта" (8 vs 7)
меньше, чем в "топе по best practices" (9 vs 7): вариант A ближе к тексту ТЗ, но менее устойчив
к edge case.

**Принятый trade-off:** если запрос к тикету долго висит в `isLoading` или падает не с 404,
а с сетевой ошибкой — запись не произойдёт вовсе, пока запрос не завершится успехом. Для
sandbox-проекта с `fakeBaseQuery()` сетевых ошибок не бывает, поэтому риск признан
незначительным и осознанно принят, а не пропущен.

**Статус:** реализовано — условие (`if (ticketId)`, где `ticketId = ticket?.id`) внутри
`useTrackRecentTicket()`. Покрыто тестами: не пишет, пока `ticket` не резолвился; не пишет,
если ticket так и остался `undefined` (аналог 404); пишет при резолве; повторный рендер с тем
же id (например, после фонового рефетча/смены статуса) не создаёт повторной записи.

### Решение 6 — где живёт join "recent ids + API data" (Этап 3)

Вопрос: как получить готовый `Ticket[]` для блока "Recently opened" на пересечении
MRU-списка id из `localStorage` и текущих данных заявок из RTK Query.

**Топ по world best practices:**

| 1 | Чистый селектор (`ticket.selectors.ts`) + тонкий хук (`modules/tickets/hooks`), переиспользующий существующий `useGetTicketsQuery()`
| 2 | Вся логика в одном хуке, без отдельной чистой функции
| 3 | Отдельные `useGetTicketQuery(id)` на каждый из 3 id вместо переиспользования кэша списка
| 4 | Join-логика в `modules/workspace` (импортирует `ticketsApi`/`Ticket` туда)
| 5 | Инлайн в `TicketListPage`, без хука/селектора

**Выбрано:** вариант 1

**Реализация:**

- `selectRecentOpenTickets(tickets, recentIds)` в `modules/tickets/model/ticket.selectors.ts` —
  чистая функция: строит `Map` по id (переиспользуя `getTicketByIdMap`), проходит по `recentIds`
  в их порядке (порядок уже MRU, задан storage-слоем), отбрасывает id без соответствующего
  тикета через `.filter((t): t is Ticket => t !== undefined)`. Ограничение до 3 записей не
  дублируется здесь — это обязанность `recentTicketStorage.ts` (обрезка на запись, Решение 1);
  селектор просто доверяет уже ограниченному входу.

- `useRecentOpenTickets()` в `modules/tickets/hooks/useRecentOpenTickets.ts` — вызывает
  `useGetTicketsQuery()` (тот же кэш-ключ, что уже использует `TicketListPage` для основного
  списка, поэтому это не создаёт лишнего запроса) и `readRecentTicketIds()` напрямую из
  `workspace/state`, передаёт результат в селектор.

- Почему без `useState`/`useEffect` для чтения `recentIds`: `TicketListPage` и
  `TicketDetailPage` — соседние роуты под одним `<Outlet/>` в `WorkspaceShell`
  (`router/router.tsx`), поэтому при переходе список → карточка → список компонент
  `TicketListPage` полностью размонтируется и монтируется заново. Синхронное чтение storage
  в теле хука на каждом рендере уже гарантирует свежие данные без подписки на `storage`-event
  (кросс-табовая синхронизация в ТЗ не требуется — см. Trade-offs).

- `RecentlyOpenedTickets` (`modules/tickets/ui/RecentlyOpenedTickets.tsx`) — презентационный
  компонент, принимает готовый `Ticket[]`, обрабатывает пустое состояние (`tickets.length === 0`)
  текстом "No recently opened tickets yet." вместо списка.

- `TicketListPage.tsx` — плейсхолдер-заглушка заменена на `<RecentlyOpenedTickets tickets={recentTickets} />`.

**Статус:** реализовано, покрыто тестами (`ticket.selectors.test.ts` — unit-тесты на join/фильтрацию/пустой
список; `TicketListPage.test.tsx` — component/integration-тест: рендер последних 3 в правильном
порядке, скрытие несуществующего id, пустое состояние).

### Решение 7 — command registry для карточки заявки (Этап 4)

Вопросы: (1) сам механизм регистрации ticket-aware команд в generic palette; (2) видимость
`Mark current ticket as reviewed` (условное включение в массив vs всегда-в-списке-но-`disabled`);
(3) область действия `Open ticket list` (глобальная vs только на странице заявки).

**Вопрос 1 — механизм регистрации:**

| A. Как есть: `WorkspaceShell` строит `CommandDefinition[]` через `buildWorkspaceCommands`, передаёт пропом в `<CommandPalette>`
| B. Context/Provider (`useRegisterCommands()`), независимая регистрация из любого компонента дерева | 9/10 — масштабируется на много независимых фич
| C. Ticket-команды строятся в `modules/tickets` (`useTicketCommands()`), `WorkspaceShell` мёрджит с global

**Вопрос 2 — видимость `Mark current ticket as reviewed`:**

| A. Условное включение — команда отсутствует в массиве, если `!currentTicket` 
| B. Всегда в списке, `disabled: !currentTicket`

**Вопрос 3 — область действия `Open ticket list`:**

| A. Глобальная — всегда в списке
| B. Только в контексте тикета
| C. Скрывать именно на `/tickets` (не дублировать текущую страницу)

**Выбрано:** вариант A по всем трём вопросам.

**Реализация:**

- `buildWorkspaceCommands` (`modules/workspace/commands/workspaceCommands.ts`) теперь
  деструктурирует `onOpenTicketList`/`onMarkTicketReviewed` (раньше принимались в типе, но не
  использовались).

- `"open-ticket-list"` (`scope: "global"`) добавлена в первый блок команд, **до** проверки
  `if (!currentTicket)` — доступна всегда, включая страницу `/tickets`.
- `"mark-ticket-reviewed"` (`scope: "ticket"`) добавлена только **внутри** ветки
  `if (!currentTicket) return commands;` — т.е. физически отсутствует в массиве, когда
  пользователь не на `/tickets/:ticketId`, а не просто помечена как `disabled`.

- `ticketId` для мутации берётся из `currentTicket.id`, который `WorkspaceShell` уже вычисляет
  из URL через `matchPath` (Решение 3) — не заводили новый `useParams()`-вызов на этом уровне,
  потому что `WorkspaceShell` рендерится на родительском роуте `/` и `useParams()` там вернул бы
  пустой объект (параметр `ticketId` виден только дочерним роутам вроде `TicketDetailPage`).

- Дополнительно (не было явно в ТЗ, но использует уже существующее в типе поле `disabled` по
  прямому назначению): `disabled: currentTicket.status === "reviewed"` — если заявка уже
  отмечена как reviewed, команда видна в списке, но неактивна (клик не запускает мутацию
  повторно). Это отдельная семантика от "видимости" (вопрос 2) — команда применима к контексту
  (мы на странице заявки), но действие уже не имеет смысла.

**Статус:** реализовано, покрыто integration-тестом (`WorkspaceShell.test.tsx`) и юнит-тестом
на саму чистую функцию (`workspaceCommands.test.ts`, добавлен отдельно — см. ниже).

**Дополнение: покрытие `buildWorkspaceCommands` юнит-тестами.**

При планировании отдельного этапа "интеграционный тест на command palette" выяснилось, что все
его сценарии (открыть карточку → открыть palette по `Ctrl/⌘K` → выполнить `Mark current ticket
as reviewed` → убедиться в смене статуса; отдельно — отсутствие ticket-команды на `/tickets`)
уже реализованы в `WorkspaceShell.test.tsx` в рамках этого решения. Дублировать тот же сценарий
в новом файле не стали — это увеличивало бы стоимость поддержки (два места для правки при
рефакторинге) без нового покрытия. Единственный реальный пробел: `buildWorkspaceCommands` —
чистая функция, но проверялась только косвенно, через полный рендер `WorkspaceShell` с роутером.

Добавлен `workspaceCommands.test.ts` — 5 юнит-тестов на саму функцию, без React/DOM/роутера:
`mark-ticket-reviewed` отсутствует без `currentTicket`; присутствует и `disabled: false` для
`status: "new"`; `disabled: true` для `status: "reviewed"`; `open-ticket-list` присутствует и
имеет `scope: "global"` независимо от `currentTicket`; `run()` вызывает `onMarkTicketReviewed`
именно с `currentTicket.id`. Это дешёвая изолированная страховка на логику видимости/маппинга
команд отдельно от дорогого DOM-теста — при поломке сразу видно, сломалась ли сама логика
`buildWorkspaceCommands` или проводка в `WorkspaceShell`/`CommandPalette`.

Прямую проверку через `store.getState()` (RTK Query кэш) отдельно не добавляли: `WorkspaceShell.test.tsx`
уже проверяет смену статуса через UI (`findByText("reviewed")`), а это транзитивно доказывает и
обновление кэша — текст не мог бы появиться без реального `invalidatesTags → refetch`. Прямая
проверка внутреннего состояния стора была бы избыточной поверх уже имеющейся UI-проверки и
менее устойчивой к рефакторингу структуры стора (implementation detail, чего RTL-подход
намеренно избегает).

**Статус:** реализовано и покрыто (`WorkspaceShell.test.tsx` — integration, `workspaceCommands.test.ts` —
unit). `npm test` — 34/34 (было 29, +5 новых). `npm run build` — без ошибок.

## Edge cases

Покрыто (Этап 1, `recentTicketStorage.ts` + тесты):

- `localStorage` недоступен / бросает исключение из `getItem`/`setItem` (private mode,
  quota exceeded, sandboxed iframe) → деградация в no-op, без исключения наружу;
- значение отсутствует / пустое → пустой список;
- значение — невалидный JSON → пустой список;
- значение — не массив или элементы не строки → отфильтровываются / пустой список;
- повторное открытие одной и той же заявки не создаёт дубликат и поднимает её в начало списка;
- список ограничен 3 записями (обрезка на запись, не на рендере — явное архитектурное решение).

Покрыто (Этап 2, `useTrackRecentTicket.ts` + `useTrackRecentTicket.test.ts`):

- заход по несуществующему/битому `ticketId` не попадает в recent list (резолв-триггер,
  Решение 5) — тест "never records a ticket id when the route resolves to a not-found ticket";

- запись происходит один раз при переходе на новую заявку, а не на каждый ре-рендер/рефетч
  того же тикета (например, после смены статуса заявки на текущей странице) — тест
  "does not write again on re-render when the ticket id stays the same";

- повторное открытие ранее просмотренной заявки поднимает её обратно наверх — тест
  "moves the ticket to the front when the user navigates to a different ticket and back".

Покрыто (Этап 3, `ticket.selectors.ts` + `useRecentOpenTickets.ts` + тесты):

- id из storage, которого больше нет в текущем списке заявок из API (заявка была удалена/сброшена
  между сессиями), скрывается при рендере блока "последние 3" — фильтрация живёт в
  `selectRecentOpenTickets` (граница UI/API-слоя, `tickets`-модуль), не внутри
  `recentTicketStorage.ts` — тест "hides recent ids that no longer exist in the current ticket list"
  (и unit-тест "drops ids that no longer exist in the current ticket list" на уровне чистого селектора);

- блок "Recently opened" рендерит ровно последние 3 заявки в MRU-порядке — тест
  "renders only the last 3 opened tickets, most recent first";
  
- пустой recent-список → текстовое пустое состояние вместо списка — тест
  "shows an empty state when there are no recently opened tickets".

Покрыто (Этап 4, `workspaceCommands.ts` + `WorkspaceShell.test.tsx`):

- `Mark current ticket as reviewed` физически отсутствует в списке команд, когда пользователь
  не на `/tickets/:ticketId` — тест "does not offer the ticket-only command when there is no
  current ticket";

- `Mark current ticket as reviewed` открывается с клавиатуры (`Ctrl/⌘K`), выполняет уже
  существующую мутацию `markTicketReviewed` и статус заявки на экране обновляется — тест
  "opens with the keyboard, marks the current ticket as reviewed, and reflects the new status";

- `Open ticket list` доступна из любого места (в т.ч. со страницы заявки) и корректно
  навигирует на `/tickets` — тест "navigates to the ticket list via the global Open ticket
  list command".

Ещё не покрыто, предмет следующих этапов: явный edge case "повторный клик по уже отмеченной
как reviewed заявке" не имеет отдельного теста (только `disabled`-состояние проверяется
косвенно через первый тест) — при необходимости стоит добавить точечный тест на это в
следующем PR.

## Trade-offs

- Обрезка recent-списка до 3 записей происходит при записи, а не при рендере — упрощает
  reader'ов (они всегда видят уже ограниченный список), но чуть менее гибко, если лимит
  когда-нибудь понадобится сделать конфигурируемым на UI.

- Резолв-триггер (Решение 5) расширяет буквальную формулировку ТЗ ради защиты от порчи кэша —
  сознательный trade-off "меньше сюрпризов в UX" в обмен на "не 1:1 копия текста сценария".

- Redux не используется для recent-tickets вообще — минус в виде отсутствия единообразного
  инструмента state-менеджмента для всего workspace, плюс в виде отсутствия лишнего boilerplate
  для 3 id, которые и так инкапсулированы в одном модуле.

- `useRecentOpenTickets()` читает `localStorage` синхронно при каждом рендере, без подписки на
  `storage`-событие — блок не обновится "вживую", если recent-список поменяли в другой вкладке
  того же браузера, пока `TicketListPage` уже смонтирован. Осознанно принято: ТЗ не требует
  кросс-табовой синхронизации, а `TicketListPage` в единственном табе и так размонтируется/
  перемонтируется при любой навигации на карточку и обратно, что даёт свежие данные без
  дополнительного слушателя.

- `RecentlyOpenedTickets` и основной список заявок в `TicketListPage` рендерят почти одинаковую
  разметку строки (`ListItemButton` + `Link` + `ListItemText` + `Chip`) без общего компонента —
  сознательно не выносили общий `TicketRow` ради этой задачи (2 места, разный набор полей:
  у основного списка есть `requesterName`/`updatedAt`, у recent-блока — нет), чтобы не плодить
  абстракцию под неполное совпадение.

- `disabled: currentTicket.status === "reviewed"` для `mark-ticket-reviewed` — не было явным
  требованием ТЗ (там только "видима только на странице заявки"), но использует уже
  существующее в `CommandDefinition` поле `disabled` по его прямому назначению вместо того,
  чтобы оставить команду вечно кликабельной без обратной связи о том, что действие уже
  выполнено. Осознанно не стали делать более сложную обратную связь (например, отдельный пункт
  "Заявка уже проверена" вместо серого состояния) — это было бы полировкой интерфейса вне
  объёма задачи.

## Что сделали бы в следующем PR

- Добавить точечный тест на `disabled`-состояние `Mark current ticket as reviewed` для уже
  reviewed-заявки (сейчас проверяется только косвенно).

- Если строка заявки в списке обрастёт ещё полями/дублированием между основным списком и
  "Recently opened" — вынести общий `TicketRow`-компонент; на объёме "2 поля и 3 элемента"
  пока не оправдано (см. Trade-offs).

- Если появится реальное требование к кросс-табовой синхронизации — добавить подписку на
  `window.addEventListener("storage", ...)` в `useRecentOpenTickets()`.

## Проверка

`npm test` — 34/34 тестов проходят (26 было к концу Этапа 3 + 3 в `WorkspaceShell.test.tsx` +
5 в `workspaceCommands.test.ts`, оба файла относятся к Решению 7: интеграционное покрытие
командной палитры с реальным роутером и юнит-покрытие самой функции `buildWorkspaceCommands`).
`npm run build` (`tsc -b && vite build`) — проходит без ошибок типов; сборка успешна
(единственное предупреждение — про размер чанка `> 500kB` от Vite, не связано с изменениями
этой фичи и присутствовало бы независимо от неё на объёме зависимостей MUI).

Дополнительно Этап 4 проверен вручную в браузере (`npm run dev`, Chrome и Firefox на Windows 10):
открытие палитры кнопкой "Command palette" в шапке, поиск `reviewed` → выполнение `Mark current ticket as reviewed` на `TCK-1001`
(статус `new` → `reviewed` на экране), повторное открытие палитры на уже reviewed-заявке —
команда видна, но неактивна, `Open ticket list` со страницы заявки корректно возвращает на
`/tickets`. Все сценарии протестированы вручную и подтверждены как рабочие.

**Отдельная техническая деталь Этапа 4:** первая версия integration-теста падала на
`expect(screen.queryByRole("dialog")).not.toBeInTheDocument()` сразу после клика по команде —
`Dialog` в MUI закрывается через exit-transition (`Fade`), поэтому узел с `role="dialog"`
какое-то время остаётся в DOM после того, как состояние `open` уже стало `false`. Проверка
обёрнута в `waitFor(...)`, чтобы дождаться реального размонтирования, а не считать это багом
реализации.

Дополнительно прогнан сценарий Этапа 2 в реальном браузере (`npm run dev` + headless Chromium
через Playwright, без ручного клика — автоматизированный скрипт, driving через реальный DOM,
а не вызов внутренних функций напрямую) — читали фактическое содержимое `localStorage` на
каждом шаге:

| Шаг | `localStorage["ticket-workspace:recent-ticket-ids"]` |
|---|---|
| до открытия | `null` |
| открыли `TCK-1001` | `["TCK-1001"]` |
| открыли `TCK-1002` | `["TCK-1002","TCK-1001"]` |
| повторно открыли `TCK-1001` | `["TCK-1001","TCK-1002"]` — поднялась наверх, без дублей |
| перешли на `/tickets/DOES-NOT-EXIST` | без изменений — запись не создана (резолв-триггер отработал) |

Ошибок в консоли браузера не было. Скриншот страницы `/tickets/DOES-NOT-EXIST` подтвердил, что
`WorkspaceShell` корректно показывает "Current ticket: none", а `TicketDetailPage` — свой
`Alert` "was not found", то есть отсутствие записи в storage согласуется с тем, что видит
пользователь на экране.

### Этап 6 — финальный прогон полного набора тестов и сборки

Отдельный финальный gate поверх всех предыдущих (инкрементальных) прогонов, а не просто
повтор той же команды. Перед `npm test`/`npm run build` дополнительно проверено, что зелёный
результат не достигнут случайным подавлением тестов: `grep` по всем `src/**/*.test.*` на
`.only(`, `.skip(`, `xit(`, `xdescribe(` — совпадений не найдено, весь набор реально исполняется
целиком (осознанный выбор для этого этапа: дешёвая проверка, ловящая класс проблем
«зелёная галочка без реального покрытия», которую не видно по одним лишь итоговым цифрам).

Результаты:

- `npm test` — **34/34** тестов проходят (7 файлов), без изменений в числе относительно
  Решения 7 — регрессий между Этапом 5 и Этапом 6 не внесено.

- `npm run build` (`tsc -b && vite build`) — **успешно**, без ошибок типов. Единственный вывод —
  предупреждение Vite `(!) Some chunks are larger than 500 kB after minification` для
  `dist/assets/index-*.js` (606 kB до gzip / 193 kB после) — это рекомендация по code-splitting
  от Rollup, не ошибка сборки и не результат изменений этой фичи: чанк такого размера обусловлен
  зависимостями (`@mui/material`, `react-router-dom`, `@reduxjs/toolkit`) и присутствовал бы в
  проекте независимо от recent-tickets/command-palette кода. Ручное разбиение через
  `build.rollupOptions.output.manualChunks` не делали — это выходит за рамки задачи ("не менять
  стек проекта", "не добавлять сложные фичи вне задачи") и не является поломкой проверки.

Ничего падающего обнаружено не было, поэтому фиксировать здесь нечего чинить — сама проверка
(grep + двойной прогон команд) и есть содержание этого этапа, а не пропущенный шаг.
