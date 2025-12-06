import { TextToSpeechClient } from '@google-cloud/text-to-speech';

// Google Cloud TTS 클라이언트 초기화
const getTTSClient = () => {
	// 환경 변수에서 인증 정보 확인
	if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.GOOGLE_CLOUD_PROJECT) {
		console.warn('⚠️  Google Cloud credentials not configured. Using default credentials or service account.');
	}
	
	return new TextToSpeechClient();
};

export interface TTSOptions {
	voiceName?: string;
	languageCode?: string;
	ssmlGender?: 'NEUTRAL' | 'FEMALE' | 'MALE';
	speakingRate?: number;
	pitch?: number;
}

/**
 * 텍스트를 음성으로 변환
 */
export const synthesizeSpeech = async (
	text: string,
	options: TTSOptions = {}
): Promise<Buffer> => {
	try {
		const client = getTTSClient();
		
		// 기본 설정
		const request = {
			input: { text: text },
			voice: {
				languageCode: options.languageCode || 'en-US',
				name: options.voiceName || 'en-US-Neural2-F', // 고품질 여성 음성
				ssmlGender: options.ssmlGender || 'FEMALE' as const,
			},
			audioConfig: {
				audioEncoding: 'MP3' as const,
				speakingRate: options.speakingRate || 1.0,
				pitch: options.pitch || 0,
				volumeGainDb: 0, // 볼륨
			},
		};

		const [response] = await client.synthesizeSpeech(request);
		
		if (!response.audioContent) {
			throw new Error('No audio content received from Google Cloud TTS');
		}

		// Buffer로 변환
		return Buffer.from(response.audioContent);
	} catch (error: any) {
		console.error('Google Cloud TTS Error:', error);
		throw new Error(`TTS synthesis failed: ${error.message}`);
	}
};

/**
 * 사용 가능한 음성 목록 가져오기
 */
export const listVoices = async (languageCode: string = 'en-US') => {
	try {
		const client = getTTSClient();
		const [result] = await client.listVoices({
			languageCode: languageCode,
		});
		return result.voices || [];
	} catch (error: any) {
		console.error('Error listing voices:', error);
		return [];
	}
};

