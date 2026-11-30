import csv
import io
from datetime import datetime, timezone, timedelta
from flask import Blueprint, Response, request
from flask_login import login_required
from app.models.reading import Reading
from app.models.room import Room

bp = Blueprint('api_export', __name__, url_prefix='/api/v1')

@bp.route('/export/readings', methods=['GET'])
@login_required
def export_readings():
    room_id = request.args.get('room_id')
    hours = int(request.args.get('hours', 24))
    
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    query = Reading.query.filter(Reading.measured_at >= since)
    if room_id:
        query = query.filter(Reading.room_id == int(room_id))
        
    readings = query.order_by(Reading.measured_at.asc()).limit(5000).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['reading_id', 'device_id', 'room_id', 'db_avg', 'db_peak', 'seq_number', 'measured_at_utc', 'ingress_path'])
    
    for r in readings:
        writer.writerow([
            r.id,
            r.device_id,
            r.room_id,
            r.db_avg,
            r.db_peak,
            r.seq_number,
            r.measured_at.strftime('%Y-%m-%d %H:%M:%S'),
            r.ingress_path
        ])

    filename = f"hushhh_readings_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.csv"
    return Response(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': f'attachment; filename={filename}'}
    )
