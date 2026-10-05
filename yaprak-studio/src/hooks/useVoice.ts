import { useCallback, useEffect, useRef, useState } from 'react'

/** Minimal typings for the browser speech-recognition API (still prefixed in Chromium browsers). */
interface RecognitionResult { readonly isFinal: boolean; readonly 0: { readonly transcript: string } }
interface RecognitionEvent { readonly resultIndex: number; readonly results: ArrayLike<RecognitionResult> }
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => Recognition

const recognitionCtor = (): RecognitionCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const SPEAK_KEY = 'yaprak-speak-replies'
const readSpeak = () => { try { return localStorage.getItem(SPEAK_KEY) === '1' } catch { return false } }

const ERRORS: Record<string, string> = {
  'not-allowed': 'اجازه‌ی میکروفون داده نشده است.',
  'service-not-allowed': 'اجازه‌ی میکروفون داده نشده است.',
  'no-speech': 'صدایی شنیده نشد. دوباره امتحان کنید.',
  'audio-capture': 'میکروفون پیدا نشد.',
  network: 'تشخیص گفتار به اینترنت نیاز دارد و در دسترس نیست.',
}

/**
 * Voice for the chat, using the browser's own speech engines (no extra service or cost):
 * dictation in Persian (fa-IR) and reading answers aloud. Falls back silently when unsupported.
 */
export function useVoice(onTranscript: (text: string, final: boolean) => void, onError: (message: string) => void) {
  const [listening, setListening] = useState(false)
  const [speakReplies, setSpeakReplies] = useState(readSpeak)
  const recognition = useRef<Recognition | null>(null)
  const transcriptCb = useRef(onTranscript)
  const errorCb = useRef(onError)
  useEffect(() => { transcriptCb.current = onTranscript; errorCb.current = onError })

  const canListen = typeof window !== 'undefined' && Boolean(recognitionCtor())
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  const stop = useCallback(() => {
    recognition.current?.stop()
  }, [])

  const start = useCallback(() => {
    const Ctor = recognitionCtor()
    if (!Ctor) return errorCb.current('مرورگر شما از گفتگوی صوتی پشتیبانی نمی‌کند. از Chrome یا Edge استفاده کنید.')
    window.speechSynthesis?.cancel()
    const r = new Ctor()
    r.lang = 'fa-IR'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      let text = ''
      let final = false
      for (let i = e.resultIndex; i < e.results.length; i++) {
        text += e.results[i][0].transcript
        final = final || e.results[i].isFinal
      }
      transcriptCb.current(text.trim(), final)
    }
    r.onerror = (e) => { if (e.error !== 'aborted') errorCb.current(ERRORS[e.error] ?? 'تشخیص گفتار انجام نشد.') }
    r.onend = () => setListening(false)
    recognition.current = r
    setListening(true)
    try { r.start() } catch { setListening(false) }
  }, [])

  const cancelSpeech = useCallback(() => { if (canSpeak) window.speechSynthesis.cancel() }, [canSpeak])

  const speak = useCallback((text: string) => {
    if (!canSpeak || !text.trim()) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'fa-IR'
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('fa'))
    if (voice) u.voice = voice
    u.rate = 0.95
    window.speechSynthesis.speak(u)
  }, [canSpeak])

  const toggleSpeak = useCallback(() => {
    setSpeakReplies((on) => {
      const next = !on
      try { localStorage.setItem(SPEAK_KEY, next ? '1' : '0') } catch { /* ignore */ }
      if (!next && canSpeak) window.speechSynthesis.cancel()
      return next
    })
  }, [canSpeak])

  useEffect(() => () => { recognition.current?.abort(); if (canSpeak) window.speechSynthesis.cancel() }, [canSpeak])

  return { canListen, canSpeak, listening, start, stop, speak, cancelSpeech, speakReplies, toggleSpeak }
}
