const Room = require('./room');
const Player = require('./player');
const fs = require('fs');
const path = require('path');

class GameServer {
    constructor(authManager) {
        this.authManager = authManager;
        this.rooms = new Map();
        this.players = new Map();
        this.connections = new Map(); // ws -> playerId
        this.chatLogFile = path.join(__dirname, 'data', 'chat.log');
        
        // Создание комнаты по умолчанию
        this.createRoom('lobby', 'Лобби');
        
        // Запуск спавна предметов
        this.startItemSpawner();
    }
    
    startItemSpawner() {
        // Спавн предметов каждые 10 секунд
        setInterval(() => {
            this.rooms.forEach(room => {
                if (room.items.size < 20) { // Максимум 20 предметов на карте
                    this.spawnRandomItem(room);
                }
            });
        }, 10000);
        
        // Начальный спавн
        this.rooms.forEach(room => {
            for (let i = 0; i < 10; i++) {
                this.spawnRandomItem(room);
            }
        });
    }
    
    spawnRandomItem(room) {
        const itemTypes = [
            { name: 'Шапка', slot: 'head', id: 'hat_' },
            { name: 'Рубашка', slot: 'body', id: 'shirt_' },
            { name: 'Штаны', slot: 'legs', id: 'pants_' },
            { name: 'Кепка', slot: 'head', id: 'cap_' },
            { name: 'Куртка', slot: 'body', id: 'jacket_' },
            { name: 'Шорты', slot: 'legs', id: 'shorts_' }
        ];
        
        const itemType = itemTypes[Math.floor(Math.random() * itemTypes.length)];
        const item = {
            id: itemType.id + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            name: itemType.name,
            slot: itemType.slot,
            x: Math.floor(Math.random() * 48) * 32 + 32, // Случайная позиция
            y: Math.floor(Math.random() * 38) * 32 + 32
        };
        
        room.items.set(item.id, item);
        
        // Уведомление всех игроков в комнате
        this.broadcastToRoom(room.id, {
            type: 'item_spawned',
            item: item
        });
        
        console.log(`✓ Предмет "${item.name}" появился в комнате ${room.name} (${room.items.size} предметов)`);
    }
    
    logChat(username, roomId, message) {
        const timestamp = new Date().toISOString();
        const logEntry = `[${timestamp}] [${roomId}] ${username}: ${message}\n`;
        
        fs.appendFile(this.chatLogFile, logEntry, (err) => {
            if (err) {
                console.error('Ошибка записи в лог чата:', err);
            }
        });
    }
    
    createRoom(id, name) {
        const room = new Room(id, name);
        this.rooms.set(id, room);
        return room;
    }
    
    handleMessage(ws, message) {
        const playerId = this.connections.get(ws);
        
        switch (message.type) {
            case 'auth':
                this.handleAuth(ws, message);
                break;
                
            case 'move':
                if (playerId) {
                    this.handleMove(playerId, message);
                }
                break;
                
            case 'chat':
                if (playerId) {
                    this.handleChat(playerId, message);
                }
                break;
                
            case 'pickup_item':
                if (playerId) {
                    this.handlePickupItem(playerId, message);
                }
                break;
                
            case 'equip_item':
                if (playerId) {
                    this.handleEquipItem(playerId, message);
                }
                break;
                
            case 'unequip_item':
                if (playerId) {
                    this.handleUnequipItem(playerId, message);
                }
                break;
                
            case 'voice_enabled':
                if (playerId) {
                    this.handleVoiceEnabled(playerId, message);
                }
                break;
                
            case 'voice_offer':
            case 'voice_answer':
            case 'voice_ice_candidate':
                if (playerId) {
                    this.handleVoiceSignaling(playerId, message);
                }
                break;
                
            default:
                console.log('Неизвестный тип сообщения:', message.type);
        }
    }
    
    handleAuth(ws, message) {
        // Проверка токена
        const token = message.token;
        
        if (!token) {
            ws.send(JSON.stringify({
                type: 'auth_error',
                error: 'Токен не предоставлен'
            }));
            ws.close();
            return;
        }
        
        const userData = this.authManager.verifyToken(token);
        
        if (!userData) {
            ws.send(JSON.stringify({
                type: 'auth_error',
                error: 'Неверный токен'
            }));
            ws.close();
            return;
        }
        
        // Проверка бана
        if (userData.isBanned) {
            ws.send(JSON.stringify({
                type: 'auth_error',
                error: 'Вы забанены. Обратитесь к администратору.'
            }));
            ws.close();
            return;
        }
        
        const playerId = this.generatePlayerId();
        const username = userData.username;
        
        const player = new Player(playerId, username, ws);
        player.x = Math.floor(Math.random() * 20) * 32;
        player.y = Math.floor(Math.random() * 15) * 32;
        player.roomId = 'lobby';
        
        // Загружаем данные из профиля
        player.outfit = userData.outfit || {
            head: null,
            body: null,
            legs: null
        };
        player.inventory = userData.inventory || [];
        player.equippedItems = userData.equippedItems || { head: null, body: null, legs: null };
        
        this.players.set(playerId, player);
        this.connections.set(ws, playerId);
        
        // Добавление в комнату
        const room = this.rooms.get('lobby');
        room.addPlayer(player);
        
        // Отправка подтверждения авторизации
        ws.send(JSON.stringify({
            type: 'auth_success',
            playerId: playerId,
            username: username,
            outfit: player.outfit,
            inventory: player.inventory,
            equipped: player.equippedItems,
            isAdmin: userData.isAdmin || false
        }));
        
        // Отправка состояния комнаты
        this.sendRoomState(player);
        
        // Уведомление других игроков
        this.broadcastToRoom('lobby', {
            type: 'player_joined',
            player: player.toJSON()
        }, playerId);
        
        console.log(`✓ Игрок ${username} (${playerId}) присоединился к лобби`);
    }
    
    handleMove(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        // Валидация позиции (серверная авторизация)
        const maxX = 50 * 32 - 32;
        const maxY = 40 * 32 - 32;
        
        let newX = Math.max(0, Math.min(maxX, message.x));
        let newY = Math.max(0, Math.min(maxY, message.y));
        
        // Проверка коллизий с другими игроками
        const room = this.rooms.get(player.roomId);
        if (room) {
            room.players.forEach((otherPlayer, otherPlayerId) => {
                if (otherPlayerId === playerId) return;
                
                // Проверка пересечения (простая AABB коллизия)
                const playerSize = 24;
                const dx = newX - otherPlayer.x;
                const dy = newY - otherPlayer.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < playerSize) {
                    // Коллизия! Толкаем другого игрока
                    const pushForce = 5;
                    const angle = Math.atan2(dy, dx);
                    
                    const pushX = Math.cos(angle) * pushForce;
                    const pushY = Math.sin(angle) * pushForce;
                    
                    // Обновляем позицию толкаемого игрока
                    otherPlayer.x = Math.max(0, Math.min(maxX, otherPlayer.x + pushX));
                    otherPlayer.y = Math.max(0, Math.min(maxY, otherPlayer.y + pushY));
                    
                    // Уведомляем о толчке
                    this.broadcastToRoom(player.roomId, {
                        type: 'character_move',
                        characterId: otherPlayerId,
                        x: Math.floor(otherPlayer.x / 32) * 32,
                        y: Math.floor(otherPlayer.y / 32) * 32,
                        pushed: true
                    });
                    
                    // Корректируем позицию текущего игрока
                    const separation = playerSize - distance;
                    newX -= Math.cos(angle) * separation;
                    newY -= Math.sin(angle) * separation;
                }
            });
        }
        
        // Проверка на препятствия (пока нет)
        if (this.isValidPosition(newX, newY, player.roomId)) {
            player.x = newX;
            player.y = newY;
            
            // Рассылка обновления позиции
            this.broadcastToRoom(player.roomId, {
                type: 'character_move',
                characterId: playerId,
                x: Math.floor(newX / 32) * 32,
                y: Math.floor(newY / 32) * 32
            });
        }
    }
    
    handleChat(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        // Валидация сообщения
        const text = message.text.trim().slice(0, 100);
        if (!text) return;
        
        // Проверка на спам (упрощенная)
        const now = Date.now();
        if (player.lastChatTime && now - player.lastChatTime < 1000) {
            return; // Ограничение: 1 сообщение в секунду
        }
        player.lastChatTime = now;
        
        // Логирование в файл
        this.logChat(player.username, player.roomId, text);
        
        // Рассылка чат-пузыря
        this.broadcastToRoom(player.roomId, {
            type: 'chat_bubble',
            characterId: playerId,
            text: text,
            duration: 5000
        });
        
        console.log(`[${player.roomId}] ${player.username}: ${text}`);
    }
    
    handlePickupItem(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        const room = this.rooms.get(player.roomId);
        if (!room) return;
        
        const item = room.items.get(message.itemId);
        if (!item) return;
        
        // Проверка расстояния
        const dx = player.x - item.x;
        const dy = player.y - item.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > 50) {
            return; // Слишком далеко
        }
        
        // Добавление в инвентарь
        player.inventory.push(item);
        
        // Обновление в базе данных
        this.authManager.updateUserInventory(player.username, player.inventory);
        
        // Удаление предмета с карты
        room.items.delete(message.itemId);
        
        // Уведомление всех игроков
        this.broadcastToRoom(player.roomId, {
            type: 'item_picked',
            itemId: message.itemId,
            playerId: playerId,
            inventory: player.inventory,
            outfit: player.outfit,
            item: item
        });
        
        console.log(`✓ ${player.username} подобрал ${item.name} (инвентарь: ${player.inventory.length})`);
    }
    
    handleEquipItem(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        // Проверка наличия предмета в инвентаре
        const item = player.inventory.find(i => i.id === message.itemId);
        if (!item) return;
        
        // Снимаем старый предмет если есть
        if (player.equippedItems[message.slot]) {
            player.outfit[message.slot] = null;
        }
        
        // Экипируем новый предмет
        player.equippedItems[message.slot] = message.itemId;
        player.outfit[message.slot] = message.itemId;
        
        // Обновление в базе данных
        this.authManager.updateUserEquipment(player.username, player.outfit, player.equippedItems);
        
        // Уведомление всех игроков
        this.broadcastToRoom(player.roomId, {
            type: 'item_equipped',
            playerId: playerId,
            slot: message.slot,
            itemId: message.itemId,
            outfit: player.outfit,
            equipped: player.equippedItems
        });
        
        console.log(`✓ ${player.username} экипировал ${item.name}`);
    }
    
    handleUnequipItem(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        // Снимаем предмет
        player.equippedItems[message.slot] = null;
        player.outfit[message.slot] = null;
        
        // Обновление в базе данных
        this.authManager.updateUserEquipment(player.username, player.outfit, player.equippedItems);
        
        // Уведомление всех игроков
        this.broadcastToRoom(player.roomId, {
            type: 'item_unequipped',
            playerId: playerId,
            slot: message.slot,
            outfit: player.outfit,
            equipped: player.equippedItems
        });
        
        console.log(`✓ ${player.username} снял предмет со слота ${message.slot}`);
    }
    
    handleVoiceEnabled(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        player.voiceEnabled = message.enabled;
        
        // Уведомление всех игроков в комнате
        this.broadcastToRoom(player.roomId, {
            type: 'voice_status',
            playerId: playerId,
            enabled: message.enabled
        });
        
        console.log(`✓ ${player.username} ${message.enabled ? 'включил' : 'выключил'} голосовой чат`);
    }
    
    handleVoiceSignaling(playerId, message) {
        const player = this.players.get(playerId);
        if (!player) return;
        
        const targetPlayer = this.players.get(message.targetPlayerId);
        if (!targetPlayer) return;
        
        // Проверка, что оба игрока в одной комнате
        if (player.roomId !== targetPlayer.roomId) return;
        
        // Пересылка сигнального сообщения целевому игроку
        const forwardMessage = {
            type: message.type,
            fromPlayerId: playerId
        };
        
        if (message.offer) forwardMessage.offer = message.offer;
        if (message.answer) forwardMessage.answer = message.answer;
        if (message.candidate) forwardMessage.candidate = message.candidate;
        
        targetPlayer.ws.send(JSON.stringify(forwardMessage));
    }
    
    handleDisconnect(ws) {
        const playerId = this.connections.get(ws);
        if (!playerId) return;
        
        const player = this.players.get(playerId);
        if (player) {
            // Удаление из комнаты
            const room = this.rooms.get(player.roomId);
            if (room) {
                room.removePlayer(playerId);
            }
            
            // Уведомление других игроков
            this.broadcastToRoom(player.roomId, {
                type: 'player_left',
                playerId: playerId
            });
            
            console.log(`Игрок ${player.username} (${playerId}) отключился`);
        }
        
        this.players.delete(playerId);
        this.connections.delete(ws);
    }
    
    sendRoomState(player) {
        const room = this.rooms.get(player.roomId);
        if (!room) return;
        
        const players = Array.from(room.players.values()).map(p => p.toJSON());
        const items = Array.from(room.items.values());
        
        player.ws.send(JSON.stringify({
            type: 'room_state',
            roomId: player.roomId,
            players: players,
            items: items
        }));
    }
    
    broadcastToRoom(roomId, message, excludePlayerId = null) {
        const room = this.rooms.get(roomId);
        if (!room) return;
        
        const messageStr = JSON.stringify(message);
        
        room.players.forEach((player, playerId) => {
            if (playerId !== excludePlayerId && player.ws.readyState === 1) {
                player.ws.send(messageStr);
            }
        });
    }
    
    isValidPosition(x, y, roomId) {
        // Простая проверка границ комнаты
        return x >= 0 && y >= 0 && x < 50 * 32 && y < 40 * 32;
    }
    
    generatePlayerId() {
        return 'player_' + Math.random().toString(36).substr(2, 9);
    }
    
    kickPlayer(username, reason) {
        this.players.forEach((player, playerId) => {
            if (player.username.toLowerCase() === username.toLowerCase()) {
                player.ws.send(JSON.stringify({
                    type: 'kicked',
                    reason: reason
                }));
                player.ws.close();
                this.handleDisconnect(player.ws);
                console.log(`✓ Игрок ${username} был кикнут: ${reason}`);
            }
        });
    }
}

module.exports = GameServer;