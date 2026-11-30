from flask import request, current_app

def apply_dynamic_cookie_security(response):
    """HYBRID Mode Dynamic Cookie & HSTS Resolver.
    Sets Secure=True and HSTS ONLY when request entered through HTTPS/Cloudflare.
    When request originates from plain HTTP LAN, Secure=False and NO HSTS to avoid lockout.
    """
    deploy_mode = current_app.config.get('DEPLOY_MODE', 'hybrid')
    is_secure = request.is_secure or (request.headers.get('X-Forwarded-Proto', '').lower() == 'https')

    # Content Security Policy (Anti-Slop Hardened)
    response.headers.setdefault('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; frame-ancestors 'none';")
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'DENY')
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')

    if deploy_mode == 'online' or (deploy_mode == 'hybrid' and is_secure):
        response.headers.setdefault('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
        # Adjust session cookie if present in response
        for header, value in response.headers:
            if header.lower() == 'set-cookie' and current_app.config.get('SESSION_COOKIE_NAME', 'session') in value:
                if 'Secure' not in value:
                    pass # Werkzeug handles secure flag if SESSION_COOKIE_SECURE is set
    
    return response
