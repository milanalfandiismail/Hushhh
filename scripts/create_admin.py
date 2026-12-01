import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app
from app.extensions import db
from app.models.user import User


def main():
    app = create_app()
    with app.app_context():
        db.create_all()
        username = input("Username : ").strip()
        if not username:
            print("Username wajib diisi.")
            sys.exit(1)

        password = getpass.getpass("Password : ")
        if not password:
            print("Password wajib diisi.")
            sys.exit(1)

        print("Role     : [1] admin  [2] petugas")
        choice = input("Pilih (1/2) [1]: ").strip() or "1"
        role = "petugas" if choice == "2" else "admin"

        user = User.query.filter_by(username=username).first()
        if user:
            user.role = role
            user.is_active = True
            user.set_password(password)
            db.session.commit()
            print(f"User '{username}' diperbarui dengan role '{role}'.")
        else:
            user = User(username=username, role=role, is_active=True)
            user.set_password(password)
            db.session.add(user)
            db.session.commit()
            print(f"User '{username}' berhasil dibuat dengan role '{role}'.")


if __name__ == "__main__":
    main()
