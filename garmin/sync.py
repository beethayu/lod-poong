"""ดึงข้อมูลจาก Garmin Connect แล้วส่งเข้าชีตลดพุง (รันบน GitHub Actions ทุกเช้า)

ต้องมี GitHub Secrets: GARMIN_EMAIL, GARMIN_PASSWORD, LP_KEY (รหัสแอปลดพุง)
token ล็อกอิน Garmin เก็บไว้ใน Apps Script (Script Properties) ไม่เก็บใน repo เพราะ repo เป็นสาธารณะ
log ของ Actions ใครก็เปิดดูได้ → พิมพ์แค่จำนวน ห้ามพิมพ์ค่าสุขภาพ/รหัส
"""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import requests
from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectTooManyRequestsError,
)

TZ = ZoneInfo("Asia/Bangkok")
API = os.environ.get("LP_API", "")
KEY = os.environ.get("LP_KEY", "")
DAYS = max(1, min(60, int(os.environ.get("DAYS") or 3)))


def die(msg):
    print("::error::" + msg)
    sys.exit(1)


def call(fn, *args):
    """เรียก Apps Script แบบเดียวกับหน้าเว็บ: POST {fn, args, k} → {ok, result}"""
    body = json.dumps({"fn": fn, "args": list(args), "k": KEY})
    for i in range(3):
        try:
            r = requests.post(API, data=body, headers={"Content-Type": "text/plain"}, timeout=120)
            j = r.json()
            if not j.get("ok"):
                die(f"Apps Script ตอบ error ที่ {fn}: {j.get('error')}")
            return j.get("result")
        except (requests.RequestException, ValueError) as e:
            if i == 2:
                die(f"ส่งเข้า Apps Script ไม่ได้ ({fn}): {type(e).__name__}")
            time.sleep(5 * (i + 1))


DIAG = {}


def safe(f, *a):
    """เรียก Garmin แบบไม่ล้มทั้งรอบ · จดสถิติไว้ไล่ปัญหา (ชื่อ error / ว่าง / มีข้อมูล ไม่มีค่าสุขภาพ)"""
    k = getattr(f, "__name__", "?")
    d = DIAG.setdefault(k, {})
    try:
        r = f(*a)
        st = "ok" if r else "empty"
        if k == "get_sleep_data" and isinstance(r, dict):
            dto = r.get("dailySleepDTO") or {}
            st = "ok" if dto.get("sleepTimeSeconds") else "no-sleep(" + ",".join(sorted(k2 for k2, v in dto.items() if v is not None))[:120] + ")"
        d[st] = d.get(st, 0) + 1
        return r
    except GarminConnectTooManyRequestsError:
        raise
    except Exception as e:
        n = type(e).__name__ + ":" + str(getattr(e, "status_code", "") or "")
        d[n] = d.get(n, 0) + 1
        return None


def num(x, nd=0):
    try:
        v = float(x)
        return round(v, nd) if nd else int(round(v))
    except (TypeError, ValueError):
        return None


def hhmm(ms):
    if not ms:
        return None
    return datetime.fromtimestamp(ms / 1000, timezone.utc).astimezone(TZ).strftime("%H:%M")


def _gmt_ms(v):
    """เวลา GMT จาก Garmin (เลข ms หรือข้อความ '2026-12-01T11:40:00.0') → ms"""
    if isinstance(v, (int, float)):
        return v
    try:
        return datetime.strptime(str(v)[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp() * 1000
    except ValueError:
        return None


def _idx(r, list_key, key, default):
    """หาตำแหน่งคอลัมน์จาก descriptor ของ Garmin (กันลำดับเปลี่ยน)"""
    for x in (r.get(list_key) or []):
        k = x.get("key") or x.get("bodyBatteryValueDescriptorKey") or x.get("stressValueDescriptorKey")
        i = x.get("index")
        if i is None:
            i = x.get("bodyBatteryValueDescriptorIndex", x.get("stressValueDescriptorIndex"))
        if k == key and isinstance(i, int):
            return i
    return default


def timeline(r):
    """ไทม์ไลน์รายวันแบบช่อง 15 นาที (96 ช่อง) สำหรับกราฟในแอป
    รูปแบบ: 'v1;' + ช่องคั่นด้วย ';' · แต่ละช่อง 'แบต,เครียด' (เครียด: เลข 1–100 · a = ออกกำลัง · ว่าง = วัดไม่ได้)"""
    if not isinstance(r, dict):
        return None
    d = r.get("calendarDate")
    bb = [[] for _ in range(96)]
    st = [[] for _ in range(96)]

    def slot(ms):
        try:
            t = datetime.fromtimestamp(float(ms) / 1000, timezone.utc).astimezone(TZ)
        except (TypeError, ValueError, OverflowError, OSError):
            return None
        if d and t.date().isoformat() != d:
            return None
        return (t.hour * 60 + t.minute) // 15

    ti, li = _idx(r, "bodyBatteryValueDescriptorsDTOList", "timestamp", 0), _idx(r, "bodyBatteryValueDescriptorsDTOList", "bodyBatteryLevel", 2)
    for row in r.get("bodyBatteryValuesArray") or []:
        try:
            i, v = slot(row[ti]), row[li]
        except (IndexError, TypeError):
            continue
        if i is not None and isinstance(v, (int, float)) and 0 <= v <= 100:
            bb[i].append(v)
    ti, si = _idx(r, "stressValueDescriptorsDTOList", "timestamp", 0), _idx(r, "stressValueDescriptorsDTOList", "stressLevel", 1)
    for row in r.get("stressValuesArray") or []:
        try:
            i, v = slot(row[ti]), row[si]
        except (IndexError, TypeError):
            continue
        if i is not None and isinstance(v, (int, float)):
            st[i].append(v)

    out, n = [], 0
    for i in range(96):
        b = str(int(round(bb[i][-1]))) if bb[i] else ""
        pos = [v for v in st[i] if v > 0]
        act = sum(1 for v in st[i] if v == -2)
        s = str(int(round(sum(pos) / len(pos)))) if pos and len(pos) >= act else ("a" if act else "")
        if b or s:
            n += 1
        out.append(b + "," + s)
    return "v1;" + ";".join(out) if n else None


def day_data(api, d):
    o = {"date": d}
    s = safe(api.get_user_summary, d) or {}
    o["steps"] = num(s.get("totalSteps"))
    o["rhr"] = num(s.get("restingHeartRate"))
    o["bb_high"] = num(s.get("bodyBatteryHighestValue"))
    o["bb_low"] = num(s.get("bodyBatteryLowestValue"))
    o["bb_wake"] = num(s.get("bodyBatteryAtWakeTime"))
    # ค่าล่าสุด ณ เวลาซิงก์ (เฉพาะวันนี้) — ใช้ตัดสินฝึกบ่าย/เย็น เพราะแบตร่วงระหว่างวันได้มาก (1 ธ.ค.: ตื่น 71 → เย็น 21)
    if d == datetime.now(TZ).date().isoformat():
        o["bb_now"] = num(s.get("bodyBatteryMostRecentValue"))
        if o["bb_now"] is not None:
            o["bb_now_at"] = datetime.now(TZ).strftime("%H:%M")
    # เวลาที่นาฬิกาส่งข้อมูลขึ้น Garmin ล่าสุด — ก้าว/แบตเป็นค่า ณ เวลานี้ ไม่ใช่เวลาที่กดซิงก์
    # (1 ธ.ค. 19:02 ได้ 2563 ก้าว แต่นาฬิกา 2911 เพราะนาฬิกายังไม่ส่งขึ้น Connect)
    # รับเฉพาะเมื่อเวลาส่งเป็นของวันนี้ (นาฬิกายังไม่ส่งตั้งแต่เมื่อคืน → ไม่ใส่ ไม่ให้โชว์เวลาเมื่อคืนเป็นของวันนี้)
    if d == datetime.now(TZ).date().isoformat():
        ms = _gmt_ms(s.get("lastSyncTimestampGMT"))
        if ms:
            dt = datetime.fromtimestamp(ms / 1000, timezone.utc).astimezone(TZ)
            if dt.date().isoformat() == d:
                o["gm_dev_at"] = dt.strftime("%H:%M")
    st =num(s.get("averageStressLevel"))
    o["stress"] = st if st is not None and st >= 0 else None   # -1/-2 = ไม่มีข้อมูล
    sm = num(s.get("maxStressLevel"))
    o["stress_max"] = sm if sm is not None and sm >= 0 else None
    o["kcal_active"] = num(s.get("activeKilocalories"))
    o["kcal_total"] = num(s.get("totalKilocalories"))
    mi, vi = s.get("moderateIntensityMinutes"), s.get("vigorousIntensityMinutes")
    if mi is not None or vi is not None:
        o["int_min"] = (mi or 0) + 2 * (vi or 0)
    o["floors"] = num(s.get("floorsAscended"))
    # แบตชาร์จ/ใช้ไปทั้งวัน (ตัวเลขเดียวกับหน้า Body Battery ในแอป Garmin) + เวลาเครียดแต่ละระดับ (นาที)
    o["bb_chg"] = num(s.get("bodyBatteryChargedValue"))
    o["bb_drn"] = num(s.get("bodyBatteryDrainedValue"))
    for k, f in (("st_rest", "restStressDuration"), ("st_low", "lowStressDuration"),
                 ("st_med", "mediumStressDuration"), ("st_high", "highStressDuration")):
        v = num(s.get(f))
        if v is not None and v >= 0:
            o[k] = round(v / 60)
    fs = getattr(api, "get_stress_data", None)   # ไลบรารีบางรุ่นอาจไม่มี → ข้ามกราฟ ไม่ล้มทั้งรอบ
    tl = timeline(safe(fs, d)) if fs else None
    if tl:
        o["bb_tl"] = tl

    sl = (safe(api.get_sleep_data, d) or {}).get("dailySleepDTO") or {}
    if sl.get("sleepTimeSeconds"):
        o["sleep_min"] = round(sl["sleepTimeSeconds"] / 60)
        o["sleep_from"] = hhmm(sl.get("sleepStartTimestampGMT"))
        o["sleep_to"] = hhmm(sl.get("sleepEndTimestampGMT"))
        for k, f in (("sleep_deep", "deepSleepSeconds"), ("sleep_rem", "remSleepSeconds"),
                     ("sleep_light", "lightSleepSeconds"), ("sleep_awake", "awakeSleepSeconds")):
            if sl.get(f) is not None:
                o[k] = round(sl[f] / 60)
        o["sleep_score"] = num(((sl.get("sleepScores") or {}).get("overall") or {}).get("value"))
        o["spo2"] = num(sl.get("averageSpO2Value") or sl.get("avgSpO2"))
        o["resp"] = num(sl.get("averageRespirationValue"), 1)

    h = ((safe(api.get_hrv_data, d) or {}).get("hrvSummary")) or {}
    o["hrv"] = num(h.get("lastNightAvg"))
    o["hrv_week"] = num(h.get("weeklyAvg"))
    o["hrv_status"] = h.get("status")

    tr = safe(api.get_training_readiness, d)
    if isinstance(tr, list) and tr:
        o["readiness"] = num(max(tr, key=lambda x: x.get("timestamp") or "").get("score"))

    mm = safe(api.get_max_metrics, d)
    mm = mm[0] if isinstance(mm, list) and mm else mm
    if isinstance(mm, dict):
        o["vo2max"] = num((mm.get("generic") or {}).get("vo2MaxPreciseValue") or (mm.get("generic") or {}).get("vo2MaxValue"), 1)

    return {k: v for k, v in o.items() if v is not None}


def acts(api, start, end):
    out = []
    for a in safe(api.get_activities_by_date, start, end) or []:
        try:
            s = datetime.strptime(a["startTimeGMT"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            e = s + timedelta(seconds=float(a.get("duration") or 0))
        except (KeyError, ValueError, TypeError):
            continue
        item = {
            "start": s.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "end": e.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "type": ((a.get("activityType") or {}).get("typeKey") or "").replace("_", " "),
        }
        hr = num(a.get("averageHR"))
        if hr is not None and hr > 0:
            item["avg_hr"] = hr
        dist = num(a.get("distance"))
        if dist is not None and dist > 0:
            item["dist_m"] = dist
        out.append(item)
    return out


def main():
    if not API or not KEY:
        die("ยังไม่ได้ใส่ Secret LP_KEY (รหัสแอปลดพุง)")
    email, pw = os.environ.get("GARMIN_EMAIL", ""), os.environ.get("GARMIN_PASSWORD", "")
    tokens = call("garminTokens") or None

    def mfa():
        code = os.environ.get("MFA_CODE", "").strip()
        if not code:
            die("บัญชี Garmin เปิดยืนยันตัวตน 2 ชั้นอยู่ — ปิดชั่วคราวใน Garmin Connect แล้วกด Run workflow ใหม่ (ล็อกอินครั้งแรกครั้งเดียว)")
        return code

    api = Garmin(email or None, pw or None, prompt_mfa=mfa)
    try:
        api.login(tokens)
    except GarminConnectAuthenticationError:
        die("ล็อกอิน Garmin ไม่ผ่าน — เช็ก Secret GARMIN_EMAIL / GARMIN_PASSWORD")
    except GarminConnectTooManyRequestsError:
        die("Garmin บล็อกการล็อกอินชั่วคราว (429) — รอสักชั่วโมงแล้วลองใหม่")
    except Exception as e:
        die(f"ล็อกอิน Garmin ไม่ได้: {type(e).__name__} (Garmin อาจเปลี่ยนระบบ รออัปเดตไลบรารี)")
    print("ล็อกอิน Garmin สำเร็จ" + (" (ใช้ token เดิม)" if tokens else " (ล็อกอินใหม่)"))

    today = datetime.now(TZ).date()
    dates = [(today - timedelta(days=i)).isoformat() for i in range(DAYS - 1, -1, -1)]
    days = []
    try:
        for d in dates:
            days.append(day_data(api, d))
            time.sleep(0.3)
        ac = acts(api, dates[0], dates[-1])
    except GarminConnectTooManyRequestsError:
        die("Garmin จำกัดจำนวนครั้ง (429) — ลองใหม่ทีหลัง")

    try:
        new_tokens = api.client.dumps()
    except Exception:
        new_tokens = None

    r = call("importGarmin", {"days": days, "acts": ac, "tokens": new_tokens})
    print(f"ส่งเข้าชีตแล้ว: {r.get('days')} วัน · ออกกำลัง {r.get('acts')} รายการ (ใหม่ {r.get('added')})")
    got = sorted({k for d in days for k in d if k != "date"})   # พิมพ์แค่ชื่อชนิดข้อมูล ไม่พิมพ์ค่า (repo สาธารณะ)
    print("ชนิดข้อมูลที่ได้: " + ", ".join(got))
    for k, v in DIAG.items():
        print(f"  {k}: " + ", ".join(f"{a} {b}" for a, b in v.items()))


if __name__ == "__main__":
    main()
