class Player {
    constructor(id, username, ws) {
        this.id = id;
        this.username = username;
        this.ws = ws;
        this.x = 0;
        this.y = 0;
        this.direction = 'down'; // up, down, left, right
        this.roomId = null;
        this.outfit = {
            head: null,
            body: null,
            legs: null
        };
        this.inventory = []; // Массив предметов
        this.equippedItems = { head: null, body: null, legs: null }; // ID экипированных предметов
        this.voiceEnabled = false; // Голосовой чат включен
        this.lastChatTime = 0;
        this.createdAt = Date.now();
    }
    
    setPosition(x, y) {
        this.x = x;
        this.y = y;
    }
    
    setDirection(direction) {
        if (['up', 'down', 'left', 'right'].includes(direction)) {
            this.direction = direction;
        }
    }
    
    equipItem(slot, itemId) {
        if (['head', 'body', 'legs'].includes(slot)) {
            this.outfit[slot] = itemId;
            this.equippedItems[slot] = itemId;
        }
    }
    
    unequipItem(slot) {
        if (['head', 'body', 'legs'].includes(slot)) {
            this.outfit[slot] = null;
            this.equippedItems[slot] = null;
        }
    }
    
    addToInventory(item) {
        this.inventory.push(item);
    }
    
    removeFromInventory(itemId) {
        const index = this.inventory.findIndex(item => item.id === itemId);
        if (index !== -1) {
            this.inventory.splice(index, 1);
            return true;
        }
        return false;
    }
    
    hasItem(itemId) {
        return this.inventory.some(item => item.id === itemId);
    }
    
    toJSON() {
        return {
            id: this.id,
            username: this.username,
            x: this.x,
            y: this.y,
            direction: this.direction,
            outfit: { ...this.outfit },
            roomId: this.roomId,
            voiceEnabled: this.voiceEnabled
        };
    }
    
    toFullJSON() {
        return {
            ...this.toJSON(),
            inventory: this.inventory,
            equippedItems: this.equippedItems,
            createdAt: this.createdAt
        };
    }
}

module.exports = Player;