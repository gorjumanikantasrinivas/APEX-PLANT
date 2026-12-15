"""Phase 4 integration smoke tests for FastAPI auth, endpoints, prediction, and escalation."""

import sys
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.api import app


class TestAPI(unittest.TestCase):
    def test_auth_and_endpoints(self) -> None:
        with TestClient(app) as client:
            # Public health check works without token
            r = client.get("/api/health")
            self.assertEqual(r.status_code, 200)

            # Protected endpoints reject unauthenticated requests
            unauth = client.get("/api/state")
            self.assertEqual(unauth.status_code, 401)

            # Wrong password rejected
            bad_login = client.post("/api/auth/login", json={"username": "manager", "password": "wrong"})
            self.assertEqual(bad_login.status_code, 401)

            # Valid login returns bearer token
            login = client.post("/api/auth/login", json={"username": "manager", "password": "Apex@2026"})
            self.assertEqual(login.status_code, 200)
            token = login.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            st = client.get("/api/state?role=Manager&sim_index=72", headers=headers).json()
            self.assertEqual(len(st["lines"]), 4)
            self.assertEqual(len(st["machines"]), 12)
            self.assertGreaterEqual(len(st["alerts"]), 1)

            aid = st["alerts"][0]["id"]
            det = client.get(f"/api/alerts/{aid}?role=Maintenance", headers=headers).json()
            self.assertIn("sensor_chart", det)
            self.assertGreater(len(det["sensor_chart"]["points"]), 5)

            ack = client.post(f"/api/alerts/{aid}/ack", json={"actor": "Vikram", "role": "Maintenance"}, headers=headers)
            self.assertEqual(ack.status_code, 200)
            self.assertEqual(ack.json()["escalation"]["stage"], "Acknowledged")

            wif = client.post(
                "/api/whatif",
                json={"action_type": "move_order", "line_id": "L3", "target_line": "L2", "order_id": "ORD-8803"},
                headers=headers,
            )
            self.assertEqual(wif.status_code, 200)
            self.assertGreater(wif.json()["delta_inr_saved"], 0)

            ask = client.post(
                "/api/ask",
                json={"question": "What should I do first this shift?", "role": "Manager", "use_live_llm": False},
                headers=headers,
            )
            self.assertEqual(ask.status_code, 200)
            self.assertIn("L3", ask.json()["answer"])

            # Reset simulation back to clean index 72
            client.post("/api/scenario/trigger", json={"reset": True, "sim_step": 72}, headers=headers)

            # Model info & custom user prediction dashboard endpoint
            mi = client.get("/api/model/info", headers=headers)
            self.assertEqual(mi.status_code, 200)
            self.assertIn("roc_auc", mi.json()["model_stats"])

            pred = client.post(
                "/api/predict",
                json={
                    "machine_id": "L3-ARM",
                    "temperature": 81.0,
                    "vibration_rms": 5.1,
                    "motor_current": 23.4,
                    "operator_note": "strange grinding noise motor 3",
                    "material_delay_h": 6.0,
                    "stock_cover_hours": 1.6,
                    "present_headcount": 3,
                    "present_skilled": 1,
                },
                headers=headers,
            )
            self.assertEqual(pred.status_code, 200)
            self.assertGreaterEqual(pred.json()["compound_prob"], 0.75)
            self.assertEqual(pred.json()["severity"], "Critical")


if __name__ == "__main__":
    unittest.main(verbosity=2)
