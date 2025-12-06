<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { io, Socket } from 'socket.io-client';

	interface Message {
		id: string;
		text: string;
		sender: 'user' | 'ai';
		timestamp: Date;
	}

	let messages: Message[] = $state([]);
	let socket: Socket | null = null;
	let isProcessing = $state(false);
	let isSpeaking = $state(false);
	let currentUtterance: SpeechSynthesisUtterance | null = null;
	let messagesContainer: HTMLDivElement;
	let inputText = $state('');
	let inputElement: HTMLInputElement;
	let currentStreamingMessageId = $state<string | null>(null);
	let streamingText = $state('');
	let speechQueue: string[] = [];
	let isProcessingSpeech = false;
	let selectedVoice: SpeechSynthesisVoice | null = null;
	let pendingText = '';

	onMount(() => {
		// 브라우저에서만 실행
		if (!browser) return;
		
		// 최고 품질의 영어 음성 선택
		const loadVoices = () => {
			if (!window.speechSynthesis) return;
			
			const voices = window.speechSynthesis.getVoices();
			// en-US 음성만 필터링 (가장 정확한 발음)
			const enVoices = voices.filter(voice => 
				voice.lang === 'en-US' || voice.lang.startsWith('en-US')
			);
			
			if (enVoices.length === 0) {
				// en-US가 없으면 en 음성 사용
				const enVoicesFallback = voices.filter(voice => 
					voice.lang.startsWith('en')
				);
				enVoices.push(...enVoicesFallback);
			}
			
			// 고품질 음성 우선순위 (구체적인 이름으로 매칭)
			const highQualityVoiceNames = [
				'Google US English', 'Google UK English Female',
				'Microsoft Zira', 'Microsoft David',
				'Amazon Polly', 'Amazon Ivy', 'Amazon Joanna',
				'Samantha', 'Alex', 'Victoria',
				'Enhanced', 'Premium', 'Neural'
			];
			
			// 1순위: 고품질 음성 이름 매칭
			selectedVoice = enVoices.find(voice => 
				highQualityVoiceNames.some(name => 
					voice.name.includes(name)
				)
			) || null;
			
			// 2순위: Google, Microsoft, Amazon 포함
			if (!selectedVoice) {
				selectedVoice = enVoices.find(voice => 
					voice.name.includes('Google') || 
					voice.name.includes('Microsoft') ||
					voice.name.includes('Amazon')
				) || null;
			}
			
			// 3순위: Female 음성 (일반적으로 더 자연스러움)
			if (!selectedVoice) {
				selectedVoice = enVoices.find(voice => 
					voice.name.toLowerCase().includes('female') ||
					voice.name.toLowerCase().includes('woman')
				) || null;
			}
			
			// 4순위: 기본 en-US 음성
			if (!selectedVoice) {
				selectedVoice = enVoices.find(voice => voice.lang === 'en-US') || enVoices[0] || null;
			}
			
			if (selectedVoice) {
				console.log('✅ Selected voice:', selectedVoice.name, selectedVoice.lang);
				console.log('Available voices:', enVoices.map(v => v.name).join(', '));
			} else {
				console.warn('⚠️ No English voice found');
			}
		};
		
		// 음성 목록 로드 (비동기 - 여러 번 시도)
		loadVoices();
		if (window.speechSynthesis) {
			window.speechSynthesis.onvoiceschanged = loadVoices;
			// 일부 브라우저에서는 즉시 사용 가능하므로 다시 시도
			setTimeout(loadVoices, 100);
			setTimeout(loadVoices, 500);
		}

		// Socket.io 연결
		socket = io('http://localhost:3000', {
			transports: ['websocket']
		});

		socket.on('connect', () => {
			// 연결됨
		});

		socket.on('disconnect', () => {
			// 연결 끊김
		});

		socket.on('connect_error', (error) => {
			console.error('Connection error:', error);
			addMessage('ai', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.');
		});

		// 스트리밍 시작
		socket.on('ai-response-start', () => {
			isProcessing = true;
			streamingText = '';
			// 새로운 메시지 생성
			const messageId = Date.now().toString() + Math.random().toString(36).substr(2, 9);
			currentStreamingMessageId = messageId;
			const newMessage: Message = {
				id: messageId,
				text: '',
				sender: 'ai',
				timestamp: new Date()
			};
			messages = [...messages, newMessage];
		});

		// 스트리밍 청크 수신
		socket.on('ai-response-chunk', (data: { chunk: string }) => {
			if (currentStreamingMessageId) {
				streamingText += data.chunk;
				// 메시지 업데이트
				messages = messages.map(msg => 
					msg.id === currentStreamingMessageId 
						? { ...msg, text: streamingText }
						: msg
				);
				// 스크롤을 맨 아래로
				setTimeout(() => {
					if (messagesContainer) {
						messagesContainer.scrollTop = messagesContainer.scrollHeight;
					}
				}, 10);
				
				// Google Cloud TTS는 완성된 텍스트에 대해서만 음성 생성
				// 스트리밍 중 음성 재생은 제거
			}
		});

		// AI 응답 완료
		socket.on('ai-response', (data: { text: string; done?: boolean }) => {
			isProcessing = false;
			if (data.done && currentStreamingMessageId) {
				// 최종 텍스트로 업데이트
				messages = messages.map(msg => 
					msg.id === currentStreamingMessageId 
						? { ...msg, text: data.text }
						: msg
				);
				streamingText = '';
				currentStreamingMessageId = null;
				
				// Google Cloud TTS 오디오가 오면 자동 재생되므로 여기서는 처리 안 함
			} else if (!currentStreamingMessageId) {
				// 스트리밍이 아닌 경우 (에러 등)
				addMessage('ai', data.text);
				// 에러 메시지는 Web Speech API로 읽기
				if (browser && 'speechSynthesis' in window) {
					speakText(data.text);
				}
			}
		});

		// Google Cloud TTS 오디오 수신
		socket.on('ai-audio', (data: { audio: string; format: string }) => {
			if (browser) {
				playAudioFromBase64(data.audio, data.format);
			}
		});
	});

	onDestroy(() => {
		if (socket) {
			socket.disconnect();
		}
		// 음성 재생 중지 (브라우저에서만)
		if (browser) {
			if (window.speechSynthesis) {
				window.speechSynthesis.cancel();
			}
			if (currentAudio) {
				currentAudio.pause();
				currentAudio = null;
			}
		}
		isSpeaking = false;
		speechQueue = [];
		pendingText = '';
		isProcessingSpeech = false;
	});

	const handleSendMessage = () => {
		if (!inputText.trim() || isProcessing) return;
		
		const message = inputText.trim();
		addMessage('user', message);
		sendMessageToAI(message);
		inputText = '';
		
		// 입력 필드에 포커스 유지
		setTimeout(() => {
			if (inputElement) {
				inputElement.focus();
			}
		}, 100);
	};

	const handleKeyPress = (event: KeyboardEvent) => {
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			handleSendMessage();
		}
	};

	const addMessage = (sender: 'user' | 'ai', text: string) => {
		const message: Message = {
			id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
			text,
			sender,
			timestamp: new Date()
		};
		messages = [...messages, message];
		
		// 스크롤을 맨 아래로
		setTimeout(() => {
			if (messagesContainer) {
				messagesContainer.scrollTop = messagesContainer.scrollHeight;
			}
		}, 100);
	};

	const sendMessageToAI = (text: string) => {
		if (!socket || !text.trim()) return;
		
		if (!socket.connected) {
			console.error('Socket not connected');
			addMessage('ai', '서버에 연결되지 않았습니다. 페이지를 새로고침해주세요.');
			return;
		}
		
		isProcessing = true;
		socket.emit('message', { text });
		
		// 타임아웃 설정 (30초)
		setTimeout(() => {
			if (isProcessing) {
				isProcessing = false;
				addMessage('ai', '응답 시간이 초과되었습니다. 다시 시도해주세요.');
			}
		}, 30000);
	};

	// 스트리밍 중 문장 단위로 음성 처리
	const processStreamingTextForSpeech = (chunk: string) => {
		pendingText += chunk;
		
		// 문장 종료 문자로 문장 분리
		const sentenceEnders = /[.!?]\s+/g;
		const sentences: string[] = [];
		let lastIndex = 0;
		let match;
		
		while ((match = sentenceEnders.exec(pendingText)) !== null) {
			const sentence = pendingText.substring(lastIndex, match.index + 1).trim();
			if (sentence) {
				sentences.push(sentence);
			}
			lastIndex = match.index + match[0].length;
		}
		
		// 완성된 문장들을 큐에 추가
		if (sentences.length > 0) {
			speechQueue.push(...sentences);
			pendingText = pendingText.substring(lastIndex);
			processSpeechQueue();
		}
	};

	// 음성 큐 처리
	const processSpeechQueue = () => {
		if (isProcessingSpeech || speechQueue.length === 0) return;
		
		isProcessingSpeech = true;
		const text = speechQueue.shift();
		if (!text) {
			isProcessingSpeech = false;
			return;
		}
		
		speakSentence(text, () => {
			isProcessingSpeech = false;
			// 다음 문장 처리
			if (speechQueue.length > 0) {
				processSpeechQueue();
			}
		});
	};

	// 텍스트 전처리 (발음 개선)
	const preprocessText = (text: string): string => {
		// 불필요한 공백 제거
		let processed = text.trim().replace(/\s+/g, ' ');
		
		// 약어 확장 (선택적 - 필요시 추가)
		// 예: "I'm" -> "I am", "don't" -> "do not" 등은 자연스러운 발음을 위해 그대로 유지
		
		// 문장 끝 공백 정리
		processed = processed.replace(/\s+([.!?])/g, '$1');
		
		return processed;
	};

	// 개별 문장 읽기
	const speakSentence = (text: string, onComplete?: () => void) => {
		if (!browser || !('speechSynthesis' in window)) {
			console.warn('Speech synthesis is not supported in this browser');
			if (onComplete) onComplete();
			return;
		}

		// 텍스트 전처리
		const processedText = preprocessText(text);
		
		const utterance = new SpeechSynthesisUtterance(processedText);
		
		// 언어 설정 (en-US가 가장 정확한 발음)
		utterance.lang = 'en-US';
		
		// 고품질 음성 강제 선택
		if (selectedVoice) {
			utterance.voice = selectedVoice;
		} else {
			// 음성이 선택되지 않았으면 다시 시도
			const voices = window.speechSynthesis.getVoices();
			const enUSVoice = voices.find(v => v.lang === 'en-US') || voices.find(v => v.lang.startsWith('en'));
			if (enUSVoice) {
				utterance.voice = enUSVoice;
				selectedVoice = enUSVoice; // 캐시
			}
		}
		
		// 최적화된 음성 설정
		utterance.rate = 1.0; // 표준 속도 (너무 느리면 부자연스러움)
		utterance.pitch = 1.0; // 표준 피치
		utterance.volume = 1.0; // 최대 볼륨

		utterance.onstart = () => {
			isSpeaking = true;
			currentUtterance = utterance;
		};

		utterance.onend = () => {
			isSpeaking = false;
			currentUtterance = null;
			if (onComplete) onComplete();
		};

		utterance.onerror = (event) => {
			console.error('Speech synthesis error:', event);
			isSpeaking = false;
			currentUtterance = null;
			if (onComplete) onComplete();
		};

		window.speechSynthesis.speak(utterance);
	};

	// 전체 텍스트 읽기 (완료 후)
	const speakText = (text: string) => {
		if (!browser || !('speechSynthesis' in window)) {
			console.warn('Speech synthesis is not supported in this browser');
			return;
		}

		// 남은 대기 중인 텍스트 처리
		if (pendingText.trim()) {
			speechQueue.push(pendingText.trim());
			pendingText = '';
		}
		
		// 전체 텍스트를 문장 단위로 분리하여 큐에 추가
		const sentences = text.split(/([.!?]\s+)/).filter(s => s.trim());
		const fullSentences: string[] = [];
		let currentSentence = '';
		
		for (let i = 0; i < sentences.length; i++) {
			currentSentence += sentences[i];
			if (/[.!?]\s*$/.test(currentSentence)) {
				fullSentences.push(currentSentence.trim());
				currentSentence = '';
			}
		}
		
		if (currentSentence.trim()) {
			fullSentences.push(currentSentence.trim());
		}
		
		speechQueue.push(...fullSentences);
		processSpeechQueue();
	};

	const stopSpeaking = () => {
		if (browser) {
			// Web Speech API 중지
			if (window.speechSynthesis) {
				window.speechSynthesis.cancel();
			}
			// 오디오 재생 중지
			if (currentAudio) {
				currentAudio.pause();
				currentAudio.currentTime = 0;
				currentAudio = null;
			}
			isSpeaking = false;
			currentUtterance = null;
		}
	};

	// Base64 오디오 재생
	let currentAudio: HTMLAudioElement | null = null;
	const playAudioFromBase64 = (base64Audio: string, format: string = 'mp3') => {
		if (!browser) return;
		
		try {
			// 이전 오디오 중지
			if (currentAudio) {
				currentAudio.pause();
				currentAudio = null;
			}
			
			// Base64를 Blob으로 변환
			const audioData = atob(base64Audio);
			const arrayBuffer = new ArrayBuffer(audioData.length);
			const uint8Array = new Uint8Array(arrayBuffer);
			for (let i = 0; i < audioData.length; i++) {
				uint8Array[i] = audioData.charCodeAt(i);
			}
			
			const blob = new Blob([arrayBuffer], { type: `audio/${format}` });
			const audioUrl = URL.createObjectURL(blob);
			
			// 오디오 재생
			const audio = new Audio(audioUrl);
			currentAudio = audio;
			
			audio.onplay = () => {
				isSpeaking = true;
			};
			
			audio.onended = () => {
				isSpeaking = false;
				URL.revokeObjectURL(audioUrl);
				currentAudio = null;
			};
			
			audio.onerror = (error) => {
				console.error('Audio playback error:', error);
				isSpeaking = false;
				URL.revokeObjectURL(audioUrl);
				currentAudio = null;
				// 실패 시 Web Speech API로 폴백
				if (currentStreamingMessageId) {
					const message = messages.find(m => m.id === currentStreamingMessageId);
					if (message) {
						speakText(message.text);
					}
				}
			};
			
			audio.play().catch(error => {
				console.error('Failed to play audio:', error);
				isSpeaking = false;
				currentAudio = null;
			});
		} catch (error) {
			console.error('Error playing audio:', error);
			isSpeaking = false;
			// 실패 시 Web Speech API로 폴백
			if (currentStreamingMessageId) {
				const message = messages.find(m => m.id === currentStreamingMessageId);
				if (message) {
					speakText(message.text);
				}
			}
		}
	};
</script>

<div class="container">
	<h1>Easy English</h1>
	<p class="subtitle">AI 영어 선생님과 대화하세요</p>

	<div class="conversation-area">
		<div class="messages-box" bind:this={messagesContainer}>
			{#if messages.length === 0}
				<div class="empty-state">
					<p>👋 안녕하세요! 영어로 대화를 시작해보세요.</p>
					<p class="empty-hint">Type your message below and press Enter</p>
				</div>
			{:else}
				{#each messages as message (message.id)}
					<div class="message message-{message.sender}">
						<div class="message-content">
							{message.text}
						</div>
						<div class="message-time">
							{new Date(message.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
						</div>
					</div>
				{/each}
			{/if}
			
			{#if isProcessing && !currentStreamingMessageId}
				<div class="message message-ai">
					<div class="message-content typing-indicator">
						<span></span>
						<span></span>
						<span></span>
					</div>
				</div>
			{/if}
		</div>

		<div class="input-area">
			<div class="input-container">
				<input
					type="text"
					bind:this={inputElement}
					bind:value={inputText}
					onkeydown={handleKeyPress}
					placeholder="메시지를 입력하세요... (Enter로 전송)"
					disabled={isProcessing}
					class="message-input"
				/>
				<button
					class="send-button"
					onclick={handleSendMessage}
					disabled={!inputText.trim() || isProcessing}
					aria-label="메시지 전송"
				>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="22" y1="2" x2="11" y2="13"></line>
						<polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
					</svg>
				</button>
			</div>
			{#if isProcessing}
				<div class="status-indicator">
					<span class="status-badge processing">💭 AI가 응답을 작성하는 중...</span>
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.container {
		max-width: 900px;
		margin: 0 auto;
		padding: 2rem;
		text-align: center;
		height: 100vh;
		display: flex;
		flex-direction: column;
	}

	h1 {
		font-size: 2.5rem;
		margin-bottom: 0.5rem;
		color: white;
		text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);
	}

	.subtitle {
		font-size: 1.1rem;
		color: rgba(255, 255, 255, 0.9);
		margin-bottom: 2rem;
		text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.2);
	}

	.conversation-area {
		background: white;
		border-radius: 16px;
		padding: 0;
		margin-top: 1rem;
		flex: 1;
		display: flex;
		flex-direction: column;
		box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
		overflow: hidden;
	}

	.messages-box {
		flex: 1;
		overflow-y: auto;
		padding: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		background: #f5f5f5;
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: #999;
		font-size: 1.1rem;
		gap: 0.5rem;
	}

	.empty-hint {
		font-size: 0.9rem;
		color: #bbb;
		font-style: italic;
	}

	.message {
		display: flex;
		flex-direction: column;
		max-width: 70%;
		animation: slideIn 0.3s ease-out;
	}

	@keyframes slideIn {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.message-user {
		align-self: flex-end;
		align-items: flex-end;
	}

	.message-ai {
		align-self: flex-start;
		align-items: flex-start;
	}

	.message-content {
		padding: 0.75rem 1rem;
		border-radius: 18px;
		word-wrap: break-word;
		line-height: 1.4;
		font-size: 1rem;
	}

	.message-user .message-content {
		background: #007bff;
		color: white;
		border-bottom-right-radius: 4px;
	}

	.message-ai .message-content {
		background: white;
		color: #333;
		border-bottom-left-radius: 4px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}

	.message-interim .message-content {
		opacity: 0.6;
		font-style: italic;
	}

	.message-time {
		font-size: 0.75rem;
		color: #999;
		margin-top: 0.25rem;
		padding: 0 0.5rem;
	}

	.typing-indicator {
		display: flex;
		gap: 0.3rem;
		padding: 0.75rem 1rem;
	}

	.typing-indicator span {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #999;
		animation: typing 1.4s infinite;
	}

	.typing-indicator span:nth-child(2) {
		animation-delay: 0.2s;
	}

	.typing-indicator span:nth-child(3) {
		animation-delay: 0.4s;
	}

	@keyframes typing {
		0%, 60%, 100% {
			transform: translateY(0);
			opacity: 0.7;
		}
		30% {
			transform: translateY(-10px);
			opacity: 1;
		}
	}

	.input-area {
		padding: 1rem 1.5rem;
		background: white;
		border-top: 1px solid #e0e0e0;
	}

	.input-container {
		display: flex;
		gap: 0.75rem;
		align-items: center;
	}

	.message-input {
		flex: 1;
		padding: 0.875rem 1rem;
		border: 2px solid #e0e0e0;
		border-radius: 24px;
		font-size: 1rem;
		outline: none;
		transition: all 0.3s;
		font-family: inherit;
	}

	.message-input:focus {
		border-color: #007bff;
		box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.1);
	}

	.message-input:disabled {
		background: #f5f5f5;
		cursor: not-allowed;
	}

	.send-button {
		width: 44px;
		height: 44px;
		border: none;
		border-radius: 50%;
		background: #007bff;
		color: white;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.3s;
		flex-shrink: 0;
	}

	.send-button:hover:not(:disabled) {
		background: #0056b3;
		transform: scale(1.05);
	}

	.send-button:active:not(:disabled) {
		transform: scale(0.95);
	}

	.send-button:disabled {
		background: #ccc;
		cursor: not-allowed;
		opacity: 0.6;
	}

	.status-indicator {
		margin-top: 0.5rem;
		display: flex;
		justify-content: center;
	}

	.status-badge {
		padding: 0.4rem 0.8rem;
		border-radius: 20px;
		font-size: 0.85rem;
		font-weight: 500;
	}

	.status-badge.processing {
		background: #ffe;
		color: #993;
	}

	/* 스크롤바 스타일 */
	.messages-box::-webkit-scrollbar {
		width: 8px;
	}

	.messages-box::-webkit-scrollbar-track {
		background: #f1f1f1;
	}

	.messages-box::-webkit-scrollbar-thumb {
		background: #888;
		border-radius: 4px;
	}

	.messages-box::-webkit-scrollbar-thumb:hover {
		background: #555;
	}
</style>

