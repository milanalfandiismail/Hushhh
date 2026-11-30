from flask import Blueprint, render_template, request, redirect, url_for, flash
from flask_login import login_required, current_user
from app.models.room import Room
from app.models.device import Device
from app.models.reading import Reading
from app.models.alert import AlertEvent, AuditLog
from app.services.classifier import RuleBasedClassifier
from app.extensions import db

bp = Blueprint('web_dashboard', __name__)

@bp.route('/')
@login_required
def index():
    return redirect(url_for('web_dashboard.dashboard'))

@bp.route('/dashboard')
@login_required
def dashboard():
    rooms = Room.query.order_by(Room.floor, Room.id).all()
    room_data = []
    for r in rooms:
        latest = Reading.query.filter_by(room_id=r.id).order_by(Reading.measured_at.desc()).first()
        active_alert = AlertEvent.query.filter_by(room_id=r.id, status='OPEN').first()
        leq = RuleBasedClassifier.calculate_leq_30s(r.id)
        
        status = 'TENANG'
        if active_alert:
            status = active_alert.level
        elif leq >= r.threshold_noisy:
            status = 'RIBUT'
        elif leq >= r.threshold_warning:
            status = 'WASPADA'
        elif leq >= r.threshold_normal:
            status = 'NORMAL'

        room_data.append({
            'room': r,
            'status': status,
            'db_avg': latest.db_avg if latest else 32.5,
            'db_peak': latest.db_peak if latest else 36.0,
            'leq_30s': leq
        })

    recent_alerts = AlertEvent.query.order_by(AlertEvent.started_at.desc()).limit(10).all()
    return render_template('dashboard.html', rooms=room_data, alerts=recent_alerts, active_nav='dashboard')

@bp.route('/rooms/<int:room_id>')
@login_required
def room_detail(room_id):
    room = db.session.get(Room, room_id)
    if not room:
        return redirect(url_for('web_dashboard.dashboard'))
    readings = Reading.query.filter_by(room_id=room.id).order_by(Reading.measured_at.desc()).limit(30).all()
    alerts = AlertEvent.query.filter_by(room_id=room.id).order_by(AlertEvent.started_at.desc()).limit(5).all()
    return render_template('room_detail.html', room=room, readings=readings, alerts=alerts, active_nav='rooms')

@bp.route('/alerts')
@login_required
def alerts():
    all_alerts = AlertEvent.query.order_by(AlertEvent.started_at.desc()).all()
    return render_template('alerts.html', alerts=all_alerts, active_nav='alerts')

@bp.route('/devices')
@login_required
def devices():
    all_devices = Device.query.all()
    all_rooms = Room.query.all()
    return render_template('devices.html', devices=all_devices, rooms=all_rooms, active_nav='devices')

@bp.route('/settings', methods=['GET', 'POST'])
@login_required
def settings():
    rooms = Room.query.all()
    if request.method == 'POST':
        room_id = request.form.get('room_id')
        r = db.session.get(Room, int(room_id))
        if r:
            r.threshold_normal = float(request.form.get('threshold_normal', r.threshold_normal))
            r.threshold_warning = float(request.form.get('threshold_warning', r.threshold_warning))
            r.threshold_noisy = float(request.form.get('threshold_noisy', r.threshold_noisy))
            r.threshold_peak = float(request.form.get('threshold_peak', r.threshold_peak))
            r.cooldown_minutes = int(request.form.get('cooldown_minutes', r.cooldown_minutes))
            db.session.commit()
            flash('Ambang batas berhasil diperbarui.', 'success')
    return render_template('settings.html', rooms=rooms, active_nav='settings')

@bp.route('/system')
@login_required
def system():
    devices = Device.query.all()
    logs = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(15).all()
    return render_template('system.html', devices=devices, logs=logs, active_nav='system')
