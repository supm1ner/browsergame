const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class AuthManager {
    constructor() {
        this.usersFile = path.join(__dirname, 'data', 'users.json');
        this.users = this.loadUsers();
    }
    
    loadUsers() {
        try {
            // Создаем папку data если её нет
            const dataDir = path.join(__dirname, 'data');
            if (!fs.existsSync(dataDir)) {
                fs.mkdirSync(dataDir, { recursive: true });
            }
            
            // Загружаем пользователей
            if (fs.existsSync(this.usersFile)) {
                const data = fs.readFileSync(this.usersFile, 'utf8');
                return JSON.parse(data);
            }
            return {};
        } catch (error) {
            console.error('Ошибка загрузки пользователей:', error);
            return {};
        }
    }
    
    saveUsers() {
        try {
            fs.writeFileSync(this.usersFile, JSON.stringify(this.users, null, 2));
        } catch (error) {
            console.error('Ошибка сохранения пользователей:', error);
        }
    }
    
    hashPassword(password) {
        return crypto.createHash('sha256').update(password).digest('hex');
    }
    
    generateToken() {
        return crypto.randomBytes(32).toString('hex');
    }
    
    register(username, password) {
        // Валидация
        if (!username || !password) {
            return { success: false, error: 'Заполните все поля' };
        }
        
        if (username.length < 3 || username.length > 20) {
            return { success: false, error: 'Никнейм должен быть от 3 до 20 символов' };
        }
        
        if (password.length < 4) {
            return { success: false, error: 'Пароль должен быть минимум 4 символа' };
        }
        
        // Проверка на существование
        const usernameLower = username.toLowerCase();
        if (this.users[usernameLower]) {
            return { success: false, error: 'Пользователь с таким никнеймом уже существует' };
        }
        
        // Создание пользователя
        const token = this.generateToken();
        const passwordHash = this.hashPassword(password);
        
        // Первый пользователь становится админом
        const isFirstUser = Object.keys(this.users).length === 0;
        
        this.users[usernameLower] = {
            username: username,
            passwordHash: passwordHash,
            token: token,
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString(),
            outfit: {
                head: null,
                body: null,
                legs: null
            },
            inventory: [],
            equippedItems: { head: null, body: null, legs: null },
            isAdmin: isFirstUser,
            isBanned: false,
            banReason: null
        };
        
        this.saveUsers();
        
        console.log(`✓ Зарегистрирован новый пользователь: ${username}${isFirstUser ? ' (ADMIN)' : ''}`);
        
        return {
            success: true,
            token: token,
            username: username,
            isAdmin: isFirstUser
        };
    }
    
    login(username, password) {
        // Валидация
        if (!username || !password) {
            return { success: false, error: 'Заполните все поля' };
        }
        
        const usernameLower = username.toLowerCase();
        const user = this.users[usernameLower];
        
        if (!user) {
            return { success: false, error: 'Неверный никнейм или пароль' };
        }
        
        const passwordHash = this.hashPassword(password);
        
        if (user.passwordHash !== passwordHash) {
            return { success: false, error: 'Неверный никнейм или пароль' };
        }
        
        // Генерируем новый токен
        const token = this.generateToken();
        user.token = token;
        user.lastLogin = new Date().toISOString();
        
        this.saveUsers();
        
        console.log(`✓ Пользователь вошел: ${user.username}${user.isAdmin ? ' (ADMIN)' : ''}`);
        
        return {
            success: true,
            token: token,
            username: user.username,
            isAdmin: user.isAdmin || false
        };
    }
    
    verifyToken(token) {
        if (!token) return null;
        
        for (const usernameLower in this.users) {
            const user = this.users[usernameLower];
            if (user.token === token) {
                return {
                    username: user.username,
                    outfit: user.outfit,
                    inventory: user.inventory || [],
                    equippedItems: user.equippedItems || { head: null, body: null, legs: null },
                    isAdmin: user.isAdmin || false,
                    isBanned: user.isBanned || false
                };
            }
        }
        
        return null;
    }
    
    getUserData(username) {
        const usernameLower = username.toLowerCase();
        const user = this.users[usernameLower];
        
        if (!user) return null;
        
        return {
            username: user.username,
            outfit: user.outfit,
            inventory: user.inventory,
            createdAt: user.createdAt,
            lastLogin: user.lastLogin
        };
    }
    
    updateUserOutfit(username, outfit) {
        const usernameLower = username.toLowerCase();
        const user = this.users[usernameLower];
        
        if (!user) return false;
        
        user.outfit = { ...user.outfit, ...outfit };
        this.saveUsers();
        
        return true;
    }
    
    updateUserInventory(username, inventory) {
        const usernameLower = username.toLowerCase();
        const user = this.users[usernameLower];
        
        if (!user) return false;
        
        user.inventory = inventory;
        this.saveUsers();
        
        return true;
    }
    
    updateUserEquipment(username, outfit, equippedItems) {
        const usernameLower = username.toLowerCase();
        const user = this.users[usernameLower];
        
        if (!user) return false;
        
        user.outfit = outfit;
        user.equippedItems = equippedItems;
        this.saveUsers();
        
        return true;
    }
    
    getAllUsers() {
        return Object.keys(this.users).length;
    }
    
    getAllUsersData() {
        return Object.values(this.users).map(user => ({
            username: user.username,
            createdAt: user.createdAt,
            lastLogin: user.lastLogin,
            isAdmin: user.isAdmin || false,
            isBanned: user.isBanned || false,
            banReason: user.banReason
        }));
    }
    
    banUser(adminUsername, targetUsername, reason) {
        const admin = this.users[adminUsername.toLowerCase()];
        if (!admin || !admin.isAdmin) {
            return { success: false, error: 'Недостаточно прав' };
        }
        
        const target = this.users[targetUsername.toLowerCase()];
        if (!target) {
            return { success: false, error: 'Пользователь не найден' };
        }
        
        if (target.isAdmin) {
            return { success: false, error: 'Нельзя забанить администратора' };
        }
        
        target.isBanned = true;
        target.banReason = reason;
        this.saveUsers();
        
        console.log(`✓ ${adminUsername} забанил ${targetUsername}: ${reason}`);
        
        return { success: true };
    }
    
    unbanUser(adminUsername, targetUsername) {
        const admin = this.users[adminUsername.toLowerCase()];
        if (!admin || !admin.isAdmin) {
            return { success: false, error: 'Недостаточно прав' };
        }
        
        const target = this.users[targetUsername.toLowerCase()];
        if (!target) {
            return { success: false, error: 'Пользователь не найден' };
        }
        
        target.isBanned = false;
        target.banReason = null;
        this.saveUsers();
        
        console.log(`✓ ${adminUsername} разбанил ${targetUsername}`);
        
        return { success: true };
    }
    
    makeAdmin(adminUsername, targetUsername) {
        const admin = this.users[adminUsername.toLowerCase()];
        if (!admin || !admin.isAdmin) {
            return { success: false, error: 'Недостаточно прав' };
        }
        
        const target = this.users[targetUsername.toLowerCase()];
        if (!target) {
            return { success: false, error: 'Пользователь не найден' };
        }
        
        target.isAdmin = true;
        this.saveUsers();
        
        console.log(`✓ ${adminUsername} назначил ${targetUsername} администратором`);
        
        return { success: true };
    }
}

module.exports = AuthManager;