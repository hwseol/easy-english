import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { getAIResponseStream, clearConversationHistory } from './services/openaiService';
import { synthesizeSpeech } from './services/ttsService';

dotenv.config();

// OpenAI API 키 확인
if (!process.env.OPENAI_API_KEY) {
	console.warn('⚠️  WARNING: OPENAI_API_KEY is not set in environment variables');
}

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
	cors: {
		origin: 'http://localhost:5173',
		methods: ['GET', 'POST']
	}
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/api/health', (req, res) => {
	res.json({ status: 'ok', message: 'Easy English API is running' });
});

// Socket.io for real-time communication
io.on('connection', (socket) => {
	console.log('Client connected:', socket.id);

	socket.on('disconnect', () => {
		console.log('Client disconnected:', socket.id);
		// 연결 해제 시 대화 히스토리 정리
		clearConversationHistory(socket.id);
	});

	// 음성 데이터 수신 (향후 확장용)
	socket.on('audio-data', (data) => {
		console.log('Received audio data');
		// 향후 오디오 처리 로직 추가 예정
	});

		// 텍스트 메시지 수신 및 AI 응답 생성 (스트리밍)
		socket.on('message', async (data: { text: string }) => {
			try {
				if (!process.env.OPENAI_API_KEY) {
					socket.emit('ai-response', {
						text: 'OpenAI API key is not configured. Please set OPENAI_API_KEY in your .env file.',
						done: true
					});
					return;
				}

				// 스트리밍 시작 신호
				socket.emit('ai-response-start');

				// AI 스트리밍 응답 생성
				await getAIResponseStream(socket.id, data.text, {
					onChunk: (chunk: string) => {
						// 각 청크를 실시간으로 전송
						socket.emit('ai-response-chunk', {
							chunk: chunk
						});
					},
					onComplete: async (fullText: string) => {
						// 스트리밍 완료 신호
						socket.emit('ai-response', {
							text: fullText,
							done: true
						});
						
						// Google Cloud TTS로 음성 생성
						try {
							if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GOOGLE_CLOUD_PROJECT) {
								const audioBuffer = await synthesizeSpeech(fullText, {
									languageCode: 'en-US',
									voiceName: 'en-US-Neural2-F', // 고품질 여성 음성
									ssmlGender: 'FEMALE',
									speakingRate: 1.0,
									pitch: 0
								});
								
								// Base64로 인코딩하여 전송
								const audioBase64 = audioBuffer.toString('base64');
								socket.emit('ai-audio', {
									audio: audioBase64,
									format: 'mp3'
								});
							}
						} catch (ttsError: any) {
							console.error('TTS Error:', ttsError);
							// TTS 실패해도 텍스트는 전송되었으므로 계속 진행
						}
					},
					onError: (error: Error) => {
						console.error('Error processing message:', error);
						socket.emit('ai-response', {
							text: `Sorry, I encountered an error: ${error.message}. Please check your API key configuration.`,
							done: true
						});
					}
				});
			} catch (error: any) {
				console.error('Error processing message:', error);
				const errorMessage = error?.message || 'An unknown error occurred';
				console.error('Full error:', error);
				
				socket.emit('ai-response', {
					text: `Sorry, I encountered an error: ${errorMessage}. Please check your API key configuration.`,
					done: true
				});
			}
		});
});

httpServer.listen(PORT, () => {
	console.log(`🚀 Server is running on http://localhost:${PORT}`);
	if (!process.env.OPENAI_API_KEY) {
		console.warn('⚠️  Please set OPENAI_API_KEY in your .env file to enable AI features');
	}
});

