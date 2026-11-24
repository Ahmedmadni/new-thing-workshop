import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { speechConstructor, type SpeechSession } from '@/lib/field/voice';
import { usePrefs } from '@/lib/prefs';
import { Button } from './ui/button';
export function VoiceInput({ onApply, disabled = false }: { onApply: (text: string) => void; disabled?: boolean }) {
  const { lang } = usePrefs(); const l = (ar: string,en: string) => lang === 'ar' ? ar : en;
  const [supported,setSupported] = useState(false); const [listening,setListening] = useState(false);
  const [transcript,setTranscript] = useState(''); const [error,setError] = useState('');
  const [language,setLanguage] = useState(lang === 'ar' ? 'ar-SA' : 'en-US');
  const session = useRef<SpeechSession | null>(null);
  useEffect(() => { setSupported(!!speechConstructor()); return () => { const current = session.current; session.current = null; current?.abort(); }; }, []);
  useEffect(() => { if (disabled && session.current) { const current = session.current; session.current = null; current.abort(); setListening(false); } }, [disabled]);
  function start() {
    const Ctor = speechConstructor(); if (!Ctor || disabled || session.current) return;
    if (!window.confirm(l('قد يرسل المتصفح الصوت لخدمة التعرف على الكلام وقد يتطلب الإنترنت. هل توافق؟','Your browser may send audio to a speech recognition service and require internet. Continue?'))) return;
    setError(''); setTranscript('');
    try {
      const r = new Ctor(); session.current = r; r.lang = language; r.continuous = false; r.interimResults = false;
      r.onresult = e => { if (session.current === r) setTranscript(Array.from(e.results).map(v => v[0]?.transcript ?? '').join(' ').trim()); };
      r.onerror = e => { if (session.current === r) { setError(l('تعذر التعرف الصوتي؛ استخدم الكتابة اليدوية','Speech recognition failed; use manual entry') + ' (' + e.error + ')'); setListening(false); } };
      r.onend = () => { if (session.current === r) { session.current = null; setListening(false); } };
      r.start(); setListening(true);
    } catch { session.current = null; setListening(false); setError(l('تعذر تشغيل المايك','Microphone unavailable')); }
  }
  if (!supported) return <p className="label-xs">{l('الإملاء الصوتي غير مدعوم هنا؛ استخدم الكتابة','Speech input unavailable here; use typing')}</p>;
  return <div className="grid gap-2 rounded border p-2">
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" disabled={disabled} onClick={() => listening ? session.current?.stop() : start()}>{listening ? <Square /> : <Mic />}{listening ? l('إيقاف الإملاء','Stop dictation') : l('إملاء صوتي','Dictate')}</Button>
      <select aria-label={l('لغة الإملاء','Dictation language')} className="field flex-1" value={language} disabled={listening || disabled} onChange={e => setLanguage(e.target.value)}><option value="ar-SA">العربية</option><option value="en-US">English</option></select>
    </div>
    {listening && <p role="status" className="label-xs">{l('جارٍ الاستماع…','Listening…')}</p>}
    {transcript !== '' && <><textarea aria-label={l('النص المستخرج','Recognized text')} className="field min-h-16" value={transcript} disabled={disabled || listening} onChange={e => setTranscript(e.target.value)} /><Button type="button" variant="secondary" disabled={disabled || listening || !transcript.trim()} onClick={() => { onApply(transcript.trim()); setTranscript(''); }}>{l('استخدام النص بعد المراجعة','Apply reviewed text')}</Button></>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
