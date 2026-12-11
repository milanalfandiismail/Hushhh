import json
import math
import time
from datetime import datetime, timezone
import os
from datetime import timedelta
from flask import Blueprint, request, jsonify, current_app, send_file, abort
from app.extensions import db
from app.security.auth import device_token_required
from app.security.anti_replay import nonce_cache
from app.security.rate_limiter import rate_limiter
from app.security.ip_resolver import get_client_ip, is_tunnel_ingress
from app.models.reading import Reading
from app.models.room import Room
from app.models.alert import AlertEvent
from app.services.classifier import RuleBasedClassifier
from app.services.telegram import TelegramNotifier
from app.services.tts import DEFAULT_TTS_MESSAGES, extract_cache_key, get_or_create_wav

def _channels_to_db(channels, db_offset: float):
    """Hitung dB rata-rata & puncak dari N channel ADC mentah (1..8 pin, 0..4095) di server."""
    if not isinstance(channels, list) or not (1 <= len(channels) <= 8):
        return None
    parsed = []
    for ch in channels:
        if not isinstance(ch, list) or not (1 <= len(ch) <= 512):
            return None
        try:
            vals = [float(x) for x in ch]
        except (TypeError, ValueError):
            return None
        if any(x < 0.0 or x > 4095.0 for x in vals):
            return None
        parsed.append(vals)

    def calc(arr):
        mean = sum(arr) / len(arr)
        norm = [(v - mean) / 2048.0 for v in arr]
        rms = math.sqrt(sum(n * n for n in norm) / len(norm))
        peak_amp = max(abs(n) for n in norm)
        db_val = max(30.0, min(120.0, 20.0 * math.log10(rms + 1e-6) + db_offset))
        return db_val, peak_amp

    results = [calc(arr) for arr in parsed]
    dbs = [r[0] for r in results]
    peaks = [r[1] for r in results]
    db_avg = round(max(30.0, min(120.0, sum(dbs) / len(dbs))), 1)
    peak_cand = 20.0 * math.log10(max(max(peaks), 1e-6)) + db_offset
    db_peak = round(max(db_avg, min(130.0, max(peak_cand, max(dbs)))), 1)
    return db_avg, db_peak

bp = Blueprint('api_ingest', __name__)

@bp.route('/ingest', methods=['POST'])
@device_token_required
def ingest(device):
    """IoT Acoustic Telemetry Ingestion (Single or Batch)."""
    t0 = time.perf_counter()
    if not rate_limiter.is_allowed(f"ingest:{device.id}", max_requests=current_app.config.get('RATE_LIMIT_INGEST', 10), window_sec=1.0):
        return jsonify({'error': 'Rate limit exceeded'}), 429

    payload = request.get_json(silent=True)
    if not payload:
        return jsonify({'error': 'Invalid JSON body'}), 400

    items = payload if isinstance(payload, list) else [payload]
    if len(items) > 10:
        return jsonify({'error': 'Batch size exceeds maximum limit of 10 items'}), 400

    saved_count = 0
    ingress = 'TUNNEL' if is_tunnel_ingress() else 'LAN'
    eval_result = None
    last_db_avg = None
    pending_tg_alerts = []
    pending_tg_resolved = []

    for item in items:
        # Ambil device_id & room_id dari pemilik Bearer Token jika tidak dikirim ESP32
        dev_code = item.get('device_id') or device.device_code
        room_id = item.get('room_id') if item.get('room_id') is not None else device.room_id
        ts = item.get('timestamp')
        seq = item.get('seq_number')
        nonce = item.get('nonce')
        offset = float(getattr(device, 'db_offset', 95.0) or 95.0)
        sensors_payload = None
        if isinstance(item.get('sensors'), list) and len(item.get('sensors')) >= 1:
            parsed_sensors = []
            for idx_s, s in enumerate(item.get('sensors')):
                if not isinstance(s, dict) or s.get('db') is None:
                    parsed_sensors = []
                    break
                try:
                    s_db = round(float(s.get('db')), 1)
                except (TypeError, ValueError):
                    parsed_sensors = []
                    break
                if not (30.0 <= s_db <= 120.0):
                    parsed_sensors = []
                    break
                parsed_sensors.append({
                    'pin': s.get('pin'),
                    'label': str(s.get('label') or f'S{idx_s + 1}')[:24],
                    'db': s_db,
                })
            if not parsed_sensors:
                continue
            s_vals = [x['db'] for x in parsed_sensors]
            db_avg = round(sum(s_vals) / len(s_vals), 1)
            db_peak = round(max(s_vals), 1)
            sensors_payload = json.dumps(parsed_sensors)
        elif 'channels' in item:
            conv = _channels_to_db(item.get('channels'), offset)
            if not conv:
                continue
            db_avg, db_peak = conv
        elif 'samples1' in item or 'samples2' in item:
            legacy_channels = [item[k] for k in ('samples1', 'samples2') if k in item]
            conv = _channels_to_db(legacy_channels, offset)
            if not conv:
                continue
            db_avg, db_peak = conv
        elif 'db' in item:
            db_avg = item.get('db')
            db_peak = db_avg
            if db_avg is None:
                continue
        else:
            db_avg = item.get('db_avg')
            db_peak = item.get('db_peak', db_avg)
            if db_avg is None:
                continue

        if not all([room_id, ts is not None, seq is not None, nonce]):
            continue

        if dev_code != device.device_code:
            continue

        if not (30.0 <= float(db_avg) <= 120.0) or not (float(db_avg) <= float(db_peak) <= 130.0):
            continue

        if not nonce_cache.is_valid_and_store(device.id, str(nonce), int(ts)):
            continue

        reading = Reading(
            device_id=device.id,
            room_id=int(room_id),
            db_avg=float(db_avg),
            db_peak=float(db_peak),
            seq_number=int(seq),
            nonce=str(nonce),
            measured_at=datetime.fromtimestamp(int(ts), tz=timezone.utc),
            ingress_path=ingress,
            sensors_json=sensors_payload,
        )
        db.session.add(reading)
        if sensors_payload is not None:
            device.last_sensors_json = sensors_payload
        saved_count += 1

        # Run Classifier on Room
        last_db_avg = float(db_avg)
        room = db.session.get(Room, int(room_id))
        if room:
            eval_result = RuleBasedClassifier.evaluate(room, float(db_avg), float(db_peak), device_id=device.id)
            if (eval_result.get('new_alert_created') or eval_result.get('escalated_to_ribut')) and eval_result.get('alert_id'):
                pair = (eval_result['alert_id'], room.id)
                if pair not in pending_tg_alerts:
                    pending_tg_alerts.append(pair)
            if eval_result.get('resolved_alert_id'):
                pending_tg_resolved.append((eval_result['resolved_alert_id'], room.id, float(eval_result.get('leq_30s') or db_avg)))
            if (eval_result.get('new_alert_created') or eval_result.get('escalated_to_ribut')) and eval_result.get('status') in DEFAULT_TTS_MESSAGES:
                tts_msg = DEFAULT_TTS_MESSAGES[eval_result['status']]
                now_utc = datetime.now(timezone.utc)
                cache_dir = os.path.join(current_app.instance_path, 'tts_cache')
                is_escalation = bool(eval_result.get('escalated_to_ribut'))
                room_cd_sec = max(0, int(getattr(room, 'cooldown_seconds', 30) or 0))
                for rdev in room.devices:
                    if getattr(rdev, 'speaker_enabled', True) and (is_escalation or not rdev.pending_tts_id):
                        last_t = rdev.last_tts_at
                        if last_t and last_t.tzinfo is None:
                            last_t = last_t.replace(tzinfo=timezone.utc)
                        if is_escalation or last_t is None or (now_utc - last_t) >= timedelta(seconds=room_cd_sec):
                            tid, _ = get_or_create_wav(tts_msg, cache_dir)
                            rdev.pending_tts_text = tts_msg
                            rdev.pending_tts_id = tid
                            rdev.last_tts_at = now_utc

    req_latency = items[0].get('latency_ms') if isinstance(items[0], dict) else None
    if req_latency is None and isinstance(payload, dict):
        req_latency = payload.get('latency_ms')
    if isinstance(req_latency, (int, float)) and req_latency >= 0:
        device.last_latency_ms = int(req_latency)
    else:
        device.last_latency_ms = max(1, int((time.perf_counter() - t0) * 1000))
    cal_target_db = device.pending_cal_db
    if cal_target_db is not None:
        device.last_cal_db = float(cal_target_db)
        device.pending_cal_db = None
    spk_on = bool(getattr(device, 'speaker_enabled', True))
    tts_id = device.pending_tts_id if spk_on else None
    tts_cacheable = bool(tts_id and (device.pending_tts_text or '') in DEFAULT_TTS_MESSAGES.values())
    if device.pending_tts_id is not None:
        device.pending_tts_id = None
        device.pending_tts_text = None
    device.status = 'ONLINE'
    device.last_seen = datetime.now(timezone.utc)
    db.session.commit()

    for alert_id, r_id in pending_tg_alerts:
        TelegramNotifier.send_alert_async(alert_id, r_id)
    for alert_id, r_id, cur_db in pending_tg_resolved:
        TelegramNotifier.send_resolved_async(alert_id, r_id, cur_db)

    room_obj = device.room
    warn_db = float(room_obj.threshold_warning) if room_obj else 60.0
    mode = device.actuator_mode or 'AUTO'
    if mode == 'ON':
        led_on = True
    elif mode == 'OFF':
        led_on = False
    else:
        led_on = bool(last_db_avg is not None and last_db_avg >= warn_db)
    return jsonify({
        'status': 'success',
        'saved_readings': saved_count,
        'room_status': eval_result.get('status') if eval_result else None,
        'actuator_mode': mode,
        'led_on': led_on,
        'warning_db': warn_db,
        'speaker_enabled': spk_on,
        **({'cal_target_db': float(cal_target_db)} if cal_target_db is not None else {}),
        **({'tts_id': tts_id, 'tts_url': f'/api/v1/tts/{tts_id}', 'tts_cacheable': tts_cacheable} if tts_id else {})
    }), 201

@bp.route('/devices/heartbeat', methods=['POST'])
@device_token_required
def heartbeat(device):
    """IoT Node Liveness Heartbeat."""
    if not rate_limiter.is_allowed(f"hb:{device.id}", max_requests=current_app.config.get('RATE_LIMIT_HEARTBEAT', 1), window_sec=1.0):
        return jsonify({'error': 'Rate limit exceeded'}), 429
        
    hb_data = request.get_json(silent=True) or {}
    if isinstance(hb_data, dict) and isinstance(hb_data.get('latency_ms'), (int, float)) and hb_data.get('latency_ms') >= 0:
        device.last_latency_ms = int(hb_data.get('latency_ms'))
    device.status = 'ONLINE'
    device.last_seen = datetime.now(timezone.utc)
    db.session.commit()
    mode = device.actuator_mode or 'AUTO'
    return jsonify({'status': 'alive', 'device_code': device.device_code, 'actuator_mode': mode, 'led_on': mode == 'ON'}), 200

@bp.route('/tts/<tts_id>', methods=['GET'])
@device_token_required
def get_tts_audio(device, tts_id):
    if not getattr(device, 'speaker_enabled', True):
        abort(403)
    key = extract_cache_key(tts_id)
    if not key:
        abort(404)
    cache_dir = os.path.join(current_app.instance_path, 'tts_cache')
    wav_path = os.path.join(cache_dir, f"{key}.wav")
    if not os.path.exists(wav_path):
        fallback_path = os.path.join(cache_dir, '_fallback_beep.wav')
        if os.path.exists(fallback_path):
            return send_file(fallback_path, mimetype='audio/wav')
        abort(404)
    return send_file(wav_path, mimetype='audio/wav')
