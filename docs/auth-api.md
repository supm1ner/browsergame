# API аутентификации

## Обзор

Система аутентификации использует токены для идентификации пользователей. Данные хранятся в JSON файле `server/data/users.json`.

## Endpoints

### POST /api/register

Регистрация нового пользователя.

**Request:**
```json
{
  "username": "Player123",
  "password": "mypassword"
}
```

**Response (успех):**
```json
{
  "token": "abc123def456...",
  "username": "Player123"
}
```

**Response (ошибка):**
```json
{
  "error": "Пользователь с таким никнеймом уже существует"
}
```

**Коды ошибок:**
- 400: Ошибка валидации (короткий никнейм/пароль, пользователь существует)

**Правила валидации:**
- Никнейм: 3-20 символов, буквы, цифры, подчеркивание
- Пароль: минимум 4 символа
- Никнейм не чувствителен к регистру (Player123 = player123)

---

### POST /api/login

Вход существующего пользователя.

**Request:**
```json
{
  "username": "Player123",
  "password": "mypassword"
}
```

**Response (успех):**
```json
{
  "token": "abc123def456...",
  "username": "Player123"
}
```

**Response (ошибка):**
```json
{
  "error": "Неверный никнейм или пароль"
}
```

**Коды ошибок:**
- 401: Неверные учетные данные

**Примечания:**
- При каждом входе генерируется новый токен
- Старый токен становится недействительным

---

### GET /api/verify

Проверка валидности токена.

**Headers:**
```
Authorization: Bearer abc123def456...
```

**Response (успех):**
```json
{
  "valid": true,
  "username": "Player123"
}
```

**Response (ошибка):**
```json
{
  "valid": false
}
```

**Коды ошибок:**
- 401: Токен недействителен или отсутствует

---

### GET /api/stats

Получение статистики сервера (не требует авторизации).

**Response:**
```json
{
  "totalUsers": 42,
  "onlinePlayers": 5,
  "rooms": 3
}
```

---

## WebSocket аутентификация

После подключения к WebSocket серверу, клиент должен отправить сообщение авторизации:

**Client → Server:**
```json
{
  "type": "auth",
  "token": "abc123def456..."
}
```

**Server → Client (успех):**
```json
{
  "type": "auth_success",
  "playerId": "player_xyz789",
  "username": "Player123",
  "outfit": {
    "head": "basic_hat",
    "body": "basic_shirt",
    "legs": "basic_pants"
  }
}
```

**Server → Client (ошибка):**
```json
{
  "type": "auth_error",
  "error": "Неверный токен"
}
```

После ошибки авторизации соединение закрывается.

---

## Структура данных пользователя

В файле `server/data/users.json`:

```json
{
  "player123": {
    "username": "Player123",
    "passwordHash": "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8",
    "token": "abc123def456...",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "lastLogin": "2024-01-15T14:20:00.000Z",
    "outfit": {
      "head": "basic_hat",
      "body": "basic_shirt",
      "legs": "basic_pants"
    },
    "inventory": {}
  }
}
```

**Поля:**
- `username` - оригинальный никнейм с сохранением регистра
- `passwordHash` - SHA-256 хеш пароля
- `token` - текущий активный токен (64 символа hex)
- `createdAt` - дата создания аккаунта (ISO 8601)
- `lastLogin` - дата последнего входа (ISO 8601)
- `outfit` - текущая экипировка персонажа
- `inventory` - инвентарь игрока (пока не используется)

---

## Безопасность

### Хеширование паролей
Пароли хешируются с помощью SHA-256 перед сохранением:
```javascript
crypto.createHash('sha256').update(password).digest('hex')
```

⚠️ **Для продакшна рекомендуется:**
- Использовать bcrypt вместо SHA-256
- Добавить соль (salt) к паролям
- Использовать более длинные пароли (минимум 8 символов)

### Токены
Токены генерируются криптографически безопасным способом:
```javascript
crypto.randomBytes(32).toString('hex')
```

- Длина: 64 символа (256 бит)
- Формат: hexadecimal
- Уникальность: гарантируется crypto.randomBytes

### Рекомендации для продакшна

1. **HTTPS/WSS**: Используйте шифрованное соединение
2. **JWT**: Замените простые токены на JWT с истечением
3. **Rate limiting**: Ограничьте количество попыток входа
4. **Email verification**: Добавьте подтверждение email
5. **Password reset**: Реализуйте восстановление пароля
6. **2FA**: Добавьте двухфакторную аутентификацию
7. **Session management**: Храните активные сессии в Redis
8. **Audit log**: Логируйте все попытки входа

---

## Примеры использования

### Регистрация и вход (JavaScript)

```javascript
// Регистрация
async function register(username, password) {
    const response = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    
    const data = await response.json();
    
    if (response.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('username', data.username);
        return true;
    } else {
        console.error(data.error);
        return false;
    }
}

// Вход
async function login(username, password) {
    const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    
    const data = await response.json();
    
    if (response.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('username', data.username);
        return true;
    } else {
        console.error(data.error);
        return false;
    }
}

// Проверка токена
async function verifyToken() {
    const token = localStorage.getItem('token');
    
    const response = await fetch('/api/verify', {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    
    return response.ok;
}

// WebSocket подключение
function connectGame() {
    const token = localStorage.getItem('token');
    const ws = new WebSocket('ws://localhost:8080');
    
    ws.onopen = () => {
        ws.send(JSON.stringify({
            type: 'auth',
            token: token
        }));
    };
}
```

---

## Миграция данных

Если нужно перенести пользователей на другой сервер:

1. Скопируйте файл `server/data/users.json`
2. Поместите на новый сервер в ту же директорию
3. Перезапустите сервер

⚠️ **Внимание:** Токены привязаны к серверу. После миграции пользователям нужно будет войти заново.

---

## Troubleshooting

### Проблема: "Пользователь уже существует"
**Причина:** Никнейм занят (регистр не важен)
**Решение:** Выберите другой никнейм

### Проблема: "Неверный токен"
**Причина:** Токен истек или был изменен
**Решение:** Войдите заново

### Проблема: Файл users.json поврежден
**Причина:** Ошибка записи или ручное редактирование
**Решение:** 
1. Сделайте бэкап файла
2. Проверьте JSON валидность
3. Восстановите из бэкапа или удалите файл (потеря данных!)

### Проблема: Забыл пароль
**Решение (временное):**
1. Откройте `server/data/users.json`
2. Найдите пользователя
3. Удалите запись
4. Зарегистрируйтесь заново

⚠️ Для продакшна реализуйте функцию восстановления пароля!