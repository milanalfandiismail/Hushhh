from functools import wraps
from flask import request, jsonify, abort
from flask_login import current_user
from app.models.device import DeviceToken

def require_role(role: str):
    """Role-Based Access Control Decorator."""
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not current_user.is_authenticated:
                return abort(401)
            if current_user.role != role and current_user.role != 'admin':
                return abort(403)
            return f(*args, **kwargs)
        return decorated_function
    return decorator

def device_token_required(f):
    """IoT Device Bearer SHA-256 Token Authentication Decorator."""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        auth_header = request.headers.get('Authorization', '')
        if not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized: Bearer token missing'}), 401
            
        raw_token = auth_header[7:].strip()
        device = DeviceToken.verify(raw_token)
        if not device:
            return jsonify({'error': 'Forbidden: Invalid or revoked device token'}), 403
            
        return f(device, *args, **kwargs)
    return decorated_function
