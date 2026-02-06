# Спецификация протокола WebSocket

## Обзор

Протокол использует JSON-сообщения через WebSocket соединение. Все сообщения имеют поле `type` для идентификации типа операции.

## Сообщения от клиента к серверу

### Аутентификация
```json
{
  "type": "auth",
  "username": "string"
}
```

### Перемещение персонажа
```json
{
  "type": "move",
  "x": 120,
  "y": 80
}
```
- `x`, `y` - координаты в пикселях, кратные размеру тайла (32px)
- Сервер валидирует позицию и проверяет препятствия

### Отправка чат-сообщения
```json
{
  "type": "chat",
  "text": "Привет всем!"
}
```
- `text` - максимум 100 символов
- Сервер применяет фильтр спама (1 сообщение/сек)

### Смена экипировки
```json
{
  "type": "equip",
  "slot": "head|body|legs",
  "itemId": "item_123"
}
```

### Переход между комнатами
```json
{
  "type": "change_room",
  "roomId": "room_456",
  "doorId": "door_789"
}
```

## Сообщения от сервера к клиенту

### Успешная аутентификация
```json
{
  "type": "auth_success",
  "playerId": "player_abc123"
}
```

### Состояние комнаты (при входе)
```json
{
  "type": "room_state",
  "roomId": "lobby",
  "players": [
    {
      "id": "player_abc123",
      "username": "Player1",
      "x": 120,
      "y": 80,
      "direction": "down",
      "outfit": {
        "head": "hat_001",
        "body": "shirt_002",
        "legs": "pants_003"
      },
      "roomId": "lobby"
    }
  ]
}
```

### Новый игрок присоединился
```json
{
  "type": "player_joined",
  "player": {
    "id": "player_def456",
    "username": "Player2",
    "x": 160,
    "y": 120,
    "direction": "down",
    "outfit": {
      "head": null,
      "body": "shirt_001",
      "legs": null
    },
    "roomId": "lobby"
  }
}
```

### Игрок покинул комнату
```json
{
  "type": "player_left",
  "playerId": "player_def456"
}
```

### Перемещение персонажа
```json
{
  "type": "character_move",
  "characterId": "player_abc123",
  "x": 160,
  "y": 120
}
```

### Чат-пузырь
```json
{
  "type": "chat_bubble",
  "characterId": "player_abc123",
  "text": "Привет всем!",
  "duration": 5000
}
```
- `duration` - время отображения в миллисекундах

### Обновление экипировки
```json
{
  "type": "equipment_update",
  "characterId": "player_abc123",
  "slot": "head",
  "itemId": "hat_002"
}
```

### Ошибки
```json
{
  "type": "error",
  "code": "INVALID_POSITION",
  "message": "Недопустимая позиция"
}
```

## Коды ошибок

- `AUTH_FAILED` - Ошибка аутентификации
- `INVALID_POSITION` - Недопустимая позиция для перемещения
- `ROOM_FULL` - Комната переполнена
- `RATE_LIMITED` - Превышен лимит частоты сообщений
- `INVALID_ITEM` - Недопустимый предмет для экипировки
- `INSUFFICIENT_PERMISSIONS` - Недостаточно прав

## Оптимизации протокола

### Delta compression для позиций
Вместо отправки полных координат, отправляются только изменения:
```json
{
  "type": "character_move_delta",
  "characterId": "player_abc123",
  "dx": 32,
  "dy": 0
}
```

### Батчинг сообщений
Несколько обновлений в одном сообщении:
```json
{
  "type": "batch",
  "messages": [
    {"type": "character_move", "characterId": "player_1", "x": 120, "y": 80},
    {"type": "character_move", "characterId": "player_2", "x": 160, "y": 120}
  ]
}
```

### Компрессия повторяющихся данных
Использование индексов для часто используемых строк:
```json
{
  "type": "chat_bubble",
  "characterId": 0,  // индекс в таблице игроков
  "text": "Привет!",
  "duration": 5000
}
```

## Ограничения производительности

- Максимум 60 сообщений/сек на соединение
- Размер сообщения до 1KB
- Автоматическое отключение при превышении лимитов
- Приоритизация критических сообщений (перемещение > чат)