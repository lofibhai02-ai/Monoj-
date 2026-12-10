import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Loader2, Volume2 } from 'lucide-react';
import {
  createSpeechRecognition,
  sendVoiceTranscript,
  speakWithGuidance,
  type BrowserSpeechRecognition,
} from '../lib/audio';
import type { VoiceCommandResult } from '../types';

interface VoiceControlWidgetProps {
  context: 'cooking' | 'grocery' | 'pantry';
  activeRecipeTitle?: string;
  currentStepText?: string;
  placeholder?: string;
  continuous?: boolean;
  onResult: (result: VoiceCommandResult) => Promise<void> | void;
  speakConfirmations?: boolean;
}

export const VoiceControlWidget: React.FC<VoiceControlWidgetProps> = ({
  context,
  activeRecipeTitle,
  currentStepText,
  placeholder = 'Say or type a command (e.g. "Add 2 avocados and olive oil to grocery list")',
  continuous = false,
  onResult,
  speakConfirmations = true,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [manualText, setManualText] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const keepListeningRef = useRef(false);

  useEffect(() => {
    return () => {
      keepListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function processCommand(payload: { transcript?: string; audioBase64?: string; mimeType?: string }) {
    setIsProcessing(true);
    setErrorMsg('');
    try {
      const result = await sendVoiceTranscript({
        ...payload,
        context,
        activeRecipeTitle,
        currentStepText,
      });
      setLastTranscript(result.transcript);
      setFeedback(result.spokenResponse);
      await onResult(result);
      if (speakConfirmations && result.spokenResponse && result.intent !== 'cooking_nav') {
        void speakWithGuidance(result.spokenResponse);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Voice command failed.');
    } finally {
      setIsProcessing(false);
    }
  }

  function startSpeechRecognition() {
    const rec = createSpeechRecognition();
    if (!rec) {
      void startAudioRecordingFallback();
      return;
    }

    recognitionRef.current = rec;
    keepListeningRef.current = continuous;
    setErrorMsg('');
    setIsListening(true);

    rec.onresult = (event) => {
      const lastIdx = event.results.length - 1;
      const item = event.results[lastIdx];
      const text = item?.[0]?.transcript?.trim() ?? '';
      if (text) {
        setLastTranscript(text);
        void processCommand({ transcript: text });
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        keepListeningRef.current = false;
        setIsListening(false);
        setErrorMsg('Microphone permission was denied. You can type commands directly on the right.');
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setIsListening(false);
        setErrorMsg(`Voice recognition paused (${ev.error}).`);
      }
    };

    rec.onend = () => {
      if (keepListeningRef.current) {
        try {
          rec.start();
        } catch {
          setIsListening(false);
          keepListeningRef.current = false;
        }
      } else {
        setIsListening(false);
      }
    };

    try {
      rec.start();
    } catch {
      setIsListening(false);
      void startAudioRecordingFallback();
    }
  }

  async function startAudioRecordingFallback() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Voice recording is not supported in this browser. Type your command instead.');
      return;
    }
    try {
      setErrorMsg('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsRecordingAudio(false);
        setIsListening(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          const resultStr = String(reader.result || '');
          const base64 = resultStr.split(',')[1] || '';
          if (base64) {
            void processCommand({
              audioBase64: base64,
              mimeType: recorder.mimeType || 'audio/webm',
            });
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setIsRecordingAudio(true);
      setIsListening(true);
    } catch {
      setErrorMsg('Unable to access microphone. Please check browser permissions or type a command.');
      setIsListening(false);
      setIsRecordingAudio(false);
    }
  }

  function toggleListening() {
    if (isListening) {
      keepListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsListening(false);
      setIsRecordingAudio(false);
    } else {
      startSpeechRecognition();
    }
  }

  function handleSubmitManual(e: React.FormEvent) {
    e.preventDefault();
    const text = manualText.trim();
    if (!text || isProcessing) return;
    setManualText('');
    void processCommand({ transcript: text });
  }

  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <button
          type="button"
          onClick={toggleListening}
          disabled={isProcessing}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isListening
              ? 'bg-amber-600 text-white hover:bg-amber-700'
              : 'bg-emerald-700 text-white hover:bg-emerald-800'
          } disabled:opacity-60`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>
            {isRecordingAudio
              ? 'Stop & Send Audio'
              : isListening
              ? continuous
                ? 'Listening Hands-Free (Stop)'
                : 'Listening... (Stop)'
              : 'Voice Command'}
          </span>
        </button>

        <form onSubmit={handleSubmitManual} className="flex-1 flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder={placeholder}
            className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
          />
          <button
            type="submit"
            disabled={isProcessing || !manualText.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Run</span>
          </button>
        </form>
      </div>

      {(lastTranscript || feedback || errorMsg) && (
        <div className="pt-2 border-t border-neutral-100 text-xs space-y-1">
          {lastTranscript && (
            <p className="text-neutral-500">
              Heard: <span className="text-neutral-800 font-medium">&ldquo;{lastTranscript}&rdquo;</span>
            </p>
          )}
          {feedback && (
            <p className="text-emerald-800 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback}</span>
            </p>
          )}
          {errorMsg && <p className="text-red-700 font-medium">{errorMsg}</p>}
        </div>
      )}
    </div>
  );
};
