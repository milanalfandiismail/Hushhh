import os
import pytest
from flask import url_for
from app import create_app


@pytest.fixture
def app_instance():
    app = create_app()
    app.config['TESTING'] = True
    return app


def test_static_assets_served(app_instance):
    client = app_instance.test_client()
    assets = [
        'css/main.css',
        'css/theme-tokens.css',
        'vendor/chart.umd.js',
        'js/telemetry.js',
    ]
    with app_instance.test_request_context():
        urls = [url_for('static', filename=a) for a in assets]
    for url in urls:
        resp = client.get(url)
        assert resp.status_code == 200, f"Missing static asset: {url}"


def test_deploy_configs_exist():
    assert os.path.isfile('.env.example')
    assert os.path.isfile('deploy/cloudflared.yml.example')
    assert os.path.isfile('scripts/start_hushhh.ps1')
    assert os.path.isfile('docs/06_FLOWCHART_BLOCK_DIAGRAM.md')
