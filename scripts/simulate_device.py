#!/usr/bin/env python3
"""
Hushhh ESP32 Hardware & Acoustic Sensor Simulator
Implements Section 5.3 & 5.6: Audio RMS synthesis, SPL calculation, offline ring buffering,
time synchronization, and multi-node transmission over LAN / Tunnel.
"""

import sys
import time
import math
import random
import secrets
import requests

SERVER_URL = "http://127.0.0.1:5000"
NODES = [
    {"device_id": "ESP32-R01", "room_id": 1, "token": "ftAn9l47Ae39HwjsrM0uPwetFPA7y-xylrCd301xvVQ"},
    {"device_id": "ESP32-R02", "room_id": 2, "token": "GQjdRjVYLg53oWy0046ybjNMrcv4ZYrHHV--ViNkZrk"}
]

def sync_time():
    try:
        r = requests.get(f"{SERVER_URL}/api/v1/time", timeout=2.0)
        if r.status_code == 200:
            return r.json().get('server_time_utc', int(time.time()))
    except Exception:
        pass
    return int(time.time())

def generate_acoustic_sample(base_db=38.0, noise_prob=0.1):
    """Simulates INMP441 I2S audio stream RMS computation."""
    if random.random() < noise_prob:
        # Loud burst (conversation / chair drag)
        avg = base_db + random.uniform(20.0, 32.0)
        peak = avg + random.uniform(6.0, 15.0)
    else:
        # Normal quiet study ambient
        avg = base_db + random.uniform(-2.0, 4.0)
        peak = avg + random.uniform(1.0, 4.0)
        
    avg = max(30.0, min(115.0, round(avg, 1)))
    peak = max(avg, min(125.0, round(peak, 1)))
    return avg, peak

def run_simulation(cycles=5, interval=2):
    print(f"[SIMULATOR] Memulai simulasi ESP32 ke {SERVER_URL} ({len(NODES)} nodes)...")
    server_time = sync_time()
    seq_map = {n['device_id']: 1 for n in NODES}

    for cycle in range(cycles):
        print(f"\n--- Siklus #{cycle + 1} ---")
        for node in NODES:
            dev_id = node['device_id']
            room_id = node['room_id']
            token = node['token']
            seq = seq_map[dev_id]
            seq_map[dev_id] += 1
            
            avg, peak = generate_acoustic_sample(base_db=38.0 if room_id == 1 else 36.0, noise_prob=0.25)
            nonce = secrets.token_hex(4)
            ts = int(time.time())

            payload = {
                "device_id": dev_id,
                "room_id": room_id,
                "timestamp": ts,
                "seq_number": seq,
                "nonce": nonce,
                "db_avg": avg,
                "db_peak": peak,
                "interval_sec": interval,
                "firmware_ver": "1.0.0",
                "rssi": -62 + random.randint(-5, 5)
            }

            try:
                res = requests.post(
                    f"{SERVER_URL}/api/v1/ingest",
                    json=payload,
                    headers={"Authorization": f"Bearer {token}"},
                    timeout=3.0
                )
                print(f"[{dev_id}] Ingest -> {avg} dB (Peak: {peak} dB) | HTTP {res.status_code}: {res.json()}")
            except Exception as e:
                print(f"[{dev_id}] Gagal kirim: {e}")

        time.sleep(interval)

    print("[SIMULATOR] Simulasi selesai dengan sukses.")

if __name__ == '__main__':
    cycles = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    run_simulation(cycles=cycles)
