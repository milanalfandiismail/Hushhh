const fs = require('fs');
const { execFileSync } = require('child_process');

const screens = [
  // SCREEN 1: LOGIN (Desktop 1280x800)
  {
    type: 'frame',
    name: '01_Login_Desktop',
    x: 0,
    y: 0,
    width: 1280,
    height: 800,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Card_Login',
        x: 420,
        y: 120,
        width: 440,
        height: 560,
        props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'Brand_Title', characters: 'Hushhh 🤫', x: 32, y: 32, props: { fontSize: 28, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'Brand_Subtitle', characters: 'Sistem Pemantau Kebisingan Perpustakaan', x: 32, y: 72, props: { fontSize: 14, fill: '#94A3B8' } },
          { type: 'rectangle', name: 'Pill_Mode', x: 32, y: 108, width: 376, height: 36, props: { fill: '#2E1065', cornerRadius: 8, strokes: ['#8B5CF6'], strokeWeight: 1 } },
          { type: 'text', name: 'Pill_Text', characters: 'Server Mode: HYBRID (LAN: 192.168.1.50 | Cloudflare)', x: 50, y: 118, props: { fontSize: 12, fontWeight: 600, fill: '#DDD6FE' } },
          { type: 'text', name: 'Label_User', characters: 'Username Petugas / Admin', x: 32, y: 164, props: { fontSize: 13, fontWeight: 500, fill: '#CBD5E1' } },
          { type: 'rectangle', name: 'Input_User', x: 32, y: 188, width: 376, height: 46, props: { fill: '#0F172A', cornerRadius: 8, strokes: ['#475569'], strokeWeight: 1 } },
          { type: 'text', name: 'Val_User', characters: 'admin_perpustakaan', x: 48, y: 202, props: { fontSize: 14, fill: '#F1F5F9' } },
          { type: 'text', name: 'Label_Pass', characters: 'Kata Sandi', x: 32, y: 250, props: { fontSize: 13, fontWeight: 500, fill: '#CBD5E1' } },
          { type: 'rectangle', name: 'Input_Pass', x: 32, y: 274, width: 376, height: 46, props: { fill: '#0F172A', cornerRadius: 8, strokes: ['#475569'], strokeWeight: 1 } },
          { type: 'text', name: 'Val_Pass', characters: '••••••••••••••••', x: 48, y: 288, props: { fontSize: 14, fill: '#94A3B8' } },
          { type: 'rectangle', name: 'Btn_Login', x: 32, y: 348, width: 376, height: 48, props: { fill: '#2563EB', cornerRadius: 8 } },
          { type: 'text', name: 'Btn_Label', characters: 'Masuk ke Dashboard →', x: 136, y: 362, props: { fontSize: 15, fontWeight: 600, fill: '#FFFFFF' } },
          { type: 'text', name: 'Security_Note', characters: '🔒 Protected by Session Cookie (SameSite=Lax, HttpOnly)', x: 48, y: 420, props: { fontSize: 12, fill: '#64748B' } },
          { type: 'text', name: 'Creds_Demo', characters: 'Demo: admin / PetugasPass123! (UAS Demo Ready)', x: 64, y: 500, props: { fontSize: 11, fill: '#475569' } }
        ]
      }
    ]
  },
  // SCREEN 2: DASHBOARD UTAMA (Desktop 1280x960)
  {
    type: 'frame',
    name: '02_Dashboard_Utama',
    x: 1360,
    y: 0,
    width: 1280,
    height: 960,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Top_Navbar',
        x: 0,
        y: 0,
        width: 1280,
        height: 64,
        props: { fill: '#1E293B', strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'Nav_Logo', characters: 'Hushhh 🤫 Library Noise Monitor', x: 32, y: 20, props: { fontSize: 18, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'rectangle', name: 'Nav_Pill_Mode', x: 420, y: 16, width: 220, height: 32, props: { fill: '#2E1065', cornerRadius: 16, strokes: ['#8B5CF6'], strokeWeight: 1 } },
          { type: 'text', name: 'Nav_Pill_Text', characters: '⚡ Mode: HYBRID (Dual Route)', x: 436, y: 23, props: { fontSize: 12, fontWeight: 600, fill: '#DDD6FE' } },
          { type: 'text', name: 'Nav_Links', characters: 'Dashboard   Ruangan   Alert (2)   Device   Sistem', x: 680, y: 22, props: { fontSize: 14, fontWeight: 500, fill: '#94A3B8' } },
          { type: 'text', name: 'Nav_User', characters: '👤 Budi Santoso (Admin)', x: 1080, y: 22, props: { fontSize: 13, fill: '#CBD5E1' } }
        ]
      },
      {
        type: 'frame',
        name: 'Metric_Counters_Row',
        x: 32,
        y: 88,
        width: 1216,
        height: 100,
        props: { fill: 'transparent' },
        children: [
          {
            type: 'frame',
            name: 'Metric_1_Total',
            x: 0,
            y: 0,
            width: 286,
            height: 100,
            props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'M1_Title', characters: 'Total Ruangan', x: 20, y: 18, props: { fontSize: 13, fill: '#94A3B8' } },
              { type: 'text', name: 'M1_Val', characters: '2 Ruangan', x: 20, y: 44, props: { fontSize: 24, fontWeight: 700, fill: '#F8FAFC' } },
              { type: 'text', name: 'M1_Sub', characters: 'Kapasitas 120 Kursi', x: 150, y: 52, props: { fontSize: 11, fill: '#64748B' } }
            ]
          },
          {
            type: 'frame',
            name: 'Metric_2_Tenang',
            x: 310,
            y: 0,
            width: 286,
            height: 100,
            props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'M2_Title', characters: 'Ruangan Tenang', x: 20, y: 18, props: { fontSize: 13, fill: '#94A3B8' } },
              { type: 'text', name: 'M2_Val', characters: '1 Ruangan', x: 20, y: 44, props: { fontSize: 24, fontWeight: 700, fill: '#10B981' } },
              { type: 'text', name: 'M2_Sub', characters: 'Ruang Baca Utama (41.2 dB)', x: 20, y: 74, props: { fontSize: 11, fill: '#059669' } }
            ]
          },
          {
            type: 'frame',
            name: 'Metric_3_Ribut',
            x: 620,
            y: 0,
            width: 286,
            height: 100,
            props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'M3_Title', characters: 'Peringatan Aktif', x: 20, y: 18, props: { fontSize: 13, fill: '#94A3B8' } },
              { type: 'text', name: 'M3_Val', characters: '1 Ruangan', x: 20, y: 44, props: { fontSize: 24, fontWeight: 700, fill: '#EF4444' } },
              { type: 'text', name: 'M3_Sub', characters: 'Ruang Diskusi A (68.4 dB)', x: 20, y: 74, props: { fontSize: 11, fill: '#DC2626' } }
            ]
          },
          {
            type: 'frame',
            name: 'Metric_4_Hardware',
            x: 930,
            y: 0,
            width: 286,
            height: 100,
            props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'M4_Title', characters: 'Status Hardware', x: 20, y: 18, props: { fontSize: 13, fill: '#94A3B8' } },
              { type: 'text', name: 'M4_Val', characters: '2 ESP32 Online', x: 20, y: 44, props: { fontSize: 22, fontWeight: 700, fill: '#38BDF8' } },
              { type: 'text', name: 'M4_Sub', characters: 'Heartbeat < 2s ago', x: 20, y: 74, props: { fontSize: 11, fill: '#0284C7' } }
            ]
          }
        ]
      },
      {
        type: 'frame',
        name: 'Room_Cards_Grid',
        x: 32,
        y: 212,
        width: 1216,
        height: 680,
        props: { fill: 'transparent' },
        children: [
          // CARD 1: Ruang Baca Utama (TENANG)
          {
            type: 'frame',
            name: 'Card_Ruang_Baca',
            x: 0,
            y: 0,
            width: 592,
            height: 640,
            props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#10B981'], strokeWeight: 2 },
            children: [
              { type: 'text', name: 'R1_Title', characters: 'Ruang Baca Utama', x: 24, y: 24, props: { fontSize: 20, fontWeight: 700, fill: '#F8FAFC' } },
              { type: 'text', name: 'R1_Dev', characters: 'ESP32-R01 • INMP441 I2S • Route: LAN (192.168.1.101)', x: 24, y: 52, props: { fontSize: 12, fill: '#64748B' } },
              { type: 'rectangle', name: 'R1_Badge', x: 440, y: 22, width: 120, height: 32, props: { fill: '#064E3B', cornerRadius: 16 } },
              { type: 'text', name: 'R1_Badge_Txt', characters: '🟢 TENANG', x: 460, y: 29, props: { fontSize: 13, fontWeight: 700, fill: '#34D399' } },
              { type: 'rectangle', name: 'R1_Gauge_Box', x: 24, y: 92, width: 544, height: 160, props: { fill: '#0F172A', cornerRadius: 12 } },
              { type: 'text', name: 'R1_Gauge_dB', characters: '41.2 dB', x: 48, y: 128, props: { fontSize: 56, fontWeight: 800, fill: '#10B981' } },
              { type: 'text', name: 'R1_Gauge_Sub', characters: 'Leq 30s: 39.8 dB | Peak: 48.0 dB | Threshold: 55 dB', x: 50, y: 206, props: { fontSize: 13, fill: '#94A3B8' } },
              { type: 'rectangle', name: 'R1_Chart_Box', x: 24, y: 272, width: 544, height: 260, props: { fill: '#0F172A', cornerRadius: 12 } },
              { type: 'text', name: 'R1_Chart_Title', characters: 'Grafik Kebisingan Real-Time (Chart.js Lokal)', x: 40, y: 288, props: { fontSize: 14, fontWeight: 600, fill: '#E2E8F0' } },
              { type: 'text', name: 'R1_Chart_Data', characters: '38 dB -- 41 dB -- 40 dB -- 42 dB -- 39 dB (Stabil di bawah ambang)', x: 40, y: 390, props: { fontSize: 12, fill: '#10B981' } },
              { type: 'rectangle', name: 'R1_Btn_Detail', x: 24, y: 556, width: 544, height: 48, props: { fill: '#334155', cornerRadius: 8 } },
              { type: 'text', name: 'R1_Btn_Label', characters: 'Lihat Analisis Detail & Riwayat →', x: 180, y: 570, props: { fontSize: 14, fontWeight: 600, fill: '#F8FAFC' } }
            ]
          },
          // CARD 2: Ruang Diskusi A (RIBUT)
          {
            type: 'frame',
            name: 'Card_Ruang_Diskusi',
            x: 624,
            y: 0,
            width: 592,
            height: 640,
            props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#EF4444'], strokeWeight: 2 },
            children: [
              { type: 'text', name: 'R2_Title', characters: 'Ruang Diskusi A', x: 24, y: 24, props: { fontSize: 20, fontWeight: 700, fill: '#F8FAFC' } },
              { type: 'text', name: 'R2_Dev', characters: 'ESP32-R02 • INMP441 I2S • Route: CLOUDFLARE TUNNEL', x: 24, y: 52, props: { fontSize: 12, fill: '#64748B' } },
              { type: 'rectangle', name: 'R2_Badge', x: 440, y: 22, width: 120, height: 32, props: { fill: '#7F1D1D', cornerRadius: 16 } },
              { type: 'text', name: 'R2_Badge_Txt', characters: '🔴 RIBUT', x: 472, y: 29, props: { fontSize: 13, fontWeight: 700, fill: '#F87171' } },
              { type: 'rectangle', name: 'R2_Gauge_Box', x: 24, y: 92, width: 544, height: 160, props: { fill: '#0F172A', cornerRadius: 12 } },
              { type: 'text', name: 'R2_Gauge_dB', characters: '68.4 dB', x: 48, y: 128, props: { fontSize: 56, fontWeight: 800, fill: '#EF4444' } },
              { type: 'text', name: 'R2_Gauge_Sub', characters: 'Leq 30s: 66.2 dB | Peak: 74.1 dB | Ambang: 65 dB (MELEBIHI)', x: 50, y: 206, props: { fontSize: 13, fill: '#FCA5A5' } },
              { type: 'rectangle', name: 'R2_Alert_Box', x: 24, y: 272, width: 544, height: 260, props: { fill: '#450A0A', cornerRadius: 12, strokes: ['#DC2626'], strokeWeight: 1 } },
              { type: 'text', name: 'R2_Alert_Title', characters: '⚠️ ALERT AKTIF: Kebisingan Melebihi Ambang 65 dB!', x: 40, y: 292, props: { fontSize: 15, fontWeight: 700, fill: '#FEE2E2' } },
              { type: 'text', name: 'R2_Alert_Desc', characters: 'Notifikasi Telegram terkirim ke Petugas Grup #PerpusAlert\nDurasi pelanggaran: 45 detik (Trigger > 30s)', x: 40, y: 330, props: { fontSize: 13, fill: '#FCA5A5' } },
              { type: 'rectangle', name: 'R2_Btn_Ack', x: 40, y: 440, width: 240, height: 44, props: { fill: '#DC2626', cornerRadius: 8 } },
              { type: 'text', name: 'R2_Btn_Ack_Label', characters: '✓ Konfirmasi (Acknowledge)', x: 60, y: 452, props: { fontSize: 13, fontWeight: 700, fill: '#FFFFFF' } },
              { type: 'rectangle', name: 'R2_Btn_Detail', x: 24, y: 556, width: 544, height: 48, props: { fill: '#334155', cornerRadius: 8 } },
              { type: 'text', name: 'R2_Btn_Detail_Label', characters: 'Investigasi & Grafik Lengkap →', x: 190, y: 570, props: { fontSize: 14, fontWeight: 600, fill: '#F8FAFC' } }
            ]
          }
        ]
      }
    ]
  },
  // SCREEN 3: DETAIL RUANGAN (Desktop 1280x960)
  {
    type: 'frame',
    name: '03_Detail_Ruangan',
    x: 2720,
    y: 0,
    width: 1280,
    height: 960,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Detail_Header',
        x: 32,
        y: 24,
        width: 1216,
        height: 80,
        props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'DH_Back', characters: '← Kembali ke Dashboard', x: 24, y: 16, props: { fontSize: 13, fill: '#38BDF8' } },
          { type: 'text', name: 'DH_Title', characters: 'Analisis Kebisingan: Ruang Diskusi A (Lantai 2)', x: 24, y: 40, props: { fontSize: 20, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'rectangle', name: 'DH_Export_Btn', x: 1040, y: 22, width: 140, height: 38, props: { fill: '#0284C7', cornerRadius: 8 } },
          { type: 'text', name: 'DH_Export_Txt', characters: '📥 Export CSV', x: 1065, y: 32, props: { fontSize: 13, fontWeight: 600, fill: '#FFFFFF' } }
        ]
      },
      {
        type: 'frame',
        name: 'Chart_Main_Box',
        x: 32,
        y: 120,
        width: 1216,
        height: 480,
        props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'C_Title', characters: 'Spektrum Kebisingan & Garis Ambang Batas (1 Jam Terakhir)', x: 32, y: 24, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'C_Legend', characters: '🟢 dB Rata-rata   🔴 Garis Ambang (65 dB)   🔵 Peak dB', x: 800, y: 24, props: { fontSize: 13, fill: '#94A3B8' } },
          { type: 'rectangle', name: 'C_Plot_Area', x: 32, y: 64, width: 1152, height: 360, props: { fill: '#0F172A', cornerRadius: 8 } },
          { type: 'text', name: 'C_Threshold_Line', characters: '------------------- AMBANG BATAS: 65 dB -------------------', x: 280, y: 200, props: { fontSize: 14, fontWeight: 700, fill: '#EF4444' } },
          { type: 'text', name: 'C_Mock_Curve', characters: '42 dB (14:00) ── 44 dB ── 48 dB ── 68.4 dB [ALERT] ── 66 dB ── 59 dB (15:00)', x: 200, y: 260, props: { fontSize: 13, fill: '#38BDF8' } }
        ]
      },
      {
        type: 'frame',
        name: 'Recent_Alerts_Table',
        x: 32,
        y: 620,
        width: 1216,
        height: 300,
        props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'T_Title', characters: 'Log Pelanggaran Suara Terbaru', x: 32, y: 24, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'rectangle', name: 'T_Row1', x: 32, y: 64, width: 1152, height: 48, props: { fill: '#0F172A', cornerRadius: 6 } },
          { type: 'text', name: 'T_R1_Data', characters: '14:45:10 WIB  |  68.4 dB (Ambang: 65 dB)  |  Durasi: 45s  |  Status: ACKNOWLEDGED by Admin  |  Notif: Telegram Sent', x: 50, y: 78, props: { fontSize: 13, fill: '#F1F5F9' } },
          { type: 'rectangle', name: 'T_Row2', x: 32, y: 120, width: 1152, height: 48, props: { fill: '#0F172A', cornerRadius: 6 } },
          { type: 'text', name: 'T_R2_Data', characters: '13:12:04 WIB  |  72.1 dB (Peak Spike)    |  Durasi: 12s  |  Status: RESOLVED Auto         |  Notif: Telegram Sent', x: 50, y: 134, props: { fontSize: 13, fill: '#94A3B8' } }
        ]
      }
    ]
  },
  // SCREEN 4: DAFTAR ALERT (Desktop 1280x800)
  {
    type: 'frame',
    name: '04_Daftar_Alert',
    x: 0,
    y: 1040,
    width: 1280,
    height: 800,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Alert_Page_Header',
        x: 32,
        y: 32,
        width: 1216,
        height: 70,
        props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'APH_Title', characters: '🚨 Manajemen Peringatan Kebisingan (Alerts)', x: 24, y: 22, props: { fontSize: 20, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'APH_Filter', characters: 'Filter: [Semua Ruangan ▼]  [Status: Aktif & Selesai ▼]  [Hari Ini ▼]', x: 620, y: 26, props: { fontSize: 13, fill: '#94A3B8' } }
        ]
      },
      {
        type: 'frame',
        name: 'Alert_List_Container',
        x: 32,
        y: 120,
        width: 1216,
        height: 640,
        props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'rectangle', name: 'Alert_Item_1', x: 24, y: 24, width: 1168, height: 96, props: { fill: '#450A0A', cornerRadius: 10, strokes: ['#EF4444'], strokeWeight: 1 } },
          { type: 'text', name: 'AI1_Title', characters: '🔴 Ruang Diskusi A — Level: 68.4 dB (Ambang: 65 dB)', x: 48, y: 44, props: { fontSize: 16, fontWeight: 700, fill: '#FEE2E2' } },
          { type: 'text', name: 'AI1_Sub', characters: 'Terdeteksi: 14:45:10 WIB (45 detik lalu) • Channel: Telegram Bot • Token: Dev-02 (Cloudflare Tunnel)', x: 48, y: 76, props: { fontSize: 13, fill: '#FCA5A5' } },
          { type: 'rectangle', name: 'AI1_Btn', x: 980, y: 44, width: 180, height: 44, props: { fill: '#EF4444', cornerRadius: 8 } },
          { type: 'text', name: 'AI1_Btn_Txt', characters: '✓ Konfirmasi Petugas', x: 1005, y: 56, props: { fontSize: 13, fontWeight: 700, fill: '#FFFFFF' } },
          { type: 'rectangle', name: 'Alert_Item_2', x: 24, y: 136, width: 1168, height: 96, props: { fill: '#0F172A', cornerRadius: 10, strokes: ['#334155'], strokeWeight: 1 } },
          { type: 'text', name: 'AI2_Title', characters: '🟡 Ruang Baca Utama — Peringatan Selesai (Auto-Resolved)', x: 48, y: 156, props: { fontSize: 16, fontWeight: 700, fill: '#CBD5E1' } },
          { type: 'text', name: 'AI2_Sub', characters: 'Kembali tenang < 45 dB pada 11:20:00 WIB • Durasi pelanggaran: 1m 15s • Di-acknowledge oleh: Budi', x: 48, y: 188, props: { fontSize: 13, fill: '#64748B' } }
        ]
      }
    ]
  },
  // SCREEN 5: MANAJEMEN DEVICE & FIRMWARE CONFIG GUIDE (Desktop 1280x800)
  {
    type: 'frame',
    name: '05_Manajemen_Device',
    x: 1360,
    y: 1040,
    width: 1280,
    height: 800,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Dev_Header',
        x: 32,
        y: 32,
        width: 1216,
        height: 70,
        props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'Dev_Title', characters: '📱 Manajemen Hardware ESP32 & Token Akses', x: 24, y: 22, props: { fontSize: 20, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'rectangle', name: 'Dev_Add_Btn', x: 1020, y: 18, width: 160, height: 38, props: { fill: '#2563EB', cornerRadius: 8 } },
          { type: 'text', name: 'Dev_Add_Txt', characters: '+ Registrasi ESP32', x: 1040, y: 28, props: { fontSize: 13, fontWeight: 600, fill: '#FFFFFF' } }
        ]
      },
      {
        type: 'frame',
        name: 'Firmware_Guide_Box',
        x: 32,
        y: 120,
        width: 1216,
        height: 220,
        props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#8B5CF6'], strokeWeight: 2 },
        children: [
          { type: 'text', name: 'FG_Title', characters: '⚙️ Panduan Variabel Firmware ESP32 Tunggal (Single Firmware)', x: 24, y: 20, props: { fontSize: 16, fontWeight: 700, fill: '#DDD6FE' } },
          { type: 'text', name: 'FG_Desc', characters: 'Satu firmware melayani offline & online cukup mengganti variabel URL tanpa re-compile!', x: 24, y: 46, props: { fontSize: 13, fill: '#A78BFA' } },
          { type: 'rectangle', name: 'FG_Code_Box', x: 24, y: 76, width: 1168, height: 120, props: { fill: '#0F172A', cornerRadius: 8 } },
          { type: 'text', name: 'FG_Code_Lines', characters: 'const char* URL_OFFLINE = "http://192.168.1.50:5000";   // IP Server LAN\nconst char* URL_ONLINE  = "https://hushhh.storytold.my.id"; // Cloudflare Edge\nString SERVER_MODE       = "HYBRID";                     // Sesuai Jaringan', x: 44, y: 96, props: { fontSize: 13, fontWeight: 600, fill: '#38BDF8' } }
        ]
      },
      {
        type: 'frame',
        name: 'Device_Table_Box',
        x: 32,
        y: 360,
        width: 1216,
        height: 400,
        props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'DT_Header', characters: 'Daftar Perangkat Terpasang (2 Unit)', x: 24, y: 20, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'rectangle', name: 'DT_Row_1', x: 24, y: 60, width: 1168, height: 72, props: { fill: '#0F172A', cornerRadius: 8 } },
          { type: 'text', name: 'DT_R1_Txt', characters: 'ESP32-R01  |  Ruang: Ruang Baca Utama  |  Sensor: INMP441 I2S  |  URL: URL_OFFLINE (192.168.1.50)  |  Status: ONLINE (1s ago)  |  Token: active_hashed', x: 44, y: 86, props: { fontSize: 13, fill: '#F1F5F9' } },
          { type: 'rectangle', name: 'DT_Row_2', x: 24, y: 148, width: 1168, height: 72, props: { fill: '#0F172A', cornerRadius: 8 } },
          { type: 'text', name: 'DT_R2_Txt', characters: 'ESP32-R02  |  Ruang: Ruang Diskusi A   |  Sensor: INMP441 I2S  |  URL: URL_ONLINE (Cloudflare)    |  Status: ONLINE (2s ago)  |  Token: active_hashed', x: 44, y: 174, props: { fontSize: 13, fill: '#F1F5F9' } }
        ]
      }
    ]
  },
  // SCREEN 6: STATUS SISTEM & OBSERVABILITY (Desktop 1280x800)
  {
    type: 'frame',
    name: '06_Status_Sistem',
    x: 2720,
    y: 1040,
    width: 1280,
    height: 800,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Sys_Header',
        x: 32,
        y: 32,
        width: 1216,
        height: 70,
        props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'SH_Title', characters: '🖥️ Status Sistem & Telemetri Server (Observability)', x: 24, y: 22, props: { fontSize: 20, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'SH_Mode_Badge', characters: 'DEPLOY_MODE = HYBRID', x: 1000, y: 26, props: { fontSize: 14, fontWeight: 700, fill: '#A78BFA' } }
        ]
      },
      {
        type: 'frame',
        name: 'Telemetry_Grid',
        x: 32,
        y: 120,
        width: 1216,
        height: 640,
        props: { fill: 'transparent' },
        children: [
          {
            type: 'frame',
            name: 'Card_Tunnel_Status',
            x: 0,
            y: 0,
            width: 384,
            height: 300,
            props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'TS_Title', characters: 'Cloudflare Tunnel', x: 24, y: 24, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
              { type: 'text', name: 'TS_Status', characters: 'CONNECTED 🟢', x: 24, y: 56, props: { fontSize: 22, fontWeight: 800, fill: '#10B981' } },
              { type: 'text', name: 'TS_Desc', characters: 'Connector: cloudflared daemon\nIngress: hushhh.storytold.my.id\nOrigin: 127.0.0.1:5000\nLatency: 28 ms\nUptime: 99.98% (Demo Ready)', x: 24, y: 96, props: { fontSize: 13, fill: '#94A3B8' } }
            ]
          },
          {
            type: 'frame',
            name: 'Card_LAN_Status',
            x: 416,
            y: 0,
            width: 384,
            height: 300,
            props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'LS_Title', characters: 'Jaringan Lokal (LAN)', x: 24, y: 24, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
              { type: 'text', name: 'LS_Status', characters: 'ACTIVE 🟢', x: 24, y: 56, props: { fontSize: 22, fontWeight: 800, fill: '#10B981' } },
              { type: 'text', name: 'LS_Desc', characters: 'IP Bind: 0.0.0.0:5000\nLAN Address: 192.168.1.50:5000\nmDNS: hushhh.local\nNo Internet Needed: YES (Offline Safe)', x: 24, y: 96, props: { fontSize: 13, fill: '#94A3B8' } }
            ]
          },
          {
            type: 'frame',
            name: 'Card_DB_Status',
            x: 832,
            y: 0,
            width: 384,
            height: 300,
            props: { fill: '#1E293B', cornerRadius: 16, strokes: ['#334155'], strokeWeight: 1 },
            children: [
              { type: 'text', name: 'DS_Title', characters: 'Database (SQLite WAL)', x: 24, y: 24, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
              { type: 'text', name: 'DS_Status', characters: 'HEALTHY 🟢', x: 24, y: 56, props: { fontSize: 22, fontWeight: 800, fill: '#10B981' } },
              { type: 'text', name: 'DS_Desc', characters: 'Single DB Instance: YES\nDual Ingest Route: Unified in 1 DB\nWAL Mode: Enabled\nTotal Readings: 14,820 rows', x: 24, y: 96, props: { fontSize: 13, fill: '#94A3B8' } }
            ]
          }
        ]
      }
    ]
  },
  // SCREEN 7: MOBILE RESPONSIVE DASHBOARD (390x844 iPhone 14/15)
  {
    type: 'frame',
    name: '07_Mobile_Dashboard_390x844',
    x: 4080,
    y: 0,
    width: 390,
    height: 844,
    props: { fill: '#0F172A' },
    children: [
      {
        type: 'frame',
        name: 'Mob_Header',
        x: 16,
        y: 20,
        width: 358,
        height: 60,
        props: { fill: '#1E293B', cornerRadius: 12, strokes: ['#334155'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'MH_Title', characters: 'Hushhh 🤫 Mobile', x: 16, y: 18, props: { fontSize: 16, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'MH_Badge', characters: 'HYBRID', x: 275, y: 20, props: { fontSize: 12, fontWeight: 700, fill: '#A78BFA' } }
        ]
      },
      {
        type: 'frame',
        name: 'Mob_Card_Alert',
        x: 16,
        y: 96,
        width: 358,
        height: 290,
        props: { fill: '#1E293B', cornerRadius: 14, strokes: ['#EF4444'], strokeWeight: 2 },
        children: [
          { type: 'text', name: 'MCA_Title', characters: 'Ruang Diskusi A', x: 16, y: 16, props: { fontSize: 17, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'MCA_Badge', characters: '🔴 RIBUT', x: 260, y: 16, props: { fontSize: 13, fontWeight: 700, fill: '#F87171' } },
          { type: 'rectangle', name: 'MCA_Gauge', x: 16, y: 52, width: 326, height: 90, props: { fill: '#0F172A', cornerRadius: 8 } },
          { type: 'text', name: 'MCA_dB', characters: '68.4 dB', x: 32, y: 72, props: { fontSize: 36, fontWeight: 800, fill: '#EF4444' } },
          { type: 'text', name: 'MCA_Info', characters: 'Ambang: 65 dB | Via Cloudflare Tunnel', x: 32, y: 114, props: { fontSize: 11, fill: '#FCA5A5' } },
          { type: 'rectangle', name: 'MCA_Btn', x: 16, y: 220, width: 326, height: 44, props: { fill: '#DC2626', cornerRadius: 8 } },
          { type: 'text', name: 'MCA_Btn_Txt', characters: '✓ Konfirmasi Alert (Ack)', x: 90, y: 232, props: { fontSize: 13, fontWeight: 700, fill: '#FFFFFF' } }
        ]
      },
      {
        type: 'frame',
        name: 'Mob_Card_Quiet',
        x: 16,
        y: 406,
        width: 358,
        height: 260,
        props: { fill: '#1E293B', cornerRadius: 14, strokes: ['#10B981'], strokeWeight: 1 },
        children: [
          { type: 'text', name: 'MCQ_Title', characters: 'Ruang Baca Utama', x: 16, y: 16, props: { fontSize: 17, fontWeight: 700, fill: '#F8FAFC' } },
          { type: 'text', name: 'MCQ_Badge', characters: '🟢 TENANG', x: 250, y: 16, props: { fontSize: 13, fontWeight: 700, fill: '#34D399' } },
          { type: 'rectangle', name: 'MCQ_Gauge', x: 16, y: 52, width: 326, height: 90, props: { fill: '#0F172A', cornerRadius: 8 } },
          { type: 'text', name: 'MCQ_dB', characters: '41.2 dB', x: 32, y: 72, props: { fontSize: 36, fontWeight: 800, fill: '#10B981' } },
          { type: 'text', name: 'MCQ_Info', characters: 'Ambang: 55 dB | Via Jaringan LAN', x: 32, y: 114, props: { fontSize: 11, fill: '#6EE7B7' } }
        ]
      }
    ]
  }
];

const commands = screens.map(s => ({
  command: 'node.create',
  params: s
}));

fs.writeFileSync('design/figcraft-commands-nested.json', JSON.stringify(commands, null, 2));
console.log('Saved design/figcraft-commands-nested.json with ' + commands.length + ' screens');

// Execute figcraft CLI
execFileSync('I:\\\\Artcraft\\\\Figcraft\\\\figcraft-cli.exe', ['run', 'design/figcraft-commands-nested.json', '--out', 'design/hushhh-noise-monitor.figcraft'], { encoding: 'utf8' });
console.log('Successfully compiled design/hushhh-noise-monitor.figcraft!');
