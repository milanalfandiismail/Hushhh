import os
import click
from dotenv import load_dotenv

load_dotenv()

from app import create_app, ensure_database_ready

app = create_app()

@app.cli.command("init-db")
def init_db():
    """Initialize database tables and seed default admin account if empty."""
    ensure_database_ready(app)
    click.echo("Database initialization and seed complete!")

if __name__ == '__main__':
    is_debug = os.environ.get('FLASK_DEBUG', '').lower() in ('1', 'true', 'yes') or (
        os.environ.get('FLASK_ENV', 'development').lower() != 'production'
    )
    app.run(host='0.0.0.0', port=5000, debug=is_debug)
