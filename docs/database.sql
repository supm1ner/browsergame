-- Схема базы данных для социальной многопользовательской игры

-- Пользователи
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    is_banned BOOLEAN DEFAULT false,
    ban_reason TEXT,
    ban_expires_at TIMESTAMP
);

-- Персонажи игроков
CREATE TABLE characters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    x INTEGER DEFAULT 0,
    y INTEGER DEFAULT 0,
    direction VARCHAR(10) DEFAULT 'down',
    room_id VARCHAR(100) DEFAULT 'lobby',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT valid_direction CHECK (direction IN ('up', 'down', 'left', 'right'))
);

-- Типы предметов
CREATE TABLE item_types (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- 'wearable', 'furniture', 'consumable'
    wearable_slot VARCHAR(20), -- 'head', 'body', 'legs', 'accessory'
    sprite_sheet VARCHAR(255),
    sprite_index INTEGER,
    rarity VARCHAR(20) DEFAULT 'common', -- 'common', 'rare', 'epic', 'legendary'
    is_tradeable BOOLEAN DEFAULT true,
    max_stack INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Инвентарь игроков
CREATE TABLE inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    item_type_id VARCHAR(100) NOT NULL REFERENCES item_types(id),
    quantity INTEGER DEFAULT 1,
    acquired_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(character_id, item_type_id)
);

-- Экипированные предметы
CREATE TABLE equipped_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    slot VARCHAR(20) NOT NULL,
    item_type_id VARCHAR(100) NOT NULL REFERENCES item_types(id),
    equipped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(character_id, slot)
);

-- Комнаты
CREATE TABLE rooms (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    max_players INTEGER DEFAULT 50,
    tilemap_data JSONB, -- Данные тайловой карты
    is_public BOOLEAN DEFAULT true,
    owner_id UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Двери между комнатами
CREATE TABLE doors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_room_id VARCHAR(100) NOT NULL REFERENCES rooms(id),
    to_room_id VARCHAR(100) NOT NULL REFERENCES rooms(id),
    from_x INTEGER NOT NULL,
    from_y INTEGER NOT NULL,
    to_x INTEGER NOT NULL,
    to_y INTEGER NOT NULL,
    is_locked BOOLEAN DEFAULT false,
    required_item VARCHAR(100) REFERENCES item_types(id)
);

-- История чата (для модерации)
CREATE TABLE chat_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    character_id UUID NOT NULL REFERENCES characters(id),
    room_id VARCHAR(100) NOT NULL REFERENCES rooms(id),
    message TEXT NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_deleted BOOLEAN DEFAULT false,
    deleted_by UUID REFERENCES users(id),
    deleted_reason TEXT
);

-- Друзья
CREATE TABLE friendships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID NOT NULL REFERENCES users(id),
    addressee_id UUID NOT NULL REFERENCES users(id),
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'accepted', 'blocked'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(requester_id, addressee_id),
    CONSTRAINT no_self_friendship CHECK (requester_id != addressee_id)
);

-- Индексы для производительности
CREATE INDEX idx_characters_user_id ON characters(user_id);
CREATE INDEX idx_characters_room_id ON characters(room_id);
CREATE INDEX idx_inventory_character_id ON inventory(character_id);
CREATE INDEX idx_equipped_items_character_id ON equipped_items(character_id);
CREATE INDEX idx_chat_history_room_id ON chat_history(room_id);
CREATE INDEX idx_chat_history_sent_at ON chat_history(sent_at);
CREATE INDEX idx_friendships_requester ON friendships(requester_id);
CREATE INDEX idx_friendships_addressee ON friendships(addressee_id);

-- Триггеры для обновления updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_characters_updated_at BEFORE UPDATE ON characters
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Начальные данные

-- Базовые типы предметов
INSERT INTO item_types (id, name, description, category, wearable_slot, rarity) VALUES
('basic_hat', 'Базовая шапка', 'Простая шапка для новичков', 'wearable', 'head', 'common'),
('basic_shirt', 'Базовая рубашка', 'Простая рубашка для новичков', 'wearable', 'body', 'common'),
('basic_pants', 'Базовые штаны', 'Простые штаны для новичков', 'wearable', 'legs', 'common'),
('cool_hat', 'Крутая шапка', 'Стильная шапка', 'wearable', 'head', 'rare'),
('fancy_shirt', 'Модная рубашка', 'Элегантная рубашка', 'wearable', 'body', 'rare'),
('designer_pants', 'Дизайнерские штаны', 'Эксклюзивные штаны', 'wearable', 'legs', 'epic');

-- Комната по умолчанию
INSERT INTO rooms (id, name, description, max_players, is_public) VALUES
('lobby', 'Лобби', 'Главная комната для встреч игроков', 50, true),
('park', 'Парк', 'Зеленый парк для прогулок', 30, true),
('cafe', 'Кафе', 'Уютное кафе для общения', 20, true);

-- Двери между комнатами
INSERT INTO doors (from_room_id, to_room_id, from_x, to_x, from_y, to_y) VALUES
('lobby', 'park', 400, 32, 300, 32),
('park', 'lobby', 32, 400, 32, 300),
('lobby', 'cafe', 600, 32, 200, 32),
('cafe', 'lobby', 32, 600, 32, 200);

-- Функции для работы с инвентарем
CREATE OR REPLACE FUNCTION add_item_to_inventory(
    p_character_id UUID,
    p_item_type_id VARCHAR(100),
    p_quantity INTEGER DEFAULT 1
)
RETURNS BOOLEAN AS $$
DECLARE
    current_quantity INTEGER;
    max_stack INTEGER;
BEGIN
    -- Получаем максимальный размер стека для предмета
    SELECT max_stack INTO max_stack 
    FROM item_types 
    WHERE id = p_item_type_id;
    
    -- Проверяем текущее количество в инвентаре
    SELECT quantity INTO current_quantity
    FROM inventory
    WHERE character_id = p_character_id AND item_type_id = p_item_type_id;
    
    IF current_quantity IS NULL THEN
        -- Предмета нет в инвентаре, добавляем новую запись
        INSERT INTO inventory (character_id, item_type_id, quantity)
        VALUES (p_character_id, p_item_type_id, p_quantity);
    ELSE
        -- Предмет уже есть, обновляем количество
        IF current_quantity + p_quantity <= max_stack THEN
            UPDATE inventory 
            SET quantity = current_quantity + p_quantity
            WHERE character_id = p_character_id AND item_type_id = p_item_type_id;
        ELSE
            RETURN FALSE; -- Превышен максимальный размер стека
        END IF;
    END IF;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Функция для экипировки предмета
CREATE OR REPLACE FUNCTION equip_item(
    p_character_id UUID,
    p_item_type_id VARCHAR(100)
)
RETURNS BOOLEAN AS $$
DECLARE
    item_slot VARCHAR(20);
    has_item BOOLEAN;
BEGIN
    -- Проверяем, есть ли предмет в инвентаре
    SELECT EXISTS(
        SELECT 1 FROM inventory 
        WHERE character_id = p_character_id 
        AND item_type_id = p_item_type_id 
        AND quantity > 0
    ) INTO has_item;
    
    IF NOT has_item THEN
        RETURN FALSE;
    END IF;
    
    -- Получаем слот для экипировки
    SELECT wearable_slot INTO item_slot
    FROM item_types
    WHERE id = p_item_type_id;
    
    IF item_slot IS NULL THEN
        RETURN FALSE; -- Предмет нельзя экипировать
    END IF;
    
    -- Снимаем текущий предмет в этом слоте (если есть)
    DELETE FROM equipped_items
    WHERE character_id = p_character_id AND slot = item_slot;
    
    -- Экипируем новый предмет
    INSERT INTO equipped_items (character_id, slot, item_type_id)
    VALUES (p_character_id, item_slot, p_item_type_id);
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;