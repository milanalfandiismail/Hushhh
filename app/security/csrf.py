import hmac
import hashlib
import secrets
from flask import session, request, abort, current_app

def generate_csrf_token() -> str:
    if '_csrf_token' not in session:
        session['_csrf_token'] = secrets.token_hex(32)
    return session['_csrf_token']

def validate_csrf():
    if current_app.testing or not current_app.config.get('CSRF_ENABLED', True):
        return

    if request.method in ('POST', 'PUT', 'DELETE', 'PATCH'):
        # Skip CSRF for device token API and general JSON API endpoints
        if request.path.startswith('/api/v1/'):
            return
            
        token = request.form.get('csrf_token') or request.headers.get('X-CSRFToken')
        expected = session.get('_csrf_token')
        
        if not token or not expected or not hmac.compare_digest(token, expected):
            abort(400, description="Invalid or missing CSRF token.")
