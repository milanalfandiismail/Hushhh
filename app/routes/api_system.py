import os
import sqlite3
import time
from datetime import datetime, timezone
from flask import Blueprint, jsonify, current_app
from flask_login import login_required
from app.models.device import Device
from app.models.reading import Reading
from app.models.alert import AlertEvent
from app.security.ip_resolver import is_tunnel_ingress

bp = Blueprint('api_system', __name__, url_prefix='/api/v1')

@bp.route('/system/status', methods=['GET'])
@login_required
def system_status():
    deploy_mode = current_app.config.get('DEPLOY_MODE', 'hybrid')
    total_devices = Device.query.count()
    online_devices = Device.query.filter_by(status='ONLINE').count()
    open_alerts = AlertEvent.query.filter_by(status='OPEN').count()
    total_readings = Reading.query.count()
    
    # DB Size check
    db_path = current_app.config.get('DB_PATH')
    db_size_kb = 0
    if db_path and os.path.exists(db_path):
        db_size_kb = round(os.path.getsize(db_path) / 1024, 1)

    return jsonify({
        'mode': deploy_mode.upper(),
        'ingress': 'TUNNEL' if is_tunnel_ingress() else 'LAN',
        'database': {
            'journal_mode': 'WAL',
            'size_kb': db_size_kb,
            'total_readings': total_readings
        },
        'devices': {
            'total': total_devices,
            'online': online_devices
        },
        'alerts_open': open_alerts,
        'server_timestamp': int(time.time()),
        'version': '1.0.0-uas'
    }), 200
