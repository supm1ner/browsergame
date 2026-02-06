// Скрипт для проверки доступности портов
const net = require('net');

const ports = [
    { port: 3000, name: 'HTTP сервер' },
    { port: 8080, name: 'WebSocket сервер' }
];

console.log('🔍 Проверка портов...\n');

function checkPort(port, name) {
    return new Promise((resolve) => {
        const server = net.createServer();
        
        server.once('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                console.log(`✓ Порт ${port} (${name}): ЗАНЯТ (сервер работает)`);
                resolve(true);
            } else {
                console.log(`✗ Порт ${port} (${name}): ОШИБКА - ${err.message}`);
                resolve(false);
            }
        });
        
        server.once('listening', () => {
            server.close();
            console.log(`⚠ Порт ${port} (${name}): СВОБОДЕН (сервер НЕ запущен)`);
            resolve(false);
        });
        
        server.listen(port);
    });
}

async function checkAll() {
    const results = [];
    
    for (const { port, name } of ports) {
        const isRunning = await checkPort(port, name);
        results.push({ port, name, isRunning });
    }
    
    console.log('\n📊 Результаты:');
    console.log('═'.repeat(50));
    
    const allRunning = results.every(r => r.isRunning);
    
    if (allRunning) {
        console.log('✓ Все сервисы запущены и работают!');
        console.log('\n📍 Адреса для подключения:');
        console.log(`   Локально: http://localhost:3000`);
        console.log(`   WebSocket: ws://localhost:8080`);
    } else {
        console.log('✗ Некоторые сервисы не запущены');
        console.log('\n💡 Запустите сервер командой: npm start');
    }
    
    console.log('\n🌐 Для доступа из интернета:');
    console.log('   1. Откройте порты 3000 и 8080 на роутере');
    console.log('   2. Узнайте внешний IP: https://whatismyipaddress.com/');
    console.log('   3. Дайте друзьям адрес: http://ВАШ_IP:3000');
}

checkAll().catch(console.error);