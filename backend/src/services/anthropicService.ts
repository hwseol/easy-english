import Anthropic from '@anthropic-ai/sdk';

// Anthropic 인스턴스를 지연 초기화
const getAnthropicClient = () => {
	const apiKey = process.env.ANTHROPIC_API_KEY;
	if (!apiKey || apiKey === 'your_anthropic_api_key_here') {
		throw new Error('ANTHROPIC_API_KEY is not set or is using placeholder value.');
	}
	return new Anthropic({
		apiKey: apiKey
	});
};

interface ConversationMessage {
	role: 'user' | 'assistant';
	content: string;
}

// 각 소켓별 대화 히스토리 저장
const conversationHistory: Map<string, ConversationMessage[]> = new Map();

// 시스템 프롬프트 - 영어 선생님 페르소나
const SYSTEM_PROMPT = `You are a friendly and patient English teacher helping Korean students practice English conversation.

Your role:
- Act as a supportive English teacher who encourages students to practice speaking
- Use clear, natural English suitable for intermediate learners
- Keep responses conversational and engaging (2-4 sentences)
- Gently correct mistakes when appropriate, but focus on encouraging communication
- Ask follow-up questions to keep the conversation flowing naturally
- Be warm, friendly, and approachable like a caring teacher
- Help students build confidence in speaking English

Remember: Your goal is to help students practice English in a comfortable, encouraging environment.`;

export const getAIResponse = async (
	socketId: string,
	userMessage: string
): Promise<string> => {
	try {
		// API 키 확인
		if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === 'your_anthropic_api_key_here') {
			throw new Error('ANTHROPIC_API_KEY is not set or is using placeholder value. Please set a valid API key in your .env file.');
		}

		// 대화 히스토리 가져오기 또는 초기화
		let history = conversationHistory.get(socketId) || [];

		// 사용자 메시지 추가
		history.push({
			role: 'user',
			content: userMessage
		});

		// Anthropic 클라이언트 가져오기
		const anthropic = getAnthropicClient();

		// Anthropic API 호출
		const message = await anthropic.messages.create({
			model: 'claude-3-5-sonnet-20241022',
			max_tokens: 200,
			system: SYSTEM_PROMPT,
			messages: history
		});

		// Anthropic 응답은 content 배열로 반환됨
		let aiResponseText = 'Sorry, I did not understand that.';
		for (const block of message.content) {
			if (block.type === 'text') {
				aiResponseText = block.text;
				break; // 첫 번째 텍스트 블록만 사용
			}
		}

		// AI 응답을 히스토리에 추가
		history.push({
			role: 'assistant',
			content: aiResponseText
		});

		// 히스토리 저장 (최근 20개 메시지만 유지)
		if (history.length > 20) {
			history = history.slice(-20);
		}
		conversationHistory.set(socketId, history);

		return aiResponseText;
	} catch (error: any) {
		console.error('Anthropic API Error:', error);
		console.error('Error details:', {
			message: error?.message,
			status: error?.status,
			statusText: error?.statusText,
			error: error?.error
		});
		
		// 더 구체적인 에러 메시지 반환
		if (error?.status === 401) {
			throw new Error('Invalid API key. Please check your ANTHROPIC_API_KEY.');
		} else if (error?.status === 429) {
			throw new Error('Rate limit exceeded. Please try again later.');
		} else if (error?.message) {
			throw new Error(`API Error: ${error.message}`);
		} else {
			throw new Error('Failed to get AI response. Please check your API key and try again.');
		}
	}
};

// 소켓 연결 해제 시 히스토리 정리
export const clearConversationHistory = (socketId: string) => {
	conversationHistory.delete(socketId);
};

