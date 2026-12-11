from datetime import datetime, timezone
import os
from datetime import datetime, timezone
from flask import Blueprint, render_template, request, redirect, url_for, flash, current_app
from flask_login import login_required, current_user
from app.models.room import Room
from app.models.device import Device
from app.models.reading import Reading
from app.models.alert import AlertEvent, AuditLog, AppSetting, TZ_OFFSETS, format_dt_tz
from app.services.telegram import TelegramNotifier, DEFAULT_TEMPLATE, DEFAULT_RESOLVED_TEMPLATE
from app.models.user import User
from app.security.auth import require_role
from app.services.classifier import RuleBasedClassifier
from app.extensions import db

bp = Blueprint('web_dashboard', __name__)


def _parse_sensor_types_from_form():
    items = [v.strip() for v in request.form.getlist('sensor_types[]') if v and v.strip()]
    if not items:
        single = (request.form.get('sensor_type') or '').strip()
        if single:
            items = [p.strip() for p in single.split(',') if p.strip()]
    return ', '.join(items) if items else 'KY-037'


def _enrich_sensors(sensors, device_sensor_type):
    types = [t.strip() for t in (device_sensor_type or '').split(',') if t.strip()] or ['KY-037']
    out = []
    for idx, s in enumerate(sensors or []):
        item = dict(s)
        if not item.get('type'):
            item['type'] = types[idx] if idx < len(types) else types[-1]
        out.append(item)
    return out


def _audit(action, details=''):
    uid = current_user.id if current_user and current_user.is_authenticated else None
    db.session.add(AuditLog(
        user_id=uid,
        action=action,
        ip_address=request.remote_addr,
        details=details,
    ))


def _whole_db(val, default_val):
    try:
        return float(int(float(val)))
    except (TypeError, ValueError):
        return float(int(float(default_val)))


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
            'leq_30s': leq,
        })

    recent_alerts = AlertEvent.query.order_by(AlertEvent.started_at.desc()).limit(5).all()
    return render_template('dashboard.html', rooms=room_data, all_rooms=rooms, alerts=recent_alerts, active_nav='dashboard')


@bp.route('/rooms')
@login_required
def rooms_index():
    first_room = Room.query.order_by(Room.floor, Room.id).first()
    if first_room:
        return redirect(url_for('web_dashboard.room_detail', room_id=first_room.id))
    return render_template('room_detail.html', room=None, all_rooms=[], readings=[], alerts=[], active_nav='rooms')


@bp.route('/rooms/<int:room_id>')
@login_required
def room_detail(room_id):
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    room = db.session.get(Room, room_id)
    if not room:
        return redirect(url_for('web_dashboard.rooms_index'))
    tz_name = AppSetting.get_val('display_timezone', 'UTC')
    page = request.args.get('page', 1, type=int)
    per_page = _resolve_per_page(default=8)
    pagination = Reading.query.filter_by(room_id=room.id).order_by(Reading.measured_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    readings = pagination.items
    alerts = AlertEvent.query.filter_by(room_id=room.id).order_by(AlertEvent.started_at.desc()).limit(5).all()
    leq_30s = RuleBasedClassifier.calculate_leq_30s(room.id)
    latest_peak = RuleBasedClassifier.calculate_peak_30s(room.id) if readings else '--.-'
    room_devices = Device.query.filter_by(room_id=room.id).order_by(Device.id).all()
    device_cards = []
    for d in room_devices:
        lr = Reading.query.filter_by(device_id=d.id).order_by(Reading.measured_at.desc()).first()
        device_cards.append({
            'id': d.id,
            'device_code': d.device_code,
            'name': d.name,
            'status': d.status,
            'latest_db': round(lr.db_avg, 1) if lr else None,
            'sensors': _enrich_sensors(d.last_sensors, d.sensor_type),
            'last_seen': d.last_seen,
        })
    formatted_readings = [{
        'time_str': format_dt_tz(r.measured_at, tz_name).split(' ')[1],
        'device_code': r.device.device_code if r.device else '-',
        'db_avg': r.db_avg
    } for r in readings]
    return render_template(
        'room_detail.html',
        room=room,
        all_rooms=all_rooms,
        device_cards=device_cards,
        readings=formatted_readings,
        pagination=pagination,
        per_page=per_page,
        leq_30s=leq_30s,
        latest_peak=latest_peak,
        alerts=alerts,
        active_nav='rooms'
    )


@bp.route('/rooms/create', methods=['POST'])
@login_required
def create_room_web():
    name = (request.form.get('name') or '').strip()
    floor = int(request.form.get('floor') or 1)
    description = (request.form.get('description') or '').strip()
    if not name or Room.query.filter_by(name=name).first():
        flash('Nama ruangan wajib diisi dan tidak boleh duplikat.', 'error')
        return redirect(url_for('web_dashboard.dashboard'))
    room = Room(
        name=name,
        floor=floor,
        description=description or None,
        threshold_normal=_whole_db(request.form.get('threshold_normal'), 45),
        threshold_warning=_whole_db(request.form.get('threshold_warning'), 55),
        threshold_noisy=_whole_db(request.form.get('threshold_noisy'), 65),
        threshold_peak=_whole_db(request.form.get('threshold_peak'), 85),
    )
    db.session.add(room)
    _audit('ROOM_CREATE', f'Tambah ruangan {room.name}')
    db.session.commit()
    flash(f'Ruangan {room.name} berhasil ditambahkan.', 'success')
    return redirect(url_for('web_dashboard.dashboard'))


@bp.route('/rooms/<int:room_id>/edit', methods=['POST'])
@login_required
def edit_room_web(room_id):
    room = db.session.get(Room, room_id)
    if room:
        name = (request.form.get('name') or '').strip()
        if name:
            room.name = name
        room.floor = int(request.form.get('floor') or room.floor)
        room.description = (request.form.get('description') or '').strip() or None
        room.threshold_normal = _whole_db(request.form.get('threshold_normal'), room.threshold_normal)
        room.threshold_warning = _whole_db(request.form.get('threshold_warning'), room.threshold_warning)
        room.threshold_noisy = _whole_db(request.form.get('threshold_noisy'), room.threshold_noisy)
        room.threshold_peak = _whole_db(request.form.get('threshold_peak'), room.threshold_peak)
        _audit('ROOM_EDIT', f'Ubah ruangan {room.name}')
        db.session.commit()
        flash(f'Ruangan {room.name} berhasil diperbarui.', 'success')
    return redirect(request.referrer or url_for('web_dashboard.dashboard'))


@bp.route('/rooms/<int:room_id>/delete', methods=['POST'])
@login_required
def delete_room_web(room_id):
    room = db.session.get(Room, room_id)
    if room:
        Device.query.filter_by(room_id=room.id).update({'room_id': None})
        Reading.query.filter_by(room_id=room.id).delete()
        AlertEvent.query.filter_by(room_id=room.id).delete()
        _audit('ROOM_DELETE', f'Hapus ruangan {room.name}')
        db.session.delete(room)
        db.session.commit()
        flash(f'Ruangan {room.name} berhasil dihapus.', 'success')
    return redirect(url_for('web_dashboard.dashboard'))


def _resolve_per_page(default=10):
    val = request.args.get('per_page', type=int) or request.cookies.get('hushhh_per_page', type=int) or default
    return min(100, max(4, val))

@bp.route('/timezone', methods=['POST'])
@login_required
def set_timezone_web():
    tz = request.form.get('timezone', 'UTC')
    if tz in TZ_OFFSETS:
        AppSetting.set_val('display_timezone', tz)
        _audit('LOG_TIMEZONE_UPDATE', f'Ubah zona waktu ke {tz}')
        db.session.commit()
        flash(f'Zona waktu tampilan diubah ke {tz}.', 'success')
    return redirect(request.referrer or url_for('web_dashboard.dashboard'))

@bp.route('/alerts')
@login_required
def alerts():
    page = max(1, request.args.get('page', 1, type=int) or 1)
    per_page = _resolve_per_page(10)
    pagination = AlertEvent.query.order_by(AlertEvent.started_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('alerts.html', alerts=pagination.items, pagination=pagination, per_page=per_page, all_rooms=all_rooms, active_nav='alerts')


@bp.route('/devices')
@login_required
def devices():
    page = request.args.get('page', 1, type=int)
    per_page = _resolve_per_page(default=6)
    pagination = Device.query.order_by(Device.id).paginate(page=page, per_page=per_page, error_out=False)
    all_devices = pagination.items
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    latest_db_map = {}
    sensors_map = {}
    for d in all_devices:
        lr = Reading.query.filter_by(device_id=d.id).order_by(Reading.measured_at.desc()).first()
        latest_db_map[d.id] = round(lr.db_avg, 1) if lr else None
        sensors_map[d.id] = _enrich_sensors(d.last_sensors, d.sensor_type)
    return render_template('devices.html', devices=all_devices, pagination=pagination, per_page=per_page, latest_db_map=latest_db_map, sensors_map=sensors_map, rooms=all_rooms, all_rooms=all_rooms, active_nav='devices')


@bp.route('/devices/register', methods=['POST'])
@login_required
def register_device_web():
    device_code = (request.form.get('device_id') or '').strip()
    name = (request.form.get('device_name') or '').strip() or f"Node {device_code}"
    room_id = request.form.get('room_id')
    sensor_type = _parse_sensor_types_from_form()
    if device_code and not Device.query.filter_by(device_code=device_code).first():
        dev = Device(
            device_code=device_code,
            name=name,
            room_id=int(room_id) if room_id and room_id.isdigit() else None,
            sensor_type=sensor_type,
            speaker_enabled=(request.form.get('speaker_enabled') == '1') if 'speaker_enabled' in request.form else True,
            status='OFFLINE',
        )
        db.session.add(dev)
        db.session.flush()
        raw_token = dev.generate_token()
        _audit('DEVICE_REGISTER', f'Registrasi perangkat {device_code}')
        db.session.commit()
        flash(f'Perangkat {device_code} terdaftar.', 'success')
    else:
        flash('Device ID tidak valid atau sudah terdaftar.', 'error')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/devices/<int:device_id>/edit', methods=['POST'])
@login_required
def edit_device_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        name = (request.form.get('device_name') or '').strip()
        if name:
            dev.name = name
        room_id = request.form.get('room_id')
        dev.room_id = int(room_id) if room_id and room_id.isdigit() else None
        dev.sensor_type = _parse_sensor_types_from_form()
        if 'speaker_enabled' in request.form or 'speaker_field_present' in request.form:
            dev.speaker_enabled = (request.form.get('speaker_enabled') == '1')
            if not dev.speaker_enabled:
                dev.pending_tts_id = None
                dev.pending_tts_text = None
        _audit('DEVICE_EDIT', f'Ubah perangkat {dev.device_code}')
        db.session.commit()
        flash(f'Perangkat {dev.device_code} berhasil diperbarui.', 'success')
    return redirect(url_for('web_dashboard.devices'))



@bp.route('/devices/<int:device_id>/calibrate', methods=['POST'])
@login_required
def calibrate_device_web(device_id):
    """Antrekan target kalibrasi dB remote ke ESP32 (Opsi A)."""
    dev = db.session.get(Device, device_id)
    if dev:
        try:
            target_db = round(float(request.form.get('target_db')), 1)
            if not (30.0 <= target_db <= 120.0):
                raise ValueError('range')
            dev.pending_cal_db = target_db
            _audit('DEVICE_CALIBRATE_QUEUE', f'{dev.device_code} cal_target_db={target_db}')
            db.session.commit()
            flash(f'Kalibrasi {dev.device_code} ke {target_db} dB dijadwalkan (akan diterapkan ESP32).', 'success')
        except (TypeError, ValueError):
            flash('Nilai target kalibrasi harus antara 30.0 - 120.0 dB.', 'error')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/devices/<int:device_id>/offset', methods=['POST'])
@login_required
def set_device_offset_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        try:
            val = round(max(50.0, min(130.0, float(request.form.get('db_offset', 95.0)))), 1)
            dev.db_offset = val
            _audit('DEVICE_OFFSET_SET', f"{dev.device_code} offset_db={val}")
            db.session.commit()
            flash(f'Offset dB {dev.device_code} diatur ke {val}', 'success')
        except (TypeError, ValueError):
            flash('Offset dB tidak valid', 'error')
    return redirect(url_for('web_dashboard.devices'))

@bp.route('/devices/<int:device_id>/actuator', methods=['POST'])
@login_required
def set_device_actuator_web(device_id):
    """Kendali jarak jauh mode LED indikator ESP32 (AUTO / ON / OFF)."""
    dev = db.session.get(Device, device_id)
    mode = (request.form.get('mode') or '').strip().upper()
    if dev and mode in ('AUTO', 'ON', 'OFF'):
        dev.actuator_mode = mode
        _audit('DEVICE_ACTUATOR_SET', f'Set LED {dev.device_code} ke {mode}')
        db.session.commit()
        flash(f'Mode LED {dev.device_code} diubah ke {mode}.', 'success')
    return redirect(request.referrer or url_for('web_dashboard.devices'))

@bp.route('/devices/<int:device_id>/speaker', methods=['POST'])
@login_required
def set_device_speaker_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        state = (request.form.get('state') or '').strip().upper()
        if state in ('ON', 'OFF'):
            dev.speaker_enabled = (state == 'ON')
        else:
            dev.speaker_enabled = not bool(getattr(dev, 'speaker_enabled', True))
        if not dev.speaker_enabled:
            dev.pending_tts_id = None
            dev.pending_tts_text = None
        _audit('DEVICE_SPEAKER_SET', f'{dev.device_code} speaker={dev.speaker_enabled}')
        db.session.commit()
        flash(f'Speaker {dev.device_code} {"AKTIF" if dev.speaker_enabled else "MUTE"}.', 'success')
    return redirect(request.referrer or url_for('web_dashboard.devices'))


@bp.route('/tts/send', methods=['POST'])
@login_required
def send_tts_web():
    from app.services.tts import get_or_create_wav
    target = (request.form.get('target') or 'all').strip()
    text = (request.form.get('tts_text') or '').strip()[:250]
    if not text:
        flash('Teks TTS tidak boleh kosong.', 'error')
        return redirect(request.referrer or url_for('web_dashboard.dashboard'))
    q = Device.query.filter_by(speaker_enabled=True)
    if target.startswith('room:') and target[5:].isdigit():
        q = q.filter_by(room_id=int(target[5:]))
    elif target.startswith('device:') and target[7:].isdigit():
        q = q.filter_by(id=int(target[7:]))
    targets = q.all()
    if not targets:
        flash('Tidak ada perangkat dengan speaker aktif pada target.', 'error')
        return redirect(request.referrer or url_for('web_dashboard.dashboard'))
    cache_dir = os.path.join(current_app.instance_path, 'tts_cache')
    tid, _ = get_or_create_wav(text, cache_dir)
    now_utc = datetime.now(timezone.utc)
    for d in targets:
        d.pending_tts_text = text
        d.pending_tts_id = tid
        d.last_tts_at = now_utc
    _audit('TTS_SEND', f'target={target} count={len(targets)} text={text[:60]}')
    db.session.commit()
    flash(f'TTS dikirim ke {len(targets)} perangkat.', 'success')
    return redirect(request.referrer or url_for('web_dashboard.dashboard'))


@bp.route('/devices/<int:device_id>/delete', methods=['POST'])
@login_required
def delete_device_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        AlertEvent.query.filter_by(device_id=dev.id).update({'device_id': None})
        Reading.query.filter_by(device_id=dev.id).delete()
        _audit('DEVICE_DELETE', f'Hapus perangkat {dev.device_code}')
        db.session.delete(dev)
        db.session.commit()
        flash(f'Perangkat {dev.device_code} berhasil dihapus.', 'success')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/devices/<int:device_id>/rotate', methods=['POST'])
@login_required
def rotate_device_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        dev.generate_token()
        _audit('DEVICE_ROTATE_TOKEN', f'Rotate token {dev.device_code}')
        db.session.commit()
        flash(f'Token baru {dev.device_code} berhasil dibuat.', 'success')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/settings', methods=['GET', 'POST'])
@login_required
def settings():
    rooms = Room.query.order_by(Room.floor, Room.id).all()
    if request.method == 'POST':
        if request.form.get('action') == 'save_rule':
            win = max(1, min(60, int(float(request.form.get('leq_window_seconds') or 5))))
            hyst = max(0, min(10, int(float(request.form.get('hysteresis_db') or 2))))
            AppSetting.set_val('leq_window_seconds', str(win))
            AppSetting.set_val('hysteresis_db', str(hyst))
            _audit('RULE_UPDATE', f'Ubah rule Leq={win}s, histeresis={hyst}dB')
            db.session.commit()
            flash(f'Aturan evaluasi disimpan (Jendela Leq {win} detik, Histeresis {hyst} dB).', 'success')
            return redirect(url_for('web_dashboard.settings'))

        room_id = request.form.get('room_id')
        r = db.session.get(Room, int(room_id)) if room_id and room_id.isdigit() else None
        if r:
            r.threshold_normal = _whole_db(request.form.get('threshold_normal'), r.threshold_normal)
            r.threshold_warning = _whole_db(request.form.get('threshold_warning'), r.threshold_warning)
            r.threshold_noisy = _whole_db(request.form.get('threshold_noisy'), r.threshold_noisy)
            r.threshold_peak = _whole_db(request.form.get('threshold_peak'), r.threshold_peak)
            try:
                cd_sec = int(float(request.form.get('cooldown_seconds', r.cooldown_seconds)))
            except (TypeError, ValueError):
                cd_sec = r.cooldown_seconds
            r.cooldown_seconds = max(0, min(3600, cd_sec))
            _audit('THRESHOLD_UPDATE', f'Ubah ambang batas {r.name}')
            db.session.commit()
            flash('Ambang batas berhasil diperbarui.', 'success')
            return redirect(url_for('web_dashboard.settings'))
    leq_window_seconds = RuleBasedClassifier.get_window_seconds()
    hysteresis_db = int(RuleBasedClassifier.get_hysteresis_db())
    return render_template(
        'settings.html',
        rooms=rooms,
        all_rooms=rooms,
        leq_window_seconds=leq_window_seconds,
        hysteresis_db=hysteresis_db,
        active_nav='settings'
    )


@bp.route('/users')
@login_required
@require_role('admin')
def users():
    page = request.args.get('page', 1, type=int)
    per_page = _resolve_per_page(default=10)
    pagination = User.query.order_by(User.id).paginate(page=page, per_page=per_page, error_out=False)
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('users.html', users=pagination.items, pagination=pagination, per_page=per_page, all_rooms=all_rooms, active_nav='users')


@bp.route('/users/create', methods=['POST'])
@login_required
@require_role('admin')
def create_user_web():
    username = (request.form.get('username') or '').strip()
    password = request.form.get('password') or ''
    role = request.form.get('role', 'petugas')
    if role not in ('admin', 'petugas'):
        role = 'petugas'
    if not username or not password or User.query.filter_by(username=username).first():
        flash('Username/password tidak valid atau username sudah ada.', 'error')
        return redirect(url_for('web_dashboard.users'))
    u = User(username=username, role=role, is_active=True)
    u.set_password(password)
    db.session.add(u)
    _audit('USER_CREATE', f'Tambah user {u.username} ({u.role})')
    db.session.commit()
    flash(f'User {u.username} ({u.role}) berhasil ditambahkan.', 'success')
    return redirect(url_for('web_dashboard.users'))


@bp.route('/users/<int:user_id>/edit', methods=['POST'])
@login_required
@require_role('admin')
def edit_user_web(user_id):
    u = db.session.get(User, user_id)
    if u:
        new_username = (request.form.get('username') or '').strip()
        if new_username and new_username != u.username:
            if User.query.filter(User.username == new_username, User.id != u.id).first():
                flash(f'Username {new_username} sudah digunakan.', 'error')
                return redirect(url_for('web_dashboard.users'))
            u.username = new_username
        role = request.form.get('role')
        is_active = request.form.get('is_active')
        if u.id == current_user.id:
            if role in ('admin', 'petugas') and role != u.role:
                flash('Tidak dapat mengubah role akun yang sedang login.', 'error')
                return redirect(url_for('web_dashboard.users'))
            if is_active == '0':
                flash('Tidak dapat menonaktifkan akun yang sedang login.', 'error')
                return redirect(url_for('web_dashboard.users'))
        if role in ('admin', 'petugas'):
            u.role = role
        if is_active is not None:
            u.is_active = is_active == '1'
        password = (request.form.get('password') or '').strip()
        if password:
            u.set_password(password)
        _audit('USER_EDIT', f'Ubah user {u.username}')
        db.session.commit()
        flash(f'User {u.username} berhasil diperbarui.', 'success')
    return redirect(url_for('web_dashboard.users'))


@bp.route('/users/<int:user_id>/delete', methods=['POST'])
@login_required
@require_role('admin')
def delete_user_web(user_id):
    if user_id == current_user.id:
        flash('Tidak dapat menghapus akun yang sedang login.', 'error')
        return redirect(url_for('web_dashboard.users'))
    u = db.session.get(User, user_id)
    if u:
        _audit('USER_DELETE', f'Hapus user {u.username}')
        db.session.delete(u)
        db.session.commit()
        flash(f'User {u.username} berhasil dihapus.', 'success')
    return redirect(url_for('web_dashboard.users'))


@bp.route('/system')
@login_required
def system():
    devices_list = Device.query.all()
    logs = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(15).all()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('system.html', devices=devices_list, logs=logs, all_rooms=all_rooms, active_nav='system')


@bp.route('/alerts/acknowledge', methods=['POST'])
@login_required
def acknowledge_alert_web():
    alert_id = request.form.get('alert_id')
    notes = (request.form.get('action_notes') or '').strip()
    if alert_id and alert_id.isdigit():
        alert = db.session.get(AlertEvent, int(alert_id))
        if alert:
            alert.status = 'ACKNOWLEDGED'
            alert.acknowledged_at = datetime.now(timezone.utc)
            alert.acknowledged_by = current_user.id
            db.session.add(AuditLog(
                user_id=current_user.id,
                action='ACK_ALERT',
                target_type='AlertEvent',
                target_id=str(alert.id),
                ip_address=request.remote_addr,
                details=notes or 'Diakui via dashboard web',
            ))
            db.session.commit()
            flash(f'Alert #{alert.id} berhasil diakui.', 'success')
    return redirect(url_for('web_dashboard.alerts'))


@bp.route('/notifications', methods=['GET', 'POST'])
@login_required
def notifications():
    if request.method == 'POST':
        AppSetting.set_val('telegram_enabled', '1' if request.form.get('telegram_enabled') == '1' else '0')
        AppSetting.set_val('telegram_bot_token', (request.form.get('bot_token') or '').strip())
        AppSetting.set_val('telegram_chat_id', (request.form.get('chat_id') or '').strip())
        AppSetting.set_val('telegram_message_template', request.form.get('message_template') or DEFAULT_TEMPLATE)
        AppSetting.set_val('telegram_resolved_template', request.form.get('resolved_template') or DEFAULT_RESOLVED_TEMPLATE)
        db.session.add(AuditLog(
            user_id=current_user.id,
            action='UPDATE_NOTIFICATION_CONFIG',
            ip_address=request.remote_addr,
            details='Konfigurasi notifikasi Telegram diperbarui',
        ))
        db.session.commit()
        flash('Konfigurasi notifikasi Telegram disimpan.', 'success')
        return redirect(url_for('web_dashboard.notifications'))

    cfg = TelegramNotifier.get_config()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('notifications.html', cfg=cfg, all_rooms=all_rooms, active_nav='notifications')


@bp.route('/notifications/test', methods=['POST'])
@login_required
def notifications_test():
    cfg = TelegramNotifier.get_config()
    ok = TelegramNotifier.send_raw(cfg['bot_token'], cfg['chat_id'], 'Tes koneksi notifikasi *Hushhh Telemetry v0.0.1* berhasil.')
    flash('Pesan tes Telegram berhasil dikirim.' if ok else 'Gagal mengirim tes Telegram. Periksa Bot Token & Chat ID.', 'success' if ok else 'error')
    return redirect(url_for('web_dashboard.notifications'))


@bp.route('/logs', methods=['GET', 'POST'])
@login_required
def logs():
    if request.method == 'POST':
        tz = request.form.get('timezone', 'UTC')
        if tz in TZ_OFFSETS:
            AppSetting.set_val('display_timezone', tz)
            _audit('LOG_TIMEZONE_UPDATE', f'Ubah zona waktu log ke {tz}')
            db.session.commit()
            flash(f'Zona waktu tampilan diubah ke {tz}.', 'success')
        return redirect(url_for('web_dashboard.logs'))

    tz = AppSetting.get_val('display_timezone', 'UTC')
    page = max(1, request.args.get('page', 1, type=int) or 1)
    per_page = _resolve_per_page(12)
    pagination = AuditLog.query.order_by(AuditLog.timestamp.desc()).paginate(page=page, per_page=per_page, error_out=False)
    log_rows = [{
        'time_str': format_dt_tz(row.timestamp, tz),
        'username': row.user.username if row.user else 'SYSTEM',
        'action': row.action,
    } for row in pagination.items]
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('logs.html', logs=log_rows, pagination=pagination, per_page=per_page, current_tz=tz, tz_options=list(TZ_OFFSETS.keys()), all_rooms=all_rooms, active_nav='logs')
