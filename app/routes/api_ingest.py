import time
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, current_app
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

    for item in items:
        # Ambil device_id & room_id dari pemilik Bearer Token jika tidak dikirim ESP32
        dev_code = item.get('device_id') or device.device_code
        room_id = item.get('room_id') if item.get('room_id') is not None else device.room_id
        ts = item.get('timestamp')
        seq = item.get('seq_number')
        nonce = item.get('nonce')
        db_avg = item.get('db_avg')
        db_peak = item.get('db_peak', db_avg)

        if not all([room_id, ts is not None, seq is not None, nonce, db_avg is not None]):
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
            ingress_path=ingress
        )
        db.session.add(reading)
        saved_count += 1

        # Run Classifier on Room
        room = db.session.get(Room, int(room_id))
        if room:
            eval_result = RuleBasedClassifier.evaluate(room, float(db_avg), float(db_peak))
            if eval_result.get('new_alert_created'):
                alert = db.session.get(AlertEvent, eval_result['alert_id'])
                if alert:
                    TelegramNotifier.send_alert(alert, room)

    req_latency = items[0].get('latency_ms') if isinstance(items[0], dict) else None
    device.last_latency_ms = int(req_latency) if req_latency is not None else max(1, int((time.perf_counter() - t0) * 1000))
    hb_data = request.get_json(silent=True) or {}
    if hb_data.get('latency_ms') is not None:
        device.last_latency_ms = int(hb_data['latency_ms'])
    device.status = 'ONLINE'
    device.last_seen = datetime.now(timezone.utc)
    db.session.commit()

    room_obj = device.room
    return jsonify({
        'status': 'success',
        'saved_readings': saved_count,
        'room_status': eval_result.get('status') if eval_result else None,
        'actuator_mode': device.actuator_mode or 'AUTO',
        'warning_db': room_obj.threshold_warning if room_obj else 60.0
    }), 201

@bp.route('/devices/heartbeat', methods=['POST'])
@device_token_required
def heartbeat(device):
    """IoT Node Liveness Heartbeat."""
    if not rate_limiter.is_allowed(f"hb:{device.id}", max_requests=current_app.config.get('RATE_LIMIT_HEARTBEAT', 1), window_sec=1.0):
        return jsonify({'error': 'Rate limit exceeded'}), 429
        
    device.status = 'ONLINE'
    device.last_seen = datetime.now(timezone.utc)
    db.session.commit()
    return jsonify({'status': 'alive', 'device_code': device.device_code, 'actuator_mode': device.actuator_mode or 'AUTO'}), 200
