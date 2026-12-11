import hashlib
import io
import math
import os
import re
import shutil
import struct
import subprocess
import time
import wave

DEFAULT_TTS_MESSAGES = {
    'WASPADA': 'Perhatian, suara mulai bising, harap tenang.',
    'RIBUT': 'Peringatan, ruangan terlalu ribut, harap segera tenang.',
}

_TTS_ID_RE = re.compile(r'^([a-f0-9]{16})_(\d+)$')
FALLBACK_WAV_BYTES = 8044  # Ukuran WAV fallback 0.25s @ 16kHz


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


def _try_gtts(text: str, wav_path: str) -> bool:
    """Suara Bahasa Indonesia natural (butuh: pip install gTTS pydub + ffmpeg)."""
    try:
        from gtts import gTTS
        from pydub import AudioSegment

        mp3_fp = io.BytesIO()
        gTTS(text=text, lang='id').write_to_fp(mp3_fp)
        mp3_fp.seek(0)

        audio = AudioSegment.from_file(mp3_fp, format='mp3')
        audio = audio.set_frame_rate(16000).set_channels(1).set_sample_width(2)
        audio.export(wav_path, format='wav')
        return os.path.exists(wav_path) and os.path.getsize(wav_path) > FALLBACK_WAV_BYTES
    except Exception as e:
        print(f"[TTS-SERVER] gTTS dilewati: {e}")
        return False


def _try_windows_sapi(text: str, wav_path: str) -> bool:
    if os.name != 'nt':
        return False
    abs_path = os.path.abspath(wav_path)
    safe_text = text.replace("'", "''")
    safe_path = abs_path.replace("'", "''")
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo("
        "16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, "
        "[System.Speech.AudioFormat.AudioChannel]::Mono); "
        f"$s.SetOutputToWaveFile('{safe_path}', $fmt); "
        f"$s.Speak('{safe_text}'); "
        "$s.Dispose()"
    )
    try:
        res = subprocess.run(
            ['powershell', '-NoProfile', '-Command', ps],
            timeout=15,
            capture_output=True,
            text=True,
        )
        ok = res.returncode == 0 and os.path.exists(abs_path) and os.path.getsize(abs_path) > FALLBACK_WAV_BYTES
        if not ok:
            print(f"[TTS-SERVER] Windows SAPI gagal (rc={res.returncode}): {res.stderr.strip()}")
        return ok
    except Exception as e:
        print(f"[TTS-SERVER] Windows SAPI error: {e}")
        return False


def _try_espeak(text: str, wav_path: str) -> bool:
    exe = shutil.which('espeak-ng') or shutil.which('espeak')
    if not exe:
        print("[TTS-SERVER] espeak/espeak-ng tidak ditemukan di sistem.")
        return False
    try:
        # Paksa output 16000 Hz mono 16-bit WAV agar cocok dengan ESP32
        res = subprocess.run(
            [exe, '-v', 'id', '-s', '150', '-w', wav_path, text],
            timeout=15,
            capture_output=True,
            text=True,
        )
        ok = res.returncode == 0 and os.path.exists(wav_path) and os.path.getsize(wav_path) > FALLBACK_WAV_BYTES
        if not ok:
            print(f"[TTS-SERVER] espeak gagal (rc={res.returncode}): {res.stderr.strip()}")
        return ok
    except Exception as e:
        print(f"[TTS-SERVER] espeak error: {e}")
        return False


_DEFAULT_TTS_KEYS = {
    hashlib.sha256(m.strip().encode('utf-8')).hexdigest()[:16]
    for m in DEFAULT_TTS_MESSAGES.values()
}


def _prune_custom_cache(cache_dir: str, active_key: str | None = None, max_custom: int = 5) -> None:
    """Keep default alert WAVs, fallback beep, and at most `max_custom` newest custom WAVs."""
    try:
        custom_files = []
        for fname in os.listdir(cache_dir):
            if not fname.endswith('.wav') or fname == '_fallback_beep.wav':
                continue
            key = fname[:-4]
            if key in _DEFAULT_TTS_KEYS or (active_key and key == active_key):
                continue
            fpath = os.path.join(cache_dir, fname)
            if os.path.isfile(fpath):
                custom_files.append((os.path.getmtime(fpath), fpath))
        if len(custom_files) > max_custom:
            custom_files.sort(key=lambda x: x[0], reverse=True)
            for _, old_path in custom_files[max_custom:]:
                try:
                    os.remove(old_path)
                except OSError:
                    pass
    except OSError:
        pass


def get_or_create_wav(text: str, cache_dir: str, tts_id: str | None = None) -> tuple[str, str]:
    clean = (text or '').strip()[:250] or 'Halo'
    tid = tts_id or make_tts_id(clean)
    key = extract_cache_key(tid) or hashlib.sha256(clean.encode('utf-8')).hexdigest()[:16]
    os.makedirs(cache_dir, exist_ok=True)
    wav_path = os.path.join(cache_dir, f"{key}.wav")

    # Abaikan cache jika ukurannya hanya file beep fallback (<= 8044 bytes)
    if os.path.exists(wav_path) and os.path.getsize(wav_path) > FALLBACK_WAV_BYTES:
        return tid, wav_path

    if _try_gtts(clean, wav_path):
        print(f"[TTS-SERVER] Berhasil generate via gTTS: {wav_path}")
        _prune_custom_cache(cache_dir, active_key=key)
        return tid, wav_path

    if _try_windows_sapi(clean, wav_path):
        print(f"[TTS-SERVER] Berhasil generate via Windows SAPI: {wav_path}")
        _prune_custom_cache(cache_dir, active_key=key)
        return tid, wav_path

    if _try_espeak(clean, wav_path):
        print(f"[TTS-SERVER] Berhasil generate via espeak: {wav_path}")
        _prune_custom_cache(cache_dir, active_key=key)
        return tid, wav_path

    # Simpan fallback ke file terpisah agar tidak meracuni cache utama
    fallback_path = os.path.join(cache_dir, "_fallback_beep.wav")
    if not os.path.exists(fallback_path):
        _write_fallback_tone(fallback_path)
    print("[TTS-SERVER] PERINGATAN: Semua engine TTS gagal, mengirim beep fallback.")
    return tid, fallback_path