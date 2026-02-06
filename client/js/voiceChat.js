class VoiceChat {
    constructor(game) {
        this.game = game;
        this.localStream = null;
        this.peerConnections = new Map();
        this.audioElements = new Map();
        this.isMuted = true;
        this.isEnabled = false;
        this.proximityRadius = 300;
        this.pendingCandidates = new Map(); // Для хранения ICE кандидатов
        
        console.log('VoiceChat инициализирован');
    }
    
    async toggleVoiceChat() {
        console.log('toggleVoiceChat вызван, текущее состояние:', this.isEnabled);
        
        if (!this.isEnabled) {
            await this.enableVoiceChat();
        } else {
            this.disableVoiceChat();
        }
    }
    
    async enableVoiceChat() {
        try {
            console.log('Запрос доступа к микрофону...');
            
            this.localStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    sampleRate: 48000
                }
            });
            
            console.log('✓ Доступ к микрофону получен');
            
            this.isEnabled = true;
            this.isMuted = false;
            
            // Обновление UI
            const voiceBtn = document.getElementById('voiceToggle');
            const muteBtn = document.getElementById('muteToggle');
            
            if (voiceBtn) {
                voiceBtn.textContent = '🎤 Выключить голос';
                voiceBtn.style.background = '#e74c3c';
            }
            
            if (muteBtn) {
                muteBtn.style.display = 'inline-block';
                muteBtn.textContent = '🔊 Мут';
                muteBtn.style.background = '#f39c12';
            }
            
            // Уведомление сервера
            if (this.game.ws && this.game.ws.readyState === WebSocket.OPEN) {
                this.game.ws.send(JSON.stringify({
                    type: 'voice_enabled',
                    enabled: true
                }));
                console.log('Отправлено уведомление серверу о включении голоса');
            }
            
            // Создание соединений с другими игроками
            setTimeout(() => {
                this.game.players.forEach((player, playerId) => {
                    if (playerId !== this.game.playerId && player.voiceEnabled) {
                        console.log('Создание соединения с игроком:', player.username);
                        this.createPeerConnection(playerId, true);
                    }
                });
            }, 1000);
            
        } catch (error) {
            console.error('Ошибка доступа к микрофону:', error);
            alert('Не удалось получить доступ к микрофону.\n\nПроверьте:\n1. Разрешения браузера\n2. Подключен ли микрофон\n3. Используется ли HTTPS (для продакшна)');
        }
    }
    
    disableVoiceChat() {
        console.log('Отключение голосового чата...');
        
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                track.stop();
                console.log('Трек остановлен:', track.kind);
            });
            this.localStream = null;
        }
        
        this.peerConnections.forEach((pc, playerId) => {
            pc.close();
            console.log('Соединение закрыто с:', playerId);
        });
        this.peerConnections.clear();
        
        this.audioElements.forEach((audio, playerId) => {
            audio.pause();
            audio.srcObject = null;
            audio.remove();
        });
        this.audioElements.clear();
        
        this.pendingCandidates.clear();
        
        this.isEnabled = false;
        this.isMuted = true;
        
        const voiceBtn = document.getElementById('voiceToggle');
        const muteBtn = document.getElementById('muteToggle');
        
        if (voiceBtn) {
            voiceBtn.textContent = '🎤 Включить голос';
            voiceBtn.style.background = '#2ecc71';
        }
        
        if (muteBtn) {
            muteBtn.style.display = 'none';
        }
        
        if (this.game.ws && this.game.ws.readyState === WebSocket.OPEN) {
            this.game.ws.send(JSON.stringify({
                type: 'voice_enabled',
                enabled: false
            }));
        }
        
        console.log('✓ Голосовой чат выключен');
    }
    
    toggleMute() {
        if (!this.localStream) return;
        
        this.isMuted = !this.isMuted;
        
        this.localStream.getAudioTracks().forEach(track => {
            track.enabled = !this.isMuted;
        });
        
        const muteBtn = document.getElementById('muteToggle');
        if (muteBtn) {
            if (this.isMuted) {
                muteBtn.textContent = '🔇 Анмут';
                muteBtn.style.background = '#e74c3c';
            } else {
                muteBtn.textContent = '🔊 Мут';
                muteBtn.style.background = '#f39c12';
            }
        }
        
        console.log(this.isMuted ? '✓ Микрофон выключен' : '✓ Микрофон включен');
    }
    
    async createPeerConnection(playerId, isInitiator = false) {
        if (this.peerConnections.has(playerId)) {
            console.log('Соединение с', playerId, 'уже существует');
            return;
        }
        
        console.log('Создание peer connection с', playerId, 'initiator:', isInitiator);
        
        const configuration = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' }
            ]
        };
        
        const pc = new RTCPeerConnection(configuration);
        this.peerConnections.set(playerId, pc);
        
        // Добавление локального потока
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                pc.addTrack(track, this.localStream);
                console.log('Добавлен локальный трек:', track.kind);
            });
        }
        
        // Обработка входящего потока
        pc.ontrack = (event) => {
            console.log('✓ Получен удаленный трек от', playerId);
            
            let audio = this.audioElements.get(playerId);
            if (!audio) {
                audio = new Audio();
                audio.autoplay = true;
                this.audioElements.set(playerId, audio);
            }
            
            audio.srcObject = event.streams[0];
            
            // Попытка воспроизведения
            audio.play().then(() => {
                console.log('✓ Аудио воспроизводится от', playerId);
            }).catch(err => {
                console.error('Ошибка воспроизведения аудио:', err);
            });
            
            this.updateProximityVolume(playerId);
        };
        
        // ICE кандидаты
        pc.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('Отправка ICE кандидата для', playerId);
                this.game.ws.send(JSON.stringify({
                    type: 'voice_ice_candidate',
                    targetPlayerId: playerId,
                    candidate: event.candidate.toJSON()
                }));
            }
        };
        
        // Состояние соединения
        pc.onconnectionstatechange = () => {
            console.log('Состояние соединения с', playerId, ':', pc.connectionState);
        };
        
        pc.oniceconnectionstatechange = () => {
            console.log('ICE состояние с', playerId, ':', pc.iceConnectionState);
        };
        
        // Если мы инициаторы, создаем оффер
        if (isInitiator) {
            try {
                const offer = await pc.createOffer({
                    offerToReceiveAudio: true
                });
                await pc.setLocalDescription(offer);
                
                console.log('Отправка оффера для', playerId);
                this.game.ws.send(JSON.stringify({
                    type: 'voice_offer',
                    targetPlayerId: playerId,
                    offer: {
                        type: offer.type,
                        sdp: offer.sdp
                    }
                }));
            } catch (error) {
                console.error('Ошибка создания оффера:', error);
            }
        }
    }
    
    async handleVoiceOffer(fromPlayerId, offer) {
        if (!this.isEnabled) {
            console.log('Голосовой чат выключен, игнорируем оффер от', fromPlayerId);
            return;
        }
        
        console.log('Получен оффер от', fromPlayerId);
        
        // Создаем соединение если его нет
        if (!this.peerConnections.has(fromPlayerId)) {
            await this.createPeerConnection(fromPlayerId, false);
        }
        
        const pc = this.peerConnections.get(fromPlayerId);
        
        try {
            await pc.setRemoteDescription(new RTCSessionDescription(offer));
            console.log('Remote description установлен для', fromPlayerId);
            
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            
            console.log('Отправка ответа для', fromPlayerId);
            this.game.ws.send(JSON.stringify({
                type: 'voice_answer',
                targetPlayerId: fromPlayerId,
                answer: {
                    type: answer.type,
                    sdp: answer.sdp
                }
            }));
            
            // Добавляем отложенные ICE кандидаты
            const pending = this.pendingCandidates.get(fromPlayerId);
            if (pending) {
                for (const candidate of pending) {
                    await pc.addIceCandidate(new RTCIceCandidate(candidate));
                }
                this.pendingCandidates.delete(fromPlayerId);
                console.log('Добавлены отложенные ICE кандидаты для', fromPlayerId);
            }
        } catch (error) {
            console.error('Ошибка обработки оффера:', error);
        }
    }
    
    async handleVoiceAnswer(fromPlayerId, answer) {
        console.log('Получен ответ от', fromPlayerId);
        
        const pc = this.peerConnections.get(fromPlayerId);
        if (!pc) {
            console.error('Нет peer connection для', fromPlayerId);
            return;
        }
        
        try {
            await pc.setRemoteDescription(new RTCSessionDescription(answer));
            console.log('Remote description установлен для', fromPlayerId);
            
            // Добавляем отложенные ICE кандидаты
            const pending = this.pendingCandidates.get(fromPlayerId);
            if (pending) {
                for (const candidate of pending) {
                    await pc.addIceCandidate(new RTCIceCandidate(candidate));
                }
                this.pendingCandidates.delete(fromPlayerId);
                console.log('Добавлены отложенные ICE кандидаты для', fromPlayerId);
            }
        } catch (error) {
            console.error('Ошибка обработки ответа:', error);
        }
    }
    
    async handleIceCandidate(fromPlayerId, candidate) {
        const pc = this.peerConnections.get(fromPlayerId);
        
        if (!pc) {
            console.log('Peer connection еще не создан, откладываем кандидат');
            if (!this.pendingCandidates.has(fromPlayerId)) {
                this.pendingCandidates.set(fromPlayerId, []);
            }
            this.pendingCandidates.get(fromPlayerId).push(candidate);
            return;
        }
        
        if (!pc.remoteDescription) {
            console.log('Remote description еще не установлен, откладываем кандидат');
            if (!this.pendingCandidates.has(fromPlayerId)) {
                this.pendingCandidates.set(fromPlayerId, []);
            }
            this.pendingCandidates.get(fromPlayerId).push(candidate);
            return;
        }
        
        try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
            console.log('ICE кандидат добавлен для', fromPlayerId);
        } catch (error) {
            console.error('Ошибка добавления ICE кандидата:', error);
        }
    }
    
    handlePlayerLeft(playerId) {
        console.log('Игрок покинул игру:', playerId);
        
        const pc = this.peerConnections.get(playerId);
        if (pc) {
            pc.close();
            this.peerConnections.delete(playerId);
        }
        
        const audio = this.audioElements.get(playerId);
        if (audio) {
            audio.pause();
            audio.srcObject = null;
            audio.remove();
            this.audioElements.delete(playerId);
        }
        
        this.pendingCandidates.delete(playerId);
    }
    
    handlePlayerJoined(playerId, voiceEnabled) {
        console.log('Игрок присоединился:', playerId, 'voice:', voiceEnabled);
        
        if (this.isEnabled && voiceEnabled) {
            setTimeout(() => {
                this.createPeerConnection(playerId, true);
            }, 500);
        }
    }
    
    updateProximityVolume(playerId) {
        const audio = this.audioElements.get(playerId);
        if (!audio) return;
        
        const player = this.game.players.get(playerId);
        const currentPlayer = this.game.players.get(this.game.playerId);
        
        if (!player || !currentPlayer) return;
        
        const dx = player.x - currentPlayer.x;
        const dy = player.y - currentPlayer.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        let volume = 0;
        
        if (distance <= this.proximityRadius) {
            volume = 1 - (distance / this.proximityRadius);
            volume = Math.max(0, Math.min(1, volume));
        }
        
        audio.volume = volume;
        
        if (player) {
            player.isSpeaking = volume > 0 && !this.isMuted;
        }
    }
    
    update() {
        if (!this.isEnabled) return;
        
        this.audioElements.forEach((audio, playerId) => {
            this.updateProximityVolume(playerId);
        });
    }
}

window.VoiceChat = VoiceChat;