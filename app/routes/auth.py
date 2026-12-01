from flask import Blueprint, request, render_template, redirect, url_for, flash, jsonify, session
from flask_login import login_user, logout_user, login_required, current_user
from app.models.user import User
from app.security.ip_resolver import get_client_ip
from app.models.alert import AuditLog
from app.extensions import db

bp = Blueprint('auth', __name__)

@bp.route('/login', methods=['GET', 'POST'])
def login():
    if current_user.is_authenticated:
        return redirect(url_for('web_dashboard.dashboard'))

    if request.method == 'POST':
        data = request.get_json(silent=True) or {}
        username = request.form.get('username') or data.get('username', '')
        username = username.strip()
        password = request.form.get('password') or data.get('password', '')
        user = User.query.filter_by(username=username).first()

        if user and user.check_password(password) and user.is_active:
            login_user(user, remember=True)
            log = AuditLog(
                user_id=user.id,
                action='AUTH_LOGIN_SUCCESS',
                ip_address=get_client_ip(),
                details=f"User {username} logged in successfully"
            )
            db.session.add(log)
            db.session.commit()
            if request.is_json:
                return jsonify({'status': 'success', 'user': {'id': user.id, 'username': user.username, 'role': user.role}}), 200
            return redirect(request.args.get('next') or url_for('web_dashboard.dashboard'))
        
        if request.is_json:
            return jsonify({'error': 'Invalid username or password'}), 401
        flash('Username atau password tidak valid.', 'auth_error')
        return redirect(url_for('auth.login', next=request.args.get('next')))

    return render_template('login.html', title="Login Petugas Perpustakaan")

@bp.route('/logout', methods=['GET', 'POST'])
@login_required
def logout():
    log = AuditLog(
        user_id=current_user.id,
        action='AUTH_LOGOUT',
        ip_address=get_client_ip(),
        details=f"User {current_user.username} logged out"
    )
    db.session.add(log)
    db.session.commit()
    session.pop('_flashes', None)
    logout_user()
    return redirect(url_for('auth.login'))
