import hashlib
import math
import os
import re
import shutil
import subprocess
import time
import wave
import struct

DEFAULT_TTS_MESSAGES = {
    'WASPADA': 'Perhatian, suara mulai bising, harap tenang.',
    'RIBUT': 'Peringatan, ruangan terlalu ribut, harap segera tenang.',
}

_TTS_ID_RE = re.compile(r'^([a-f0-9]{16})_(\d+)$')


def make_tts_id(text: str) -> str:
    key = hashlib.sha256(text.strip().encode('utf-8')).hexdigest()[:16]
    return f"{key}_{int(time.time() * 1000) % 10000000}"


def extract_cache_key(tts_id: str) -> str | None:
    m = _TTS_ID_RE.match((tts_id or '').strip())
    return m.group(1) if m else None


def _write_fallback_tone(wav_path: str) -> None:
    sr = 16000
    dur = 0.25
    n = int(sr * dur)
    with wave.open(wav_path, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for i in range(n):
            val = int(12000 * math.sin(2.0 * math.pi * 880.0 * i / sr))
            frames.extend(struct.pack('<h', val))
        wf.writeframes(bytes(frames))


def _try_windows_sapi(text: str, wav_path: str) -> bool:
    if os.name != 'nt':
        return False
    safe_text = text.replace("'", "''")
    safe_path = wav_path.replace("'", "''")
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono); "
        f"$s.SetOutputToWaveFile('{safe_path}', $fmt); "
        f"$s.Speak('{safe_text}'); "
        "$s.Dispose()"
    )
    try:
        res = subprocess.run(['powershell', '-NoProfile', '-Command', ps], timeout=15, capture_output=True)
        return res.returncode == 0 and os.path.exists(wav_path) and os.path.getsize(wav_path) > 44
    except Exception:
        return False


def _try_espeak(text: str, wav_path: str) -> bool:
    exe = shutil.which('espeak-ng') or shutil.which('espeak')
    if not exe:
        return False
    try:
        res = subprocess.run([exe, '-v', 'id', '-w', wav_path, text], timeout=15, capture_output=True)
        return res.returncode == 0 and os.path.exists(wav_path) and os.path.getsize(wav_path) > 44
    except Exception:
        return False


def get_or_create_wav(text: str, cache_dir: str, tts_id: str | None = None) -> tuple[str, str]:
    clean = (text or '').strip()[:250] or 'Halo'
    tid = tts_id or make_tts_id(clean)
    key = extract_cache_key(tid) or hashlib.sha256(clean.encode('utf-8')).hexdigest()[:16]
    os.makedirs(cache_dir, exist_ok=True)
    wav_path = os.path.join(cache_dir, f"{key}.wav")
    if os.path.exists(wav_path) and os.path.getsize(wav_path) > 44:
        return tid, wav_path

    if not _try_windows_sapi(clean, wav_path):
        if not _try_espeak(clean, wav_path):
            _write_fallback_tone(wav_path)
    return tid, wav_path
