from datetime import datetime, timezone
from flask import Blueprint, jsonify, request, abort
from flask_login import login_required, current_user
from app.models.alert import AlertEvent, AuditLog
from app.models.room import Room
from app.security.ip_resolver import get_client_ip
from app.extensions import db

bp = Blueprint('api_alerts', __name__, url_prefix='/api/v1')

@bp.route('/alerts', methods=['GET'])
@login_required
def get_alerts():
    status = request.args.get('status')
    query = AlertEvent.query.join(Room).order_by(AlertEvent.started_at.desc())
    if status:
        query = query.filter(AlertEvent.status == status.upper())
        
    alerts = query.limit(50).all()
    return jsonify([{
        'id': a.id,
        'room_id': a.room_id,
        'room_name': a.room.name,
        'status': a.status,
        'level': a.level,
        'trigger_db': a.trigger_db,
        'started_at': a.started_at.isoformat(),
        'acknowledged_at': a.acknowledged_at.isoformat() if a.acknowledged_at else None,
        'resolved_at': a.resolved_at.isoformat() if a.resolved_at else None,
        'telegram_sent': a.telegram_sent
    } for a in alerts]), 200

@bp.route('/alerts/<int:alert_id>/ack', methods=['POST'])
@login_required
def acknowledge_alert(alert_id):
    alert = db.session.get(AlertEvent, alert_id)
    if not alert:
        abort(404, description="Alert tidak ditemukan")
        
    alert.status = 'ACKNOWLEDGED'
    alert.acknowledged_at = datetime.now(timezone.utc)
    alert.acknowledged_by = current_user.id
    
    log = AuditLog(
        user_id=current_user.id,
        action='ALERT_ACKNOWLEDGE',
        target_type='AlertEvent',
        target_id=str(alert.id),
        ip_address=get_client_ip(),
        details=f"Petugas {current_user.username} menanggapi alert di ruangan {alert.room_id}"
    )
    db.session.add(log)
    db.session.commit()
    
    return jsonify({'status': 'acknowledged', 'alert_id': alert.id}), 200
