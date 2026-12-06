from datetime import datetime, timezone, timedelta
from flask import Blueprint, jsonify, request
from flask_login import login_required
from app.models.room import Room
from app.models.device import Device
from app.models.reading import Reading
from app.models.alert import AlertEvent, AppSetting, format_dt_tz
from app.services.classifier import RuleBasedClassifier

bp = Blueprint('api_rooms', __name__, url_prefix='/api/v1')

@bp.route('/rooms', methods=['GET'])
@login_required
def get_rooms():
    rooms = Room.query.order_by(Room.floor, Room.id).all()
    results = []
    for r in rooms:
        latest = Reading.query.filter_by(room_id=r.id).order_by(Reading.measured_at.desc()).first()
        active_alert = AlertEvent.query.filter_by(room_id=r.id, status='OPEN').first()
        leq_30s = RuleBasedClassifier.calculate_leq_30s(r.id)
        
        status = 'TENANG'
        if active_alert:
            status = active_alert.level
        elif leq_30s >= r.threshold_noisy:
            status = 'RIBUT'
        elif leq_30s >= r.threshold_warning:
            status = 'WASPADA'
        elif leq_30s >= r.threshold_normal:
            status = 'NORMAL'

        results.append({
            'id': r.id,
            'name': r.name,
            'floor': r.floor,
            'status': status,
            'db_current': latest.db_avg if latest else 35.0,
            'db_peak': RuleBasedClassifier.calculate_peak_30s(r.id),
            'leq_30s': leq_30s,
            'thresholds': {
                'normal': r.threshold_normal,
                'warning': r.threshold_warning,
                'noisy': r.threshold_noisy,
                'peak': r.threshold_peak
            }
        })
    return jsonify({'rooms': results}), 200

@bp.route('/rooms/<int:room_id>/readings', methods=['GET'])
@login_required
def get_room_readings(room_id):
    limit = min(int(request.args.get('limit', 50)), 200)
    readings = Reading.query.filter_by(room_id=room_id).order_by(Reading.measured_at.desc()).limit(limit).all()
    
    tz_name = AppSetting.get_val('display_timezone', 'UTC')
    leq_30s = RuleBasedClassifier.calculate_leq_30s(room_id)
    latest = readings[0] if readings else None
    data = [{
        'id': r.id,
        'device_code': r.device.device_code if r.device else '-',
        'db_avg': r.db_avg,
        'db_peak': r.db_peak,
        'time_str': format_dt_tz(r.measured_at, tz_name).split(' ')[1],
        'timestamp': int((r.measured_at if r.measured_at.tzinfo else r.measured_at.replace(tzinfo=timezone.utc)).timestamp()),
        'ingress': r.ingress_path
    } for r in reversed(readings)]
    
    room_devices = Device.query.filter_by(room_id=room_id).order_by(Device.id).all()
    devices_data = []
    for d in room_devices:
        lr = Reading.query.filter_by(device_id=d.id).order_by(Reading.measured_at.desc()).first()
        devices_data.append({
            'id': d.id,
            'device_code': d.device_code,
            'name': d.name,
            'status': d.status,
            'latest_db': round(lr.db_avg, 1) if lr else None,
            'sensors': [dict(s, type=s.get('type') or (([t.strip() for t in (d.sensor_type or '').split(',') if t.strip()] or ['KY-037'])[i] if i < len([t.strip() for t in (d.sensor_type or '').split(',') if t.strip()] or ['KY-037']) else ([t.strip() for t in (d.sensor_type or '').split(',') if t.strip()] or ['KY-037'])[-1])) for i, s in enumerate(d.last_sensors)],
            'time_str': format_dt_tz(d.last_seen, tz_name) if d.last_seen else 'N/A',
        })

    return jsonify({
        'room_id': room_id,
        'count': len(data),
        'leq_30s': leq_30s,
        'db_peak': RuleBasedClassifier.calculate_peak_30s(room_id),
        'devices': devices_data,
        'readings': data
    }), 200
