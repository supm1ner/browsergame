# Руководство по настройке портов

## Какие порты открывать на роутере

### Базовая настройка (для тестирования)

**Порт 8080 (TCP)** - обязательный
- Тип: TCP
- Внешний порт: 8080
- Внутренний порт: 8080
- IP адрес: локальный IP вашего сервера (например, 192.168.1.100)

**Порт 3000 (TCP)** - опциональный
- Тип: TCP
- Внешний порт: 3000
- Внутренний порт: 3000
- IP адрес: локальный IP вашего сервера

### Продакшн настройка (рекомендуется)

**Порт 443 (HTTPS)** - основной
- Тип: TCP
- Внешний порт: 443
- Внутренний порт: 443
- IP адрес: локальный IP вашего сервера

**Порт 80 (HTTP)** - для редиректа на HTTPS
- Тип: TCP
- Внешний порт: 80
- Внутренний порт: 80
- IP адрес: локальный IP вашего сервера

## Пошаговая инструкция

### 1. Узнайте локальный IP вашего сервера

**Windows:**
```cmd
ipconfig
```
Ищите "IPv4 Address" (например, 192.168.1.100)

**Linux/Mac:**
```bash
ip addr show
# или
ifconfig
```

### 2. Настройте статический IP (рекомендуется)

В настройках роутера привяжите MAC-адрес сервера к статическому IP, чтобы адрес не менялся после перезагрузки.

### 3. Настройте Port Forwarding на роутере

Зайдите в веб-интерфейс роутера (обычно 192.168.1.1 или 192.168.0.1):

1. Найдите раздел "Port Forwarding" или "Virtual Server"
2. Добавьте правила:

**Правило 1: WebSocket**
- Имя: Game WebSocket
- Протокол: TCP
- Внешний порт: 8080
- Внутренний порт: 8080
- Внутренний IP: 192.168.1.100 (ваш IP)

**Правило 2: HTTP (опционально)**
- Имя: Game HTTP
- Протокол: TCP
- Внешний порт: 3000
- Внутренний порт: 3000
- Внутренний IP: 192.168.1.100 (ваш IP)

### 4. Настройте файрвол на сервере

**Windows Firewall:**
```cmd
netsh advfirewall firewall add rule name="Game WebSocket" dir=in action=allow protocol=TCP localport=8080
netsh advfirewall firewall add rule name="Game HTTP" dir=in action=allow protocol=TCP localport=3000
```

**Linux (ufw):**
```bash
sudo ufw allow 8080/tcp
sudo ufw allow 3000/tcp
sudo ufw reload
```

**Linux (iptables):**
```bash
sudo iptables -A INPUT -p tcp --dport 8080 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 3000 -j ACCEPT
sudo iptables-save
```

### 5. Узнайте ваш внешний IP

Перейдите на сайт: https://whatismyipaddress.com/

### 6. Обновите клиентский код

Измените адрес WebSocket в `client/js/game.js`:

```javascript
// Было:
this.ws = new WebSocket('ws://localhost:8080');

// Стало:
this.ws = new WebSocket('ws://ВАШ_ВНЕШНИЙ_IP:8080');
// Например: ws://123.45.67.89:8080
```

## Проверка портов

### Онлайн проверка
Используйте сервисы:
- https://www.yougetsignal.com/tools/open-ports/
- https://canyouseeme.org/

### Локальная проверка

**Windows:**
```cmd
netstat -an | findstr :8080
```

**Linux/Mac:**
```bash
netstat -tuln | grep 8080
```

## Альтернативные решения

### 1. Использование облачного хостинга
Вместо настройки домашнего роутера используйте:
- **Heroku** (бесплатный tier)
- **DigitalOcean** ($5/месяц)
- **AWS EC2** (бесплатный tier на год)
- **Google Cloud** (бесплатный tier)

### 2. Туннелирование (для разработки)
Используйте сервисы туннелирования без настройки роутера:

**ngrok:**
```bash
ngrok http 3000
ngrok tcp 8080
```

**localtunnel:**
```bash
npx localtunnel --port 3000
```

### 3. Cloudflare Tunnel (бесплатно)
```bash
cloudflared tunnel --url http://localhost:3000
```

## Безопасность

### Рекомендации:
1. **Используйте HTTPS/WSS** вместо HTTP/WS
2. **Настройте rate limiting** на уровне сервера
3. **Используйте JWT токены** для аутентификации
4. **Регулярно обновляйте** зависимости
5. **Настройте fail2ban** для защиты от брутфорса
6. **Используйте DDoS защиту** (Cloudflare)

### Пример защищенного подключения:

```javascript
// Автоматическое определение протокола
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const wsUrl = `${protocol}//${window.location.host}/ws`;
this.ws = new WebSocket(wsUrl);
```

## Troubleshooting

### Проблема: Не могу подключиться извне
- Проверьте, что порты открыты на роутере
- Проверьте файрвол на сервере
- Убедитесь, что сервер запущен
- Проверьте логи сервера

### Проблема: Работает локально, но не через интернет
- Проверьте внешний IP (может быть динамическим)
- Убедитесь, что провайдер не блокирует порты
- Проверьте настройки NAT на роутере

### Проблема: WebSocket отключается
- Увеличьте таймауты на роутере
- Настройте keep-alive пакеты
- Используйте reverse proxy (Nginx)

## Мониторинг

### Проверка активных соединений:
```bash
# Linux
ss -tn | grep :8080

# Windows
netstat -an | findstr :8080
```

### Логирование:
Добавьте в `server/index.js`:
```javascript
wss.on('connection', (ws, req) => {
    const clientIp = req.socket.remoteAddress;
    console.log(`Новое подключение от ${clientIp}`);
});
```