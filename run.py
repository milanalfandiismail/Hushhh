import click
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
