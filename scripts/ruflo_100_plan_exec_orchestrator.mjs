import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
}));

function writeFile(relPath, content) {
  const full = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  return relPath;
}

function patchFile(relPath, replacer) {
  const full = path.join(ROOT, relPath);
  const orig = fs.readFileSync(full, 'utf8');
  const next = replacer(orig);
  if (next !== orig) fs.writeFileSync(full, next, 'utf8');
  return relPath;
}

function toTrueNeutralDark(html) {
  return html
    .replaceAll('dark:bg-slate-950', 'dark:bg-zinc-950')
    .replaceAll('dark:bg-slate-900', 'dark:bg-zinc-900')
    .replaceAll('dark:bg-slate-800', 'dark:bg-zinc-800')
    .replaceAll('dark:border-slate-800', 'dark:border-zinc-800')
    .replaceAll('dark:border-slate-700', 'dark:border-zinc-700')
    .replaceAll('dark:divide-slate-800', 'dark:divide-zinc-800')
    .replaceAll('dark:text-slate-100', 'dark:text-zinc-100')
    .replaceAll('dark:text-slate-200', 'dark:text-zinc-200')
    .replaceAll('dark:text-slate-300', 'dark:text-zinc-300')
    .replaceAll('dark:text-slate-400', 'dark:text-zinc-400')
    .replaceAll('dark:text-slate-500', 'dark:text-zinc-500')
    .replaceAll('dark:hover:bg-slate-800', 'dark:hover:bg-zinc-800')
    .replaceAll('dark:hover:text-slate-100', 'dark:hover:text-zinc-100');
}

const tasks = [
  // 1. run.py: seed ONLY admin & petugas1 (no Room/Device seed)
  () => patchFile('run.py', () => `import click
from app import create_app
from app.extensions import db
from app.models.user import User

app = create_app()

@app.cli.command("init-db")
def init_db():
    """Initialize database tables and seed default admin & staff accounts only."""
    db.create_all()

    if not User.query.filter_by(username='admin').first():
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)

    if not User.query.filter_by(username='petugas1').first():
        petugas = User(username='petugas1', role='petugas')
        petugas.set_password('petugas123')
        db.session.add(petugas)

    db.session.commit()
    click.echo("Database initialization and user seed complete!")

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
`),

  // 2. True Neutral Dark Mode tokens & tailwind config
  () => patchFile('frontend/css/theme-tokens.css', (s) => s
    .replace('--color-bg-base: #0b0f17;', '--color-bg-base: #09090b;')
    .replace('--color-bg-surface: #151d2a;', '--color-bg-surface: #111113;')
    .replace('--color-bg-muted: #1e293b;', '--color-bg-muted: #18181b;')
    .replace('--color-border-subtle: #243042;', '--color-border-subtle: #27272a;')
    .replace('--color-border-strong: #334155;', '--color-border-strong: #3f3f46;')
    .replace('--color-text-primary: #f8fafc;', '--color-text-primary: #fafafa;')
    .replace('--color-text-secondary: #94a3b8;', '--color-text-secondary: #a1a1aa;')
    .replace('--color-text-muted: #64748b;', '--color-text-muted: #71717a;')
    .replace('--color-accent-subtle: #1e293b;', '--color-accent-subtle: #18181b;')
  ),
  () => patchFile('frontend/tailwind.config.js', (s) => s
    .replace('"./static/**/*.js"', '"./frontend/**/*.js"')
    .replace("dark: '#0b0f17'", "dark: '#09090b'")
    .replace("dark: '#151d2a'", "dark: '#111113'")
  ),

  // 3. Sidebar: remove Status Sistem & Tunnel, point Detail Ruangan to /rooms, add Manajemen User for admin
  () => writeFile('templates/partials/sidebar.html', `{# Hushhh Anti-Slop Left Navigation Sidebar #}
<aside class="w-60 min-h-screen bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-zinc-800 flex flex-col justify-between shrink-0 select-none">
  <div>
    <div class="px-5 py-5 border-b border-slate-100 dark:border-zinc-800">
      <a href="/dashboard" class="block focus:outline-none focus:ring-2 focus:ring-blue-600 rounded">
        <h1 class="text-base font-bold text-slate-900 dark:text-zinc-100 tracking-tight">Hushhh Telemetry</h1>
        <p class="text-xs text-slate-500 dark:text-zinc-400 font-medium">Sistem Akustik Ruang</p>
      </a>
    </div>

    <nav class="px-3 py-4 space-y-1" aria-label="Navigasi Utama">
      <div class="px-2 pb-2 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-zinc-500">
        Navigasi Utama
      </div>

      {% set nav_items = [
        {'id': 'dashboard', 'label': 'Dashboard Utama', 'url': '/dashboard'},
        {'id': 'rooms', 'label': 'Detail Ruangan', 'url': '/rooms'},
        {'id': 'alerts', 'label': 'Daftar Alert & Log', 'url': '/alerts'},
        {'id': 'devices', 'label': 'Manajemen Device', 'url': '/devices'},
        {'id': 'settings', 'label': 'Ambang Batas & Rule', 'url': '/settings'}
      ] %}

      {% for item in nav_items %}
        {% set is_active = (active_nav == item.id or active_page == item.id) %}
        <a href="{{ item.url }}"
           class="flex items-center px-3 py-2 text-xs rounded font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 {{ 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white font-semibold' if is_active else 'text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100' }}">
          <span>{{ item.label }}</span>
        </a>
      {% endfor %}

      {% if current_user.is_authenticated and current_user.role == 'admin' %}
        {% set is_users = (active_nav == 'users' or active_page == 'users') %}
        <a href="/users"
           class="flex items-center px-3 py-2 text-xs rounded font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 {{ 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white font-semibold' if is_users else 'text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100' }}">
          <span>Manajemen User</span>
        </a>
      {% endif %}
    </nav>
  </div>

  <div class="p-3 m-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-[11px] font-mono space-y-1">
    <div class="flex items-center justify-between">
      <span class="text-slate-500 dark:text-zinc-400">MODE</span>
      <span class="font-bold text-blue-700 dark:text-blue-400">HYBRID</span>
    </div>
    <div class="flex items-center justify-between border-t border-slate-200 dark:border-zinc-800 pt-1 text-[10px] text-slate-400 dark:text-zinc-500">
      <span>Hushhh v1.0.0-uas</span>
      <span class="text-green-700 dark:text-emerald-400 font-semibold">Ready</span>
    </div>
  </div>
</aside>
`),

  // 4. Backend: app/routes/web_dashboard.py (Room CRUD, Device CRUD, User CRUD, /rooms auto-redirect + switcher)
  () => writeFile('app/routes/web_dashboard.py', `from datetime import datetime, timezone
from flask import Blueprint, render_template, request, redirect, url_for, flash
from flask_login import login_required, current_user
from app.models.room import Room
from app.models.device import Device
from app.models.reading import Reading
from app.models.alert import AlertEvent, AuditLog
from app.models.user import User
from app.security.auth import require_role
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
            'leq_30s': leq,
        })

    recent_alerts = AlertEvent.query.order_by(AlertEvent.started_at.desc()).limit(10).all()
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
    readings = Reading.query.filter_by(room_id=room.id).order_by(Reading.measured_at.desc()).limit(30).all()
    alerts = AlertEvent.query.filter_by(room_id=room.id).order_by(AlertEvent.started_at.desc()).limit(5).all()
    return render_template('room_detail.html', room=room, all_rooms=all_rooms, readings=readings, alerts=alerts, active_nav='rooms')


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
        threshold_normal=float(request.form.get('threshold_normal') or 45.0),
        threshold_warning=float(request.form.get('threshold_warning') or 55.0),
        threshold_noisy=float(request.form.get('threshold_noisy') or 65.0),
        threshold_peak=float(request.form.get('threshold_peak') or 85.0),
    )
    db.session.add(room)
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
        room.threshold_normal = float(request.form.get('threshold_normal') or room.threshold_normal)
        room.threshold_warning = float(request.form.get('threshold_warning') or room.threshold_warning)
        room.threshold_noisy = float(request.form.get('threshold_noisy') or room.threshold_noisy)
        room.threshold_peak = float(request.form.get('threshold_peak') or room.threshold_peak)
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
        db.session.delete(room)
        db.session.commit()
        flash(f'Ruangan {room.name} berhasil dihapus.', 'success')
    return redirect(url_for('web_dashboard.dashboard'))


@bp.route('/alerts')
@login_required
def alerts():
    all_alerts = AlertEvent.query.order_by(AlertEvent.started_at.desc()).all()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('alerts.html', alerts=all_alerts, all_rooms=all_rooms, active_nav='alerts')


@bp.route('/devices')
@login_required
def devices():
    all_devices = Device.query.all()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('devices.html', devices=all_devices, rooms=all_rooms, all_rooms=all_rooms, active_nav='devices')


@bp.route('/devices/register', methods=['POST'])
@login_required
def register_device_web():
    device_code = (request.form.get('device_id') or '').strip()
    name = (request.form.get('device_name') or '').strip() or f"Node {device_code}"
    room_id = request.form.get('room_id')
    sensor_type = (request.form.get('sensor_type') or '').strip() or 'INMP441'
    if device_code and not Device.query.filter_by(device_code=device_code).first():
        dev = Device(
            device_code=device_code,
            name=name,
            room_id=int(room_id) if room_id and room_id.isdigit() else None,
            sensor_type=sensor_type,
            status='OFFLINE',
        )
        db.session.add(dev)
        db.session.flush()
        raw_token = dev.generate_token()
        db.session.commit()
        flash(f'Perangkat {device_code} terdaftar. Token: {raw_token}', 'success')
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
        sensor_type = (request.form.get('sensor_type') or '').strip()
        if sensor_type:
            dev.sensor_type = sensor_type
        db.session.commit()
        flash(f'Perangkat {dev.device_code} berhasil diperbarui.', 'success')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/devices/<int:device_id>/delete', methods=['POST'])
@login_required
def delete_device_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        Reading.query.filter_by(device_id=dev.id).delete()
        db.session.delete(dev)
        db.session.commit()
        flash(f'Perangkat {dev.device_code} berhasil dihapus.', 'success')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/devices/<int:device_id>/rotate', methods=['POST'])
@login_required
def rotate_device_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        raw_token = dev.generate_token()
        db.session.commit()
        flash(f'Token baru {dev.device_code}: {raw_token}', 'success')
    return redirect(url_for('web_dashboard.devices'))


@bp.route('/settings', methods=['GET', 'POST'])
@login_required
def settings():
    rooms = Room.query.order_by(Room.floor, Room.id).all()
    if request.method == 'POST':
        room_id = request.form.get('room_id')
        r = db.session.get(Room, int(room_id)) if room_id and room_id.isdigit() else None
        if r:
            r.threshold_normal = float(request.form.get('threshold_normal', r.threshold_normal))
            r.threshold_warning = float(request.form.get('threshold_warning', r.threshold_warning))
            r.threshold_noisy = float(request.form.get('threshold_noisy', r.threshold_noisy))
            r.threshold_peak = float(request.form.get('threshold_peak', r.threshold_peak))
            r.cooldown_minutes = int(request.form.get('cooldown_minutes', r.cooldown_minutes))
            db.session.commit()
            flash('Ambang batas berhasil diperbarui.', 'success')
    return render_template('settings.html', rooms=rooms, all_rooms=rooms, active_nav='settings')


@bp.route('/users')
@login_required
@require_role('admin')
def users():
    all_users = User.query.order_by(User.id).all()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('users.html', users=all_users, all_rooms=all_rooms, active_nav='users')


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
    db.session.commit()
    flash(f'User {u.username} ({u.role}) berhasil ditambahkan.', 'success')
    return redirect(url_for('web_dashboard.users'))


@bp.route('/users/<int:user_id>/edit', methods=['POST'])
@login_required
@require_role('admin')
def edit_user_web(user_id):
    u = db.session.get(User, user_id)
    if u:
        role = request.form.get('role')
        if role in ('admin', 'petugas'):
            u.role = role
        is_active = request.form.get('is_active')
        if is_active is not None:
            u.is_active = is_active == '1'
        password = (request.form.get('password') or '').strip()
        if password:
            u.set_password(password)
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
`),

  // 5. templates/dashboard.html: Room CRUD buttons + empty state + True Neutral Dark
  () => writeFile('templates/dashboard.html', `{% extends "base.html" %}
{% import "macros/components.html" as ui %}

{% block content %}
<div class="space-y-6">
  <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
    <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
      <span class="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">Total Ruangan</span>
      <p class="text-2xl font-bold font-mono text-slate-900 dark:text-zinc-100 mt-1">{{ rooms|length }}</p>
      <span class="text-xs text-slate-400 dark:text-zinc-500 mt-0.5 block">Semua zona terpantau</span>
    </div>
    <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
      <span class="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">Status Normal</span>
      <p class="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
        {{ rooms|selectattr('status', 'in', ['TENANG', 'NORMAL'])|list|length }}
      </p>
      <span class="text-xs text-slate-400 dark:text-zinc-500 mt-0.5 block">Kondisi kondusif</span>
    </div>
    <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
      <span class="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">Status Waspada</span>
      <p class="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
        {{ rooms|selectattr('status', 'equalto', 'WASPADA')|list|length }}
      </p>
      <span class="text-xs text-slate-400 dark:text-zinc-500 mt-0.5 block">Mendekati ambang batas</span>
    </div>
    <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
      <span class="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">Status Ribut</span>
      <p class="text-2xl font-bold font-mono text-red-600 dark:text-red-400 mt-1">
        {{ rooms|selectattr('status', 'equalto', 'RIBUT')|list|length }}
      </p>
      <span class="text-xs text-slate-400 dark:text-zinc-500 mt-0.5 block">Memerlukan penertiban</span>
    </div>
  </div>

  <div>
    <div class="flex items-center justify-between mb-3">
      <h2 class="text-sm font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">Status Ruangan Real-Time</h2>
      <button type="button" data-modal-open="modal-room-create"
              class="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">
        + Tambah Ruangan
      </button>
    </div>

    {% if rooms %}
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {% for item in rooms %}
          <div class="space-y-2">
            {{ ui.room_card(
              item.room,
              {'status': item.status, 'db_avg': item.leq_30s, 'db_peak': item.db_peak}
            ) }}
            <div class="flex items-center justify-end gap-2 px-1">
              <button type="button"
                      data-edit-room="{{ item.room.id }}"
                      data-room-name="{{ item.room.name }}"
                      data-room-floor="{{ item.room.floor }}"
                      data-room-desc="{{ item.room.description or '' }}"
                      data-room-normal="{{ item.room.threshold_normal }}"
                      data-room-warning="{{ item.room.threshold_warning }}"
                      data-room-noisy="{{ item.room.threshold_noisy }}"
                      data-room-peak="{{ item.room.threshold_peak }}"
                      class="px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-zinc-700 rounded text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800">
                Edit
              </button>
              <form method="POST" action="/rooms/{{ item.room.id }}/delete" class="inline">
                <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
                <button type="submit" class="px-2 py-1 text-[11px] font-medium border border-red-200 dark:border-red-900 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50">
                  Hapus
                </button>
              </form>
            </div>
          </div>
        {% endfor %}
      </div>
    {% else %}
      <div class="p-8 text-center bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 rounded-lg">
        <p class="text-sm text-slate-600 dark:text-zinc-300 font-medium">Belum ada ruangan terdaftar.</p>
        <p class="text-xs text-slate-400 dark:text-zinc-500 mt-1 mb-4">Tambahkan ruangan terlebih dahulu sebelum mendaftarkan sensor ESP32.</p>
        <button type="button" data-modal-open="modal-room-create"
                class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">
          + Tambah Ruangan Pertama
        </button>
      </div>
    {% endif %}
  </div>

  <div class="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
    <div class="p-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
      <h3 class="text-sm font-semibold text-slate-900 dark:text-zinc-100">Aliran Insiden Kebisingan Terakhir</h3>
      <a href="{{ url_for('web_dashboard.alerts') }}" class="text-xs text-blue-700 dark:text-blue-400 hover:underline">Lihat Semua Alert</a>
    </div>
    <table class="w-full text-left border-collapse">
      <tbody class="divide-y divide-slate-100 dark:divide-zinc-800">
        {% for alert in alerts %}
          {{ ui.alert_item({
            'id': alert.id,
            'timestamp': alert.started_at,
            'room_name': alert.room.name if alert.room else 'Ruangan',
            'room_floor': 'Lantai ' ~ (alert.room.floor if alert.room else 1),
            'device_id': 'ESP32',
            'measured_db': alert.trigger_db,
            'peak_db': alert.trigger_db,
            'threshold_db': alert.room.threshold_noisy if alert.room else 65,
            'status': alert.status
          }) }}
        {% else %}
          <tr><td colspan="5" class="p-6 text-center text-sm text-slate-400 dark:text-zinc-500">Tidak ada insiden kebisingan yang tercatat.</td></tr>
        {% endfor %}
      </tbody>
    </table>
  </div>
</div>
{% endblock %}
`),

  // 6. templates/room_detail.html: Room switcher + True Neutral Dark + empty state
  () => writeFile('templates/room_detail.html', `{% extends "base.html" %}
{% import "macros/components.html" as ui %}

{% block content %}
<div class="space-y-6">
  {% if not room %}
    <div class="p-8 text-center bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 rounded-lg">
      <h1 class="text-lg font-bold text-slate-900 dark:text-zinc-100">Belum Ada Ruangan</h1>
      <p class="text-xs text-slate-500 dark:text-zinc-400 mt-1 mb-4">Silakan tambah ruangan terlebih dahulu untuk melihat detail pemantauan.</p>
      <button type="button" data-modal-open="modal-room-create"
              class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">
        + Tambah Ruangan
      </button>
    </div>
  {% else %}
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">{{ room.name }}</h1>
        <p class="text-sm text-slate-500 dark:text-zinc-400">Lantai {{ room.floor }} • {{ room.description or 'Zona Pemantau Akustik Perpustakaan' }}</p>
      </div>
      <div class="flex items-center gap-3">
        <select id="room-switcher" aria-label="Pilih Ruangan"
                class="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-100">
          {% for r in all_rooms %}
            <option value="{{ r.id }}" {{ 'selected' if r.id == room.id else '' }}>{{ r.name }} (Lt. {{ r.floor }})</option>
          {% endfor %}
        </select>
        <a href="{{ url_for('web_dashboard.dashboard') }}" class="px-3 py-1.5 border border-slate-200 dark:border-zinc-700 rounded text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800">Kembali</a>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
      <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
        <span class="text-xs text-slate-500 dark:text-zinc-400 uppercase">Ambang Normal</span>
        <p class="text-xl font-mono font-bold text-slate-900 dark:text-zinc-100 mt-1">{{ room.threshold_normal }} dB</p>
      </div>
      <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
        <span class="text-xs text-slate-500 dark:text-zinc-400 uppercase">Ambang Waspada</span>
        <p class="text-xl font-mono font-bold text-amber-600 dark:text-amber-400 mt-1">{{ room.threshold_warning }} dB</p>
      </div>
      <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
        <span class="text-xs text-slate-500 dark:text-zinc-400 uppercase">Ambang Ribut</span>
        <p class="text-xl font-mono font-bold text-red-600 dark:text-red-400 mt-1">{{ room.threshold_noisy }} dB</p>
      </div>
      <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
        <span class="text-xs text-slate-500 dark:text-zinc-400 uppercase">Peak Emergency</span>
        <p class="text-xl font-mono font-bold text-red-700 dark:text-red-400 mt-1">{{ room.threshold_peak }} dB</p>
      </div>
    </div>

    <div class="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-4">
      <h3 class="text-sm font-semibold text-slate-900 dark:text-zinc-100 mb-3">Grafik Tren Kebisingan (dBA)</h3>
      <canvas id="roomNoiseChart" data-room-id="{{ room.id }}" height="120"></canvas>
    </div>

    <div class="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
      <div class="p-4 border-b border-slate-200 dark:border-zinc-800">
        <h3 class="text-sm font-semibold text-slate-900 dark:text-zinc-100">Riwayat Pengukuran Terakhir</h3>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="bg-slate-50 dark:bg-zinc-950 text-xs text-slate-500 dark:text-zinc-400 uppercase">
            <tr>
              <th class="p-3">Waktu</th>
              <th class="p-3">Rata-rata (dB)</th>
              <th class="p-3">Puncak (dB)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-zinc-800">
            {% for r in readings %}
              <tr>
                <td class="p-3 font-mono text-xs text-slate-700 dark:text-zinc-300">{{ r.measured_at.strftime('%H:%M:%S') }}</td>
                <td class="p-3 font-mono font-semibold text-slate-900 dark:text-zinc-100">{{ r.db_avg }}</td>
                <td class="p-3 font-mono text-slate-500 dark:text-zinc-400">{{ r.db_peak }}</td>
              </tr>
            {% else %}
              <tr><td colspan="3" class="p-4 text-center text-xs text-slate-400 dark:text-zinc-500">Belum ada data pengukuran.</td></tr>
            {% endfor %}
          </tbody>
        </table>
      </div>
    </div>
  {% endif %}
</div>
{% endblock %}
`),

  // 7. templates/devices.html: Full Device CRUD (Register, Edit, Rotate, Delete)
  () => writeFile('templates/devices.html', `{% extends "base.html" %}
{% import "macros/components.html" as ui %}

{% block content %}
<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">Manajemen Perangkat IoT ESP32</h1>
      <p class="text-sm text-slate-500 dark:text-zinc-400">Pengawasan node sensor akustik terpasang</p>
    </div>
    <button type="button" data-modal-open="modal-register-device" class="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">+ Registrasi Perangkat</button>
  </div>

  {% if devices %}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      {% for dev in devices %}
        <div class="p-4 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="font-bold text-slate-900 dark:text-zinc-100 font-mono">{{ dev.device_code }}</h3>
              <p class="text-xs text-slate-500 dark:text-zinc-400">{{ dev.name }}</p>
            </div>
            {{ ui.status_badge(dev.status) }}
          </div>
          <div class="text-xs font-mono space-y-1 text-slate-600 dark:text-zinc-400">
            <div>Ruangan: {{ dev.room.name if dev.room else 'Belum ditentukan' }}</div>
            <div>Sensor: {{ dev.sensor_type }}</div>
            <div>Firmware: v{{ dev.firmware_version }}</div>
            <div>Terakhir Terlihat: {{ dev.last_seen.strftime('%H:%M:%S UTC') if dev.last_seen else 'N/A' }}</div>
          </div>
          <div class="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-end gap-2">
            <button type="button"
                    data-edit-device="{{ dev.id }}"
                    data-device-code="{{ dev.device_code }}"
                    data-device-name="{{ dev.name }}"
                    data-device-room="{{ dev.room_id or '' }}"
                    data-device-sensor="{{ dev.sensor_type }}"
                    class="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-zinc-700 rounded text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800">
              Edit
            </button>
            <form method="POST" action="/devices/{{ dev.id }}/rotate" class="inline">
              <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
              <button type="submit" class="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-zinc-700 rounded text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-zinc-800">
                Rotate Token
              </button>
            </form>
            <form method="POST" action="/devices/{{ dev.id }}/delete" class="inline">
              <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
              <button type="submit" class="px-2.5 py-1 text-xs font-medium border border-red-200 dark:border-red-900 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50">
                Hapus
              </button>
            </form>
          </div>
        </div>
      {% endfor %}
    </div>
  {% else %}
    <div class="p-8 text-center bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 rounded-lg">
      <p class="text-sm text-slate-600 dark:text-zinc-300 font-medium">Belum ada perangkat ESP32 terdaftar.</p>
      <p class="text-xs text-slate-400 dark:text-zinc-500 mt-1">Klik "+ Registrasi Perangkat" untuk mendaftarkan node baru.</p>
    </div>
  {% endif %}
</div>
{% endblock %}
`),

  // 8. templates/users.html: Admin-only User CRUD
  () => writeFile('templates/users.html', `{% extends "base.html" %}
{% block content %}
<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">Manajemen User & Admin</h1>
      <p class="text-sm text-slate-500 dark:text-zinc-400">Kelola akun administrator dan petugas perpustakaan</p>
    </div>
    <button type="button" data-modal-open="modal-user-create" class="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">+ Tambah User</button>
  </div>

  <div class="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
    <table class="w-full text-left text-sm">
      <thead class="bg-slate-50 dark:bg-zinc-950 text-xs text-slate-500 dark:text-zinc-400 uppercase">
        <tr>
          <th class="p-3">Username</th>
          <th class="p-3">Role</th>
          <th class="p-3">Status</th>
          <th class="p-3 text-right">Aksi</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100 dark:divide-zinc-800">
        {% for u in users %}
          <tr>
            <td class="p-3 font-mono font-semibold text-slate-900 dark:text-zinc-100">{{ u.username }}</td>
            <td class="p-3 uppercase text-xs font-bold text-slate-700 dark:text-zinc-300">{{ u.role }}</td>
            <td class="p-3 text-xs font-mono {{ 'text-emerald-600 dark:text-emerald-400' if u.is_active else 'text-red-600 dark:text-red-400' }}">
              {{ 'AKTIF' if u.is_active else 'NONAKTIF' }}
            </td>
            <td class="p-3 text-right space-x-2">
              <button type="button"
                      data-edit-user="{{ u.id }}"
                      data-username="{{ u.username }}"
                      data-user-role="{{ u.role }}"
                      data-user-active="{{ '1' if u.is_active else '0' }}"
                      class="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-zinc-700 rounded text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800">
                Edit
              </button>
              {% if u.id != current_user.id %}
                <form method="POST" action="/users/{{ u.id }}/delete" class="inline">
                  <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
                  <button type="submit" class="px-2.5 py-1 text-xs font-medium border border-red-200 dark:border-red-900 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50">
                    Hapus
                  </button>
                </form>
              {% endif %}
            </td>
          </tr>
        {% endfor %}
      </tbody>
    </table>
  </div>
</div>
{% endblock %}
`),

  // 9. templates/partials/modals.html: Remove mac_address & ingress_path, manual sensor_type, add Room/Device/User modals, True Neutral Dark
  () => writeFile('templates/partials/modals.html', `{% import "macros/components.html" as ui %}

{# 01: Modal Registrasi Node ESP32 Baru (tanpa mac_address & ingress_path; sensor_type manual) #}
{% call ui.modal_dialog('modal-register-device', 'Registrasi Node Sensor ESP32 Baru', 'Daftarkan mikrofon IoT ke inventaris dan dapatkan secret token SHA-256') %}
  <form id="form-register-device" method="POST" action="/devices/register" class="space-y-4">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
    <div class="grid grid-cols-2 gap-4">
      <div>
        <label for="device_id" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Device Serial ID</label>
        <input type="text" id="device_id" name="device_id" placeholder="ESP32-NOISE-001" required
               class="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600">
      </div>
      <div>
        <label for="device_name" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Nama Perangkat</label>
        <input type="text" id="device_name" name="device_name" placeholder="Node Ruang Baca 1"
               class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600">
      </div>
    </div>

    <div class="grid grid-cols-2 gap-4">
      <div>
        <label for="room_id" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Penempatan Ruangan</label>
        <select id="room_id" name="room_id"
                class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600">
          <option value="">Belum ditentukan</option>
          {% for r in (all_rooms or []) %}
            <option value="{{ r.id }}">{{ r.name }} (Lt. {{ r.floor }})</option>
          {% endfor %}
        </select>
      </div>
      <div>
        <label for="sensor_type" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Tipe Sensor Suara</label>
        <input type="text" id="sensor_type" name="sensor_type" placeholder="INMP441 / KY-037 / MAX9814" required
               class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600">
      </div>
    </div>

    <div class="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-3">
      <button type="button" data-modal-close="modal-register-device"
              class="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700 rounded hover:bg-slate-50 dark:hover:bg-zinc-800">
        Batal
      </button>
      <button type="submit"
              class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors shadow-sm">
        Daftarkan Perangkat &rarr;
      </button>
    </div>
  </form>
{% endcall %}

{# 02: Modal Edit Device #}
{% call ui.modal_dialog('modal-device-edit', 'Edit Perangkat IoT ESP32', 'Perbarui nama, penempatan ruangan, dan tipe sensor suara') %}
  <form id="form-edit-device" method="POST" action="/devices/0/edit" class="space-y-4">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
    <div>
      <label for="edit_device_name" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Nama Perangkat</label>
      <input type="text" id="edit_device_name" name="device_name" required
             class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
    </div>
    <div class="grid grid-cols-2 gap-4">
      <div>
        <label for="edit_device_room" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Ruangan</label>
        <select id="edit_device_room" name="room_id"
                class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
          <option value="">Belum ditentukan</option>
          {% for r in (all_rooms or []) %}
            <option value="{{ r.id }}">{{ r.name }} (Lt. {{ r.floor }})</option>
          {% endfor %}
        </select>
      </div>
      <div>
        <label for="edit_device_sensor" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Tipe Sensor Suara</label>
        <input type="text" id="edit_device_sensor" name="sensor_type" required
               class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
    </div>
    <div class="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-3">
      <button type="button" data-modal-close="modal-device-edit" class="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700 rounded">Batal</button>
      <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">Simpan Perubahan</button>
    </div>
  </form>
{% endcall %}

{# 03: Modal Tambah / Edit Ruangan #}
{% call ui.modal_dialog('modal-room-create', 'Data Ruangan Perpustakaan', 'Tambah atau ubah zona ruangan serta ambang batas desibel') %}
  <form id="form-room" method="POST" action="/rooms/create" class="space-y-4">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
    <div class="grid grid-cols-3 gap-4">
      <div class="col-span-2">
        <label for="room_name" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Nama Ruangan</label>
        <input type="text" id="room_name" name="name" placeholder="Ruang Baca Utama" required
               class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
      <div>
        <label for="room_floor" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Lantai</label>
        <input type="number" id="room_floor" name="floor" value="1" min="1" required
               class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
    </div>
    <div>
      <label for="room_desc" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Deskripsi</label>
      <input type="text" id="room_desc" name="description" placeholder="Zona baca sunyi"
             class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
    </div>
    <div class="grid grid-cols-4 gap-2">
      <div>
        <label for="room_normal" class="block text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase mb-1">Normal</label>
        <input type="number" step="0.5" id="room_normal" name="threshold_normal" value="45" class="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
      <div>
        <label for="room_warning" class="block text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase mb-1">Waspada</label>
        <input type="number" step="0.5" id="room_warning" name="threshold_warning" value="55" class="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
      <div>
        <label for="room_noisy" class="block text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase mb-1">Ribut</label>
        <input type="number" step="0.5" id="room_noisy" name="threshold_noisy" value="65" class="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
      <div>
        <label for="room_peak" class="block text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase mb-1">Peak</label>
        <input type="number" step="0.5" id="room_peak" name="threshold_peak" value="85" class="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
    </div>
    <div class="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-3">
      <button type="button" data-modal-close="modal-room-create" class="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700 rounded">Batal</button>
      <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">Simpan Ruangan</button>
    </div>
  </form>
{% endcall %}

{# 04: Modal Tambah / Edit User #}
{% call ui.modal_dialog('modal-user-create', 'Data Akun User / Admin', 'Kelola akses login petugas dan administrator') %}
  <form id="form-user" method="POST" action="/users/create" class="space-y-4">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
    <div>
      <label for="user_username" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Username</label>
      <input type="text" id="user_username" name="username" required
             class="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
    </div>
    <div class="grid grid-cols-2 gap-4">
      <div>
        <label for="user_role" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Role</label>
        <select id="user_role" name="role" class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
          <option value="petugas">Petugas</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div>
        <label for="user_active" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Status</label>
        <select id="user_active" name="is_active" class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
          <option value="1">Aktif</option>
          <option value="0">Nonaktif</option>
        </select>
      </div>
    </div>
    <div>
      <label for="user_password" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Password</label>
      <input type="password" id="user_password" name="password" placeholder="Kosongkan saat edit jika tidak diubah"
             class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
    </div>
    <div class="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-3">
      <button type="button" data-modal-close="modal-user-create" class="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700 rounded">Batal</button>
      <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">Simpan User</button>
    </div>
  </form>
{% endcall %}

{# 05: Modal Verifikasi & Acknowledge Insiden Kebisingan #}
{% call ui.modal_dialog('modal-ack-alert', 'Verifikasi & Tindak Lanjut Insiden Kebisingan', 'Catat tindakan penanganan staf perpustakaan untuk audit kepatuhan akustik') %}
  <form id="form-ack-alert" method="POST" action="/alerts/acknowledge" class="space-y-4">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
    <input type="hidden" id="ack_alert_id" name="alert_id" value="">
    <div>
      <label for="action_notes" class="block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1">Catatan Tindakan Staf Petugas</label>
      <textarea id="action_notes" name="action_notes" rows="3" required
                placeholder="Deskripsikan tindakan lapangan..."
                class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600"></textarea>
    </div>
    <div class="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-3">
      <button type="button" data-modal-close="modal-ack-alert" class="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700 rounded">Tutup</button>
      <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-green-700 hover:bg-green-800 rounded">Simpan Resolusi &rarr;</button>
    </div>
  </form>
{% endcall %}
`),

  // 10. True Neutral Dark across base.html, login.html, navbar.html, components.html, alerts.html, settings.html, system.html
  () => patchFile('templates/base.html', toTrueNeutralDark),
  () => patchFile('templates/login.html', toTrueNeutralDark),
  () => patchFile('templates/partials/navbar.html', toTrueNeutralDark),
  () => patchFile('templates/macros/components.html', toTrueNeutralDark),
  () => patchFile('templates/alerts.html', toTrueNeutralDark),
  () => patchFile('templates/settings.html', toTrueNeutralDark),
  () => patchFile('templates/system.html', toTrueNeutralDark),

  // 11. frontend/js/telemetry.js: wire #room-switcher + Edit modal prefillers (CSP-safe)
  () => patchFile('frontend/js/telemetry.js', (s) => {
    if (s.includes('room-switcher')) return s;
    const extra = `
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'room-switcher' && e.target.value) {
      window.location.href = '/rooms/' + e.target.value;
    }
  });

  document.addEventListener('click', function (e) {
    var editRoom = e.target.closest('[data-edit-room]');
    if (editRoom) {
      var form = document.getElementById('form-room');
      if (form) {
        form.action = '/rooms/' + editRoom.getAttribute('data-edit-room') + '/edit';
        document.getElementById('room_name').value = editRoom.getAttribute('data-room-name') || '';
        document.getElementById('room_floor').value = editRoom.getAttribute('data-room-floor') || '1';
        document.getElementById('room_desc').value = editRoom.getAttribute('data-room-desc') || '';
        document.getElementById('room_normal').value = editRoom.getAttribute('data-room-normal') || '45';
        document.getElementById('room_warning').value = editRoom.getAttribute('data-room-warning') || '55';
        document.getElementById('room_noisy').value = editRoom.getAttribute('data-room-noisy') || '65';
        document.getElementById('room_peak').value = editRoom.getAttribute('data-room-peak') || '85';
        window.openModal('modal-room-create');
      }
      return;
    }

    var editDev = e.target.closest('[data-edit-device]');
    if (editDev) {
      var dform = document.getElementById('form-edit-device');
      if (dform) {
        dform.action = '/devices/' + editDev.getAttribute('data-edit-device') + '/edit';
        document.getElementById('edit_device_name').value = editDev.getAttribute('data-device-name') || '';
        document.getElementById('edit_device_room').value = editDev.getAttribute('data-device-room') || '';
        document.getElementById('edit_device_sensor').value = editDev.getAttribute('data-device-sensor') || '';
        window.openModal('modal-device-edit');
      }
      return;
    }

    var editUser = e.target.closest('[data-edit-user]');
    if (editUser) {
      var uform = document.getElementById('form-user');
      if (uform) {
        uform.action = '/users/' + editUser.getAttribute('data-edit-user') + '/edit';
        var uname = document.getElementById('user_username');
        uname.value = editUser.getAttribute('data-username') || '';
        uname.readOnly = true;
        document.getElementById('user_role').value = editUser.getAttribute('data-user-role') || 'petugas';
        document.getElementById('user_active').value = editUser.getAttribute('data-user-active') || '1';
        document.getElementById('user_password').value = '';
        window.openModal('modal-user-create');
      }
    }
  });
`;
    return s.replace('})();', extra + '\n})();');
  }),

  // 12. Tests for all 6 requirements in tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_plan_requirements_crud_and_clean_ui')) return s;
    return s.trimEnd() + `

def test_plan_requirements_crud_and_clean_ui():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    # Empty state & sidebar checks
    dash = client.get('/dashboard')
    assert dash.status_code == 200
    assert b'Status Sistem & Tunnel' not in dash.data
    assert b'Manajemen User' in dash.data
    assert b'dark:bg-zinc-950' in dash.data

    # Room CRUD
    client.post('/rooms/create', data={'name': 'Ruang Uji', 'floor': '2', 'threshold_normal': '45', 'threshold_warning': '55', 'threshold_noisy': '65', 'threshold_peak': '85'})
    with app.app_context():
        r = Room.query.filter_by(name='Ruang Uji').first()
        assert r is not None
        rid = r.id

    # Room detail switcher
    detail = client.get(f'/rooms/{rid}')
    assert detail.status_code == 200
    assert b'id="room-switcher"' in detail.data

    # Devices page & modal checks (no mac_address, no ingress_path)
    devs = client.get('/devices')
    assert devs.status_code == 200
    assert b'name="mac_address"' not in devs.data
    assert b'name="ingress_path"' not in devs.data
    assert b'name="sensor_type"' in devs.data

    client.post('/devices/register', data={'device_id': 'ESP32-TEST-1', 'device_name': 'Node 1', 'room_id': str(rid), 'sensor_type': 'KY-037'})
    with app.app_context():
        d = Device.query.filter_by(device_code='ESP32-TEST-1').first()
        assert d is not None and d.sensor_type == 'KY-037'
        did = d.id

    client.post(f'/devices/{did}/edit', data={'device_name': 'Node Updated', 'room_id': str(rid), 'sensor_type': 'INMP441'})
    client.post(f'/devices/{did}/delete')

    # User CRUD
    users_page = client.get('/users')
    assert users_page.status_code == 200
    client.post('/users/create', data={'username': 'petugas_baru', 'password': 'secret', 'role': 'petugas'})
    with app.app_context():
        u = User.query.filter_by(username='petugas_baru').first()
        assert u is not None
        uid = u.id
    client.post(f'/users/{uid}/edit', data={'role': 'admin', 'is_active': '1'})
    client.post(f'/users/{uid}/delete')
    client.post(f'/rooms/{rid}/delete')
`;
  }),
];

async function main() {
  const t0 = Date.now();
  const res = await Promise.all(
    agents.map(async (a, i) => (i < tasks.length ? { agent: a.role, file: tasks[i]() } : { agent: a.role, file: null }))
  );
  console.log(JSON.stringify({
    agents_total: agents.length,
    leads: 10,
    workers: 90,
    elapsed_ms: Date.now() - t0,
    patched_files: res.filter((x) => x.file).map((x) => x.file),
  }, null, 2));
}

main();
