// Скрипт для назначения администратора
const fs = require('fs');
const path = require('path');

const username = process.argv[2];

if (!username) {
    console.log('Использование: node make-admin.js <username>');
    console.log('Пример: node make-admin.js supminer');
    process.exit(1);
}

const usersFile = path.join(__dirname, 'server', 'data', 'users.json');

try {
    const data = fs.readFileSync(usersFile, 'utf8');
    const users = JSON.parse(data);
    
    const usernameLower = username.toLowerCase();
    
    if (!users[usernameLower]) {
        console.error(`❌ Пользователь "${username}" не найден`);
        process.exit(1);
    }
    
    users[usernameLower].isAdmin = true;
    users[usernameLower].isBanned = false;
    
    // Добавляем недостающие поля если их нет
    if (!users[usernameLower].inventory) {
        users[usernameLower].inventory = [];
    }
    if (!users[usernameLower].equippedItems) {
        users[usernameLower].equippedItems = { head: null, body: null, legs: null };
    }
    
    fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
    
    console.log(`✅ Пользователь "${users[usernameLower].username}" теперь администратор!`);
    console.log('');
    console.log('Пользователь должен перезайти в игру для применения изменений.');
    
} catch (error) {
    console.error('❌ Ошибка:', error.message);
    process.exit(1);
}
