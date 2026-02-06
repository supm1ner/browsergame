class Room {
    constructor(id, name) {
        this.id = id;
        this.name = name;
        this.players = new Map(); // playerId -> Player
        this.items = new Map(); // itemId -> Item
        this.maxPlayers = 50;
        this.createdAt = Date.now();
    }
    
    addPlayer(player) {
        if (this.players.size >= this.maxPlayers) {
            throw new Error('Комната переполнена');
        }
        
        this.players.set(player.id, player);
        player.roomId = this.id;
        
        console.log(`Игрок ${player.username} добавлен в комнату ${this.name} (${this.players.size}/${this.maxPlayers})`);
    }
    
    removePlayer(playerId) {
        const player = this.players.get(playerId);
        if (player) {
            this.players.delete(playerId);
            player.roomId = null;
            
            console.log(`Игрок ${player.username} покинул комнату ${this.name} (${this.players.size}/${this.maxPlayers})`);
        }
    }
    
    getPlayer(playerId) {
        return this.players.get(playerId);
    }
    
    getAllPlayers() {
        return Array.from(this.players.values());
    }
    
    getPlayerCount() {
        return this.players.size;
    }
    
    isFull() {
        return this.players.size >= this.maxPlayers;
    }
    
    isEmpty() {
        return this.players.size === 0;
    }
    
    toJSON() {
        return {
            id: this.id,
            name: this.name,
            playerCount: this.players.size,
            maxPlayers: this.maxPlayers,
            itemCount: this.items.size,
            isFull: this.isFull()
        };
    }
}

module.exports = Room;