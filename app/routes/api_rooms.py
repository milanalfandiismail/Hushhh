from datetime import datetime, timezone, timedelta
from flask import Blueprint, jsonify, request
from flask_login import login_required
from app.models.room import Room
from app.models.reading import Reading
from app.models.alert import AlertEvent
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
            'db_peak': latest.db_peak if latest else 35.0,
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
    
    data = [{
        'id': r.id,
        'db_avg': r.db_avg,
        'db_peak': r.db_peak,
        'timestamp': int(r.measured_at.timestamp()),
        'ingress': r.ingress_path
    } for r in reversed(readings)]
    
    return jsonify({'room_id': room_id, 'count': len(data), 'readings': data}), 200
