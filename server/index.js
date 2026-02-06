const WebSocket = require('ws');
const express = require('express');
const path = require('path');
const cors = require('cors');
const GameServer = require('./gameServer');
const AuthManager = require('./auth');

const app = express();
const PORT = process.env.PORT || 8080;
const authManager = new AuthManager();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// API endpoints для аутентификации
app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    const result = authManager.register(username, password);
    
    if (result.success) {
        res.json({ token: result.token, username: result.username });
    } else {
        res.status(400).json({ error: result.error });
    }
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const result = authManager.login(username, password);
    
    if (result.success) {
        res.json({ token: result.token, username: result.username });
    } else {
        res.status(401).json({ error: result.error });
    }
});

app.get('/api/verify', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const user = authManager.verifyToken(token);
    
    if (user) {
        res.json({ valid: true, username: user.username });
    } else {
        res.status(401).json({ valid: false });
    }
});

app.get('/api/stats', (req, res) => {
    res.json({
        totalUsers: authManager.getAllUsers(),
        onlinePlayers: gameServer.players.size,
        rooms: gameServer.rooms.size
    });
});

// Админ API
app.get('/api/admin/users', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const user = authManager.verifyToken(token);
    
    if (!user || !user.isAdmin) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    
    res.json({ users: authManager.getAllUsersData() });
});

app.post('/api/admin/ban', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const user = authManager.verifyToken(token);
    
    if (!user || !user.isAdmin) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    
    const { targetUsername, reason } = req.body;
    const result = authManager.banUser(user.username, targetUsername, reason);
    
    if (result.success) {
        // Кикаем забаненного игрока
        gameServer.kickPlayer(targetUsername, 'Вы были забанены: ' + reason);
        res.json({ success: true });
    } else {
        res.status(400).json({ error: result.error });
    }
});

app.post('/api/admin/unban', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const user = authManager.verifyToken(token);
    
    if (!user || !user.isAdmin) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    
    const { targetUsername } = req.body;
    const result = authManager.unbanUser(user.username, targetUsername);
    
    if (result.success) {
        res.json({ success: true });
    } else {
        res.status(400).json({ error: result.error });
    }
});

app.post('/api/admin/make-admin', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const user = authManager.verifyToken(token);
    
    if (!user || !user.isAdmin) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    
    const { targetUsername } = req.body;
    const result = authManager.makeAdmin(user.username, targetUsername);
    
    if (result.success) {
        res.json({ success: true });
    } else {
        res.status(400).json({ error: result.error });
    }
});

app.get('/api/admin/online-players', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const user = authManager.verifyToken(token);
    
    if (!user || !user.isAdmin) {
        return res.status(403).json({ error: 'Доступ запрещен' });
    }
    
    const players = [];
    gameServer.players.forEach((player, playerId) => {
        players.push({
            id: playerId,
            username: player.username,
            roomId: player.roomId,
            x: player.x,
            y: player.y,
            voiceEnabled: player.voiceEnabled
        });
    });
    
    res.json({ players });
});

// Создание WebSocket сервера
const wss = new WebSocket.Server({ port: PORT });
const gameServer = new GameServer(authManager);

console.log(`Сервер запущен на порту ${PORT}`);
console.log(`WebSocket сервер слушает ws://localhost:${PORT}`);
console.log(`HTTP сервер доступен по http://localhost:${PORT}`);

wss.on('connection', (ws) => {
    console.log('Новое подключение');
    
    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            gameServer.handleMessage(ws, message);
        } catch (error) {
            console.error('Ошибка обработки сообщения:', error);
        }
    });
    
    ws.on('close', () => {
        console.log('Соединение закрыто');
        gameServer.handleDisconnect(ws);
    });
    
    ws.on('error', (error) => {
        console.error('Ошибка WebSocket:', error);
    });
});

// HTTP сервер для статических файлов
const httpServer = app.listen(3000, () => {
    console.log('HTTP сервер запущен на http://localhost:3000');
});