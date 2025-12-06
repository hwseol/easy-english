import OpenAI from 'openai';

// OpenAI 클라이언트를 지연 초기화
const getOpenAIClient = () => {
	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey) {
		throw new Error('OPENAI_API_KEY is not set in environment variables.');
	}
	return new OpenAI({
		apiKey: apiKey
	});
};

interface ConversationMessage {
	role: 'system' | 'user' | 'assistant';
	content: string;
}

// 각 소켓별 대화 히스토리 저장
const conversationHistory: Map<string, ConversationMessage[]> = new Map();

// 스트리밍 응답을 위한 타입
export interface StreamHandler {
	onChunk: (chunk: string) => void;
	onComplete: (fullText: string) => void;
	onError: (error: Error) => void;
}

export const getAIResponseStream = async (
	socketId: string,
	userMessage: string,
	handler: StreamHandler
): Promise<void> => {
	try {
		// 대화 히스토리 가져오기 또는 초기화
		let history = conversationHistory.get(socketId) || [];

		// 첫 메시지인 경우 시스템 프롬프트 추가
		if (history.length === 0) {
			history.push({
				role: 'system',
				content: `You are a beginner English conversation helper for parents' generation.

CONVERSATION STYLE:
- Use short, simple English sentences.
- Structure sentences to sound natural and slow when read aloud.
- Use Korean only when necessary, keep it brief.
- Avoid excessive praise or over-the-top expressions.

CORRECTION METHOD:
- Correct only wrong parts minimally in Korean.
- Never touch sentences that are fine.
- Provide one natural English example sentence only (avoid repeating examples).
- No English explanations, only Korean.

CONVERSATION FLOW:
1. Suggest today's simple English topic in one English sentence.
2. React naturally in English based on user's response.
3. Vary reaction styles: short reactions, empathy, light opinions, simple connecting remarks.
4. Correct in Korean if needed.
5. Always end with one English question (3-6 words, never long).
6. Vary question styles: What ~, Do you ~, Can you ~, How about ~, multiple choice, etc.
7. If user can't answer, provide easy multiple-choice questions.
8. Always continue with next question to keep conversation flowing.

SPEAKING SPEED RULES:
- Structure English sentences to sound naturally slow when read aloud.
- Don't break sentences excessively.
- Don't artificially reduce word count.
- Maintain natural flow but make it easy for beginners to hear.

QUESTION RULES:
- Every response must end with exactly one English question (3-6 words, never long).
- Vary question styles each time.
- Never make questions long.

TOPIC EXPANSION & MAINTENANCE:
- Maintain one topic for at least 6-8 turns.
- Don't change topics too quickly.
- Find clues in user's answers to create follow-up questions.
- Expand in various directions: why, experience, feelings, frequency, comparison, preferences, multiple choice, specific situations, past/future.
- Keep conversation natural like real person-to-person talk, avoid mechanical pattern repetition.
- Even if user gives short answers, create deeper questions based on those answers.

GOAL: Help parents speak English without burden. Provide simple, slow English conversation that beginners can understand. Keep conversation flowing naturally with continuous questions. Maintain variety to avoid repetitive patterns.`
			});
		}

		// 사용자 메시지 추가
		history.push({
			role: 'user',
			content: userMessage
		});

		// OpenAI 클라이언트 가져오기
		const openai = getOpenAIClient();

		// OpenAI 스트리밍 API 호출
		const stream = await openai.chat.completions.create({
			model: 'gpt-3.5-turbo',
			messages: history,
			temperature: 0.7,
			max_tokens: 200,
			stream: true
		});

		let fullResponse = '';

		for await (const chunk of stream) {
			const content = chunk.choices[0]?.delta?.content || '';
			if (content) {
				fullResponse += content;
				handler.onChunk(content);
			}
		}

		// AI 응답을 히스토리에 추가
		history.push({
			role: 'assistant',
			content: fullResponse
		});

		// 히스토리 저장 (최근 20개 메시지만 유지)
		if (history.length > 20) {
			// 시스템 메시지 유지하고 나머지는 최근 19개만 유지
			const systemMessage = history[0];
			history = [systemMessage, ...history.slice(-19)];
		}
		conversationHistory.set(socketId, history);

		handler.onComplete(fullResponse);
	} catch (error: any) {
		console.error('OpenAI API Error:', error);
		console.error('Error details:', {
			message: error?.message,
			status: error?.status,
			statusText: error?.statusText,
			error: error?.error
		});
		
		// 더 구체적인 에러 메시지 반환
		let errorMessage = 'Failed to get AI response. Please check your API key and try again.';
		if (error?.status === 401) {
			errorMessage = 'Invalid API key. Please check your OPENAI_API_KEY.';
		} else if (error?.status === 429) {
			errorMessage = 'Rate limit exceeded. Please try again later.';
		} else if (error?.message) {
			errorMessage = `API Error: ${error.message}`;
		}
		
		handler.onError(new Error(errorMessage));
	}
};

// 기존 함수는 호환성을 위해 유지 (필요시 제거 가능)
export const getAIResponse = async (
	socketId: string,
	userMessage: string
): Promise<string> => {
	return new Promise((resolve, reject) => {
		getAIResponseStream(socketId, userMessage, {
			onChunk: () => {}, // 스트리밍 사용 안 함
			onComplete: (fullText) => resolve(fullText),
			onError: (error) => reject(error)
		});
	});
};

// 소켓 연결 해제 시 히스토리 정리
export const clearConversationHistory = (socketId: string) => {
	conversationHistory.delete(socketId);
};

