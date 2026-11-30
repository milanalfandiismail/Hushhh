from datetime import datetime, timezone
from flask import Blueprint, jsonify, request, abort
from flask_login import login_required
from app.models.device import Device, DeviceToken
from app.models.room import Room
from app.models.alert import AuditLog
from app.security.auth import require_role
from app.security.ip_resolver import get_client_ip
from app.extensions import db

bp = Blueprint('api_devices', __name__, url_prefix='/api/v1')

@bp.route('/devices', methods=['GET'])
@login_required
def list_devices():
    devices = Device.query.all()
    return jsonify([{
        'id': d.id,
        'device_code': d.device_code,
        'name': d.name,
        'room_id': d.room_id,
        'room_name': d.room.name if d.room else None,
        'status': d.status,
        'sensor_type': d.sensor_type,
        'firmware_version': d.firmware_version,
        'last_seen': d.last_seen.isoformat() if d.last_seen else None
    } for d in devices]), 200

@bp.route('/devices', methods=['POST'])
@login_required
@require_role('admin')
def create_device():
    data = request.get_json() or {}
    device_code = data.get('device_code', '').strip()
    name = data.get('name', '').strip()
    room_id = data.get('room_id')

    if not device_code or not name:
        abort(400, description="device_code dan name wajib diisi")

    if Device.query.filter_by(device_code=device_code).first():
        abort(400, description="Device code sudah terdaftar")

    device = Device(
        device_code=device_code,
        name=name,
        room_id=room_id,
        sensor_type=data.get('sensor_type', 'INMP441_I2S'),
        status='OFFLINE'
    )
    db.session.add(device)
    db.session.flush()

    raw_token = device.generate_token()
    db.session.commit()

    return jsonify({
        'id': device.id,
        'device_code': device.device_code,
        'raw_token': raw_token,
        'message': 'Simpan token ini. Token hanya ditampilkan sekali.'
    }), 201

@bp.route('/devices/<int:device_id>/rotate', methods=['POST'])
@login_required
@require_role('admin')
def rotate_token(device_id):
    device = db.session.get(Device, device_id)
    if not device:
        abort(404, description="Device tidak ditemukan")

    raw_token = device.generate_token()
    db.session.commit()

    return jsonify({
        'device_id': device.id,
        'new_raw_token': raw_token,
        'message': 'Token lama telah dicabut. Masukkan token baru ke firmware device.'
    }), 200
