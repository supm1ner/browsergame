class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.ws = null;
        this.playerId = null;
        this.username = null;
        this.players = new Map();
        this.chatBubbles = new Map();
        this.items = new Map(); // Предметы на карте
        this.inventory = []; // Инвентарь игрока
        this.equippedItems = { head: null, body: null, legs: null };
        this.inventoryOpen = false;
        this.tileSize = 32;
        this.roomWidth = 50;
        this.roomHeight = 40;
        
        // WASD управление
        this.keys = {
            w: false,
            a: false,
            s: false,
            d: false
        };
        this.moveSpeed = 3;
        
        // Камера
        this.camera = {
            x: 0,
            y: 0,
            isDragging: false,
            dragStartX: 0,
            dragStartY: 0,
            startCameraX: 0,
            startCameraY: 0
        };
        
        // Спрайты персонажей
        this.sprites = {
            player: { width: 24, height: 32, color: '#3498db' },
            head: { width: 24, height: 8, color: '#f39c12' },
            body: { width: 24, height: 16, color: '#e74c3c' },
            legs: { width: 24, height: 8, color: '#2ecc71' }
        };
        
        // Цвета для разных типов предметов
        this.itemColors = {
            head: '#f39c12',
            body: '#e74c3c',
            legs: '#2ecc71',
            accessory: '#9b59b6'
        };
        
        this.resizeCanvas();
        this.checkAuth();
    }
    
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }
    
    checkAuth() {
        const token = localStorage.getItem('token');
        const username = localStorage.getItem('username');
        
        if (!token || !username) {
            // Перенаправление на страницу входа
            window.location.href = 'login.html';
            return;
        }
        
        this.username = username;
        this.token = token;
        
        // Показываем имя пользователя
        document.getElementById('currentUsername').textContent = username;
        
        this.init();
    }
    
    logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        if (this.ws) {
            this.ws.close();
        }
        window.location.href = 'login.html';
    }
    
    init() {
        this.setupEventListeners();
        this.connectWebSocket();
        this.gameLoop();
        
        // Инициализация голосового чата
        this.voiceChat = new VoiceChat(this);
        
        // Обработка изменения размера окна
        window.addEventListener('resize', () => {
            this.resizeCanvas();
        });
    }
    
    setupEventListeners() {
        // Клик для перемещения (только левая кнопка, не во время драга)
        this.canvas.addEventListener('click', (e) => {
            if (this.camera.isDragging || this.inventoryOpen) return;
            
            const rect = this.canvas.getBoundingClientRect();
            const worldX = Math.floor((e.clientX - rect.left + this.camera.x) / this.tileSize) * this.tileSize;
            const worldY = Math.floor((e.clientY - rect.top + this.camera.y) / this.tileSize) * this.tileSize;
            
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({
                    type: 'move',
                    x: worldX,
                    y: worldY
                }));
            }
        });
        
        // WASD управление
        document.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();
            
            // Игнорируем если фокус на поле ввода
            if (document.activeElement.tagName === 'INPUT') return;
            
            if (key === 'w' || key === 'ц') this.keys.w = true;
            if (key === 'a' || key === 'ф') this.keys.a = true;
            if (key === 's' || key === 'ы') this.keys.s = true;
            if (key === 'd' || key === 'в') this.keys.d = true;
            
            // Клавиша I для инвентаря
            if (key === 'i' || key === 'ш') {
                this.toggleInventory();
            }
            
            // Клавиша C для центрирования
            if (key === 'c' || key === 'с') {
                const player = this.players.get(this.playerId);
                if (player) {
                    this.centerCameraOnPlayer(player);
                }
            }
            
            // ESC для закрытия инвентаря
            if (key === 'escape') {
                this.inventoryOpen = false;
            }
        });
        
        document.addEventListener('keyup', (e) => {
            const key = e.key.toLowerCase();
            
            if (key === 'w' || key === 'ц') this.keys.w = false;
            if (key === 'a' || key === 'ф') this.keys.a = false;
            if (key === 's' || key === 'ы') this.keys.s = false;
            if (key === 'd' || key === 'в') this.keys.d = false;
        });
        
        // Драг камеры правой кнопкой или средней
        this.canvas.addEventListener('mousedown', (e) => {
            if (e.button === 2 || e.button === 1) { // Правая или средняя кнопка
                e.preventDefault();
                this.camera.isDragging = true;
                this.camera.dragStartX = e.clientX;
                this.camera.dragStartY = e.clientY;
                this.camera.startCameraX = this.camera.x;
                this.camera.startCameraY = this.camera.y;
                this.canvas.style.cursor = 'grabbing';
            }
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            if (this.camera.isDragging) {
                const dx = this.camera.dragStartX - e.clientX;
                const dy = this.camera.dragStartY - e.clientY;
                
                this.camera.x = this.camera.startCameraX + dx;
                this.camera.y = this.camera.startCameraY + dy;
                
                // Ограничение камеры границами карты
                const maxX = this.roomWidth * this.tileSize - this.canvas.width;
                const maxY = this.roomHeight * this.tileSize - this.canvas.height;
                
                this.camera.x = Math.max(0, Math.min(maxX, this.camera.x));
                this.camera.y = Math.max(0, Math.min(maxY, this.camera.y));
            }
        });
        
        this.canvas.addEventListener('mouseup', (e) => {
            if (e.button === 2 || e.button === 1) {
                this.camera.isDragging = false;
                this.canvas.style.cursor = 'default';
            }
        });
        
        // Отключение контекстного меню
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });
        
        // Колесико мыши для центрирования на игроке
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const player = this.players.get(this.playerId);
            if (player) {
                this.centerCameraOnPlayer(player);
            }
        });
        
        // Чат
        const chatInput = document.getElementById('chatInput');
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && chatInput.value.trim()) {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({
                        type: 'chat',
                        text: chatInput.value.trim()
                    }));
                }
                chatInput.value = '';
            }
        });
    }
    
    toggleInventory() {
        this.inventoryOpen = !this.inventoryOpen;
        console.log('Инвентарь:', this.inventoryOpen ? 'открыт' : 'закрыт');
    }
    
    equipItem(item) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'equip_item',
                itemId: item.id,
                slot: item.slot
            }));
        }
    }
    
    unequipItem(slot) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'unequip_item',
                slot: slot
            }));
        }
    }
    
    centerCameraOnPlayer(player) {
        this.camera.x = player.x - this.canvas.width / 2 + this.sprites.player.width / 2;
        this.camera.y = player.y - this.canvas.height / 2 + this.sprites.player.height / 2;
        
        // Ограничение камеры
        const maxX = this.roomWidth * this.tileSize - this.canvas.width;
        const maxY = this.roomHeight * this.tileSize - this.canvas.height;
        
        this.camera.x = Math.max(0, Math.min(maxX, this.camera.x));
        this.camera.y = Math.max(0, Math.min(maxY, this.camera.y));
    }
    
    connectWebSocket() {
        // Автоматическое определение адреса сервера
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsHost = window.location.hostname;
        const wsPort = '8080';
        const wsUrl = `${wsProtocol}//${wsHost}:${wsPort}`;
        
        console.log('Подключение к:', wsUrl);
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
            console.log('✓ Подключено к серверу');
            document.getElementById('connectionStatus').textContent = 'Подключено';
            document.getElementById('connectionStatus').style.color = '#2ecc71';
            
            // Авторизация с токеном
            this.ws.send(JSON.stringify({
                type: 'auth',
                token: this.token
            }));
        };
        
        this.ws.onmessage = (event) => {
            const message = JSON.parse(event.data);
            this.handleMessage(message);
        };
        
        this.ws.onclose = () => {
            console.log('✗ Соединение закрыто');
            document.getElementById('connectionStatus').textContent = 'Переподключение...';
            document.getElementById('connectionStatus').style.color = '#e74c3c';
            setTimeout(() => this.connectWebSocket(), 3000);
        };
        
        this.ws.onerror = (error) => {
            console.error('✗ Ошибка WebSocket:', error);
            document.getElementById('connectionStatus').textContent = 'Ошибка подключения';
            document.getElementById('connectionStatus').style.color = '#e74c3c';
        };
    }
    
    handleMessage(message) {
        console.log('Получено сообщение:', message.type, message);
        
        switch (message.type) {
            case 'auth_success':
                this.playerId = message.playerId;
                this.inventory = message.inventory || [];
                this.equippedItems = message.equipped || { head: null, body: null, legs: null };
                this.isAdmin = message.isAdmin || false;
                console.log('✓ Авторизация успешна, ID:', this.playerId);
                console.log('✓ Добро пожаловать,', message.username);
                console.log('✓ Инвентарь:', this.inventory.length, 'предметов');
                
                // Показать кнопку админ-панели для администраторов
                if (this.isAdmin) {
                    const adminBtn = document.createElement('button');
                    adminBtn.textContent = '🛡️ Админ-панель';
                    adminBtn.style.cssText = 'margin-top: 10px; padding: 5px 10px; cursor: pointer; background: #e74c3c; color: white; border: none; border-radius: 3px; font-size: 12px;';
                    adminBtn.onclick = () => window.open('admin.html', '_blank');
                    document.getElementById('ui').appendChild(adminBtn);
                    console.log('✓ Права администратора активны');
                }
                break;
                
            case 'auth_error':
                console.error('✗ Ошибка авторизации:', message.error);
                alert('Ошибка авторизации: ' + message.error);
                this.logout();
                break;
                
            case 'room_state':
                this.players.clear();
                message.players.forEach(player => {
                    player.targetX = player.x;
                    player.targetY = player.y;
                    this.players.set(player.id, player);
                    console.log('Добавлен игрок:', player.username, player);
                });
                
                // Загрузка предметов на карте
                this.items.clear();
                if (message.items) {
                    message.items.forEach(item => {
                        this.items.set(item.id, item);
                    });
                    console.log('✓ Загружено предметов на карте:', this.items.size);
                }
                
                this.updatePlayerCount();
                console.log('✓ Состояние комнаты загружено, игроков:', this.players.size);
                
                // Центрируем камеру на игроке
                const currentPlayer = this.players.get(this.playerId);
                if (currentPlayer) {
                    this.centerCameraOnPlayer(currentPlayer);
                }
                break;
                
            case 'player_joined':
                message.player.targetX = message.player.x;
                message.player.targetY = message.player.y;
                this.players.set(message.player.id, message.player);
                this.updatePlayerCount();
                console.log('✓ Игрок присоединился:', message.player.username);
                
                // Голосовой чат
                if (this.voiceChat && message.player.voiceEnabled) {
                    this.voiceChat.handlePlayerJoined(message.player.id, message.player.voiceEnabled);
                }
                break;
                
            case 'player_left':
                this.players.delete(message.playerId);
                this.chatBubbles.delete(message.playerId);
                this.updatePlayerCount();
                console.log('✓ Игрок вышел:', message.playerId);
                
                // Голосовой чат
                if (this.voiceChat) {
                    this.voiceChat.handlePlayerLeft(message.playerId);
                }
                break;
                
            case 'character_move':
                const player = this.players.get(message.characterId);
                if (player) {
                    player.targetX = message.x;
                    player.targetY = message.y;
                }
                break;
                
            case 'chat_bubble':
                this.chatBubbles.set(message.characterId, {
                    text: message.text,
                    timestamp: Date.now(),
                    duration: message.duration
                });
                break;
                
            case 'item_spawned':
                this.items.set(message.item.id, message.item);
                console.log('✓ Предмет появился:', message.item.name);
                break;
                
            case 'item_picked':
                this.items.delete(message.itemId);
                
                // Обновление инвентаря
                if (message.playerId === this.playerId) {
                    this.inventory = message.inventory;
                    console.log('✓ Предмет добавлен в инвентарь:', message.item.name);
                    console.log('✓ Инвентарь:', this.inventory.length, 'предметов');
                }
                
                // Обновление экипировки других игроков
                const pickerPlayer = this.players.get(message.playerId);
                if (pickerPlayer) {
                    pickerPlayer.outfit = message.outfit;
                }
                break;
                
            case 'item_equipped':
                if (message.playerId === this.playerId) {
                    this.equippedItems = message.equipped;
                    console.log('✓ Предмет экипирован:', message.slot);
                }
                
                const equipPlayer = this.players.get(message.playerId);
                if (equipPlayer) {
                    equipPlayer.outfit = message.outfit;
                }
                break;
                
            case 'item_unequipped':
                if (message.playerId === this.playerId) {
                    this.equippedItems = message.equipped;
                    console.log('✓ Предмет снят:', message.slot);
                }
                
                const unequipPlayer = this.players.get(message.playerId);
                if (unequipPlayer) {
                    unequipPlayer.outfit = message.outfit;
                }
                break;
                
            case 'voice_offer':
                if (this.voiceChat) {
                    this.voiceChat.handleVoiceOffer(message.fromPlayerId, message.offer);
                }
                break;
                
            case 'voice_answer':
                if (this.voiceChat) {
                    this.voiceChat.handleVoiceAnswer(message.fromPlayerId, message.answer);
                }
                break;
                
            case 'voice_ice_candidate':
                if (this.voiceChat) {
                    this.voiceChat.handleIceCandidate(message.fromPlayerId, message.candidate);
                }
                break;
                
            case 'voice_status':
                const voicePlayer = this.players.get(message.playerId);
                if (voicePlayer) {
                    voicePlayer.voiceEnabled = message.enabled;
                    
                    if (this.voiceChat && this.voiceChat.isEnabled && message.enabled) {
                        this.voiceChat.handlePlayerJoined(message.playerId, true);
                    } else if (this.voiceChat && !message.enabled) {
                        this.voiceChat.handlePlayerLeft(message.playerId);
                    }
                }
                break;
                
            default:
                console.warn('Неизвестный тип сообщения:', message.type);
        }
    }
    
    updatePlayerCount() {
        document.getElementById('playerCount').textContent = this.players.size;
    }
    
    gameLoop() {
        this.update();
        this.render();
        requestAnimationFrame(() => this.gameLoop());
    }
    
    update() {
        const now = Date.now();
        
        // WASD управление
        const currentPlayer = this.players.get(this.playerId);
        if (currentPlayer && !this.inventoryOpen) {
            let moved = false;
            let newX = currentPlayer.x;
            let newY = currentPlayer.y;
            
            if (this.keys.w) {
                newY -= this.moveSpeed;
                moved = true;
            }
            if (this.keys.s) {
                newY += this.moveSpeed;
                moved = true;
            }
            if (this.keys.a) {
                newX -= this.moveSpeed;
                moved = true;
            }
            if (this.keys.d) {
                newX += this.moveSpeed;
                moved = true;
            }
            
            if (moved) {
                // Ограничение границами карты
                const maxX = this.roomWidth * this.tileSize - this.sprites.player.width;
                const maxY = this.roomHeight * this.tileSize - this.sprites.player.height;
                
                newX = Math.max(0, Math.min(maxX, newX));
                newY = Math.max(0, Math.min(maxY, newY));
                
                // Проверка коллизий с другими игроками
                let hasCollision = false;
                this.players.forEach((otherPlayer, otherPlayerId) => {
                    if (otherPlayerId === this.playerId) return;
                    
                    const playerSize = 24;
                    const dx = newX - otherPlayer.x;
                    const dy = newY - otherPlayer.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    
                    if (distance < playerSize) {
                        hasCollision = true;
                        
                        // Толкаем другого игрока (визуально на клиенте)
                        const pushForce = 2;
                        const angle = Math.atan2(dy, dx);
                        
                        otherPlayer.x += Math.cos(angle) * pushForce;
                        otherPlayer.y += Math.sin(angle) * pushForce;
                        
                        // Корректируем свою позицию
                        const separation = playerSize - distance;
                        newX -= Math.cos(angle) * separation * 0.5;
                        newY -= Math.sin(angle) * separation * 0.5;
                    }
                });
                
                currentPlayer.x = newX;
                currentPlayer.y = newY;
                currentPlayer.targetX = newX;
                currentPlayer.targetY = newY;
                
                // Отправка позиции на сервер (с троттлингом)
                if (!this.lastMoveTime || now - this.lastMoveTime > 50) {
                    this.lastMoveTime = now;
                    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                        this.ws.send(JSON.stringify({
                            type: 'move',
                            x: Math.floor(newX / this.tileSize) * this.tileSize,
                            y: Math.floor(newY / this.tileSize) * this.tileSize
                        }));
                    }
                }
                
                // Автоматическое центрирование камеры при WASD
                this.centerCameraOnPlayer(currentPlayer);
            }
        }
        
        // Обновление позиций игроков (плавное перемещение)
        this.players.forEach(player => {
            if (player.id === this.playerId) return; // Пропускаем текущего игрока
            
            if (player.targetX !== undefined && player.targetY !== undefined) {
                const dx = player.targetX - player.x;
                const dy = player.targetY - player.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance > 2) {
                    const speed = 2;
                    player.x += (dx / distance) * speed;
                    player.y += (dy / distance) * speed;
                } else {
                    player.x = player.targetX;
                    player.y = player.targetY;
                }
            }
        });
        
        // Проверка подбора предметов
        if (currentPlayer) {
            this.checkItemPickup(currentPlayer);
        }
        
        // Удаление истекших чат-пузырей
        this.chatBubbles.forEach((bubble, playerId) => {
            if (now - bubble.timestamp > bubble.duration) {
                this.chatBubbles.delete(playerId);
            }
        });
        
        // Обновление позиции в UI
        if (currentPlayer) {
            document.getElementById('position').textContent = 
                `${Math.floor(currentPlayer.x)}, ${Math.floor(currentPlayer.y)}`;
        }
        
        // Обновление голосового чата (proximity volume)
        if (this.voiceChat) {
            this.voiceChat.update();
        }
    }
    
    checkItemPickup(player) {
        this.items.forEach((item, itemId) => {
            const dx = player.x - item.x;
            const dy = player.y - item.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < 32) { // Радиус подбора
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({
                        type: 'pickup_item',
                        itemId: itemId
                    }));
                }
            }
        });
    }
    
    render() {
        // Очистка канваса
        this.ctx.fillStyle = '#27ae60';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Сохранение состояния для камеры
        this.ctx.save();
        this.ctx.translate(-this.camera.x, -this.camera.y);
        
        // Рисование сетки комнаты
        this.drawGrid();
        
        // Рисование предметов на карте
        this.items.forEach(item => {
            this.drawItem(item);
        });
        
        // Рисование игроков
        this.players.forEach(player => {
            this.drawPlayer(player);
        });
        
        // Рисование чат-пузырей
        this.chatBubbles.forEach((bubble, playerId) => {
            const player = this.players.get(playerId);
            if (player) {
                this.drawChatBubble(player, bubble);
            }
        });
        
        // Восстановление состояния
        this.ctx.restore();
        
        // UI поверх всего (без смещения камеры)
        this.drawUI();
        
        // Инвентарь
        if (this.inventoryOpen) {
            this.drawInventory();
        }
    }
    
    drawGrid() {
        this.ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        this.ctx.lineWidth = 1;
        
        const startX = Math.floor(this.camera.x / this.tileSize) * this.tileSize;
        const startY = Math.floor(this.camera.y / this.tileSize) * this.tileSize;
        const endX = startX + this.canvas.width + this.tileSize;
        const endY = startY + this.canvas.height + this.tileSize;
        
        for (let x = startX; x <= endX; x += this.tileSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, startY);
            this.ctx.lineTo(x, endY);
            this.ctx.stroke();
        }
        
        for (let y = startY; y <= endY; y += this.tileSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(startX, y);
            this.ctx.lineTo(endX, y);
            this.ctx.stroke();
        }
    }
    
    drawItem(item) {
        const x = item.x;
        const y = item.y;
        
        // Пульсирующий эффект
        const pulse = Math.sin(Date.now() / 300) * 2;
        
        // Тень
        this.ctx.fillStyle = 'rgba(0,0,0,0.3)';
        this.ctx.beginPath();
        this.ctx.ellipse(x + 16, y + 28, 12, 4, 0, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Предмет
        this.ctx.fillStyle = this.itemColors[item.slot] || '#95a5a6';
        this.ctx.fillRect(x + 8, y + 8 + pulse, 16, 16);
        
        // Обводка
        this.ctx.strokeStyle = 'white';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x + 8, y + 8 + pulse, 16, 16);
        
        // Название предмета
        this.ctx.fillStyle = 'white';
        this.ctx.font = 'bold 10px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(item.name, x + 16, y + 40);
    }
    
    drawUI() {
        // Подсказка по управлению
        this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
        this.ctx.fillRect(10, this.canvas.height - 80, 320, 70);
        
        this.ctx.fillStyle = 'white';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText('WASD - движение', 20, this.canvas.height - 60);
        this.ctx.fillText('ПКМ/СКМ - двигать камеру', 20, this.canvas.height - 45);
        this.ctx.fillText('C - центрировать | I - инвентарь', 20, this.canvas.height - 30);
        this.ctx.fillText('Enter - чат', 20, this.canvas.height - 15);
        
        // Счетчик предметов
        this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
        this.ctx.fillRect(this.canvas.width - 200, 10, 190, 50);
        this.ctx.fillStyle = 'white';
        this.ctx.textAlign = 'right';
        this.ctx.fillText(`Предметов на карте: ${this.items.size}`, this.canvas.width - 20, 30);
        this.ctx.fillText(`В инвентаре: ${this.inventory.length}`, this.canvas.width - 20, 50);
    }
    
    drawInventory() {
        const width = 600;
        const height = 500;
        const x = (this.canvas.width - width) / 2;
        const y = (this.canvas.height - height) / 2;
        
        // Фон
        this.ctx.fillStyle = 'rgba(0,0,0,0.9)';
        this.ctx.fillRect(x, y, width, height);
        
        // Рамка
        this.ctx.strokeStyle = '#1abc9c';
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(x, y, width, height);
        
        // Заголовок
        this.ctx.fillStyle = '#1abc9c';
        this.ctx.font = 'bold 24px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('ИНВЕНТАРЬ', x + width / 2, y + 40);
        
        // Подсказка
        this.ctx.fillStyle = '#95a5a6';
        this.ctx.font = '14px Arial';
        this.ctx.fillText('Нажмите I или ESC для закрытия', x + width / 2, y + 65);
        
        // Экипированные предметы
        this.ctx.fillStyle = 'white';
        this.ctx.font = 'bold 16px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText('ЭКИПИРОВАНО:', x + 20, y + 100);
        
        const slots = ['head', 'body', 'legs'];
        const slotNames = { head: 'Голова', body: 'Тело', legs: 'Ноги' };
        
        slots.forEach((slot, index) => {
            const slotX = x + 20 + (index * 180);
            const slotY = y + 120;
            
            // Слот
            this.ctx.fillStyle = 'rgba(255,255,255,0.1)';
            this.ctx.fillRect(slotX, slotY, 160, 80);
            this.ctx.strokeStyle = this.itemColors[slot];
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(slotX, slotY, 160, 80);
            
            // Название слота
            this.ctx.fillStyle = '#95a5a6';
            this.ctx.font = '12px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(slotNames[slot], slotX + 80, slotY + 15);
            
            // Экипированный предмет
            const equippedId = this.equippedItems[slot];
            const equippedItem = this.inventory.find(item => item.id === equippedId);
            
            if (equippedItem) {
                // Иконка предмета
                this.ctx.fillStyle = this.itemColors[slot];
                this.ctx.fillRect(slotX + 60, slotY + 25, 40, 40);
                
                // Название
                this.ctx.fillStyle = 'white';
                this.ctx.font = 'bold 12px Arial';
                this.ctx.fillText(equippedItem.name, slotX + 80, slotY + 72);
                
                // Кнопка "Снять"
                if (this.isMouseOverButton(slotX + 10, slotY + 55, 140, 20)) {
                    this.ctx.fillStyle = '#e74c3c';
                    this.ctx.fillRect(slotX + 10, slotY + 55, 140, 20);
                    this.ctx.fillStyle = 'white';
                    this.ctx.font = '10px Arial';
                    this.ctx.fillText('Снять (клик)', slotX + 80, slotY + 68);
                    
                    // Обработка клика
                    this.canvas.style.cursor = 'pointer';
                    this.canvas.onclick = () => {
                        this.unequipItem(slot);
                        this.canvas.onclick = null;
                    };
                }
            } else {
                this.ctx.fillStyle = '#7f8c8d';
                this.ctx.font = '12px Arial';
                this.ctx.fillText('Пусто', slotX + 80, slotY + 50);
            }
        });
        
        // Инвентарь
        this.ctx.fillStyle = 'white';
        this.ctx.font = 'bold 16px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText('ИНВЕНТАРЬ:', x + 20, y + 230);
        
        // Предметы в инвентаре
        const startY = y + 250;
        const itemsPerRow = 5;
        const itemSize = 100;
        const padding = 10;
        
        if (this.inventory.length === 0) {
            this.ctx.fillStyle = '#7f8c8d';
            this.ctx.font = '14px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('Инвентарь пуст. Подбирайте предметы на карте!', x + width / 2, startY + 50);
        } else {
            this.inventory.forEach((item, index) => {
                const col = index % itemsPerRow;
                const row = Math.floor(index / itemsPerRow);
                const itemX = x + 20 + (col * (itemSize + padding));
                const itemY = startY + (row * (itemSize + padding));
                
                // Проверка видимости
                if (itemY + itemSize > y + height - 20) return;
                
                // Фон предмета
                this.ctx.fillStyle = 'rgba(255,255,255,0.1)';
                this.ctx.fillRect(itemX, itemY, itemSize, itemSize);
                
                // Рамка
                const isEquipped = this.equippedItems[item.slot] === item.id;
                this.ctx.strokeStyle = isEquipped ? '#f39c12' : this.itemColors[item.slot];
                this.ctx.lineWidth = isEquipped ? 3 : 2;
                this.ctx.strokeRect(itemX, itemY, itemSize, itemSize);
                
                // Иконка
                this.ctx.fillStyle = this.itemColors[item.slot];
                this.ctx.fillRect(itemX + 30, itemY + 20, 40, 40);
                
                // Название
                this.ctx.fillStyle = 'white';
                this.ctx.font = 'bold 11px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.fillText(item.name, itemX + 50, itemY + 75);
                
                // Статус
                if (isEquipped) {
                    this.ctx.fillStyle = '#f39c12';
                    this.ctx.font = '9px Arial';
                    this.ctx.fillText('НАДЕТО', itemX + 50, itemY + 88);
                } else {
                    // Кнопка "Надеть"
                    if (this.isMouseOverButton(itemX + 10, itemY + 80, 80, 15)) {
                        this.ctx.fillStyle = '#2ecc71';
                        this.ctx.fillRect(itemX + 10, itemY + 80, 80, 15);
                        this.ctx.fillStyle = 'white';
                        this.ctx.font = '9px Arial';
                        this.ctx.fillText('Надеть', itemX + 50, itemY + 90);
                        
                        this.canvas.style.cursor = 'pointer';
                        this.canvas.onclick = () => {
                            this.equipItem(item);
                            this.canvas.onclick = null;
                        };
                    }
                }
            });
        }
    }
    
    isMouseOverButton(x, y, width, height) {
        // Простая проверка (можно улучшить с реальными координатами мыши)
        return false; // Пока отключено, нужно добавить отслеживание мыши
    }
    
    drawPlayer(player) {
        const x = player.x;
        const y = player.y;
        
        // Индикация говорящего игрока
        if (player.isSpeaking) {
            this.ctx.strokeStyle = '#2ecc71';
            this.ctx.lineWidth = 3;
            this.ctx.beginPath();
            this.ctx.arc(x + 16, y + 16, 20, 0, Math.PI * 2);
            this.ctx.stroke();
        }
        
        // Основной спрайт игрока
        this.ctx.fillStyle = this.sprites.player.color;
        this.ctx.fillRect(x + 4, y, this.sprites.player.width, this.sprites.player.height);
        
        // Экипировка
        if (player.outfit) {
            if (player.outfit.head) {
                this.ctx.fillStyle = this.sprites.head.color;
                this.ctx.fillRect(x + 4, y - 2, this.sprites.head.width, this.sprites.head.height);
            }
            
            if (player.outfit.body) {
                this.ctx.fillStyle = this.sprites.body.color;
                this.ctx.fillRect(x + 4, y + 8, this.sprites.body.width, this.sprites.body.height);
            }
            
            if (player.outfit.legs) {
                this.ctx.fillStyle = this.sprites.legs.color;
                this.ctx.fillRect(x + 4, y + 24, this.sprites.legs.width, this.sprites.legs.height);
            }
        }
        
        // Имя игрока
        this.ctx.fillStyle = 'white';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(player.username, x + 16, y - 5);
        
        // Иконка микрофона для игроков с включенным голосом
        if (player.voiceEnabled) {
            this.ctx.fillStyle = player.isSpeaking ? '#2ecc71' : '#95a5a6';
            this.ctx.font = '10px Arial';
            this.ctx.fillText('🎤', x + 28, y - 5);
        }
        
        // Выделение текущего игрока
        if (player.id === this.playerId) {
            this.ctx.strokeStyle = '#f1c40f';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x + 2, y - 2, this.sprites.player.width + 4, this.sprites.player.height + 4);
        }
    }
    
    drawChatBubble(player, bubble) {
        const x = player.x + 16;
        const y = player.y - 20;
        
        // Измерение текста
        this.ctx.font = '12px Arial';
        const textWidth = this.ctx.measureText(bubble.text).width;
        const bubbleWidth = textWidth + 16;
        const bubbleHeight = 20;
        
        // Фон пузыря
        this.ctx.fillStyle = 'rgba(255,255,255,0.9)';
        this.ctx.fillRect(x - bubbleWidth/2, y - bubbleHeight, bubbleWidth, bubbleHeight);
        
        // Рамка пузыря
        this.ctx.strokeStyle = '#34495e';
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(x - bubbleWidth/2, y - bubbleHeight, bubbleWidth, bubbleHeight);
        
        // Текст
        this.ctx.fillStyle = '#2c3e50';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(bubble.text, x, y - 6);
    }
}

// Запуск игры
let game;
window.addEventListener('load', () => {
    game = new Game();
    window.game = game; // Глобальный доступ для кнопок
});